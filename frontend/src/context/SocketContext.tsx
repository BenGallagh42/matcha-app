/**
 * The live connection to the backend: chat delivery, notifications, and who is
 * online. One socket for the whole app, opened on login and closed on logout.
 *
 * The subject requires chat and notifications to arrive within 10 seconds from
 * any page, which is why this lives above the router rather than inside a page:
 * a socket owned by the chat page would die the moment you navigate away.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { getToken } from '@/api/token';
import { useAuth } from '@/context/AuthContext';
import type { ServerFrame } from '@/types/ui.types';

export type SocketStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';

type FrameListener = (frame: ServerFrame) => void;

interface SocketContextValue {
  status: SocketStatus;
  /** Specific description of the last failure, or null while healthy. */
  error: string | null;
  /** User ids currently connected. Only tells you about people seen since page load. */
  onlineUserIds: ReadonlySet<number>;
  /** Returns false if the socket isn't open, so the caller can react instead of losing the message. */
  sendChatMessage: (recipientId: number, content: string) => boolean;
  /** Registers a frame handler. Returns the unsubscribe function — call it on unmount. */
  subscribe: (listener: FrameListener) => () => void;
}

/** Close codes Tony's gateway uses to reject a connection. Both are permanent. */
const CLOSE_TOKEN_MISSING = 4001;
const CLOSE_TOKEN_INVALID = 4002;

/** Backoff schedule in ms. Caps out rather than growing forever. */
const RECONNECT_DELAYS = [1000, 2000, 4000, 8000, 15000];

/**
 * Validates an incoming frame before the app trusts it. A malformed or unknown
 * frame must never crash the socket — it is reported and skipped.
 */
function parseFrame(raw: string): { frame: ServerFrame } | { error: string } {
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return { error: `Received a frame that was not valid JSON: ${raw.slice(0, 120)}` };
  }

  if (!payload || typeof payload !== 'object' || !('type' in payload)) {
    return { error: `Received a frame with no "type" field: ${raw.slice(0, 120)}` };
  }

  const { type } = payload as { type: unknown };
  if (
    type === 'chat_message' ||
    type === 'notification:received' ||
    type === 'user_status' ||
    type === 'error'
  ) {
    return { frame: payload as ServerFrame };
  }

  return { error: `Received an unknown frame type "${String(type)}". The backend may have added one.` };
}

/**
 * Builds the socket URL from the page's own origin so the Vite dev proxy forwards
 * it, and wss: is used automatically wherever the page is served over https.
 *
 * The token travels in the query string because that is what the gateway reads.
 * Query strings can end up in proxy logs — worth knowing, but not something the
 * frontend can change unilaterally.
 */
function buildSocketUrl(token: string): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
}

const SocketContext = createContext<SocketContextValue | null>(null);

