/**
 * Crop, rotate and filter a photo before it is uploaded.
 *
 * Everything happens in the browser: the file chosen on disk is never sent, only
 * the region the user kept. The server side is untouched - the result goes out
 * through the same POST /me/pictures as before, as a JPEG within the same limits.
 *
 * The crop is a rectangle with corner handles over the whole photo, rather than a
 * fixed window the photo is pushed around behind: dragging a corner is what people
 * expect "crop" to mean, and it needs no zoom control to reach any framing.
 *
 * Pointer events drive it, so mouse, trackpad, pen and touch all take the same
 * path. The handles carry a hit area far larger than they look, because a
 * fingertip is nothing like a cursor.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { ArrowClockwiseIcon, ArrowCounterClockwiseIcon, CropIcon } from '@phosphor-icons/react';

/** Cap on the exported image's longest side. Larger costs bandwidth for detail nobody sees. */
const MAX_OUTPUT = 1024;
/** Tallest the photo may be drawn on screen, so a portrait shot cannot push the buttons off. */
const MAX_STAGE_HEIGHT = 340;
/** A crop below this many source pixels a side is almost certainly a slip. */
const MIN_CROP_PX = 64;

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

/** The kept region, in fractions of the rotated photo, so it survives any resize. */
interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Corner = 'nw' | 'ne' | 'sw' | 'se';
type DragMode = 'move' | Corner;

