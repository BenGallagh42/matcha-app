/**
 * Turning coordinates into place names and back.
 *
 * The backend stores latitude, longitude and locationName exactly as given, so
 * this is entirely the frontend's job — the browser already holds the GPS fix.
 *
 * Three routes to a location, in order of preference:
 *   1. GPS, with the name looked up for display
 *   2. a place search, for someone who refuses GPS
 *   3. a built-in list, which works with no network at all
 *
 * Distance matching needs real coordinates, so there must always be a path that
 * produces them. That is what the built-in list is for: an evaluator on a machine
 * with no internet can still complete a profile.
 */

export interface Place {
  name: string;
  latitude: number;
  longitude: number;
}

/**
 * Last-resort list. Bangkok is first because every seeded profile sits there, so
 * picking it makes the browse page show real results immediately.
 */
export const FALLBACK_PLACES: Place[] = [
  { name: 'Bangkok, Thailand', latitude: 13.7563, longitude: 100.5018 },
  { name: 'Chiang Mai, Thailand', latitude: 18.7883, longitude: 98.9853 },
  { name: 'Phuket, Thailand', latitude: 7.8804, longitude: 98.3923 },
  { name: 'Paris, France', latitude: 48.8566, longitude: 2.3522 },
  { name: 'Lyon, France', latitude: 45.764, longitude: 4.8357 },
  { name: 'Marseille, France', latitude: 43.2965, longitude: 5.3698 },
  { name: 'London, United Kingdom', latitude: 51.5074, longitude: -0.1278 },
  { name: 'Berlin, Germany', latitude: 52.52, longitude: 13.405 },
  { name: 'Madrid, Spain', latitude: 40.4168, longitude: -3.7038 },
  { name: 'Tokyo, Japan', latitude: 35.6762, longitude: 139.6503 },
  { name: 'Singapore', latitude: 1.3521, longitude: 103.8198 },
  { name: 'New York, United States', latitude: 40.7128, longitude: -74.006 },
];

const NOMINATIM = 'https://nominatim.openstreetmap.org';

/** Nominatim asks for a timeout and light use; 6s is long enough to succeed, short enough not to hang the form. */
const LOOKUP_TIMEOUT_MS = 6000;

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * How much precision leaves the browser for a third party.
 *
 * Three decimals is about 110 metres — enough to name a neighbourhood, which is
 * all this lookup is for, and all the subject asks for. The user consented to
 * *this app* knowing where they are; that is not consent for their exact position
 * to reach OpenStreetMap, so it is rounded before it goes anywhere external.
 * The unrounded value still goes to our own backend, which needs it for distance.
 */
const THIRD_PARTY_DECIMALS = 3;

const coarsen = (value: number): number =>
  Math.round(value * 10 ** THIRD_PARTY_DECIMALS) / 10 ** THIRD_PARTY_DECIMALS;

/**
 * Coordinates to a readable place name.
 *
 * Returns null rather than throwing: a missing name is cosmetic, the coordinates
 * are what actually matter, and a failed lookup must not block the form.
 */
export async function reverseGeocode(latitude: number, longitude: number): Promise<string | null> {
  try {
    // zoom=14 asks for roughly neighbourhood granularity, which is the level the
    // subject wants — not a street address. The coordinates are coarsened first,
    // so the request cannot identify a building even if it is logged.
    const response = await fetchWithTimeout(
      `${NOMINATIM}/reverse?format=jsonv2&zoom=14&lat=${coarsen(latitude)}&lon=${coarsen(longitude)}`
    );
    if (!response.ok) return null;

    const data = (await response.json()) as {
      address?: Record<string, string>;
      display_name?: string;
    };

    const address = data.address ?? {};
    // Neighbourhood level first, as the subject asks, then widen.
    const locality =
      address.suburb ??
      address.neighbourhood ??
      address.city_district ??
      address.city ??
      address.town ??
      address.village ??
      address.municipality;
    const country = address.country;

    if (locality && country) return `${locality}, ${country}`;
    if (locality) return locality;
    return data.display_name ?? null;
  } catch {
    return null;
  }
}

/**
 * Free-text place search for the manual path.
 *
 * Throws on failure rather than returning an empty list, so the caller can tell
 * "no such place" apart from "the lookup service is unreachable" — they need
 * different messages, and only one of them means fall back to the built-in list.
 */
export async function searchPlaces(query: string): Promise<Place[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const response = await fetchWithTimeout(
    `${NOMINATIM}/search?format=jsonv2&limit=6&q=${encodeURIComponent(trimmed)}`
  );
  if (!response.ok) {
    throw new Error(`Place lookup failed with HTTP ${response.status}.`);
  }

  const data = (await response.json()) as Array<{
    display_name: string;
    lat: string;
    lon: string;
  }>;

  return data.map((entry) => ({
    name: entry.display_name.split(',').slice(0, 3).join(',').trim(),
    latitude: Number(entry.lat),
    longitude: Number(entry.lon),
  }));
}

/** Offline search over the built-in list, so the manual path always has an answer. */
export function searchFallbackPlaces(query: string): Place[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return FALLBACK_PLACES;
  return FALLBACK_PLACES.filter((place) => place.name.toLowerCase().includes(needle));
}

export interface GeolocationFailure {
  /** Whether the user actively refused, which changes what we say next. */
  denied: boolean;
  message: string;
}

/**
 * Asks the browser for the device position.
 *
 * The permission prompt is the consent the subject requires — we never ask for a
 * position without the browser showing it.
 */
export function requestBrowserLocation(): Promise<
  { ok: true; latitude: number; longitude: number } | { ok: false; failure: GeolocationFailure }
> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) {
      resolve({
        ok: false,
        failure: { denied: false, message: 'This browser cannot report your location.' },
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          ok: true,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }),
      (error) => {
        const denied = error.code === error.PERMISSION_DENIED;
        const message = denied
          ? 'Location access was turned down. Set your city by hand instead.'
          : error.code === error.POSITION_UNAVAILABLE
            ? 'Your device could not work out where it is. Set your city by hand instead.'
            : error.code === error.TIMEOUT
              ? 'Finding your location took too long. Try again, or set your city by hand.'
              : `Location lookup failed: ${error.message}`;
        resolve({ ok: false, failure: { denied, message } });
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  });
}
