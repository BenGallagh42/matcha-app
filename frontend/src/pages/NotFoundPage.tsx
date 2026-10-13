/**
 * The 404.
 *
 * Two things a lost page owes the person who reached it: say plainly what
 * happened, and offer a way out that actually works. The way out differs by
 * session - sending a signed-out visitor to Browse only bounces them to the
 * login page, which is a dead end wearing the costume of a link.
 */

import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { ChasenMark } from '@/components/AuthLayout';

export default function NotFoundPage() {
  const location = useLocation();
  const { isAuthenticated } = useAuth();

  const actions = isAuthenticated
    ? [
        { to: '/browse', label: 'Back to browsing', primary: true },
        { to: '/profile', label: 'Your profile', primary: false },
      ]
    : [
        { to: '/login', label: 'Sign in', primary: true },
        { to: '/register', label: 'Create an account', primary: false },
      ];

  return (
    <div className="flex min-h-[60vh] items-center justify-center py-12">
      <div className="flex max-w-md flex-col items-center text-center motion-safe:animate-[fade-in_400ms_cubic-bezier(0.23,1,0.32,1)]">
        <ChasenMark className="h-28 w-28 text-matcha-deep sm:h-32 sm:w-32" />

        <h1 className="mt-8 font-display text-3xl leading-tight font-medium text-ink sm:text-4xl">
          Nobody lives at this address
        </h1>

        {/* The path is the one piece of information only this page can give. */}
        <p className="mt-5 max-w-full truncate rounded-lg bg-matcha-soft px-3 py-2 font-mono text-sm text-matcha-deep">
          {location.pathname}
        </p>

        <p className="mt-5 text-sm leading-relaxed text-stone">
          That link may be out of date, or the address may have a typo in it. Nothing here was
          deleted - there has simply never been a page at this path.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {actions.map(({ to, label, primary }) => (
            <Link
              key={to}
              to={to}
              className={
                primary
                  ? 'flex min-h-11 items-center rounded-lg bg-matcha px-5 text-sm font-medium text-white transition-[transform,background-color] duration-150 hover:bg-matcha-deep active:scale-[0.97]'
                  : 'flex min-h-11 items-center rounded-lg border border-line px-5 text-sm font-medium text-ink transition-[transform,border-color] duration-150 hover:border-stone/50 active:scale-[0.97]'
              }
            >
              {label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
