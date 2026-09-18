/** Profile reading, editing and picture management. */

import { api } from './client';
import type {
  AddPictureResponse,
  InteractionUserSummary,
  MessageResponse,
  OwnProfile,
  Profile,
  UpdateProfilePayload,
  UpdateProfileResponse,
} from '@/types/ui.types';

/**
 * The current user's own profile, including their email.
 *
 * The backend answers 200 with a null body if the user row has vanished, so this
 * is typed as nullable rather than pretending it always resolves.
 */
export function getMyProfile(signal?: AbortSignal): Promise<OwnProfile | null> {
  return api.get<OwnProfile | null>('/api/profiles/me', undefined, signal);
}

/**
 * Someone else's profile. Fetching this **records a profile visit** server-side
 * and bumps their fame rating, so don't call it for previews or prefetching -
 * only when the user genuinely opens the profile.
 *
 * Adds `hasLikedViewer` and `isConnected` describing the relationship.
 */
export function getProfileById(userId: number, signal?: AbortSignal): Promise<Profile> {
  return api.get<Profile>(`/api/profiles/${userId}`, undefined, signal);
}

/**
 * Partial update - omitted fields keep their current value.
 *
 * Two behaviours to surface in the UI:
 *  - changing `email` marks the account unverified and sends a new verification
 *    link, so the user is locked out until they click it. Warn them first.
 *  - `birthdate` is rejected with 400 if it makes the user under 18.
 */
export function updateMyProfile(payload: UpdateProfilePayload): Promise<UpdateProfileResponse> {
  return api.put<UpdateProfileResponse>('/api/profiles/me', payload);
}

/** Who visited my profile, newest first. */
export function getMyViews(signal?: AbortSignal): Promise<InteractionUserSummary[]> {
  return api.get<InteractionUserSummary[]>('/api/profiles/me/views', undefined, signal);
}

/** Who liked my profile, newest first. */
export function getMyLikes(signal?: AbortSignal): Promise<InteractionUserSummary[]> {
  return api.get<InteractionUserSummary[]>('/api/profiles/me/likes', undefined, signal);
}

/**
 * Uploads one picture. Max 5 per user, JPEG/PNG/WebP only, 5 MB limit - all
 * enforced server-side, so mirror those rules in the UI to avoid a pointless 400.
 * The first picture uploaded automatically becomes the avatar.
 */
export function uploadPicture(file: File): Promise<AddPictureResponse> {
  const formData = new FormData();
  // Field name must be exactly "picture" - that's what the multer middleware reads.
  formData.append('picture', file);
  return api.post<AddPictureResponse>('/api/profiles/me/pictures', formData);
}

/** Promotes an already-uploaded picture to be the profile picture. */
export function setAvatar(pictureId: number): Promise<MessageResponse> {
  return api.put<MessageResponse>(`/api/profiles/me/pictures/${pictureId}/avatar`);
}

/** Deletes a picture. If it was the avatar, the oldest remaining one is promoted. */
export function deletePicture(pictureId: number): Promise<MessageResponse> {
  return api.delete<MessageResponse>(`/api/profiles/me/pictures/${pictureId}`);
}

/**
 * Changing your own password while signed in.
 *
 * The current one is required: the server refuses without it, so a borrowed
 * session cannot lock the owner out of their account.
 */
export function changePassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<MessageResponse> {
  return api.put<MessageResponse>('/api/profiles/me/password', payload);
}
