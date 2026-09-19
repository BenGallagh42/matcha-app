/**
 * Shared frame for the signed-out pages.
 *
 * Split layout rather than a centred form on an empty page: the left panel
 * carries the product's identity, the right does the work. On mobile the panel
 * compresses to a band so the form stays above the fold.
 *
 * The motif is the tea ceremony the product is named after - the bowl seen from
 * above and the radial tines of a bamboo whisk. It is geometry drawn from the
 * subject, not decoration borrowed from a template, and it is deliberately still:
 * this screen is seen often enough that motion here would read as delay.
 */

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** The whisk: a fan of tines over the rings of the bowl. Purely decorative, hidden from AT. */
export function ChasenMark({ className = '' }: { className?: string }) {
  const tines = Array.from({ length: 48 }, (_, index) => {
    const angle = (index / 48) * Math.PI * 2;
    // Alternating lengths give the fan the irregular density of real bamboo.
    const inner = 34;
    const outer = index % 3 === 0 ? 126 : index % 2 === 0 ? 112 : 119;
    return {
      key: index,
      x1: 200 + Math.cos(angle) * inner,
      y1: 200 + Math.sin(angle) * inner,
      x2: 200 + Math.cos(angle) * outer,
      y2: 200 + Math.sin(angle) * outer,
    };
  });

  return (
    <svg viewBox="0 0 400 400" aria-hidden="true" className={className}>
      {/* Bowl rim, then the surface of the tea inside it. */}
      <circle cx="200" cy="200" r="168" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.28" />
      <circle cx="200" cy="200" r="150" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.18" />
      <circle cx="200" cy="200" r="132" fill="currentColor" opacity="0.07" />

      <g stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" opacity="0.5">
        {tines.map(({ key, x1, y1, x2, y2 }) => (
          <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} />
        ))}
      </g>

      {/* The whisked foam: off-centre, so the composition is never quite symmetrical. */}
      <circle cx="186" cy="192" r="30" fill="currentColor" opacity="0.22" />
      <circle cx="186" cy="192" r="30" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.45" />
    </svg>
  );
}

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-[100dvh] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      {/* Brand panel */}
      <aside className="relative isolate overflow-hidden bg-matcha-deep px-6 py-10 text-matcha-soft lg:px-12 lg:py-16">
        {/* Pushed mostly off-canvas on purpose: only an arc of the bowl shows, so
            the mark frames the corner instead of colliding with the headline. */}
        <ChasenMark className="pointer-events-none absolute -top-40 -right-52 hidden h-[36rem] w-[36rem] text-matcha-soft opacity-60 lg:block" />

        <div className="relative flex h-full flex-col justify-between gap-10">
          <Link to="/login" className="font-display text-3xl leading-none font-semibold text-white">
            Matcha
          </Link>

          {/* On small screens the mark sits inline and small rather than disappearing. */}
          <ChasenMark className="mx-auto h-32 w-32 text-matcha-soft lg:hidden" />

          {/* This is the only line telling a first-time visitor what Matcha is, so
              it leads with the one thing that separates it from every other dating
              app: nobody reaches your inbox unless the interest goes both ways. */}
          <div className="max-w-md">
            <p className="font-display text-2xl leading-tight font-medium text-white lg:text-4xl">
              Nobody messages you until you both say yes.
            </p>
            <p className="mt-4 text-sm text-matcha-soft/80 lg:text-base">
              You&rsquo;re matched on shared interests and how close you are.
            </p>
          </div>
        </div>
      </aside>

      {/* Working area. Left-aligned rather than centred in the column, so the form
          reads as a continuation of the panel instead of a floating island. */}
      <main className="flex items-center px-6 py-12 lg:px-20">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
