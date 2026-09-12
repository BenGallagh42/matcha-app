/**
 * Someone's photos, profile picture first.
 *
 * One large image with thumbnails underneath rather than a carousel that moves on
 * its own: this is content to look at, not a slideshow to sit through.
 */

import { useState } from 'react';
import type { Picture } from '@/types/ui.types';

export function PhotoGallery({ pictures, name }: { pictures: Picture[]; name: string }) {
  // Profile picture first, then the rest in upload order.
  const ordered = [...pictures].sort(
    (a, b) => Number(b.isProfilePicture) - Number(a.isProfilePicture)
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const active = ordered[activeIndex];

  if (ordered.length === 0) {
    return (
      <div className="flex aspect-[4/5] items-center justify-center rounded-xl bg-matcha-soft">
        <span className="font-display text-6xl text-matcha-deep/40">
          {name.charAt(0).toUpperCase()}
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="aspect-[4/5] overflow-hidden rounded-xl bg-matcha-soft">
        <img
          src={active.url}
          alt={`${name}, photo ${activeIndex + 1} of ${ordered.length}`}
          className="size-full object-cover"
        />
      </div>

      {ordered.length > 1 && (
        <ul className="grid grid-cols-5 gap-2">
          {ordered.map((picture, index) => (
            <li key={picture.id}>
              <button
                type="button"
                onClick={() => setActiveIndex(index)}
                aria-label={`Show photo ${index + 1}`}
                aria-current={index === activeIndex}
                className={[
                  'aspect-square w-full overflow-hidden rounded-lg border-2',
                  'transition-[transform,border-color] duration-150 active:scale-[0.97]',
                  index === activeIndex ? 'border-matcha' : 'border-transparent opacity-70',
                ].join(' ')}
              >
                <img src={picture.url} alt="" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
