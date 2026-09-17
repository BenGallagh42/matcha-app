/**
 * Up to five photos, one of them the profile picture.
 *
 * Unlike the rest of the profile form, these save the moment they are chosen:
 * uploads go to their own endpoint, and holding files in memory until a final
 * submit would mean a failed save loses them all.
 *
 * The limits mirrored here — five photos, JPEG/PNG/WebP, 5 MB — are enforced by
 * multer server-side. Checking them first means the user gets a specific
 * explanation instead of a rejected request.
 */

import { useRef, useState } from 'react';
import { PlusIcon, StarIcon, TrashIcon } from '@phosphor-icons/react';
import * as profilesApi from '@/api/profiles.api';
import { ApiError } from '@/api/client';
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

  const isLastPhoto = pictures.length === 1;
  const remaining = MAX_PICTURES - pictures.length;
  const hasAvatar = pictures.some((picture) => picture.isProfilePicture);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError(null);

    const chosen = Array.from(files).slice(0, remaining);
    if (files.length > remaining) {
      setError(
        `You can add ${remaining} more photo${remaining === 1 ? '' : 's'}. Only the first ${chosen.length} will be uploaded.`
      );
    }

    setBusy(true);
    try {
      for (const file of chosen) {
        const reason = rejectionReason(file);
        if (reason) {
          setError(reason);
          continue;
        }
        await profilesApi.uploadPicture(file);
      }
      await onChanged();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'The upload failed and gave no reason.'
      );
    } finally {
      setBusy(false);
      // Reset so choosing the same file twice still fires a change event.
      if (fileInput.current) fileInput.current.value = '';
    }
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

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-ink">Photos</span>
        <span className="font-mono text-xs tabular-nums text-stone">
          {pictures.length}/{MAX_PICTURES}
        </span>
      </div>

      <p className="text-xs text-stone">
        JPEG, PNG or WebP, up to 5 MB each. Your profile picture is the one people see first — and
        you cannot like anyone until you have one.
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

      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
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

      {error && (
        <p role="alert" className="rounded-lg bg-rose-soft px-3 py-2 text-sm text-rose">
          {error}
        </p>
      )}
    </div>
  );
}
