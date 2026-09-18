/**
 * Interest tags.
 *
 * Tags are shared across the whole site - the backend lowercases each one and
 * upserts it into a single `tags` table - and the number of tags two people share
 * is one of the three things matches are ranked on. That makes consistency matter:
 * if one person types "coding" and another types "programming", neither will ever
 * rank for the other.
 *
 * So the suggestions are not decoration. They are what makes tags actually
 * reusable: GET /api/tags returns every tag in use, and the seeded list is only
 * the fallback for when that request fails.
 */

import { useEffect, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { PlusIcon, XIcon } from '@phosphor-icons/react';
import { SUGGESTED_TAGS, normaliseTag } from '@/lib/tags';
import { getTags } from '@/api/tags.api';


const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 50;


interface TagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
  error?: string;
}

export function TagInput({ value, onChange, error }: TagInputProps) {
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  // Real tags, so a tag someone else invented can be reused rather than retyped.
  // Falls back to the seeded list if the request fails; suggestions are an aid,
  // never a blocker.
  const [suggestions, setSuggestions] = useState<string[]>([...SUGGESTED_TAGS]);

  useEffect(() => {
    const controller = new AbortController();
    getTags(controller.signal)
      .then((tags) => {
        if (tags.length > 0) setSuggestions(tags);
      })
      .catch(() => {
        /* keep the fallback */
      });
    return () => controller.abort();
  }, []);

  function addTag(raw: string) {
    const tag = normaliseTag(raw);
    setNotice(null);

    if (!tag) return;
    if (tag.length > MAX_TAG_LENGTH) {
      setNotice(`"${tag.slice(0, 20)}…" is too long. Tags can be up to ${MAX_TAG_LENGTH} characters.`);
      return;
    }
    if (value.includes(tag)) {
      setNotice(`You already have ${tag}.`);
      setDraft('');
      return;
    }
    if (value.length >= MAX_TAGS) {
      setNotice(`That is the limit of ${MAX_TAGS} tags. Remove one to add another.`);
      return;
    }

    onChange([...value, tag]);
    setDraft('');
  }

  function removeTag(tag: string) {
    setNotice(null);
    onChange(value.filter((existing) => existing !== tag));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Space commits too: the match score compares tag names for exact equality,
    // so a multi-word tag can never match anyone and only pollutes the list.
    if (event.key === 'Enter' || event.key === ',' || event.key === ' ') {
      event.preventDefault();
      addTag(draft);
      return;
    }
    // Backspace on an empty box removes the last tag, the usual behaviour.
    if (event.key === 'Backspace' && !draft && value.length > 0) {
      removeTag(value[value.length - 1]);
    }
  }

  const unusedSuggestions = suggestions.filter((tag) => !value.includes(tag));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor="tag-draft" className="text-sm font-medium text-ink">
          Interests
        </label>
        <span className="font-mono text-xs tabular-nums text-stone">
          {value.length}/{MAX_TAGS}
        </span>
      </div>

      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((tag) => (
            <li key={tag}>
              <span className="flex items-center gap-1 rounded-full bg-matcha-soft py-1 pr-1 pl-3 text-sm text-matcha-deep">
                {tag}
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  aria-label={`Remove ${tag}`}
                  className="-my-2 flex size-11 items-center justify-center rounded-full transition-colors duration-150 hover:bg-matcha/20"
                >
                  <XIcon size={13} weight="bold" aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <input
        id="tag-draft"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => draft && addTag(draft)}
        placeholder="One word per interest, then space or Enter"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'tags-error' : 'tags-hint'}
        className={[
          'min-h-11 w-full rounded-lg border bg-surface px-3.5 text-base text-ink',
          'transition-colors duration-150 placeholder:text-stone/60',
          error ? 'border-rose' : 'border-line hover:border-stone/50',
        ].join(' ')}
      />

      {unusedSuggestions.length > 0 && (
        <div className="flex flex-col gap-2">
          <p id="tags-hint" className="text-xs text-stone">
            Picking from these rather than inventing your own means more people match you.
          </p>
          <ul className="flex flex-wrap gap-2">
            {unusedSuggestions.map((tag) => (
              <li key={tag}>
                <button
                  type="button"
                  onClick={() => addTag(tag)}
                  className="flex min-h-11 items-center gap-1 rounded-full border border-line px-3 text-sm text-stone transition-[transform,color,border-color] duration-150 hover:border-matcha hover:text-matcha-deep active:scale-[0.97]"
                >
                  <PlusIcon size={12} weight="bold" aria-hidden="true" />
                  {tag}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {notice && (
        <p role="status" className="text-sm text-stone">
          {notice}
        </p>
      )}
      {error && (
        <p id="tags-error" className="text-sm text-rose">
          {error}
        </p>
      )}
    </div>
  );
}