const CORNERS: Array<{ id: Corner; label: string; cursor: string }> = [
  { id: 'nw', label: 'top left', cursor: 'nwse-resize' },
  { id: 'ne', label: 'top right', cursor: 'nesw-resize' },
  { id: 'sw', label: 'bottom left', cursor: 'nesw-resize' },
  { id: 'se', label: 'bottom right', cursor: 'nwse-resize' },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** The largest centred square: the shape every photo is shown in across the app. */
function defaultCrop(width: number, height: number): CropRect {
  if (!width || !height) return { x: 0, y: 0, width: 1, height: 1 };
  if (width >= height) {
    const w = height / width;
    return { x: (1 - w) / 2, y: 0, width: w, height: 1 };
  }
  const h = width / height;
  return { x: 0, y: (1 - h) / 2, width: 1, height: h };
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
  /** A failed upload is shown here rather than behind the dialog, so the crop survives a retry. */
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
  const [filter, setFilter] = useState(FILTERS[0]);
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, width: 1, height: 1 });
  const [exporting, setExporting] = useState(false);
  const [available, setAvailable] = useState(0);

  const measureRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: DragMode; x: number; y: number; start: CropRect } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let settled = false;
    const url = URL.createObjectURL(file);
    const image = new Image();

    // Two ways to get this wrong: revoke while the load is in flight and the
    // browser reports a failed request, revoke once loaded and the preview <img>
    // below loses its source. So it is released only when both are done with it.
    const release = () => URL.revokeObjectURL(url);

    image.onload = () => {
      settled = true;
      if (cancelled) release();
      else setSource(image);
    };
    image.onerror = () => {
      settled = true;
      if (cancelled) release();
      else setLoadError(true);
    };
    image.src = url;

    setSource(null);
    setLoadError(false);
    setRotation(0);
    setFilter(FILTERS[0]);

    return () => {
      cancelled = true;
      if (settled) release();
    };
  }, [file]);

  // The photo is laid out against whatever width the dialog actually got, which
  // on a phone is nothing like the desktop figure.
  useLayoutEffect(() => {
    const node = measureRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width));
    observer.observe(node);
    setAvailable(node.getBoundingClientRect().width);
    return () => observer.disconnect();
  }, []);

  /** Dimensions of the photo as the crop sees it, which swap on a quarter turn. */
  const framed = useMemo(() => {
    if (!source) return { width: 0, height: 0 };
    const quarterTurned = rotation % 180 !== 0;
    return {
      width: quarterTurned ? source.naturalHeight : source.naturalWidth,
      height: quarterTurned ? source.naturalWidth : source.naturalHeight,
    };
  }, [source, rotation]);

  // A quarter turn swaps the axes under the selection, so what it covered no
  // longer means anything. Starting over is the honest answer.
  useEffect(() => {
    if (framed.width && framed.height) setCrop(defaultCrop(framed.width, framed.height));
  }, [framed.width, framed.height]);

  /** Size of the photo on screen: fits the width it was given, capped in height. */
  const stage = useMemo(() => {
    if (!framed.width || !framed.height || !available) return { width: 0, height: 0, scale: 0 };
    const scale = Math.min(available / framed.width, MAX_STAGE_HEIGHT / framed.height);
    return { width: framed.width * scale, height: framed.height * scale, scale };
  }, [framed, available]);

  const minimum = useMemo(
    () => ({
      width: framed.width ? Math.min(1, MIN_CROP_PX / framed.width) : 0.1,
      height: framed.height ? Math.min(1, MIN_CROP_PX / framed.height) : 0.1,
    }),
    [framed]
  );

  function beginDrag(event: PointerEvent<HTMLElement>, mode: DragMode) {
    if (!source || busy || exporting) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { mode, x: event.clientX, y: event.clientY, start: crop };
  }

  function continueDrag(event: PointerEvent<HTMLElement>) {
    const state = drag.current;
    if (!state || !stage.width) return;

    // Pointer travel is in screen pixels; the crop lives in fractions of the photo.
    const dx = (event.clientX - state.x) / stage.width;
    const dy = (event.clientY - state.y) / stage.height;
    const from = state.start;

    if (state.mode === 'move') {
      setCrop({
        ...from,
        x: clamp(from.x + dx, 0, 1 - from.width),
        y: clamp(from.y + dy, 0, 1 - from.height),
      });
      return;
    }

    // Corners move their own two edges; the opposite two stay put, which is what
    // stops a drag past the far side from turning the rectangle inside out.
    const right = from.x + from.width;
    const bottom = from.y + from.height;
    const next = { ...from };

    if (state.mode === 'nw' || state.mode === 'sw') {
      next.x = clamp(from.x + dx, 0, right - minimum.width);
      next.width = right - next.x;
    } else {
      next.width = clamp(from.width + dx, minimum.width, 1 - from.x);
    }

    if (state.mode === 'nw' || state.mode === 'ne') {
      next.y = clamp(from.y + dy, 0, bottom - minimum.height);
      next.height = bottom - next.y;
    } else {
      next.height = clamp(from.height + dy, minimum.height, 1 - from.y);
    }

    setCrop(next);
  }

  function endDrag(event: PointerEvent<HTMLElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    drag.current = null;
  }

  /** Dragging needs a pointer, so the arrows give the keyboard the same reach. */
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = (event.shiftKey ? 0.05 : 0.01);
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setCrop((current) => ({
      ...current,
      x: clamp(current.x + move[0], 0, 1 - current.width),
      y: clamp(current.y + move[1], 0, 1 - current.height),
    }));
  }

  function turn(degrees: number) {
    setRotation((current) => (current + degrees + 360) % 360);
  }

  async function handleConfirm() {
    if (!source) return;
    setExporting(true);
    try {
      const sourceWidth = crop.width * framed.width;
      const sourceHeight = crop.height * framed.height;
      // Never upscale: a small selection stays small rather than being invented.
      const k = Math.min(1, MAX_OUTPUT / Math.max(sourceWidth, sourceHeight));
      const outWidth = Math.max(1, Math.round(sourceWidth * k));
      const outHeight = Math.max(1, Math.round(sourceHeight * k));

      const canvas = document.createElement('canvas');
      canvas.width = outWidth;
      canvas.height = outHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('This browser would not give us a canvas to work on.');

      // JPEG has no transparency, so a PNG with a see-through background would
      // otherwise come out black.
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, outWidth, outHeight);

      context.filter = filter.css;
      // Lay the rotated photo out at export scale, then slide it so the corner of
      // the selection sits at the canvas origin.
      context.translate(-crop.x * framed.width * k, -crop.y * framed.height * k);
      context.translate((framed.width * k) / 2, (framed.height * k) / 2);
      context.rotate((rotation * Math.PI) / 180);
      context.scale(k, k);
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
  const box = {
    left: crop.x * stage.width,
    top: crop.y * stage.height,
    width: crop.width * stage.width,
    height: crop.height * stage.height,
  };
  const keptPixels = {
    width: Math.round(crop.width * framed.width),
    height: Math.round(crop.height * framed.height),
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit your photo before adding it"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-ink/60 p-4 sm:items-center"
    >
      <div className="flex w-full max-w-md flex-col gap-4 rounded-xl bg-surface p-4 shadow-xl sm:p-5">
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
            {/* Measured rather than assumed: the export is derived from this width. */}
            <div ref={measureRef} className="w-full">
              <div
                tabIndex={0}
                onKeyDown={handleKeyDown}
                style={{ width: stage.width || undefined, height: stage.height || undefined }}
                className="relative mx-auto touch-none overflow-hidden rounded-lg bg-matcha-soft outline-offset-2 focus-visible:outline-2 focus-visible:outline-matcha"
              >
                {source && stage.width > 0 && (
                  <>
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
                        // Tailwind's preflight sets img { max-width: 100% }, which
                        // would squeeze this to the stage width and leave the preview
                        // showing something other than what the canvas exports.
                        maxWidth: 'none',
                        maxHeight: 'none',
                        filter: filter.css,
                        transform: `translate(-50%, -50%) rotate(${rotation}deg) scale(${stage.scale})`,
                      }}
                    />

                    <div
                      onPointerDown={(event) => beginDrag(event, 'move')}
                      onPointerMove={continueDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      style={{
                        position: 'absolute',
                        left: box.left,
                        top: box.top,
                        width: box.width,
                        height: box.height,
                        // Everything outside the selection is dimmed by one huge
                        // shadow, which needs no extra elements to line up.
                        boxShadow: '0 0 0 9999px rgba(20, 20, 20, 0.55)',
                        cursor: working ? 'default' : 'move',
                      }}
                      className="touch-none border border-white/90"
                    >
                      {/* Rule of thirds: the usual guide for placing a face off-centre. */}
                      <div className="pointer-events-none absolute inset-0">
                        <div className="absolute top-1/3 right-0 left-0 border-t border-white/30" />
                        <div className="absolute bottom-1/3 left-0 w-full border-t border-white/30" />
                        <div className="absolute top-0 bottom-0 left-1/3 border-l border-white/30" />
                        <div className="absolute top-0 right-1/3 bottom-0 border-l border-white/30" />
                      </div>

                      {CORNERS.map((corner) => (
                        <div
                          key={corner.id}
                          role="button"
                          tabIndex={-1}
                          aria-label={`Drag the ${corner.label} corner`}
                          onPointerDown={(event) => beginDrag(event, corner.id)}
                          onPointerMove={continueDrag}
                          onPointerUp={endDrag}
                          onPointerCancel={endDrag}
                          style={{
                            position: 'absolute',
                            // The visible square is small, but the box that catches
                            // the pointer is finger-sized and hangs outside the corner.
                            [corner.id.includes('n') ? 'top' : 'bottom']: -14,
                            [corner.id.includes('w') ? 'left' : 'right']: -14,
                            width: 36,
                            height: 36,
                            cursor: working ? 'default' : corner.cursor,
                          }}
                          className="touch-none"
                        >
                          <div
                            className="absolute size-4 rounded-[3px] border-2 border-white bg-matcha shadow"
                            style={{
                              [corner.id.includes('n') ? 'top' : 'bottom']: 10,
                              [corner.id.includes('w') ? 'left' : 'right']: 10,
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            <p className="flex items-center justify-center gap-1.5 text-center text-xs text-stone">
              <CropIcon size={14} aria-hidden="true" />
              Drag the corners to crop, or the frame to move it.
              {keptPixels.width > 0 && (
                <span className="font-mono tabular-nums">
                  {keptPixels.width}×{keptPixels.height}
                </span>
              )}
            </p>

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
                      'min-h-11 flex-1 rounded-lg border px-3 text-sm transition-[transform,border-color,color] duration-150 active:scale-[0.97] disabled:opacity-50',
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
