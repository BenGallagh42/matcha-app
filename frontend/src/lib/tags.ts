/**
 * Fallback suggestions.
 *
 * Real tags now come from `GET /api/tags`; this list is only used if that request
 * fails, so the tag field is never left with nothing to offer.
 *
 * Suggestions matter more than they look: the backend counts shared tags by
 * joining on tag id, and shared tag count is one of the three things matches are
 * ranked on. Two people who type "coding" and "programming" share nothing.
 */
export const SUGGESTED_TAGS = [
  'art',
  'coding',
  'coffee',
  'fitness',
  'gaming',
  'music',
  'photography',
  'reading',
  'travel',
  'vegan',
] as const;

/** Matches what the backend does before storing, so what you see is what is saved. */
export function normaliseTag(raw: string): string {
  return raw.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
}

/** The viewer's own tags first, then everything else, with no duplicates. */
export function tagChoices(myTags: string[]): string[] {
  return [...new Set([...myTags, ...SUGGESTED_TAGS])];
}
