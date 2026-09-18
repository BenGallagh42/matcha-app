/**
 * Likes, blocks and reports.
 *
 * Tony's placeholder files didn't include this module, but these are their own
 * route group (/api/interactions) so they get their own file.
 */

import { api } from './client';
import type {
  InteractionUserSummary,
  LikeResponse,
  MessageResponse,
  ReportResponse,
} from '@/types/ui.types';

/**
 * Likes a profile. `isMatch` is true when they had already liked us, which means
 * the two are now connected and chat opens up.
 *
 * Fails with 400 when the current user has no profile picture, or when either
 * side has blocked the other. Disable the button and explain, rather than
 * letting the user discover it through an error.
 */
export function likeUser(userId: number): Promise<LikeResponse> {
  return api.post<LikeResponse>(`/api/interactions/like/${userId}`);
}

/** Removes the like. If they were connected, this breaks the match and closes chat. */
export function unlikeUser(userId: number): Promise<MessageResponse> {
  return api.delete<MessageResponse>(`/api/interactions/like/${userId}`);
}

/**
 * Blocks a user: hides them from browsing and deletes the likes in both
 * directions, so any existing match is destroyed.
 *
 * Unblocking restores visibility but NOT the deleted likes - the match is gone
 * for good. Worth confirming with the user before blocking a connection.
 */
export function blockUser(userId: number): Promise<MessageResponse> {
  return api.post<MessageResponse>(`/api/interactions/block/${userId}`);
}

/** Lifts a block. Note this does not restore likes that blocking destroyed. */
export function unblockUser(userId: number): Promise<MessageResponse> {
  return api.delete<MessageResponse>(`/api/interactions/block/${userId}`);
}

/** Everyone the current user has blocked, for a "manage blocked users" screen. */
export function getBlockedUsers(signal?: AbortSignal): Promise<InteractionUserSummary[]> {
  return api.get<InteractionUserSummary[]>('/api/interactions/blocks', undefined, signal);
}

/** Reports a fake account. Reason is optional; the backend defaults it. */
export function reportUser(userId: number, reason?: string): Promise<ReportResponse> {
  return api.post<ReportResponse>(`/api/interactions/report/${userId}`, reason ? { reason } : undefined);
}
