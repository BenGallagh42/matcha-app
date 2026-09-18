/**
 * Turning the server's `distance` into something readable.
 *
 * The distance itself is computed server-side and sent with every candidate and
 * every profile, so nothing is recalculated here.
 */

/** Rounded for reading, not for precision - nobody needs 3.74 km. */
export function formatDistance(km: number): string {
  if (km < 1) return 'Under 1 km away';
  if (km < 10) return `${km.toFixed(1)} km away`;
  return `${Math.round(km)} km away`;
}
