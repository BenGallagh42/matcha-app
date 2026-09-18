/**
 * Messaging. Serves both /chat and /chat/:userId.
 *
 * Two panes side by side from lg up, one at a time below it - the usual
 * messaging shape, and it stops the list leaving an empty half-screen on desktop.
 *
 * Note this page never calls getProfileById: fetching a profile records a visit,
 * and opening a conversation is not visiting someone's profile. Everything the
 * header needs already comes back with the conversation list.
 */

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ChatCircleIcon } from '@phosphor-icons/react';
import * as chatApi from '@/api/chat.api';
import { ApiError } from '@/api/client';
import { isValidUserId } from '@/lib/validation';
import { useAuth } from '@/context/AuthContext';
import { useSocket, useSocketFrame } from '@/context/SocketContext';
import { useNotifications } from '@/context/NotificationsContext';
import { ConversationList } from '@/components/ConversationList';
import { MessageThread } from '@/components/MessageThread';
import type { ConversationSummary, Message } from '@/types/ui.types';

export default function ChatPage() {
  const { userId } = useParams<{ userId: string }>();
  const activeId = userId ? Number(userId) : null;
  const { user } = useAuth();
  const { onlineUserIds } = useSocket();
  const { refreshMessageCount } = useNotifications();

  const [conversations, setConversations] = useState<ConversationSummary[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const [messages, setMessages] = useState<Message[] | null>(null);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [threadLoading, setThreadLoading] = useState(false);

  const loadConversations = useCallback(async (signal?: AbortSignal) => {
    try {
      setConversations(await chatApi.getConversations(signal));
      setListError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setListError(err instanceof Error ? err.message : 'Your conversations could not be loaded.');
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadConversations(controller.signal);
    return () => controller.abort();
  }, [loadConversations]);

  // Opening a thread marks it read server-side, so the unread badges in the list
  // are stale the moment history loads. Refetching keeps them honest.
  useEffect(() => {
    if (!isValidUserId(activeId)) {
      setMessages(null);
      setThreadError(null);
      return;
    }

    const controller = new AbortController();
    setThreadLoading(true);
    setThreadError(null);

    chatApi
      .getChatHistory(activeId, controller.signal)
      .then((history) => {
        setMessages(history);
        void loadConversations();
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setMessages(null);
        setThreadError(
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'This conversation could not be loaded.'
        );
      })
      .finally(() => setThreadLoading(false));

    return () => controller.abort();
  }, [activeId, loadConversations]);

  // A message arriving for a conversation we are not looking at still changes the
  // list - its preview and unread count both move.
  //
  // One we *are* looking at needs the opposite treatment. The server only marks a
  // thread read while serving its history, so a message delivered over the socket
  // stays unread forever and the badge keeps counting something plainly on screen.
  // Refetching is the only way the current API offers to clear it.
  useSocketFrame('chat_message', (frame) => {
    const threadId = activeId;
    const otherId =
      frame.message.sender_id === user?.userId ? frame.message.receiver_id : frame.message.sender_id;

    if (threadId === null || otherId !== threadId) {
      void loadConversations();
      return;
    }

    if (frame.message.receiver_id !== user?.userId) return;

    void chatApi
      .getChatHistory(threadId)
      .then(() => Promise.all([loadConversations(), refreshMessageCount()]))
      .catch(() => {
        // The message is already on screen; a stale badge is not worth an error.
      });
  });

  const active = conversations?.find((conversation) => conversation.matchUserId === activeId);

  return (
    // Kept narrower than the rest of the app on purpose: message bubbles are sized
    // as a share of the thread, so a full-width thread on a wide screen would run
    // lines far past what is comfortable to read.
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className={activeId !== null ? 'hidden lg:block' : undefined}>
        <h1 className="font-display text-3xl font-medium text-ink">Messages</h1>
        <p className="mt-2 text-sm text-stone">
          You can message anyone you have matched with. A match happens when you have both liked each
          other.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
        {/* Below lg, the list hides once a conversation is open so the thread gets the screen. */}
        <div className={activeId !== null ? 'hidden min-w-0 lg:block' : 'min-w-0'}>
          {listError ? (
            <div role="alert" className="rounded-xl border border-rose/30 bg-rose-soft p-4">
              <p className="text-sm font-medium text-rose">Conversations could not be loaded</p>
              <p className="mt-1 text-sm text-rose/90">{listError}</p>
            </div>
          ) : conversations === null ? (
            <ul className="flex flex-col gap-2">
              {Array.from({ length: 5 }, (_, index) => (
                <li key={index} className="h-16 animate-pulse rounded-xl bg-matcha-soft" />
              ))}
            </ul>
          ) : (
            <ConversationList conversations={conversations} onlineUserIds={onlineUserIds} />
          )}
        </div>

        <div className={activeId === null ? 'hidden min-w-0 lg:block' : 'min-w-0'}>
          {activeId === null ? (
            <div className="flex h-full min-h-80 flex-col items-center justify-center rounded-xl border border-dashed border-line px-6 text-center">
              <ChatCircleIcon size={30} className="text-stone/60" aria-hidden="true" />
              <p className="mt-4 font-display text-xl text-ink">Pick a conversation</p>
              <p className="mt-2 max-w-xs text-sm text-stone">
                Choose someone on the left to read and reply.
              </p>
            </div>
          ) : threadLoading ? (
            <div className="h-[32rem] animate-pulse rounded-xl bg-matcha-soft" />
          ) : threadError ? (
            <div role="alert" className="rounded-xl border border-rose/30 bg-rose-soft p-4">
              <p className="text-sm font-medium text-rose">This conversation is not available</p>
              <p className="mt-1 text-sm text-rose/90">{threadError}</p>
              <p className="mt-2 text-sm text-rose/90">
                Messaging only works between people who have both liked each other. If one of you
                removed their like, the conversation closes.
              </p>
            </div>
          ) : messages && user ? (
            <div className="h-[calc(100dvh-16rem)] min-h-96 min-w-0 overflow-hidden rounded-xl border border-line bg-paper">
              <MessageThread
                key={activeId}
                matchUserId={activeId}
                matchName={active ? `${active.matchFirstName} ${active.matchLastName}` : 'This person'}
                matchAvatarUrl={active?.avatarUrl ?? null}
                matchLastSeen={null}
                myUserId={user.userId}
                initialMessages={messages}
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
