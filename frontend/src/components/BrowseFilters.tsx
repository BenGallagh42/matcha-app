/**
 * Sorting and filtering controls.
 *
 * Sort applies immediately — it is one choice and the result is obvious. The
 * ranges sit behind a disclosure with an explicit Apply, because half-typed
 * numbers should not each trigger a request.
 *
 * All of it lives in the URL, handled by the page. That is what makes refresh,
 * the back button, and sharing a filtered view work.
 */

import { useEffect, useState } from 'react';
import { getTags } from '@/api/tags.api';
import { FunnelIcon, XIcon } from '@phosphor-icons/react';
import type { BrowsingFilters, CandidateSortBy, SortOrder } from '@/types/ui.types';

const flip = (order: SortOrder): SortOrder => (order === 'asc' ? 'desc' : 'asc');

/**
 * Each label states a direction, so the direction has to travel with it.
 * "Most in common" sorted ascending would put people who share nothing at the
 * top — the label would be lying. Choosing a sort therefore also sets its
 * natural order, and the reverse toggle flips that.
 */
const SORT_OPTIONS: ReadonlyArray<{
  value: CandidateSortBy | 'best';
  label: string;
  /** Reading of the flipped direction, used to label the reverse toggle honestly. */
  reversedLabel: string;
  naturalOrder: SortOrder;
}> = [
  // 'best' is not a server sort. It means "send no sortBy at all", which is what
  // makes the backend fall back to its own relevance score — 45% distance,
  // 35% shared tags, 20% fame. Passing sortBy=distance instead, as this did
  // before, silently overrode that ranking on every request.
  { value: 'best', label: 'Best match', reversedLabel: 'Worst match', naturalOrder: 'desc' },
  { value: 'distance', label: 'Closest', reversedLabel: 'Furthest', naturalOrder: 'asc' },
  { value: 'commonTags', label: 'Most in common', reversedLabel: 'Least in common', naturalOrder: 'desc' },
  { value: 'fame', label: 'Highest fame', reversedLabel: 'Lowest fame', naturalOrder: 'desc' },
  { value: 'age', label: 'Youngest', reversedLabel: 'Oldest', naturalOrder: 'asc' },
];

function sortOption(value: CandidateSortBy | undefined) {
  // No sortBy means the server's own relevance ranking.
  return SORT_OPTIONS.find((option) => option.value === (value ?? 'best')) ?? SORT_OPTIONS[0];
}

interface BrowseFiltersProps {
  filters: BrowsingFilters;
  onApply: (filters: BrowsingFilters) => void;
  /** Tags offered as filter chips. */
  availableTags: string[];
  /** Whether the tag filter does anything on this endpoint. */
  showTagFilter?: boolean;
  resultCount: number | null;
}

