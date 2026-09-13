/**
 * Setting where you are.
 *
 * The subject requires GPS at neighbourhood level with explicit consent, and a
 * manual fallback when the user refuses. Distance is one of the three ranking
 * criteria, so a profile without coordinates cannot be matched at all — which
 * means there has to be a path to coordinates that always works, even with no
 * network. That is what the built-in list is for.
 */

import { useState } from 'react';
import { CrosshairIcon, MapPinIcon } from '@phosphor-icons/react';
import {
  reverseGeocode,
  requestBrowserLocation,
  searchFallbackPlaces,
  searchPlaces,
  type Place,
} from '@/lib/geocoding';

export interface SelectedLocation {
  latitude: number;
  longitude: number;
  locationName: string;
  /** True when the user typed or picked it rather than letting the browser find it. */
  isCustomLocation: boolean;
}

interface LocationPickerProps {
  value: SelectedLocation | null;
  onChange: (location: SelectedLocation) => void;
  error?: string;
}

export function LocationPicker({ value, onChange, error }: LocationPickerProps) {
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [usingFallback, setUsingFallback] = useState(false);

  async function useMyLocation() {
    setLocating(true);
    setNotice(null);

    // The browser's own permission prompt is the explicit consent.
    const outcome = await requestBrowserLocation();

    if (!outcome.ok) {
      setNotice(outcome.failure.message);
      setLocating(false);
      return;
    }

    const { latitude, longitude } = outcome;
    // A failed name lookup is cosmetic — the coordinates are what matter, so we
    // save either way rather than blocking on it.
    const name = await reverseGeocode(latitude, longitude);

    onChange({
      latitude,
      longitude,
      locationName: name ?? `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`,
      isCustomLocation: false,
    });

    if (!name) {
      setNotice('Saved your position, but the place name could not be looked up.');
    }
    setLocating(false);
  }

  async function runSearch() {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setNotice('Type at least two characters to search.');
      return;
    }

    setSearching(true);
    setNotice(null);

    try {
      const found = await searchPlaces(trimmed);
      setUsingFallback(false);
      setResults(found);
      if (found.length === 0) {
        setNotice(`No place matched "${trimmed}". Try a city name.`);
      }
    } catch {
      // Distinguishes "no such place" from "the lookup service is unreachable" —
      // only the second one means fall back to the built-in list.
      const offline = searchFallbackPlaces(trimmed);
      setUsingFallback(true);
      setResults(offline);
      setNotice(
        offline.length > 0
          ? 'The place lookup service is unreachable, so these are from the built-in list.'
          : 'The place lookup service is unreachable, and no built-in city matched. Try a major city nearby.'
      );
    } finally {
      setSearching(false);
    }
  }

  function choose(place: Place) {
    onChange({
      latitude: place.latitude,
      longitude: place.longitude,
      locationName: place.name,
      isCustomLocation: true,
    });
    setResults(null);
    setQuery('');
    setNotice(null);
  }

  return (
    <div className="flex flex-col gap-3">
      <span className="text-sm font-medium text-ink">Location</span>

      {value ? (
        <div className="flex items-start gap-3 rounded-lg border border-line bg-surface p-3">
          <MapPinIcon size={20} className="mt-0.5 shrink-0 text-matcha" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-medium break-words text-ink">{value.locationName}</p>
            <p className="font-mono text-xs tabular-nums text-stone">
              {value.latitude.toFixed(4)}, {value.longitude.toFixed(4)}
              {value.isCustomLocation ? ' · set by hand' : ' · from your device'}
            </p>
          </div>
        </div>
      ) : (
        <p className="text-xs text-stone">
          Needed to show you people nearby. Nobody sees your exact coordinates, only how far away you
          are.
        </p>
      )}

      {/* The subject's own footnote on this points at GDPR consent, and a lookup
          that leaves our servers is worth saying out loud rather than burying. */}
      {!value && (
        <p className="text-xs text-stone/80">
          Naming a place uses OpenStreetMap. Only a rounded position is sent, never your exact one.
        </p>
      )}

      <button
        type="button"
        onClick={useMyLocation}
        disabled={locating}
        className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-matcha px-4 text-sm font-medium text-matcha-deep transition-[transform,background-color] duration-150 hover:bg-matcha-soft active:scale-[0.97] disabled:opacity-60"
      >
        <CrosshairIcon size={18} aria-hidden="true" />
        {locating ? 'Finding you…' : value ? 'Use my location again' : 'Use my location'}
      </button>

      <div className="flex flex-col gap-2">
        <label htmlFor="place-search" className="text-xs text-stone">
          Or set it by hand
        </label>
        <div className="flex gap-2">
          <input
            id="place-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void runSearch();
              }
            }}
            placeholder="City or neighbourhood"
            className="min-h-11 w-full rounded-lg border border-line bg-surface px-3.5 text-base text-ink transition-colors duration-150 placeholder:text-stone/60 hover:border-stone/50"
          />
          <button
            type="button"
            onClick={() => void runSearch()}
            disabled={searching}
            className="min-h-11 shrink-0 rounded-lg border border-line px-4 text-sm font-medium text-ink transition-[transform,border-color] duration-150 hover:border-stone/50 active:scale-[0.97] disabled:opacity-60"
          >
            {searching ? 'Searching…' : 'Search'}
          </button>
        </div>
      </div>

      {results && results.length > 0 && (
        <ul className="flex flex-col overflow-hidden rounded-lg border border-line">
          {results.map((place) => (
            <li key={`${place.latitude},${place.longitude}`} className="border-b border-line last:border-b-0">
              <button
                type="button"
                onClick={() => choose(place)}
                className="flex min-h-11 w-full items-center px-3 py-2 text-left text-sm text-ink transition-colors duration-150 hover:bg-matcha-soft"
              >
                {place.name}
              </button>
            </li>
          ))}
        </ul>
      )}

      {usingFallback && results && results.length > 0 && (
        <button
          type="button"
          onClick={() => {
            setResults(searchFallbackPlaces(''));
            setNotice(null);
          }}
          className="self-start text-xs text-matcha-deep underline underline-offset-4"
        >
          Show every built-in city
        </button>
      )}

      {notice && (
        <p role="status" className="text-sm text-stone">
          {notice}
        </p>
      )}
      {error && <p className="text-sm text-rose">{error}</p>}
    </div>
  );
}
