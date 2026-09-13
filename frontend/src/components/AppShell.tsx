/**
 * The header / main / footer skeleton the subject requires, plus navigation.
 *
 * Two navigation surfaces, one source of truth:
 *   - desktop (>= md): links sit in the sticky top bar
 *   - mobile  (<  md): the same links become a bottom tab bar, because that is
 *     where thumbs actually reach on a phone
 *
 * Deliberately un-animated. Navigation is used dozens of times a session, and
 * animation on something that frequent reads as lag. The only motion is the
 * press feedback on tap targets.
 */

import { NavLink, Link } from 'react-router-dom';
import type { ReactNode } from 'react';
// The unsuffixed names (Compass, ChatCircle, …) are deprecated in phosphor v2.
import {
  ChatCircleIcon,
  CompassIcon,
  MagnifyingGlassIcon,
  SignOutIcon,
  UserCircleIcon,
} from '@phosphor-icons/react';
import type { Icon } from '@phosphor-icons/react';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationsContext';
import { NotificationBell } from '@/components/NotificationBell';

interface NavItem {
  to: string;
  label: string;
  icon: Icon;
}

/** Five is the ceiling for a bottom tab bar before targets get too narrow to hit. */
const NAV_ITEMS: NavItem[] = [
  { to: '/browse', label: 'Browse', icon: CompassIcon },
  { to: '/search', label: 'Search', icon: MagnifyingGlassIcon },
  { to: '/chat', label: 'Messages', icon: ChatCircleIcon },
  { to: '/profile', label: 'Profile', icon: UserCircleIcon },
];

function Wordmark() {
  return (
    <Link
      to="/browse"
      className="font-display text-2xl leading-none font-semibold text-matcha-deep"
    >
      Matcha
    </Link>
  );
}

function DesktopNav() {
  const { unreadMessages } = useNotifications();

  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {NAV_ITEMS.map(({ to, label, icon: IconComponent }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            [
              'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150',
              isActive
                ? 'bg-matcha-soft text-matcha-deep'
                : 'text-stone hover:text-ink hover:bg-matcha-soft/60',
            ].join(' ')
          }
        >
          <IconComponent size={20} weight="regular" aria-hidden="true" />
          {label}
          {/* The subject requires unread messages to be visible from any page,
              and the header is on every page. */}
          {to === '/chat' && unreadMessages > 0 && (
            <span className="flex min-w-5 items-center justify-center rounded-full bg-rose px-1.5 font-mono text-[11px] tabular-nums text-white">
              {unreadMessages > 9 ? '9+' : unreadMessages}
              <span className="sr-only"> unread messages</span>
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

function MobileTabBar() {
  const { unreadMessages } = useNotifications();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-4">
        {NAV_ITEMS.map(({ to, label, icon: IconComponent }) => (
          <li key={to}>
            <NavLink
              to={to}
              className={({ isActive }) =>
                [
                  // min-h-14 keeps every target comfortably past the 44px minimum.
                  'flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium',
                  'transition-transform duration-150 active:scale-[0.97]',
                  isActive ? 'text-matcha-deep' : 'text-stone',
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  <span className="relative">
                    <IconComponent
                      size={22}
                      weight={isActive ? 'fill' : 'regular'}
                      aria-hidden="true"
                    />
                    {to === '/chat' && unreadMessages > 0 && (
                      <>
                        <span
                          aria-hidden="true"
                          className="absolute -top-0.5 -right-1 size-2.5 rounded-full border-2 border-surface bg-rose"
                        />
                        <span className="sr-only">{unreadMessages} unread messages</span>
                      </>
                    )}
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Header() {
  const { user, logout } = useAuth();

  const avatar = user?.pictures.find((picture) => picture.isProfilePicture);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4">
        <div className="flex items-center gap-8">
          <Wordmark />
          <DesktopNav />
        </div>

        <div className="flex items-center gap-2">
          <NotificationBell />

          {avatar ? (
            <img
              src={avatar.url}
              alt=""
              className="size-9 rounded-full border border-line object-cover"
            />
          ) : (
            <span className="flex size-9 items-center justify-center rounded-full bg-matcha-soft text-sm font-semibold text-matcha-deep">
              {user?.firstName?.[0]?.toUpperCase() ?? '?'}
            </span>
          )}

          <button
            type="button"
            onClick={logout}
            className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-stone transition-transform duration-150 hover:text-ink active:scale-[0.97]"
          >
            <SignOutIcon size={20} aria-hidden="true" />
            <span className="hidden sm:inline">Log out</span>
          </button>
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    // The extra bottom padding on mobile clears the fixed tab bar, which would
    // otherwise sit on top of this text.
    <footer className="border-t border-line px-4 pt-6 pb-24 text-sm text-stone md:pb-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <p>Matcha</p>
        <p>A 42 School project by Ben Gallagher and Tony.</p>
      </div>
    </footer>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col">
      <Header />

      {/* pb-20 on mobile keeps content clear of the fixed tab bar. */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-20 md:pb-12">{children}</main>

      <Footer />
      <MobileTabBar />
    </div>
  );
}