/** Empty string means "no limit", which is different from zero. */
function toNumber(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function BrowseFilters({
  filters,
  onApply,
  availableTags,
  showTagFilter = false,
  resultCount,
}: BrowseFiltersProps) {
  const [open, setOpen] = useState(false);

  // Draft state so typing does not fire a request on every keystroke.
  const [minAge, setMinAge] = useState('');
  const [maxAge, setMaxAge] = useState('');
  const [minFame, setMinFame] = useState('');
  const [maxFame, setMaxFame] = useState('');
  const [maxDistance, setMaxDistance] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagQuery, setTagQuery] = useState('');
  /** Every tag in use, so a tag someone invented is filterable too. */
  const [realTags, setRealTags] = useState<string[] | null>(null);

  useEffect(() => {
    if (!showTagFilter) return;
    const controller = new AbortController();
    getTags(controller.signal)
      .then((tags) => {
        if (tags.length > 0) setRealTags(tags);
      })
      .catch(() => {
        /* the prop stays the fallback */
      });
    return () => controller.abort();
  }, [showTagFilter]);

  // Reseed the draft whenever the applied filters change, including on first load
  // from the URL, so the panel always reflects what is actually in effect.
  useEffect(() => {
    setMinAge(filters.minAge?.toString() ?? '');
    setMaxAge(filters.maxAge?.toString() ?? '');
    setMinFame(filters.minFame?.toString() ?? '');
    setMaxFame(filters.maxFame?.toString() ?? '');
    setMaxDistance(filters.maxDistance?.toString() ?? '');
    setTags(filters.tags ?? []);
  }, [filters]);

  const current = sortOption(filters.sortBy);
  // "Reversed" means away from this sort's natural direction, not simply descending.
  const reversed = (filters.order ?? current.naturalOrder) !== current.naturalOrder;

  const activeCount = [
    filters.minAge,
    filters.maxAge,
    filters.minFame,
    filters.maxFame,
    filters.maxDistance,
    filters.tags?.length ? filters.tags : undefined,
  ].filter((value) => value !== undefined).length;

  function apply() {
    onApply({
      ...filters,
      minAge: toNumber(minAge),
      maxAge: toNumber(maxAge),
      minFame: toNumber(minFame),
      maxFame: toNumber(maxFame),
      maxDistance: toNumber(maxDistance),
      tags: tags.length > 0 ? tags : undefined,
    });
    setOpen(false);
  }

  function clear() {
    onApply({ sortBy: filters.sortBy, order: filters.order });
    setOpen(false);
  }

  // Capped: a long list is a wall, and the search box is how you reach the rest.
  const needle = tagQuery.trim().toLowerCase();
  const tagPool = realTags ?? availableTags;
  const matchingTags = tagPool
    .filter((tag) => !tags.includes(tag) && (!needle || tag.toLowerCase().includes(needle)))
    .slice(0, 12);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="sort-by" className="sr-only">
          Sort by
        </label>
        <select
          id="sort-by"
          value={filters.sortBy ?? 'best'}
          onChange={(event) => {
            const value = event.target.value;
            if (value === 'best') {
              // Drop both, so the request carries no sort and the server ranks.
              onApply({ ...filters, sortBy: undefined, order: undefined });
              return;
            }
            const chosen = sortOption(value as CandidateSortBy);
            // Carry the natural direction with the choice, so the label stays true.
            onApply({ ...filters, sortBy: chosen.value as CandidateSortBy, order: chosen.naturalOrder });
          }}
          className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors duration-150 hover:border-stone/50"
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        {filters.sortBy !== undefined && (
        <button
          type="button"
          aria-pressed={reversed}
          onClick={() =>
            onApply({
              ...filters,
              order: reversed ? current.naturalOrder : flip(current.naturalOrder),
            })
          }
          className={[
            'min-h-11 rounded-lg border px-3 text-sm font-medium',
            'transition-[transform,border-color,background-color,color] duration-150 active:scale-[0.97]',
            reversed
              ? 'border-matcha bg-matcha-soft text-matcha-deep'
              : 'border-line text-stone hover:text-ink',
          ].join(' ')}
        >
          {/* Says what pressing it gives you, not an abstract direction. */}
          {reversed ? current.label : current.reversedLabel} first
        </button>
        )}

        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          className={[
            'flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm font-medium',
            'transition-[transform,border-color,background-color] duration-150 active:scale-[0.97]',
            activeCount > 0
              ? 'border-matcha bg-matcha-soft text-matcha-deep'
              : 'border-line text-ink hover:border-stone/50',
          ].join(' ')}
        >
          <FunnelIcon size={16} weight={activeCount > 0 ? 'fill' : 'regular'} aria-hidden="true" />
          Filters
          {activeCount > 0 && <span className="font-mono tabular-nums">({activeCount})</span>}
        </button>

        {resultCount !== null && (
          <p className="ml-auto text-sm text-stone">
            <span className="font-mono tabular-nums">{resultCount}</span>{' '}
            {resultCount === 1 ? 'person' : 'people'}
          </p>
        )}
      </div>

      {open && (
        <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <RangePair
              legend="Age"
              minId="min-age"
              maxId="max-age"
              minValue={minAge}
              maxValue={maxAge}
              onMin={setMinAge}
              onMax={setMaxAge}
              placeholderMin="18"
              placeholderMax="99"
            />
            <RangePair
              legend="Fame rating"
              minId="min-fame"
              maxId="max-fame"
              minValue={minFame}
              maxValue={maxFame}
              onMin={setMinFame}
              onMax={setMaxFame}
              placeholderMin="0"
              placeholderMax="100"
            />
            {/* fieldset/legend like the two above: a legend is laid out by the
                browser rather than as a flex child, so a plain label here left
                this column 8px lower than its neighbours. */}
            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium text-ink">Within</legend>
              <div className="flex items-center gap-2">
                <label htmlFor="max-distance" className="sr-only">
                  Maximum distance in kilometres
                </label>
                <input
                  id="max-distance"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={maxDistance}
                  onChange={(event) => setMaxDistance(event.target.value)}
                  placeholder="1000"
                  className="min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-base text-ink"
                />
                <span className="text-sm text-stone">km</span>
              </div>
            </fieldset>
          </div>

          {showTagFilter && tagPool.length > 0 && (
            <div className="flex flex-col gap-2">
              <label htmlFor="tag-filter" className="text-sm font-medium text-ink">
                Interests
              </label>

              {/* Selected first, so what is active is never scrolled out of sight. */}
              {tags.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {tags.map((tag) => (
                    <li key={tag}>
                      <button
                        type="button"
                        aria-label={`Remove ${tag} from the filter`}
                        onClick={() => setTags((current) => current.filter((t) => t !== tag))}
                        className="flex min-h-11 items-center gap-1 rounded-full border border-matcha bg-matcha-soft px-3 text-sm text-matcha-deep transition-transform duration-150 active:scale-[0.97]"
                      >
                        {tag}
                        <XIcon size={11} weight="bold" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {/* Typed search rather than every tag at once: the list is whatever
                  people have invented, so it has no fixed size. */}
              <input
                id="tag-filter"
                value={tagQuery}
                onChange={(event) => setTagQuery(event.target.value)}
                placeholder="Search interests"
                className="min-h-11 w-full rounded-lg border border-line bg-surface px-3.5 text-base text-ink transition-colors duration-150 placeholder:text-stone/60 hover:border-stone/50"
              />

              {matchingTags.length > 0 ? (
                <ul className="flex flex-wrap gap-2">
                  {matchingTags.map((tag) => (
                    <li key={tag}>
                      <button
                        type="button"
                        onClick={() => {
                          setTags((current) => [...current, tag]);
                          setTagQuery('');
                        }}
                        className="flex min-h-11 items-center rounded-full border border-line px-3 text-sm text-stone transition-[transform,border-color] duration-150 hover:border-stone/50 active:scale-[0.97]"
                      >
                        {tag}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-stone">
                  {tagQuery.trim()
                    ? `No interest matches "${tagQuery.trim()}".`
                    : 'Every interest is already selected.'}
                </p>
              )}
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={apply}
              className="min-h-11 rounded-lg bg-matcha px-4 text-sm font-medium text-white transition-[transform,background-color] duration-150 hover:bg-matcha-deep active:scale-[0.97]"
            >
              Apply filters
            </button>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={clear}
                className="min-h-11 rounded-lg border border-line px-4 text-sm font-medium text-stone transition-[transform,color] duration-150 hover:text-ink active:scale-[0.97]"
              >
                Clear all
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function RangePair({
  legend,
  minId,
  maxId,
  minValue,
  maxValue,
  onMin,
  onMax,
  placeholderMin,
  placeholderMax,
}: {
  legend: string;
  minId: string;
  maxId: string;
  minValue: string;
  maxValue: string;
  onMin: (value: string) => void;
  onMax: (value: string) => void;
  placeholderMin: string;
  placeholderMax: string;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium text-ink">{legend}</legend>
      <div className="flex items-center gap-2">
        <label htmlFor={minId} className="sr-only">{`Minimum ${legend.toLowerCase()}`}</label>
        <input
          id={minId}
          type="number"
          inputMode="numeric"
          value={minValue}
          onChange={(event) => onMin(event.target.value)}
          placeholder={placeholderMin}
          className="min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-base text-ink"
        />
        <span aria-hidden="true" className="text-stone">
          –
        </span>
        <label htmlFor={maxId} className="sr-only">{`Maximum ${legend.toLowerCase()}`}</label>
        <input
          id={maxId}
          type="number"
          inputMode="numeric"
          value={maxValue}
          onChange={(event) => onMax(event.target.value)}
          placeholder={placeholderMax}
          className="min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-base text-ink"
        />
      </div>
    </fieldset>
  );
}
