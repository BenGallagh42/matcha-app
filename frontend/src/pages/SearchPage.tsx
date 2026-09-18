/**
 * Advanced search (subject IV.4).
 *
 * The criteria the subject names - an age range, a fame rating range, a location,
 * one or multiple interest tags - plus the same sorting the suggestion list has.
 *
 * "A location" is served here as a distance radius from where you are, since that
 * is what the backend offers: there is no way to search around a place you are
 * not. Everything else maps directly.
 *
 * Shares its filter controls and its cards with Browse. The difference is not the
 * plumbing, it is the intent: Browse answers "who should I see", search answers
 * "find me these specific people", so the tag filter is on and results start
 * empty until something is asked for.
 */

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import * as browsingApi from '@/api/browsing.api';
import { ApiError } from '@/api/client';
import { rememberBrowseList } from '@/lib/browseList';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { BrowseFilters } from '@/components/BrowseFilters';
import { CandidateCard, CandidateCardSkeleton } from '@/components/CandidateCard';
import { tagChoices } from '@/lib/tags';
import type { BrowsingCandidate, BrowsingFilters, CandidateSortBy, SortOrder } from '@/types/ui.types';

const SORTS: CandidateSortBy[] = ['age', 'distance', 'fame', 'commonTags'];

function filtersFromParams(params: URLSearchParams): BrowsingFilters {
  const number = (key: string): number | undefined => {
    const raw = params.get(key);
    if (raw === null || raw.trim() === '') return undefined;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : undefined;
  };

  const sortBy = params.get('sortBy');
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
    order: sortBy ? (params.get('order') === 'desc' ? 'desc' : ('asc' as SortOrder)) : undefined,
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

/** Only the criteria count, not the sort - sorting nothing is not a search. */
function hasCriteria(filters: BrowsingFilters): boolean {
  return (
    filters.minAge !== undefined ||
    filters.maxAge !== undefined ||
    filters.minFame !== undefined ||
    filters.maxFame !== undefined ||
    filters.maxDistance !== undefined ||
    (filters.tags?.length ?? 0) > 0
  );
}

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { onlineUserIds } = useSocket();

  const [results, setResults] = useState<BrowsingCandidate[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  const filters = filtersFromParams(searchParams);
  const filtersKey = searchParams.toString();
  const searched = hasCriteria(filters);

  useEffect(() => {
    const current = filtersFromParams(new URLSearchParams(filtersKey));
    if (!hasCriteria(current)) {
      setResults(null);
      setError(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    browsingApi
      .searchCandidates(current, controller.signal)
      .then((page) => {
        setResults(page.items);
        setTotal(page.total);
        rememberBrowseList('search', page.items.map((item) => item.id));
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'The search failed for an unknown reason.'
        );
        setLoading(false);
      });

    return () => controller.abort();
  }, [filtersKey]);

  // Offset stays out of the URL: it describes how far you have scrolled, not what
  // you searched for, and the URL is meant to be shareable.
  const loadMore = useCallback(() => {
    if (!results) return;
    setLoadingMore(true);
    setMoreError(null);

    browsingApi
      .searchCandidates({
        ...filtersFromParams(new URLSearchParams(filtersKey)),
        offset: results.length,
      })
      .then((page) => {
        setResults((current) => {
          const seen = new Set((current ?? []).map((item) => item.id));
          const merged = [...(current ?? []), ...page.items.filter((item) => !seen.has(item.id))];
          rememberBrowseList('search', merged.map((item) => item.id));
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
  }, [results, filtersKey]);

  const applyFilters = useCallback(
    (next: BrowsingFilters) => {
      setSearchParams(paramsFromFilters(next), { replace: true });
    },
    [setSearchParams]
  );

  const myTags = user?.tags ?? [];

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-display text-3xl font-medium text-ink">Search</h1>
        <p className="mt-2 max-w-prose text-sm text-stone">
          Narrow by age, fame rating, how far away they are, and the interests you care about.
          Results still respect who you are looking for.
        </p>
      </header>

      <BrowseFilters
        filters={filters}
        onApply={applyFilters}
        availableTags={tagChoices(myTags)}
        showTagFilter
        resultCount={loading || !searched || results === null ? null : total}
      />

      {!searched && (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-line px-6 py-14 text-center">
          <MagnifyingGlassIcon size={30} className="text-stone/60" aria-hidden="true" />
          <p className="mt-4 font-display text-xl text-ink">Set a criterion to start</p>
          <p className="mt-2 max-w-sm text-sm text-stone">
            Open Filters and pick an age range, a fame range, a distance, or the interests you are
            after. Any one of them is enough.
          </p>
        </div>
      )}

      {searched && loading && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {Array.from({ length: 8 }, (_, index) => (
            <li key={index}>
              <CandidateCardSkeleton />
            </li>
          ))}
        </ul>
      )}

      {searched && !loading && error && (
        <div role="alert" className="rounded-xl border border-rose/30 bg-rose-soft p-4">
          <p className="text-sm font-medium text-rose">The search could not be run</p>
          <p className="mt-1 text-sm text-rose/90">{error}</p>
        </div>
      )}

      {searched && !loading && !error && results?.length === 0 && (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-line px-6 py-14 text-center">
          <MagnifyingGlassIcon size={30} className="text-stone/60" aria-hidden="true" />
          <p className="mt-4 font-display text-xl text-ink">Nobody matches that</p>
          <p className="mt-2 max-w-sm text-sm text-stone">
            Try a wider distance, a looser age range, or fewer interests - tags narrow results
            quickly.
          </p>
        </div>
      )}

      {searched && !loading && !error && results && results.length > 0 && (
        <ul className="grid auto-rows-min grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {results.map((candidate) => (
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

      {searched && !loading && !error && results && results.length < total && (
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
            {loadingMore ? 'Loading…' : `Show more (${results.length} of ${total})`}
          </button>
        </div>
      )}
    </div>
  );
}
