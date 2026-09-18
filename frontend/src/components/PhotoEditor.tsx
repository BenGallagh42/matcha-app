/**
 * Crop, rotate and filter a photo before it is uploaded.
 *
 * Everything happens in the browser: the file chosen on disk is never sent, only
 * the square the user framed. The server side is untouched - the result goes out
 * through the same POST /me/pictures as before, as a JPEG within the same limits.
 *
 * The frame is square because that is how photos are shown everywhere in the app,
 * so what you frame here is exactly what appears in the grid and on your profile.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  MagnifyingGlassPlusIcon,
} from '@phosphor-icons/react';

/** Side of the on-screen frame, in CSS pixels. The export maths is scaled from it. */
const VIEWPORT = 320;
/** Cap on the exported square. Larger costs bandwidth for detail nobody sees. */
const MAX_OUTPUT = 1024;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

interface FilterPreset {
  id: string;
  label: string;
  /** Used verbatim for both the CSS preview and the canvas export. */
  css: string;
}

const FILTERS: FilterPreset[] = [
  { id: 'none', label: 'None', css: 'none' },
  { id: 'mono', label: 'Mono', css: 'grayscale(1)' },
  { id: 'warm', label: 'Warm', css: 'sepia(0.45) saturate(1.3)' },
  { id: 'cool', label: 'Cool', css: 'hue-rotate(-18deg) saturate(1.15)' },
  { id: 'bright', label: 'Bright', css: 'brightness(1.15) contrast(1.05)' },
  { id: 'punch', label: 'Punch', css: 'contrast(1.35) saturate(1.25)' },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Keeps the original name recognisable in the grid while marking the new format. */
function jpegNameFor(file: File): string {
  const base = file.name.replace(/\.[^.]+$/, '') || 'photo';
  return `${base}.jpg`;
}

interface PhotoEditorProps {
  file: File;
  /** Position in the batch, so dropping several files explains itself. */
  index: number;
  total: number;
  busy: boolean;
  /** Re-editing a photo already on the server, rather than adding a new one. */
  replacing: boolean;
  /** A failed upload is shown here rather than behind the dialog, so the framing survives a retry. */
  error: string | null;
  onCancel: () => void;
  onConfirm: (edited: File) => void;
}

export function PhotoEditor({
  file,
  index,
  total,
  busy,
  replacing,
  error,
  onCancel,
  onConfirm,
}: PhotoEditorProps) {
  const [source, setSource] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [rawOffset, setRawOffset] = useState({ x: 0, y: 0 });
  const [filter, setFilter] = useState(FILTERS[0]);
  const [exporting, setExporting] = useState(false);
  const dragFrom = useRef<{ x: number; y: number; offsetX: number; offsetY: number } | null>(null);

  // One object URL per file, released as soon as the editor moves on - a batch of
  // five photos otherwise pins all five in memory until the page is left.
  useEffect(() => {
    // StrictMode runs this twice on mount, and the first cleanup revokes the URL
    // the first load is still using. Without this flag that aborted load reports
    // failure over the second, successful one.
    let cancelled = false;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (!cancelled) setSource(image);
    };
    image.onerror = () => {
      if (!cancelled) setLoadError(true);
    };
    image.src = url;

    setSource(null);
    setLoadError(false);
    setRotation(0);
    setZoom(1);
    setRawOffset({ x: 0, y: 0 });
    setFilter(FILTERS[0]);

    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  /** Dimensions of the image as the frame sees it, which swap on a quarter turn. */
  const framed = useMemo(() => {
    if (!source) return { width: 0, height: 0 };
    const quarterTurned = rotation % 180 !== 0;
    return {
      width: quarterTurned ? source.naturalHeight : source.naturalWidth,
      height: quarterTurned ? source.naturalWidth : source.naturalHeight,
    };
  }, [source, rotation]);

  // At zoom 1 the image exactly covers the frame, so there is never a gap to
  // expose whatever is behind it, whatever the aspect ratio.
  const scale = useMemo(() => {
    if (!framed.width || !framed.height) return 1;
    return Math.max(VIEWPORT / framed.width, VIEWPORT / framed.height) * zoom;
  }, [framed, zoom]);

  /**
   * How far the image may slide before an edge would enter the frame. Derived
   * rather than stored, so zooming back out pulls the image into place instead
   * of leaving it stranded off-centre.
   */
  const limit = useMemo(
    () => ({
      x: Math.max(0, (framed.width * scale - VIEWPORT) / 2),
      y: Math.max(0, (framed.height * scale - VIEWPORT) / 2),
    }),
    [framed, scale]
  );

  const offset = {
    x: clamp(rawOffset.x, -limit.x, limit.x),
    y: clamp(rawOffset.y, -limit.y, limit.y),
  };

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!source || busy || exporting) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragFrom.current = { x: event.clientX, y: event.clientY, offsetX: offset.x, offsetY: offset.y };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const from = dragFrom.current;
    if (!from) return;
    setRawOffset({
      x: from.offsetX + (event.clientX - from.x),
      y: from.offsetY + (event.clientY - from.y),
    });
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragFrom.current = null;
  }

  /** Dragging is mouse-only, so the arrows give the keyboard the same reach. */
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 20 : 5;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setRawOffset({ x: offset.x + move[0], y: offset.y + move[1] });
  }

  function turn(degrees: number) {
    setRotation((current) => (current + degrees + 360) % 360);
    // The frame's aspect changes under the image, so anything panned before the
    // turn no longer means the same thing.
    setRawOffset({ x: 0, y: 0 });
  }

  async function handleConfirm() {
    if (!source) return;
    setExporting(true);
    try {
      // The visible square is min(framed) source pixels at zoom 1, so exporting
      // beyond that would be invented detail. The cap keeps the file small.
      const output = Math.min(MAX_OUTPUT, Math.round(Math.min(framed.width, framed.height)));
      const canvas = document.createElement('canvas');
      canvas.width = output;
      canvas.height = output;

      const context = canvas.getContext('2d');
      if (!context) throw new Error('This browser would not give us a canvas to work on.');

      // JPEG has no transparency, so a PNG with a see-through background would
      // otherwise come out black.
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, output, output);

      const ratio = output / VIEWPORT;
      context.filter = filter.css;
      // Same order as the CSS preview: scale, then rotate, then move.
      context.translate(output / 2 + offset.x * ratio, output / 2 + offset.y * ratio);
      context.rotate((rotation * Math.PI) / 180);
      context.scale(scale * ratio, scale * ratio);
      context.drawImage(source, -source.naturalWidth / 2, -source.naturalHeight / 2);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.9)
      );
      if (!blob) throw new Error('The edited photo could not be encoded.');

      onConfirm(new File([blob], jpegNameFor(file), { type: 'image/jpeg' }));
    } finally {
      setExporting(false);
    }
  }

  const working = busy || exporting;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit your photo before adding it"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/60 p-4"
    >
      <div className="flex w-full max-w-md flex-col gap-4 rounded-xl bg-surface p-5 shadow-xl">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-xl font-medium text-ink">
            {replacing ? 'Edit this photo' : 'Adjust your photo'}
          </h2>
          {total > 1 && (
            <span className="font-mono text-xs tabular-nums text-stone">
              {index + 1}/{total}
            </span>
          )}
        </div>

        {loadError ? (
          <p role="alert" className="rounded-lg bg-rose-soft px-3 py-2 text-sm text-rose">
            That file could not be opened as an image. It may be damaged, or named with an
            extension that does not match what is inside it.
          </p>
        ) : (
          <>
            <div
              tabIndex={0}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onKeyDown={handleKeyDown}
              style={{ width: VIEWPORT, height: VIEWPORT }}
              className="relative mx-auto max-w-full touch-none overflow-hidden rounded-lg bg-matcha-soft outline-offset-2 focus-visible:outline-2 focus-visible:outline-matcha"
            >
              {source && (
                <img
                  src={source.src}
                  alt=""
                  draggable={false}
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    width: source.naturalWidth,
                    height: source.naturalHeight,
                    filter: filter.css,
                    transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg) scale(${scale})`,
                    cursor: working ? 'default' : 'grab',
                  }}
                />
              )}
            </div>

            <p className="text-center text-xs text-stone">
              Drag to reframe, or focus the photo and use the arrow keys.
            </p>

            <div className="flex items-center gap-3">
              <MagnifyingGlassPlusIcon size={18} className="shrink-0 text-stone" aria-hidden="true" />
              <input
                type="range"
                min={MIN_ZOOM}
                max={MAX_ZOOM}
                step={0.01}
                value={zoom}
                disabled={working}
                aria-label="Zoom"
                onChange={(event) => setZoom(Number(event.target.value))}
                className="h-11 w-full accent-matcha"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => turn(-90)}
                disabled={working}
                className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-line text-sm text-ink transition-[transform,border-color] duration-150 hover:border-stone/50 active:scale-[0.97] disabled:opacity-50"
              >
                <ArrowCounterClockwiseIcon size={16} aria-hidden="true" />
                Rotate left
              </button>
              <button
                type="button"
                onClick={() => turn(90)}
                disabled={working}
                className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-line text-sm text-ink transition-[transform,border-color] duration-150 hover:border-stone/50 active:scale-[0.97] disabled:opacity-50"
              >
                <ArrowClockwiseIcon size={16} aria-hidden="true" />
                Rotate right
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-ink">Filter</span>
              <div className="flex flex-wrap gap-2">
                {FILTERS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setFilter(preset)}
                    disabled={working}
                    aria-pressed={filter.id === preset.id}
                    className={[
                      'min-h-11 rounded-lg border px-3 text-sm transition-[transform,border-color,color] duration-150 active:scale-[0.97] disabled:opacity-50',
                      filter.id === preset.id
                        ? 'border-matcha bg-matcha-soft font-medium text-matcha-deep'
                        : 'border-line text-stone hover:border-stone/50',
                    ].join(' ')}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-rose-soft px-3 py-2 text-sm text-rose">
            {error}
          </p>
        )}

        <div className="mt-1 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={working}
            className="min-h-11 flex-1 rounded-lg border border-line text-sm font-medium text-ink transition-transform duration-150 active:scale-[0.97] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={working || !source}
            className="min-h-11 flex-1 rounded-lg bg-matcha text-sm font-medium text-white transition-[transform,background-color] duration-150 hover:bg-matcha-deep active:scale-[0.97] disabled:opacity-50"
          >
            {working ? 'Saving…' : replacing ? 'Replace photo' : 'Add photo'}
          </button>
        </div>
      </div>
    </div>
  );
}
