/**
 * Up to five photos, one of them the profile picture.
 *
 * Unlike the rest of the profile form, these save the moment they are chosen:
 * uploads go to their own endpoint, and holding files in memory until a final
 * submit would mean a failed save loses them all.
 *
 * The limits mirrored here - five photos, JPEG/PNG/WebP, 5 MB - are enforced by
 * multer server-side. Checking them first means the user gets a specific
 * explanation instead of a rejected request.
 */

import { useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { PencilSimpleIcon, PlusIcon, StarIcon, TrashIcon } from '@phosphor-icons/react';
import * as profilesApi from '@/api/profiles.api';
import { ApiError } from '@/api/client';
import { PhotoEditor } from '@/components/PhotoEditor';
import type { Picture } from '@/types/ui.types';

const MAX_PICTURES = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Checks what the server will check, so a rejection is explained before it happens. */
function rejectionReason(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    const kind = file.type || 'an unrecognised type';
    return `"${file.name}" is ${kind}. Photos must be JPEG, PNG or WebP.`;
  }
  if (file.size > MAX_BYTES) {
    const megabytes = (file.size / 1024 / 1024).toFixed(1);
    return `"${file.name}" is ${megabytes} MB. The limit is 5 MB.`;
  }
  return null;
}

interface PendingPhoto {
  file: File;
  /** Set when the user is re-editing a photo already on the server, rather than adding one. */
  replaces: Picture | null;
}

interface PhotoManagerProps {
  pictures: Picture[];
  /** Called after any change, so the parent can refresh the profile. */
  onChanged: () => Promise<void> | void;
}

