/**
 * The list of profiles you are currently walking through.
 *
 * The profile page only knows the id in its URL, so on its own it cannot offer
 * "next" or "previous" — it has no idea which list you arrived from, in which
 * order, under which filters. Browse and search record the ids they are showing,
 * and the profile page reads them back.
 *
 * sessionStorage rather than router state: it survives a reload and a direct
 * paste of the URL, and it dies with the tab, which is exactly the lifetime of
 * "the list I am currently looking through".
 */

const KEY = 'matcha.browseList';

export interface BrowseList {
  /** Where it came from, so a stale list from the other page is not reused. */
  source: 'browse' | 'search';
  ids: number[];
}

export function rememberBrowseList(source: BrowseList['source'], ids: number[]): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ source, ids }));
  } catch {
    // Private mode or storage disabled: the arrows simply will not appear.
  }
}

export function readBrowseList(): BrowseList | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BrowseList>;
    if (!Array.isArray(parsed.ids) || !parsed.ids.every((id) => typeof id === 'number')) return null;
    if (parsed.source !== 'browse' && parsed.source !== 'search') return null;
    return { source: parsed.source, ids: parsed.ids };
  } catch {
    return null;
  }
}

/** The ids either side of `current`, or null at the ends and when it is not in the list. */
export function neighbours(current: number): { previous: number | null; next: number | null } {
  const list = readBrowseList();
  const empty = { previous: null, next: null };
  if (!list) return empty;

  const index = list.ids.indexOf(current);
  if (index === -1) return empty;

  return {
    previous: index > 0 ? list.ids[index - 1] : null,
    next: index < list.ids.length - 1 ? list.ids[index + 1] : null,
  };
}
