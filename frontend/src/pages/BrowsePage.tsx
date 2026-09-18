/**
 * Suggested profiles.
 *
 * Filters and sort live in the URL rather than in component state, so a refresh
 * keeps them, the back button steps through them, and a filtered view can be
 * shared or bookmarked.
 */

import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CompassIcon } from '@phosphor-icons/react';
import * as browsingApi from '@/api/browsing.api';
import { ApiError } from '@/api/client';
import { rememberBrowseList } from '@/lib/browseList';
import { tagChoices } from '@/lib/tags';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { BrowseFilters } from '@/components/BrowseFilters';
import { CandidateCard, CandidateCardSkeleton } from '@/components/CandidateCard';
import { UserMap } from '@/components/UserMap';
import type { BrowsingCandidate, BrowsingFilters, CandidateSortBy, SortOrder } from '@/types/ui.types';

const SORTS: CandidateSortBy[] = ['age', 'distance', 'fame', 'commonTags'];

/** Reads filters out of the query string, ignoring anything malformed. */
function filtersFromParams(params: URLSearchParams): BrowsingFilters {
  const number = (key: string): number | undefined => {
    const raw = params.get(key);
    if (raw === null || raw.trim() === '') return undefined;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : undefined;
  };

  const sortBy = params.get('sortBy');
  const order = params.get('order');
  const tags = params.get('tags');

  return {
    minAge: number('minAge'),
    maxAge: number('maxAge'),
    minFame: number('minFame'),
    maxFame: number('maxFame'),
    maxDistance: number('maxDistance'),
    tags: tags ? tags.split(',').filter(Boolean) : undefined,
    // Absent means "let the server rank by its own match score" - not distance.
    sortBy: SORTS.includes(sortBy as CandidateSortBy) ? (sortBy as CandidateSortBy) : undefined,
    order: sortBy ? (order === 'desc' ? 'desc' : ('asc' as SortOrder)) : undefined,
  };
}

function paramsFromFilters(filters: BrowsingFilters): URLSearchParams {
  const params = new URLSearchParams();
  const set = (key: string, value: number | undefined) => {
    if (value !== undefined) params.set(key, String(value));
  };

  set('minAge', filters.minAge);
  set('maxAge', filters.maxAge);
  set('minFame', filters.minFame);
  set('maxFame', filters.maxFame);
  set('maxDistance', filters.maxDistance);
  if (filters.tags?.length) params.set('tags', filters.tags.join(','));
  if (filters.sortBy) params.set('sortBy', filters.sortBy);
  if (filters.order === 'desc') params.set('order', 'desc');

  return params;
}

