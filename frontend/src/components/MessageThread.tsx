/**
 * One conversation.
 *
 * Sending is WebSocket-only - the backend has no REST endpoint for it. The server
 * saves the message and then echoes it back to the sender as well as delivering
 * it to the recipient, which is what makes the reconciliation below necessary: a
 * message typed here would otherwise appear twice, once optimistically and once
 * when its own echo arrives.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { PaperPlaneRightIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { useSocket, useSocketFrame } from '@/context/SocketContext';
import { toMessage } from '@/api/chat.api';
import { formatDayDivider, formatMessageTime, formatLastSeen } from '@/lib/time';
import type { Message } from '@/types/ui.types';

const MAX_MESSAGE = 2000;

interface PendingMessage {
  /** Local only. Never sent, never confused with a server id. */
  localId: number;
  content: string;
  createdAt: string;
}

interface MessageThreadProps {
  /** Who we are talking to. */
  matchUserId: number;
  matchName: string;
  matchAvatarUrl: string | null;
  matchLastSeen: string | null;
  myUserId: number;
  initialMessages: Message[];
}

export function MessageThread({
  matchUserId,
  matchName,
  matchAvatarUrl,
  matchLastSeen,
  myUserId,
  initialMessages,
}: MessageThreadProps) {
  const { sendChatMessage, status, onlineUserIds } = useSocket();

  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  /** Set while the server is refusing sends; the composer stays shut until it passes. */
  const [pausedUntil, setPausedUntil] = useState<number | null>(null);

  const bottom = useRef<HTMLDivElement>(null);
  const nextLocalId = useRef(1);

  useEffect(() => {
    setMessages(initialMessages);
    setPending([]);
  }, [initialMessages]);

  /**
   * A refusal from the server.
   *
   * Nothing echoes back for a message that was refused, so its optimistic copy
   * would otherwise sit at "Sending…" forever. Clearing every pending copy is
   * safe: any message that was actually accepted comes back as a real one and is
   * added by the handler below.
   */
  useSocketFrame('error', (frame) => {
    setPending([]);
    setSendError(frame.message);
    if (frame.code === 'rate_limited' && typeof frame.retryAfterMs === 'number') {
      setPausedUntil(Date.now() + frame.retryAfterMs);
    }
  });

  // Reopens the composer the moment the pause is over, without a click.
  useEffect(() => {
    if (pausedUntil === null) return;
    const remaining = pausedUntil - Date.now();
    if (remaining <= 0) {
      setPausedUntil(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setPausedUntil(null);
      setSendError(null);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [pausedUntil]);

  // Live delivery, both directions: the recipient's copy and our own echo.
  useSocketFrame('chat_message', (frame) => {
    const incoming = toMessage(frame.message);

    const belongsHere =
      (incoming.senderId === matchUserId && incoming.receiverId === myUserId) ||
      (incoming.senderId === myUserId && incoming.receiverId === matchUserId);
    if (!belongsHere) return;

    setMessages((current) =>
      // The echo can race a refetch, so guard against inserting the same id twice.
      current.some((message) => message.id === incoming.id) ? current : [...current, incoming]
    );

    // Our own echo: drop the optimistic copy it replaces. Matching on content
    // rather than id, because the optimistic copy never had a server id.
    if (incoming.senderId === myUserId) {
      setPending((current) => {
        const index = current.findIndex((item) => item.content === incoming.content);
        if (index === -1) return current;
        return [...current.slice(0, index), ...current.slice(index + 1)];
      });
    }
  });

  // Keep the newest message in view as the thread grows.
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [messages, pending]);

  const isOnline = onlineUserIds.has(matchUserId);
  // Blocked either because the socket is down, or because the server just told us
  // to slow down. Both disable the button; the second clears itself.
  const paused = pausedUntil !== null && Date.now() < pausedUntil;
  const canSend = status === 'open' && !paused;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!content) return;

    if (pausedUntil !== null && Date.now() < pausedUntil) return;

    setSendError(null);

    const sent = sendChatMessage(matchUserId, content);
    if (!sent) {
      setSendError(
        status === 'open'
          ? 'That message could not be sent.'
          : 'You are not connected to the live server, so the message was not sent. It will work again once the connection is back.'
      );
      return;
    }

    // Shown immediately, replaced when the server echoes it back.
    setPending((current) => [
      ...current,
      { localId: nextLocalId.current++, content, createdAt: new Date().toISOString() },
    ]);
    setDraft('');
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends, Shift+Enter makes a new line - the convention everywhere.
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSubmit(event as unknown as FormEvent);
    }
  }

  /** Messages grouped by day so a divider can sit between them. */
  const groups = useMemo(() => {
    const byDay: Array<{ label: string; items: Message[] }> = [];
    for (const message of messages) {
      const label = formatDayDivider(message.createdAt);
      const last = byDay[byDay.length - 1];
      if (last && last.label === label) last.items.push(message);
      else byDay.push({ label, items: [message] });
    }
    return byDay;
  }, [messages]);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <Link to={`/users/${matchUserId}`} className="flex min-w-0 items-center gap-3">
          {matchAvatarUrl ? (
            <img src={matchAvatarUrl} alt="" className="size-10 shrink-0 rounded-full object-cover" />
          ) : (
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-matcha-soft font-display text-matcha-deep">
              {matchName.charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{matchName}</p>
            <p className="truncate text-xs text-stone">
              {/* The conversation list carries no last-seen value, so when we are
                  told nothing we say "Offline" rather than claiming they have
                  never been online - those are different statements. */}
              {isOnline ? 'Online now' : matchLastSeen ? formatLastSeen(matchLastSeen) : 'Offline'}
            </p>
          </div>
        </Link>
      </header>

      <div className="min-w-0 flex-1 overflow-y-auto px-4 py-4">
        {messages.length === 0 && pending.length === 0 && (
          <p className="py-10 text-center text-sm text-stone">
            You matched with {matchName}. Nobody has said anything yet.
          </p>
        )}

        {groups.map((group) => (
          <section key={group.label + group.items[0].id}>
            <p className="my-3 text-center text-xs text-stone">{group.label}</p>
            <ul className="flex flex-col gap-2">
              {group.items.map((message) => {
                const mine = message.senderId === myUserId;
                return (
                  <li key={message.id} className={mine ? 'flex justify-end' : 'flex justify-start'}>
                    <div
                      className={[
                        'max-w-[75%] min-w-0 rounded-2xl px-3.5 py-2',
                        mine
                          ? 'rounded-br-sm bg-matcha text-white'
                          : 'rounded-bl-sm bg-surface text-ink',
                      ].join(' ')}
                    >
                      <p className="text-sm break-words whitespace-pre-wrap">{message.content}</p>
                      <p
                        className={`mt-1 text-right font-mono text-[11px] tabular-nums ${mine ? 'text-white/70' : 'text-stone'}`}
                      >
                        {formatMessageTime(message.createdAt)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        {pending.length > 0 && (
          <ul className="mt-2 flex flex-col gap-2">
            {pending.map((item) => (
              <li key={item.localId} className="flex justify-end">
                {/* Dimmed until the server confirms it, so "sent" is never claimed early. */}
                <div className="max-w-[75%] min-w-0 rounded-2xl rounded-br-sm bg-matcha/60 px-3.5 py-2 text-white">
                  <p className="text-sm break-words whitespace-pre-wrap">{item.content}</p>
                  <p className="mt-1 text-right text-[11px] text-white/70">Sending…</p>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div ref={bottom} />
      </div>

      <form onSubmit={handleSubmit} className="border-t border-line p-3">
        {/* Only about the socket. A rate-limit pause is reported by sendError
            below, and saying "the connection is open, messages cannot be sent"
            would contradict itself. */}
        {status !== 'open' && (
          <p className="mb-2 flex items-center gap-2 rounded-lg bg-rose-soft px-3 py-2 text-sm text-rose">
            <WarningCircleIcon size={16} aria-hidden="true" />
            The live connection is {status}. Messages cannot be sent right now.
          </p>
        )}
        {sendError && (
          <p role="alert" className="mb-2 rounded-lg bg-rose-soft px-3 py-2 text-sm text-rose">
            {sendError}
          </p>
        )}

        <div className="flex items-end gap-2">
          <label htmlFor="message-draft" className="sr-only">
            Message {matchName}
          </label>
          <textarea
            id="message-draft"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            maxLength={MAX_MESSAGE}
            placeholder={paused ? 'Slow down a moment…' : `Message ${matchName}`}
            className="max-h-32 min-h-11 flex-1 resize-none rounded-lg border border-line bg-surface px-3.5 py-2.5 text-base text-ink transition-colors duration-150 placeholder:text-stone/60 hover:border-stone/50"
          />
          <button
            type="submit"
            disabled={!draft.trim() || !canSend}
            aria-label="Send message"
            className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-matcha text-white transition-[transform,background-color] duration-150 hover:bg-matcha-deep active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <PaperPlaneRightIcon size={18} weight="fill" aria-hidden="true" />
          </button>
        </div>

        {/* Only near the ceiling: a counter over an empty chat box is noise. */}
        {draft.length > MAX_MESSAGE - 200 && (
          <p className="mt-1 text-right font-mono text-xs tabular-nums text-stone">
            {draft.length}/{MAX_MESSAGE}
          </p>
        )}
      </form>
    </div>
  );
}
