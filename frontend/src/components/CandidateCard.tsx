/**
 * One suggested profile.
 *
 * The photo is the card — no white container, no border, no drop shadow. In a
 * dating app the face is the content, so wrapping it in chrome would only push
 * it smaller. Information sits on a scrim over the bottom of the image.
 *
 * Shared tags are marked rather than just counted, because the count alone says
 * "3 in common" without saying which, and which is the part that makes someone
 * click.
 */

import { Link } from 'react-router-dom';
import { MapPinIcon, StarIcon } from '@phosphor-icons/react';
import type { BrowsingCandidate } from '@/types/ui.types';

/** Rounded for reading, not for precision — nobody needs 3.7 km. */
function formatDistance(km: number): string {
  if (km < 1) return 'Under 1 km away';
  if (km < 10) return `${km.toFixed(1)} km away`;
  return `${Math.round(km)} km away`;
}

interface CandidateCardProps {
  candidate: BrowsingCandidate;
  /** The viewer's own tags, used to mark which ones overlap. */
  myTags: string[];
  /** Live presence from the socket, which is fresher than the row's is_online. */
  isOnline: boolean;
  /** The top result gets a bigger tile, because the list is sorted and it really is the best match. */
  featured?: boolean;
}

export function CandidateCard({ candidate, myTags, isOnline, featured = false }: CandidateCardProps) {
  const shared = new Set(myTags);
  // Shared tags first: they are the reason this profile is worth opening.
  const tags = [...candidate.tags].sort((a, b) => Number(shared.has(b)) - Number(shared.has(a)));

  return (
    <article className={featured ? 'col-span-2 row-span-2' : undefined}>
      <Link
        to={`/users/${candidate.id}`}
        className="group relative block h-full overflow-hidden rounded-xl bg-matcha-soft transition-transform duration-150 active:scale-[0.99]"
      >
        <div className={featured ? 'aspect-square' : 'aspect-[3/4]'}>
          {candidate.avatarUrl ? (
            <img
              src={candidate.avatarUrl}
              alt={`${candidate.firstName}'s profile picture`}
              loading="lazy"
              // The explicit ratio above reserves the space, so nothing jumps as images arrive.
              className="size-full object-cover"
            />
          ) : (
            <div className="flex size-full items-center justify-center font-display text-4xl text-matcha-deep/40">
              {candidate.firstName.charAt(0).toUpperCase()}
            </div>
          )}
        </div>

        {/* Scrim only behind the text, so the face stays untouched. */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/85 via-ink/55 to-transparent px-3 pt-10 pb-3 text-white">
          <p className={featured ? 'font-display text-2xl leading-tight' : 'text-sm font-semibold'}>
            {candidate.firstName}
            {candidate.age !== null && <span className="font-normal">, {candidate.age}</span>}
          </p>

          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-white/80">
            <span className="flex items-center gap-1">
              <MapPinIcon size={12} weight="fill" aria-hidden="true" />
              {formatDistance(candidate.distance)}
            </span>
            <span className="flex items-center gap-1">
              <StarIcon size={12} weight="fill" aria-hidden="true" />
              {Math.round(candidate.fameRating)}
            </span>
          </p>

          {tags.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1">
              {tags.slice(0, featured ? 5 : 3).map((tag) => {
                const isShared = shared.has(tag);
                return (
                  <li
                    key={tag}
                    className={[
                      'rounded-full px-2 py-0.5 text-[11px]',
                      isShared ? 'bg-matcha text-white' : 'bg-white/15 text-white/80',
                    ].join(' ')}
                  >
                    {tag}
                    {/* Colour is not the only signal — screen readers get the word too. */}
                    {isShared && <span className="sr-only"> (you share this)</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {isOnline && (
          <span className="absolute top-2 right-2 flex items-center gap-1.5 rounded-full bg-ink/70 py-1 pr-2 pl-1.5 text-[11px] font-medium text-white backdrop-blur-sm">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-matcha" />
            Online
          </span>
        )}
      </Link>
    </article>
  );
}

/** Placeholder matching the real tile's shape, so nothing shifts when results land. */
export function CandidateCardSkeleton({ featured = false }: { featured?: boolean }) {
  return (
    <div className={featured ? 'col-span-2 row-span-2' : undefined}>
      <div
        className={[
          'animate-pulse rounded-xl bg-matcha-soft',
          featured ? 'aspect-square' : 'aspect-[3/4]',
        ].join(' ')}
      />
    </div>
  );
}
