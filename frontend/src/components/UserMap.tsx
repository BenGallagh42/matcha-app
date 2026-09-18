/**
 * The suggestions, as pins instead of cards.
 *
 * MapLibre is driven directly rather than through a React wrapper: the map is an
 * imperative object that owns its own DOM, so letting React re-render it would
 * fight the library. React owns the container, MapLibre owns everything inside.
 *
 * Tiles come from OpenFreeMap, which serves vector tiles with no key, no account
 * and no request limit - the reason this is not a raster map with a watermark.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Map as MapLibreMap, Marker, Popup, NavigationControl, LngLatBounds } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { CrosshairIcon } from '@phosphor-icons/react';
import type { BrowsingCandidate } from '@/types/ui.types';
import { formatDistance } from '@/lib/distance';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

/** Bangkok, used only when nobody on screen has a position to centre on. */
const FALLBACK_CENTRE: [number, number] = [100.5018, 13.7563];

interface UserMapProps {
  candidates: BrowsingCandidate[];
  /** Your own position, so the map can show what the distances are measured from. */
  viewer: { latitude: number; longitude: number } | null;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return '&#39;';
    }
  });
}

/** A teardrop whose tip is the position, so a pin points at a place rather than covering it. */
function candidatePin(candidate: BrowsingCandidate): HTMLElement {
  const pin = document.createElement('div');
  pin.className = `map-pin${candidate.isOnline ? ' map-pin-online' : ''}`;
  pin.setAttribute('role', 'button');
  pin.setAttribute('tabindex', '0');
  pin.setAttribute('aria-label', `${candidate.firstName}, ${formatDistance(candidate.distance)}`);
  pin.innerHTML = candidate.avatarUrl
    ? `<img src="${escapeHtml(candidate.avatarUrl)}" alt="" />`
    : `<span>${escapeHtml(candidate.firstName.charAt(0).toUpperCase())}</span>`;
  return pin;
}

function viewerPin(): HTMLElement {
  const pin = document.createElement('div');
  pin.className = 'map-me';
  pin.setAttribute('aria-label', 'You are here');
  return pin;
}

/** Turns a geolocation failure into something the user can act on. */
function describeGeolocationError(error: GeolocationPositionError): string {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return 'You refused the location request. Allow it in your browser settings to use this.';
    case error.POSITION_UNAVAILABLE:
      return 'Your device could not work out where it is. Check that location services are on.';
    case error.TIMEOUT:
      return 'Finding your position took too long. Try again, ideally near a window.';
    default:
      return `Your position could not be read (code ${error.code}).`;
  }
}

