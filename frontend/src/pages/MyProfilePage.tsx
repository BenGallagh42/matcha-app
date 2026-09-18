/**
 * Your own profile.
 *
 * Covers the three things the subject asks for beyond editing (IV.2): a public
 * fame rating, who has viewed your profile, and who has liked you.
 *
 * Editing lives on /profile/setup, which retitles itself once the profile is
 * complete — one form rather than two that drift apart.
 */

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { EyeIcon, HeartIcon, InfoIcon, PencilSimpleIcon, StarIcon, MapPinIcon } from '@phosphor-icons/react';
import * as profilesApi from '@/api/profiles.api';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { PhotoGallery } from '@/components/PhotoGallery';
import { formatConversationTime } from '@/lib/time';
import type { InteractionUserSummary } from '@/types/ui.types';

type TabId = 'views' | 'likes';

export default function MyProfilePage() {
  const { user } = useAuth();
  const { onlineUserIds } = useSocket();

  const [tab, setTab] = useState<TabId>('views');
  const [views, setViews] = useState<InteractionUserSummary[] | null>(null);
  const [likes, setLikes] = useState<InteractionUserSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    // Both at once: the counts sit on the tabs, so neither can wait for a click.
    Promise.all([
      profilesApi.getMyViews(controller.signal),
      profilesApi.getMyLikes(controller.signal),
    ])
      .then(([viewRows, likeRows]) => {
        setViews(viewRows);
        setLikes(likeRows);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof Error ? err.message : 'Your visitors and likes could not be loaded.'
        );
      });

    return () => controller.abort();
  }, []);

  if (!user) return null;

  const rows = tab === 'views' ? views : likes;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8">
      <div className="grid gap-8 md:grid-cols-[minmax(0,19rem)_1fr]">
        <PhotoGallery pictures={user.pictures} name={user.firstName} />

        <div className="flex flex-col gap-5">
          <header>
            <h1 className="font-display text-3xl font-medium break-words text-ink">
              {user.firstName} {user.lastName}
              {user.age !== null && <span className="text-stone">, {user.age}</span>}
            </h1>
            <p className="mt-1 text-sm text-stone">@{user.username}</p>

            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-stone">
              {user.locationName && (
                <span className="flex items-center gap-1.5">
                  <MapPinIcon size={15} weight="fill" aria-hidden="true" />
                  {user.locationName}
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <StarIcon size={15} weight="fill" aria-hidden="true" />
                Fame <span className="font-mono tabular-nums">{Math.round(user.fameRating)}</span>
                <FameExplainer />
              </span>
            </p>
          </header>

          {user.biography && (
            <p className="max-w-prose text-base leading-relaxed break-words whitespace-pre-line text-ink">
              {user.biography}
            </p>
          )}

          {user.tags.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {user.tags.map((tag) => (
                <li key={tag} className="rounded-full bg-matcha-soft px-3 py-1 text-sm text-matcha-deep">
                  {tag}
                </li>
              ))}
            </ul>
          )}

          <Link
            to="/profile/setup"
            className="flex min-h-11 w-fit items-center gap-2 rounded-lg border border-matcha px-4 text-sm font-medium text-matcha-deep transition-[transform,background-color] duration-150 hover:bg-matcha-soft active:scale-[0.97]"
          >
            <PencilSimpleIcon size={17} aria-hidden="true" />
            Edit profile
          </Link>
        </div>
      </div>

      <section className="flex flex-col gap-4">
        {/* aria-selected only means anything on a role="tab" inside a tablist. */}
        <div role="tablist" aria-label="Your profile activity" className="flex gap-2 border-b border-line">
          <TabButton
            id="views"
            active={tab === 'views'}
            onClick={() => setTab('views')}
            count={views?.length ?? null}
          >
            <EyeIcon size={16} aria-hidden="true" />
            Visitors
          </TabButton>
          <TabButton
            id="likes"
            active={tab === 'likes'}
            onClick={() => setTab('likes')}
            count={likes?.length ?? null}
          >
            <HeartIcon size={16} aria-hidden="true" />
            Likes
          </TabButton>
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-rose-soft px-3 py-2 text-sm text-rose">
            {error}
          </p>
        )}

        {!error && rows === null && (
          <ul className="grid gap-2 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, index) => (
              <li key={index} className="h-16 animate-pulse rounded-xl bg-matcha-soft" />
            ))}
          </ul>
        )}

        {!error && rows?.length === 0 && (
          <p className="rounded-xl border border-dashed border-line px-6 py-10 text-center text-sm text-stone">
            {tab === 'views'
              ? 'Nobody has opened your profile yet. More photos and interests make you easier to find.'
              : 'No likes yet. Liking people first is usually how it starts.'}
          </p>
        )}

        {!error && rows && rows.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-2">
            {rows.map((person) => (
              // A person can appear twice here: the views table records every
              // visit, not one row per visitor. The timestamp keys them apart.
              <li key={`${person.userId}-${person.timestamp}`}>
                <Link
                  to={`/users/${person.userId}`}
                  className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 transition-colors duration-150 hover:bg-matcha-soft/50"
                >
                  <div className="relative shrink-0">
                    {person.avatarUrl ? (
                      <img src={person.avatarUrl} alt="" className="size-10 rounded-full object-cover" />
                    ) : (
                      <span className="flex size-10 items-center justify-center rounded-full bg-matcha-soft font-display text-matcha-deep">
                        {person.firstName.charAt(0).toUpperCase()}
                      </span>
                    )}
                    {onlineUserIds.has(person.userId) && (
                      <>
                        <span
                          aria-hidden="true"
                          className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-surface bg-matcha"
                        />
                        <span className="sr-only">Online</span>
                      </>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {person.firstName} {person.lastName}
                    </p>
                    <p className="truncate text-xs text-stone">@{person.username}</p>
                  </div>

                  <span className="shrink-0 font-mono text-xs tabular-nums text-stone">
                    {formatConversationTime(person.timestamp)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/**
 * What the fame rating is, on demand.
 *
 * A button rather than a hover tooltip: there is no hover on a phone, and the
 * subject's own fame rating is the one number on this page nobody can guess the
 * meaning of.
 */
function FameExplainer() {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLSpanElement>(null);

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

  return (
    <span ref={container} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-label="How the fame rating works"
        className="flex size-11 items-center justify-center rounded-full text-stone transition-colors duration-150 hover:text-ink"
      >
        <InfoIcon size={15} aria-hidden="true" />
      </button>

      {open && (
        <span
          role="note"
          className="absolute top-full left-1/2 z-40 mt-1 w-[min(20rem,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border border-line bg-surface p-3 text-left shadow-[0_16px_40px_-12px_rgba(28,35,33,0.28)]"
        >
          <span className="block text-sm font-medium text-ink">Your fame rating</span>
          <span className="mt-1 block text-sm text-stone">
            How visible you are on Matcha, from 0 to 100. It is public, and it is one of the three
            things suggestions are ranked on, alongside distance and shared interests.
          </span>
          <span className="mt-2 block text-sm text-stone">
            Everyone starts at 10. A profile visit adds 1, a like adds 5, and a match adds 10.
          </span>
        </span>
      )}
    </span>
  );
}

function TabButton({
  id,
  active,
  onClick,
  count,
  children,
}: {
  id: string;
  active: boolean;
  onClick: () => void;
  count: number | null;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={`tab-${id}`}
      aria-selected={active}
      onClick={onClick}
      className={[
        'flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors duration-150',
        active ? 'border-matcha text-matcha-deep' : 'border-transparent text-stone hover:text-ink',
      ].join(' ')}
    >
      {children}
      {count !== null && <span className="font-mono tabular-nums">{count}</span>}
    </button>
  );
}
