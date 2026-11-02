/**
 * Suggestions and advanced search.
 *
 * Both endpoints return snake_case rows with unparsed NUMERIC columns, so
 * everything goes through toCandidate() before the app sees it.
 */

import { api } from './client';
import type { QueryValue } from './client';
import type {
  BrowsingCandidate,
  BrowsingFilters,
  Gender,
  Page,
  SexualPreference,
  WireBrowsingCandidate,
  WirePage,
} from '@/types/ui.types';

/** NUMERIC columns arrive as strings like "45.00" from /browsing, as numbers elsewhere. */
function toNumber(value: string | number): number {
  return typeof value === 'number' ? value : Number(value);
}

/** The backend stores these as free text, so narrow defensively rather than casting. */
function toGender(value: string): Gender | null {
  return value === 'male' || value === 'female' || value === 'other' ? value : null;
}

function toSexualPreference(value: string): SexualPreference | null {
  return value === 'male' || value === 'female' || value === 'bisexual' ? value : null;
}

/** Null rather than 0 for a missing position: the map must skip the pin, not put it off Africa. */
function toCoordinate(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toCandidate(row: WireBrowsingCandidate): BrowsingCandidate {
  return {
    id: row.id,
    username: row.username,
    firstName: row.first_name,
    lastName: row.last_name,
    isOnline: row.is_online,
    gender: toGender(row.gender),
    sexualPreference: toSexualPreference(row.sexual_preference),
    biography: row.biography,
    fameRating: toNumber(row.fame_rating),
    birthdate: row.birthdate,
    age: row.age,
    avatarUrl: row.avatar_url,
    tags: row.tags ?? [],
    commonTagsCount: row.common_tags_count,
    distance: row.distance,
    latitude: toCoordinate(row.latitude),
    longitude: toCoordinate(row.longitude),
  };
}

/** Filters map 1:1 onto query params; the client drops undefined and empty values. */
function toQuery(filters: BrowsingFilters): Record<string, QueryValue> {
  return {
    minAge: filters.minAge,
    maxAge: filters.maxAge,
    minFame: filters.minFame,
    maxFame: filters.maxFame,
    maxDistance: filters.maxDistance,
    tags: filters.tags,
    sortBy: filters.sortBy,
    order: filters.order,
    limit: filters.limit,
    offset: filters.offset,
  };
}

/** Both endpoints answer with {data, total, limit, offset}. */
function toPage(wire: WirePage<WireBrowsingCandidate>): Page<BrowsingCandidate> {
  return {
    items: (wire.data ?? []).map(toCandidate),
    total: wire.total ?? 0,
    limit: wire.limit ?? 0,
    offset: wire.offset ?? 0,
  };
}

/**
 * Suggested profiles, filtered by two-way orientation matching.
 *
 * Throws 400 "Profile incomplete..." until the user has a gender, orientation,
 * biography, coordinates and an avatar. Route that to the profile setup page
 * rather than showing it as an error.
 *
 * The spec requires this list to be filterable on age, location, fame and common
 * tags, so all four travel.
 */
export function getCandidates(
  filters: BrowsingFilters = {},
  signal?: AbortSignal
): Promise<Page<BrowsingCandidate>> {
  return api
    .get<WirePage<WireBrowsingCandidate>>('/api/browsing/candidates', toQuery(filters), signal)
    .then(toPage);
}

/**
 * Advanced search. The same criteria as the suggestions list.
 *
 * Applies the same two-way orientation matching, so results are a filtered subset
 * of what /candidates would return rather than a wider net.
 */
export function searchCandidates(
  filters: BrowsingFilters = {},
  signal?: AbortSignal
): Promise<Page<BrowsingCandidate>> {
  return api
    .get<WirePage<WireBrowsingCandidate>>('/api/browsing/search', toQuery(filters), signal)
    .then(toPage);
}