export function UserMap({ candidates, viewer }: UserMapProps) {
  const navigate = useNavigate();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const meMarker = useRef<Marker | null>(null);

  const [ready, setReady] = useState(false);
  const [unsupported, setUnsupported] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);

  // Both of these are read by effects. Recomputing a new array or a new object
  // on every render would tear the map down and rebuild it on every render too.
  const placed = useMemo(
    () => candidates.filter((candidate) => candidate.latitude !== null && candidate.longitude !== null),
    [candidates]
  );
  const missing = candidates.length - placed.length;
  const viewerLat = viewer?.latitude ?? null;
  const viewerLng = viewer?.longitude ?? null;

  // Created once and never recreated: the view is set by fitBounds below.
  useEffect(() => {
    if (!container.current || map.current) return;

    let instance: MapLibreMap;
    try {
      instance = new MapLibreMap({
        container: container.current,
        style: STYLE_URL,
        center: FALLBACK_CENTRE,
        zoom: 11,
        attributionControl: { compact: true },
      });
    } catch (err) {
      // A map needs WebGL. Saying so beats an empty grey box with no explanation.
      setUnsupported(
        err instanceof Error && err.message
          ? `This browser cannot draw the map: ${err.message}`
          : 'This browser does not support WebGL, which the map needs.'
      );
      return;
    }

    instance.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    instance.on('load', () => setReady(true));
    map.current = instance;

    return () => {
      instance.remove();
      map.current = null;
      setReady(false);
    };
  }, []);

  // Markers are rebuilt whole rather than diffed: the list is one page of
  // results, and a wrong pin is worse than a redrawn one.
  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready) return;

    for (const marker of markers.current) marker.remove();
    markers.current = [];

    const bounds = new LngLatBounds();
    let count = 0;

    if (viewerLat !== null && viewerLng !== null) {
      const marker = new Marker({ element: viewerPin() })
        .setLngLat([viewerLng, viewerLat])
        .setPopup(
          new Popup({ offset: 16, closeButton: false }).setHTML(
            '<strong>You</strong><div class="map-sub">Distances are measured from here.</div>'
          )
        )
        .addTo(instance);
      markers.current.push(marker);
      bounds.extend([viewerLng, viewerLat]);
      count += 1;
    }

    for (const candidate of placed) {
      const position: [number, number] = [candidate.longitude as number, candidate.latitude as number];

      const card = document.createElement('div');
      card.innerHTML =
        `<strong>${escapeHtml(candidate.firstName)}${candidate.age ? `, ${candidate.age}` : ''}</strong>` +
        `<div class="map-sub">${escapeHtml(formatDistance(candidate.distance))}` +
        `${candidate.isOnline ? ' &middot; Online now' : ''}</div>`;

      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'map-open';
      open.textContent = 'View profile';
      open.addEventListener('click', () => navigate(`/users/${candidate.id}`));
      card.appendChild(open);

      const marker = new Marker({ element: candidatePin(candidate), anchor: 'bottom' })
        .setLngLat(position)
        .setPopup(new Popup({ offset: 30, closeButton: false }).setDOMContent(card))
        .addTo(instance);

      markers.current.push(marker);
      bounds.extend(position);
      count += 1;
    }

    if (count > 1) instance.fitBounds(bounds, { padding: 64, maxZoom: 14, duration: 0 });
    else if (count === 1) instance.setCenter(bounds.getCenter());
  }, [placed, viewerLat, viewerLng, navigate, ready]);

  // The bonus asks for precise localisation in the browser, which is a different
  // request from the coarse one used to fill in the profile.
  const locateExactly = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationError('This browser does not offer geolocation at all.');
      return;
    }
    setLocating(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setAccuracy(Math.round(position.coords.accuracy));

        const instance = map.current;
        if (!instance) return;

        const point: [number, number] = [position.coords.longitude, position.coords.latitude];
        meMarker.current?.remove();
        meMarker.current = new Marker({ element: viewerPin() })
          .setLngLat(point)
          .setPopup(
            new Popup({ offset: 16, closeButton: false }).setHTML(
              `<strong>Your exact position</strong><div class="map-sub">Accurate to about ${Math.round(
                position.coords.accuracy
              )} m.</div>`
            )
          )
          .addTo(instance);
        instance.flyTo({ center: point, zoom: 15 });
      },
      (error) => {
        setLocating(false);
        setLocationError(describeGeolocationError(error));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }, []);

  if (unsupported) {
    return (
      <div role="alert" className="rounded-xl border border-line bg-surface p-6 text-sm text-stone">
        {unsupported} The list view shows the same people.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-xl border border-line">
        <div ref={container} className="h-[62vh] min-h-80 w-full" aria-label="Map of suggested profiles" />

        <button
          type="button"
          onClick={locateExactly}
          disabled={locating}
          className="absolute left-3 top-3 z-[2] flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface/95 px-3 text-sm font-medium text-ink shadow-[0_6px_20px_-8px_rgba(28,35,33,0.45)] backdrop-blur transition-[transform,border-color] duration-150 hover:border-stone/50 active:scale-[0.97] disabled:opacity-60"
        >
          <CrosshairIcon size={16} weight="bold" aria-hidden="true" />
          {locating ? 'Finding you…' : 'Locate me precisely'}
        </button>
      </div>

      {locationError && (
        <p role="alert" className="rounded-lg bg-rose-soft px-3 py-2 text-sm text-rose">
          {locationError}
        </p>
      )}

      <p className="text-sm text-stone">
        {placed.length === 0
          ? 'No profile on this page has a position yet, so the map has nothing to pin.'
          : `${placed.length} ${placed.length === 1 ? 'profile' : 'profiles'} on the map.`}
        {accuracy !== null && !locationError && ` Your position is accurate to about ${accuracy} m.`}
        {missing > 0 &&
          ` ${missing} ${missing === 1 ? 'has' : 'have'} no position and cannot be pinned.`}
      </p>
    </div>
  );
}
