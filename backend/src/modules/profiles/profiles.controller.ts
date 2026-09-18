import { Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { validateUploadedImage } from '../../utils/fileSignature.util';
import { parseParamId } from '../../utils/parseParamId.util';
import * as profilesService from './profiles.service';
import * as picturesService from './pictures.service';
import * as interactionsService from '../interactions/interactions.service';

export async function handleGetMyProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const profile = await profilesService.getProfileByUserId(userId);
  res.json(profile);
}

export async function handleGetProfileById(req: AuthenticatedRequest, res: Response): Promise<void> {
  const targetUserId = parseParamId(req.params.userId || req.params.id);
  if (isNaN(targetUserId)) {
    res.status(400).json({ error: 'Invalid user ID' });
    return;
  }

  const currentUserId = req.user!.userId;
  const profile = await profilesService.getProfileByUserId(targetUserId, currentUserId);

  if (!profile) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  if (currentUserId !== targetUserId) {
    await interactionsService.logProfileView(currentUserId, targetUserId);
  }

  res.json(profile);
}

export async function handleUpdateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.userId;
  await profilesService.updateProfile(userId, req.body);
  const updatedProfile = await profilesService.getProfileByUserId(userId);
  res.json({ message: 'Profile updated successfully', profile: updatedProfile });
}

export async function handleAddPicture(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.userId;
  if (!req.file) {
    res.status(400).json({ error: 'No image file uploaded' });
    return;
  }

  const isValidImage = await validateUploadedImage(req.file.path, req.file.mimetype);
  if (!isValidImage) {
    res.status(400).json({ error: 'Invalid image file. Content does not match the declared type.' });
    return;
  }

  const imageUrl = `/uploads/${req.file.filename}`;
  const picture = await picturesService.addPicture(userId, imageUrl);
  res.status(201).json({ message: 'Picture uploaded successfully', picture });
}

export async function handleSetAvatar(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const pictureId = parseParamId(req.params.id);

  if (isNaN(pictureId)) {
    res.status(400).json({ error: 'Invalid picture ID' });
    return;
  }

  await picturesService.setAvatarPicture(userId, pictureId);
  res.json({ message: 'Profile picture updated successfully' });
}

export async function handleDeletePicture(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const pictureId = parseParamId(req.params.id);

  if (isNaN(pictureId)) {
    res.status(400).json({ error: 'Invalid picture ID' });
    return;
  }

  await picturesService.deletePicture(userId, pictureId);
  res.json({ message: 'Picture deleted successfully' });
}

export async function handleGetProfileViews(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const views = await profilesService.getProfileViews(userId);
  res.json(views);
}

export async function handleGetProfileLikes(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.userId;
  const likes = await profilesService.getProfileLikes(userId);
  res.json(likes);
}

export async function handleChangePassword(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { currentPassword, newPassword } = req.body ?? {};
  await profilesService.changePassword(req.user!.userId, currentPassword, newPassword);
  res.json({ message: 'Password updated successfully' });
}