export function SocketProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, logout } = useAuth();

  const [status, setStatus] = useState<SocketStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<ReadonlySet<number>>(() => new Set());

  // Refs, not state: changing these must not trigger a re-render, and the effect
  // needs to read the latest value without re-subscribing.
  const socketRef = useRef<WebSocket | null>(null);
  const listenersRef = useRef<Set<FrameListener>>(new Set());
  const reconnectTimerRef = useRef<number | null>(null);
  const attemptRef = useRef(0);

  const subscribe = useCallback((listener: FrameListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const sendChatMessage = useCallback((recipientId: number, content: string) => {
    const socket = socketRef.current;
    const trimmed = content.trim();

    // The gateway silently drops empty content, so catch it here where we can
    // actually tell the user why nothing happened.
    if (!trimmed) return false;
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;

    socket.send(JSON.stringify({ type: 'chat_message', recipientId, content: trimmed }));
    return true;
  }, []);

  useEffect(() => {
    // Logged out: make sure nothing is left running or remembered.
    if (!isAuthenticated) {
      setStatus('idle');
      setOnlineUserIds(new Set());
      return;
    }

    // `disposed` guards against React 18 StrictMode, which mounts, unmounts and
    // remounts effects in development. Without it the first run's callbacks would
    // still be writing state after its socket was closed.
    let disposed = false;

    function clearReconnectTimer() {
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    }

    function scheduleReconnect() {
      const delay = RECONNECT_DELAYS[Math.min(attemptRef.current, RECONNECT_DELAYS.length - 1)];
      attemptRef.current += 1;
      setStatus('reconnecting');
      clearReconnectTimer();
      reconnectTimerRef.current = window.setTimeout(() => {
        if (!disposed) connect();
      }, delay);
    }

    function connect() {
      if (disposed) return;

      const token = getToken();
      if (!token) {
        setStatus('closed');
        setError('Cannot open the live connection: no session token is stored.');
        return;
      }

      setStatus((current) => (current === 'reconnecting' ? current : 'connecting'));

      let socket: WebSocket;
      try {
        socket = new WebSocket(buildSocketUrl(token));
      } catch (err) {
        const cause = err instanceof Error ? err.message : String(err);
        setError(`Could not create the live connection: ${cause}`);
        scheduleReconnect();
        return;
      }

      socketRef.current = socket;

      socket.onopen = () => {
        if (disposed) return;
        attemptRef.current = 0;
        setStatus('open');
        setError(null);
      };

      socket.onmessage = (event: MessageEvent<string>) => {
        if (disposed) return;

        const result = parseFrame(event.data);
        if ('error' in result) {
          // Bad frame: report precisely, keep the connection alive.
          setError(result.error);
          return;
        }

        const { frame } = result;

        // Online status is app-wide state, so it's tracked here rather than
        // leaving every page to reconstruct it from the frame stream.
        if (frame.type === 'user_status') {
          setOnlineUserIds((current) => {
            const next = new Set(current);
            if (frame.isOnline) next.add(frame.userId);
            else next.delete(frame.userId);
            return next;
          });
        }

        if (frame.type === 'error') {
          setError(`The server rejected a live action: ${frame.message}`);
        }

        // Everything else is page-specific — hand it to whoever subscribed.
        for (const listener of listenersRef.current) {
          try {
            listener(frame);
          } catch (err) {
            // One broken listener must not stop the others or kill the socket.
            const cause = err instanceof Error ? err.message : String(err);
            setError(`A live-update handler failed while processing a "${frame.type}" frame: ${cause}`);
          }
        }
      };

      socket.onerror = () => {
        if (disposed) return;
        // Browsers deliberately give no detail on WebSocket errors, to avoid
        // leaking cross-origin information. The close event that follows carries
        // the usable information, so don't invent a cause here.
        setError('The live connection failed. Details follow when the connection closes.');
      };

      socket.onclose = (event: CloseEvent) => {
        if (disposed) return;
        socketRef.current = null;

        // The gateway refuses a bad token with these two codes. Retrying would
        // loop forever on a token that will never be accepted, so log out instead.
        if (event.code === CLOSE_TOKEN_MISSING || event.code === CLOSE_TOKEN_INVALID) {
          setStatus('closed');
          setError(
            event.code === CLOSE_TOKEN_MISSING
              ? 'The live connection was refused: no token was sent. Please log in again.'
              : 'The live connection was refused: your session token is invalid or expired. Please log in again.'
          );
          logout();
          return;
        }

        // 1000 is a normal close, anything else is a drop worth explaining.
        if (event.code !== 1000) {
          const reason = event.reason ? ` (${event.reason})` : '';
          setError(
            `The live connection dropped with code ${event.code}${reason}. Reconnecting automatically.`
          );
        }

        scheduleReconnect();
      };
    }

    connect();

    return () => {
      disposed = true;
      clearReconnectTimer();
      const socket = socketRef.current;
      socketRef.current = null;
      if (socket) {
        // Detach handlers first: closing fires onclose, which would otherwise
        // schedule a reconnect for a connection we are deliberately ending.
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;
        if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
          socket.close(1000, 'Client navigating away');
        }
      }
    };
  }, [isAuthenticated, logout]);

  const value = useMemo<SocketContextValue>(
    () => ({ status, error, onlineUserIds, sendChatMessage, subscribe }),
    [status, error, onlineUserIds, sendChatMessage, subscribe]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

/** How pages read the live connection: `const { subscribe } = useSocket()`. */
export function useSocket(): SocketContextValue {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used inside a <SocketProvider>');
  }
  return context;
}

/**
 * Subscribes to one frame type and cleans up automatically.
 *
 * The handler is kept in a ref so that passing an inline arrow function — which
 * is a new function on every render — does not resubscribe on every render.
 */
export function useSocketFrame<T extends ServerFrame['type']>(
  type: T,
  handler: (frame: Extract<ServerFrame, { type: T }>) => void
): void {
  const { subscribe } = useSocket();
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    return subscribe((frame) => {
      if (frame.type === type) {
        handlerRef.current(frame as Extract<ServerFrame, { type: T }>);
      }
    });
  }, [subscribe, type]);
}
