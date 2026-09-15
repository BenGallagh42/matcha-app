import { readFile, unlink } from 'fs/promises'

// known magic bytes (file signatures) for allowed image formats
// unique bytes sequences at the very beginning of a valid image file
const SIGNATURES: Record<string, number[]> = {
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/webp': [0x52, 0x49, 0x46, 0x46],
}

// check file's binary content against its expected magic bytes
async function checkSignature( filePath: string, mime: string ): Promise<boolean> {
  const sig = SIGNATURES[mime];

  if (!sig) {
    return false;
  }

  const buffer = await readFile(filePath);

  if (buffer.length < sig.length) {
    return false;
  }

  // checks if every expected bytes matches the buffer
  const isMatching = sig.every((byte, i) => buffer[i] === byte);
  if (!isMatching) {
    return false;
  }

  // checks for WEBP string because RIFF header is shared with .wav or .avi
  if (mime === 'image/webp') {
    return buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  }

  return true;
}

export async function validateUploadedImage( filePath: string, declaredMime: string ): Promise<boolean> {
  const isValid = await checkSignature(filePath, declaredMime);

  if (!isValid) {
    await unlink(filePath).catch(() => {});
  }

  return isValid;
}