export function PhotoManager({ pictures, onChanged }: PhotoManagerProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Removing the only photo hides the profile everywhere, so it asks first. */
  const [confirmingLast, setConfirmingLast] = useState(false);
  const [draggingOver, setDraggingOver] = useState(false);
  /**
   * Drag events fire on children too, so a plain boolean drops the highlight the
   * moment the pointer crosses one of the photos inside the zone. Counting
   * enter/leave pairs keeps it lit until the pointer really leaves.
   */
  const dragDepth = useRef(0);
  /**
   * Chosen files wait here to be framed, one at a time. Nothing is uploaded until
   * the editor hands back a result, so what lands on the server is always what
   * the user saw in the frame.
   */
  const [queue, setQueue] = useState<PendingPhoto[]>([]);
  const [batchSize, setBatchSize] = useState(0);

  const isLastPhoto = pictures.length === 1;
  const remaining = MAX_PICTURES - pictures.length;
  const hasAvatar = pictures.some((picture) => picture.isProfilePicture);

  function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError(null);

    // Reachable by dropping onto a full grid, where there is no Add button left
    // to hide. Without it the count below reads "You can add 0 more photos".
    if (remaining === 0) {
      setError(`You already have ${MAX_PICTURES} photos. Delete one to make room.`);
      return;
    }

    const chosen = Array.from(files).slice(0, remaining);
    if (files.length > remaining) {
      setError(
        `You can add ${remaining} more photo${remaining === 1 ? '' : 's'}. Only the first ${chosen.length} will be uploaded.`
      );
    }

    const accepted: File[] = [];
    for (const file of chosen) {
      const reason = rejectionReason(file);
      if (reason) {
        setError(reason);
        continue;
      }
      accepted.push(file);
    }

    // Reset so choosing the same file twice still fires a change event. Safe to do
    // now: the queue holds its own references from here on.
    if (fileInput.current) fileInput.current.value = '';
    setQueue(accepted.map((file) => ({ file, replaces: null })));
    setBatchSize(accepted.length);
  }

  /**
   * Reopens a photo that is already on the server. There is no endpoint that
   * rewrites one in place, so the edit is an upload plus a delete - see
   * uploadEdited for why the order depends on how full the grid is.
   */
  async function editExisting(picture: Picture) {
    setBusy(true);
    setError(null);
    try {
      // Same origin: /uploads is proxied by Vite, so the canvas is not tainted
      // and can still be exported.
      const response = await fetch(picture.url);
      if (!response.ok) {
        throw new Error(`That photo could not be loaded back for editing (${response.status}).`);
      }
      const blob = await response.blob();
      const file = new File([blob], `photo-${picture.id}.jpg`, {
        type: blob.type || 'image/jpeg',
      });
      setQueue([{ file, replaces: picture }]);
      setBatchSize(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That photo could not be opened for editing.');
    } finally {
      setBusy(false);
    }
  }

  /** Called with the framed result, not the file that was picked off disk. */
  async function uploadEdited(edited: File) {
    const pending = queue[0];
    if (!pending) return;

    setBusy(true);
    setError(null);
    try {
      const replacing = pending.replaces;

      if (replacing && pictures.length >= MAX_PICTURES) {
        // A full grid leaves no room to hold both, and the server refuses a sixth,
        // so the original has to go first.
        await profilesApi.deletePicture(replacing.id);
        const added = await profilesApi.uploadPicture(edited);
        // Deleting the profile picture makes the server promote the oldest photo,
        // so the badge has to be put back where it belongs.
        if (replacing.isProfilePicture) await profilesApi.setAvatar(added.picture.id);
      } else {
        const added = await profilesApi.uploadPicture(edited);
        if (replacing) {
          // Move the badge before the delete, otherwise that same promotion fires
          // and lands it on an unrelated photo.
          if (replacing.isProfilePicture) await profilesApi.setAvatar(added.picture.id);
          await profilesApi.deletePicture(replacing.id);
        }
      }

      await onChanged();
      setQueue((current) => current.slice(1));
    } catch (err) {
      // The photo stays at the head of the queue so the editor keeps the framing
      // and the error can be answered by retrying rather than starting over.
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'The upload failed and gave no reason.'
      );
    } finally {
      setBusy(false);
    }
  }

  function cancelBatch() {
    setQueue([]);
    setBatchSize(0);
    setError(null);
  }

  async function makeAvatar(pictureId: number) {
    setBusy(true);
    setError(null);
    try {
      await profilesApi.setAvatar(pictureId);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not set that as your profile picture.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(pictureId: number) {
    setBusy(true);
    setError(null);
    try {
      await profilesApi.deletePicture(pictureId);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete that photo.');
    } finally {
      setBusy(false);
    }
  }

  /** Dragging selected text or a link across the grid is not an upload. */
  function carriesFiles(event: DragEvent<HTMLUListElement>) {
    return Array.from(event.dataTransfer.types).includes('Files');
  }

  function handleDragEnter(event: DragEvent<HTMLUListElement>) {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    dragDepth.current += 1;
    setDraggingOver(true);
  }

  function handleDragOver(event: DragEvent<HTMLUListElement>) {
    if (!carriesFiles(event)) return;
    // Both this and the drop handler must preventDefault, or the browser leaves
    // the page and opens the dropped file on its own.
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }

  function handleDragLeave(event: DragEvent<HTMLUListElement>) {
    if (!carriesFiles(event)) return;
    dragDepth.current -= 1;
    if (dragDepth.current <= 0) {
      dragDepth.current = 0;
      setDraggingOver(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLUListElement>) {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDraggingOver(false);
    void handleFiles(event.dataTransfer.files);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-ink">Photos</span>
        <span className="font-mono text-xs tabular-nums text-stone">
          {pictures.length}/{MAX_PICTURES}
        </span>
      </div>

      <p className="text-xs text-stone">
        Drop photos here or use Add. JPEG, PNG or WebP, up to 5 MB each. You frame and adjust each
        one before it is sent. Your profile picture is the one people see first - and you cannot
        like anyone until you have one.
      </p>

      {confirmingLast && (
        <div role="alert" className="rounded-lg border border-rose/30 bg-rose-soft p-3">
          <p className="text-sm font-medium text-rose">Remove your only photo?</p>
          <p className="mt-1 text-sm text-rose/90">
            Without a profile picture you cannot like anyone and cannot browse suggestions, until you
            add one back. Adding a replacement first avoids the gap.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmingLast(false)}
              className="min-h-11 rounded-md border border-line bg-surface px-3 text-sm text-ink transition-transform duration-150 active:scale-[0.97]"
            >
              Keep it
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmingLast(false);
                void remove(pictures[0].id);
              }}
              className="min-h-11 rounded-md bg-rose px-3 text-sm font-medium text-white transition-transform duration-150 active:scale-[0.97]"
            >
              Remove anyway
            </button>
          </div>
        </div>
      )}

      <ul
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={[
          // The dashed border is always there, transparent until a drag starts, so
          // lighting it up does not shift the grid underneath.
          'grid grid-cols-3 gap-3 rounded-xl border-2 border-dashed p-2 transition-colors duration-150 sm:grid-cols-4',
          draggingOver ? 'border-matcha bg-matcha-soft' : 'border-transparent',
        ].join(' ')}
      >
        {pictures.map((picture) => (
          <li key={picture.id} className="relative">
            <div
              className={[
                'aspect-square overflow-hidden rounded-lg border-2 bg-matcha-soft',
                picture.isProfilePicture ? 'border-matcha' : 'border-transparent',
              ].join(' ')}
            >
              <img
                src={picture.url}
                alt={picture.isProfilePicture ? 'Your profile picture' : 'One of your photos'}
                className="size-full object-cover"
              />
            </div>

            {picture.isProfilePicture && (
              <span className="absolute top-1 left-1 rounded-full bg-matcha px-2 py-0.5 text-[10px] font-medium text-white">
                Profile
              </span>
            )}

            <div className="mt-1.5 flex gap-1">
              <button
                type="button"
                onClick={() => void editExisting(picture)}
                disabled={busy}
                aria-label="Edit this photo"
                className="flex min-h-11 flex-1 items-center justify-center rounded-md border border-line text-stone transition-[transform,color] duration-150 hover:text-matcha-deep active:scale-[0.97] disabled:opacity-50"
              >
                <PencilSimpleIcon size={15} aria-hidden="true" />
              </button>
              {!picture.isProfilePicture && (
                <button
                  type="button"
                  onClick={() => void makeAvatar(picture.id)}
                  disabled={busy}
                  aria-label="Use as profile picture"
                  className="flex min-h-11 flex-1 items-center justify-center rounded-md border border-line text-stone transition-[transform,color] duration-150 hover:text-matcha-deep active:scale-[0.97] disabled:opacity-50"
                >
                  <StarIcon size={15} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  isLastPhoto && !confirmingLast ? setConfirmingLast(true) : void remove(picture.id)
                }
                disabled={busy}
                aria-label="Delete this photo"
                className="flex min-h-11 flex-1 items-center justify-center rounded-md border border-line text-stone transition-[transform,color] duration-150 hover:text-rose active:scale-[0.97] disabled:opacity-50"
              >
                <TrashIcon size={15} aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}

        {remaining > 0 && (
          <li>
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={busy}
              className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line text-stone transition-[transform,border-color,color] duration-150 hover:border-matcha hover:text-matcha-deep active:scale-[0.97] disabled:opacity-50"
            >
              <PlusIcon size={22} aria-hidden="true" />
              <span className="text-xs">{busy ? 'Uploading…' : 'Add'}</span>
            </button>
          </li>
        )}
      </ul>

      <input
        ref={fileInput}
        type="file"
        accept={ACCEPTED_TYPES.join(',')}
        multiple
        onChange={(event) => void handleFiles(event.target.files)}
        className="sr-only"
      />

      {pictures.length > 0 && !hasAvatar && (
        <p role="status" className="text-sm text-stone">
          Pick one of these as your profile picture using the star.
        </p>
      )}

      {/* Hidden while the editor is up: it shows the same message in the dialog. */}
      {error && queue.length === 0 && (
        <p role="alert" className="rounded-lg bg-rose-soft px-3 py-2 text-sm text-rose">
          {error}
        </p>
      )}

      {queue.length > 0 && (
        <PhotoEditor
          // Remounts per photo, so a new file starts from an unrotated, unfiltered state.
          key={`${queue[0].file.name}-${queue[0].file.lastModified}-${batchSize - queue.length}`}
          file={queue[0].file}
          replacing={queue[0].replaces !== null}
          index={batchSize - queue.length}
          total={batchSize}
          busy={busy}
          error={error}
          onCancel={cancelBatch}
          onConfirm={(edited) => void uploadEdited(edited)}
        />
      )}
    </div>
  );
}
