/**
 * The bell and the panel that drops out of it.
 *
 * A panel rather than a page: notifications are glanceable, and sending someone
 * to a separate screen to read "someone viewed your profile" then back again is
 * more navigation than the content deserves.
 *
 * Opening it marks everything read. The API only offers mark-all
 * (`PATCH /api/notifications/read`), with no per-notification endpoint, so
 * "opened it" is the only read signal available — and it is the usual behaviour
 * anyway.
 */

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BellIcon,
  EyeIcon,
  HeartIcon,
  HeartBreakIcon,
  ChatCircleIcon,
  SparkleIcon,
} from '@phosphor-icons/react';
import type { Icon } from '@phosphor-icons/react';
import { useNotifications } from '@/context/NotificationsContext';
import { formatConversationTime } from '@/lib/time';
import type { NotificationType } from '@/types/ui.types';

/** One icon per event the subject lists. */
const ICONS: Record<NotificationType, Icon> = {
  like: HeartIcon,
  match: SparkleIcon,
  unlike: HeartBreakIcon,
  view: EyeIcon,
  message: ChatCircleIcon,
};

/** Where a notification should take you when you click it. */
function destination(type: NotificationType, senderId: number): string {
  return type === 'message' ? `/chat/${senderId}` : `/users/${senderId}`;
}

export function NotificationBell() {
  const { notifications, unreadNotifications, error, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  // Close on an outside click or Escape, the two things people expect from a
  // panel like this.
  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && unreadNotifications > 0) void markAllRead();
  }

  return (
    <div ref={container} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={
          unreadNotifications > 0
            ? `Notifications, ${unreadNotifications} unread`
            : 'Notifications'
        }
        className="relative flex size-11 items-center justify-center rounded-lg text-stone transition-[transform,color] duration-150 hover:text-ink active:scale-[0.97]"
      >
        <BellIcon size={21} weight={unreadNotifications > 0 ? 'fill' : 'regular'} aria-hidden="true" />
        {unreadNotifications > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 flex min-w-4 items-center justify-center rounded-full bg-rose px-1 font-mono text-[10px] leading-4 tabular-nums text-white"
          >
            {unreadNotifications > 9 ? '9+' : unreadNotifications}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          // The page ground is near-white, so a white panel needs real elevation
          // to read as floating above it. The shadow is tinted with the ink hue
          // rather than plain black, which keeps it in the palette.
          className="fixed inset-x-4 z-50 mt-2 overflow-hidden rounded-xl border border-line bg-surface shadow-[0_16px_40px_-12px_rgba(28,35,33,0.28)] sm:absolute sm:inset-x-auto sm:right-0 sm:w-[23rem]"
        >
          <p className="border-b border-line px-4 py-3 text-sm font-semibold text-ink">
            Notifications
          </p>

          {error && (
            <p role="alert" className="bg-rose-soft px-4 py-3 text-sm text-rose">
              {error}
            </p>
          )}

          {notifications.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-stone">
              Nothing yet. Likes, profile visits and messages show up here.
            </p>
          ) : (
            <ul className="max-h-96 overflow-y-auto">
              {notifications.map((notification) => {
                const IconComponent = ICONS[notification.type] ?? BellIcon;
                return (
                  <li key={notification.id} className="border-b border-line last:border-b-0">
                    <Link
                      to={destination(notification.type, notification.senderId)}
                      onClick={() => setOpen(false)}
                      className="flex items-start gap-3 px-4 py-3 transition-colors duration-150 hover:bg-matcha-soft/50"
                    >
                      <span
                        className={[
                          'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full',
                          notification.type === 'match' || notification.type === 'like'
                            ? 'bg-rose-soft text-rose'
                            : 'bg-matcha-soft text-matcha-deep',
                        ].join(' ')}
                      >
                        <IconComponent size={14} weight="fill" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-ink">{notification.message}</span>
                        <span className="mt-0.5 block font-mono text-xs tabular-nums text-stone">
                          {formatConversationTime(notification.createdAt)}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
