/** The interest tags that actually exist, rather than a copy of the seed. */

import { api } from './client';
import type { Tag } from '@/types/ui.types';

/**
 * Every tag anyone has used, alphabetical.
 *
 * Only the names are of interest here - the ids matter to the backend's join, not
 * to a suggestion list.
 */
export function getTags(signal?: AbortSignal): Promise<string[]> {
  return api
    .get<Tag[]>('/api/tags', undefined, signal)
    .then((tags) => tags.map((tag) => tag.name));
}
