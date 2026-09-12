/**
 * Distance between two points, mirroring the backend's calculation exactly.
 *
 * The browsing endpoint sends a `distance` with every candidate, but the profile
 * endpoint does not — it returns raw coordinates. Rather than ask for a new field,
 * the same formula runs here, so a profile page and a browse card never disagree
 * about how far away someone is.
 *
 * Kept in step with backend/src/utils/distance.util.ts. Same Earth radius, same
 * rounding.
 */

const EARTH_RADIUS_KM = 6371;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/** Great-circle distance in kilometres, rounded to one decimal like the backend. */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  if (lat1 === lat2 && lon1 === lon2) return 0;

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 10) / 10;
}

/** Rounded for reading, not for precision. Matches the wording used on browse cards. */
export function formatDistance(km: number): string {
  if (km < 1) return 'Under 1 km away';
  if (km < 10) return `${km.toFixed(1)} km away`;
  return `${Math.round(km)} km away`;
}

/**
 * "Last seen" in words.
 *
 * Exact timestamps are noise here — nobody needs to know somebody was online at
 * 14:32. Anything older than a week falls back to a date, because "23 days ago"
 * stops being easier to read than the date itself.
 */
export function formatLastSeen(isoDate: string | null): string {
  if (!isoDate) return 'Never seen online';

  const seen = new Date(isoDate);
  if (Number.isNaN(seen.getTime())) return 'Last seen at an unknown time';

  const minutes = Math.floor((Date.now() - seen.getTime()) / 60000);

  if (minutes < 1) return 'Last seen just now';
  if (minutes < 60) return `Last seen ${minutes} minute${minutes === 1 ? '' : 's'} ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Last seen ${hours} hour${hours === 1 ? '' : 's'} ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `Last seen ${days} day${days === 1 ? '' : 's'} ago`;

  return `Last seen on ${seen.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })}`;
}