export default function BrowsePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { onlineUserIds } = useSocket();
  const navigate = useNavigate();

  const [candidates, setCandidates] = useState<BrowsingCandidate[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  // Derived from the URL, so this is the single source of truth for both the
  // request and the controls.
  const filters = filtersFromParams(searchParams);
  const view = searchParams.get('view') === 'map' ? 'map' : 'list';

  // Deliberately excludes `view`: switching between the list and the map shows
  // the same results a different way, and must not refetch them.
  const filtersKey = (() => {
    const withoutView = new URLSearchParams(searchParams);
    withoutView.delete('view');
    return withoutView.toString();
  })();

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setMoreError(null);

    browsingApi
      .getCandidates(filtersFromParams(new URLSearchParams(filtersKey)), controller.signal)
      .then((page) => {
        setCandidates(page.items);
        setTotal(page.total);
        rememberBrowseList('browse', page.items.map((item) => item.id));
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;

        // An incomplete profile is not an error the user can act on here - the
        // backend refuses candidates until setup is done, so send them there.
        if (err instanceof ApiError && err.message.startsWith('Profile incomplete')) {
          navigate('/profile/setup', { replace: true });
          return;
        }

        setError(
          err instanceof Error ? err.message : 'Loading suggestions failed for an unknown reason.'
        );
        setLoading(false);
      });

    return () => controller.abort();
  }, [filtersKey, navigate]);

  // The server pages at 20. Offset is deliberately not in the URL: it describes
  // how far you have scrolled, not what you are searching for.
  const loadMore = useCallback(() => {
    if (!candidates) return;
    setLoadingMore(true);
    setMoreError(null);

    browsingApi
      .getCandidates({
        ...filtersFromParams(new URLSearchParams(filtersKey)),
        offset: candidates.length,
      })
      .then((page) => {
        // Filter by id: a like or a block between the two requests can shift the
        // window and hand back someone already on screen.
        setCandidates((current) => {
          const seen = new Set((current ?? []).map((item) => item.id));
          const merged = [...(current ?? []), ...page.items.filter((item) => !seen.has(item.id))];
          rememberBrowseList('browse', merged.map((item) => item.id));
          return merged;
        });
        setTotal(page.total);
        setLoadingMore(false);
      })
      .catch((err: unknown) => {
        setMoreError(
          err instanceof Error ? err.message : 'Loading the next page failed for an unknown reason.'
        );
        setLoadingMore(false);
      });
  }, [candidates, filtersKey]);

  const applyFilters = useCallback(
    (next: BrowsingFilters) => {
      const params = paramsFromFilters(next);
      if (view === 'map') params.set('view', 'map');
      setSearchParams(params, { replace: true });
    },
    [setSearchParams, view]
  );

  const showView = useCallback(
    (next: 'list' | 'map') => {
      const params = new URLSearchParams(searchParams);
      if (next === 'map') params.set('view', 'map');
      else params.delete('view');
      setSearchParams(params, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const myTags = user?.tags ?? [];
  const hasFilters = filtersKey.length > 0;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-display text-3xl font-medium text-ink">Browse</h1>
        <p className="mt-2 max-w-prose text-sm text-stone">
          People who match what you are looking for, ranked by how close they are, what you have in
          common, and their fame rating.
        </p>
      </header>

      <BrowseFilters
        filters={filters}
        onApply={applyFilters}
        availableTags={tagChoices(myTags)}
        showTagFilter
        resultCount={loading ? null : candidates === null ? null : total}
      />

      <div role="group" aria-label="How to show the results" className="flex gap-1 self-start rounded-lg border border-line p-1">
        {(['list', 'map'] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => showView(option)}
            aria-pressed={view === option}
            className={[
              'min-h-11 rounded-md px-4 text-sm font-medium transition-colors duration-150',
              view === option ? 'bg-matcha-soft text-matcha-deep' : 'text-stone hover:text-ink',
            ].join(' ')}
          >
            {option === 'list' ? 'List' : 'Map'}
          </button>
        ))}
      </div>

      {loading && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {Array.from({ length: 8 }, (_, index) => (
            <li key={index}>
              <CandidateCardSkeleton />
            </li>
          ))}
        </ul>
      )}

      {!loading && error && (
        <div role="alert" className="rounded-xl border border-rose/30 bg-rose-soft p-4">
          <p className="text-sm font-medium text-rose">Suggestions could not be loaded</p>
          <p className="mt-1 text-sm text-rose/90">{error}</p>
          <button
            type="button"
            onClick={() => setSearchParams(new URLSearchParams(filtersKey), { replace: true })}
            className="mt-3 min-h-11 rounded-lg bg-rose px-4 text-sm font-medium text-white transition-transform duration-150 active:scale-[0.97]"
          >
            Try again
          </button>
        </div>
      )}

      {!loading && !error && candidates?.length === 0 && (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-line px-6 py-14 text-center">
          <CompassIcon size={32} className="text-stone/60" aria-hidden="true" />
          <p className="mt-4 font-display text-xl text-ink">
            {hasFilters ? 'Nothing matches those filters' : 'No suggestions yet'}
          </p>
          <p className="mt-2 max-w-sm text-sm text-stone">
            {hasFilters
              ? 'Try widening the distance or relaxing the age range.'
              : 'Nobody nearby matches your preferences right now. Adding interests to your profile widens who you see.'}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={() => applyFilters({ sortBy: filters.sortBy, order: filters.order })}
              className="mt-5 min-h-11 rounded-lg border border-matcha px-4 text-sm font-medium text-matcha-deep transition-[transform,background-color] duration-150 hover:bg-matcha-soft active:scale-[0.97]"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {!loading && !error && candidates && candidates.length > 0 && view === 'map' && (
        <UserMap
          candidates={candidates}
          viewer={
            user?.latitude != null && user?.longitude != null
              ? { latitude: user.latitude, longitude: user.longitude }
              : null
          }
        />
      )}

      {!loading && !error && candidates && candidates.length > 0 && view === 'list' && (
        <ul className="grid auto-rows-min grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {candidates.map((candidate) => (
            <li key={candidate.id}>
              <CandidateCard
                candidate={candidate}
                myTags={myTags}
                isOnline={onlineUserIds.has(candidate.id) || candidate.isOnline}
              />
            </li>
          ))}
        </ul>
      )}

      {!loading && !error && candidates && candidates.length < total && (
        <div className="flex flex-col items-center gap-3">
          {moreError && (
            <p role="alert" className="text-sm text-rose">
              {moreError}
            </p>
          )}
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="min-h-11 rounded-lg border border-matcha px-5 text-sm font-medium text-matcha-deep transition-[transform,background-color] duration-150 hover:bg-matcha-soft active:scale-[0.97] disabled:opacity-60"
          >
            {loadingMore ? 'Loading…' : `Show more (${candidates.length} of ${total})`}
          </button>
        </div>
      )}
    </div>
  );
}
