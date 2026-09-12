/**
 * Every match, with the last thing said and anything unread.
 *
 * Sorted newest-first by the API layer, because the backend returns them in
 * match order and nobody wants their oldest match pinned to the top of a
 * messaging list.
 */

import { NavLink } from 'react-router-dom';
import { ChatCircleIcon } from '@phosphor-icons/react';
import { formatConversationTime } from '@/lib/time';
import type { ConversationSummary } from '@/types/ui.types';

interface ConversationListProps {
  conversations: ConversationSummary[];
  /** Live presence, fresher than anything stored on the row. */
  onlineUserIds: ReadonlySet<number>;
}

export function ConversationList({ conversations, onlineUserIds }: ConversationListProps) {
  if (conversations.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-xl border border-dashed border-line px-6 py-14 text-center">
        <ChatCircleIcon size={30} className="text-stone/60" aria-hidden="true" />
        <p className="mt-4 font-display text-xl text-ink">No conversations yet</p>
        <p className="mt-2 max-w-xs text-sm text-stone">
          Messaging opens when you and someone else have both liked each other.
        </p>
        <NavLink
          to="/browse"
          className="mt-5 flex min-h-11 items-center rounded-lg border border-matcha px-4 text-sm font-medium text-matcha-deep transition-[transform,background-color] duration-150 hover:bg-matcha-soft active:scale-[0.97]"
        >
          Find people
        </NavLink>
      </div>
    );
  }

  return (
    <ul className="flex flex-col overflow-hidden rounded-xl border border-line">
      {conversations.map((conversation) => {
        const online = onlineUserIds.has(conversation.matchUserId);
        const unread = conversation.unreadCount > 0;

        return (
          <li key={conversation.matchUserId} className="border-b border-line last:border-b-0">
            <NavLink
              to={`/chat/${conversation.matchUserId}`}
              className={({ isActive }) =>
                [
                  'flex items-center gap-3 px-3 py-3 transition-colors duration-150',
                  isActive ? 'bg-matcha-soft' : 'bg-surface hover:bg-matcha-soft/50',
                ].join(' ')
              }
            >
              <div className="relative shrink-0">
                {conversation.avatarUrl ? (
                  <img
                    src={conversation.avatarUrl}
                    alt=""
                    className="size-11 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex size-11 items-center justify-center rounded-full bg-matcha-soft font-display text-lg text-matcha-deep">
                    {conversation.matchFirstName.charAt(0).toUpperCase()}
                  </span>
                )}
                {online && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-surface bg-matcha"
                  />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className={`truncate text-sm ${unread ? 'font-semibold text-ink' : 'font-medium text-ink'}`}>
                    {conversation.matchFirstName} {conversation.matchLastName}
                  </p>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-stone">
                    {formatConversationTime(conversation.lastMessageCreatedAt)}
                  </span>
                </div>

                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <p className={`truncate text-xs ${unread ? 'text-ink' : 'text-stone'}`}>
                    {conversation.lastMessage ?? 'You matched. Say something.'}
                  </p>
                  {unread && (
                    <span className="flex min-w-5 shrink-0 items-center justify-center rounded-full bg-matcha px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-white">
                      {conversation.unreadCount}
                      <span className="sr-only"> unread messages</span>
                    </span>
                  )}
                </div>
              </div>

              {online && <span className="sr-only">Online</span>}
            </NavLink>
          </li>
        );
      })}
    </ul>
  );
}
