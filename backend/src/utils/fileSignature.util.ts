import { readFile, unlink } from 'fs/promises';

const SIGNATURES: Record<string, number[]> = {
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/webp': [0x52, 0x49, 0x46, 0x46],
};

async function matchesSignature(
  filePath: string,
  mime: string
): Promise<boolean> {
  const sig = SIGNATURES[mime];

  if (!sig) {
    return false;
  }

  const buf = await readFile(filePath);

  if (buf.length < sig.length) {
    return false;
  }

  const isMatching = sig.every((byte, i) => buf[i] === byte);

  if (!isMatching) {
    return false;
  }

  if (mime === 'image/webp') {
    return buf.subarray(8, 12).toString('ascii') === 'WEBP';
  }

  return true;
}

export async function validateUploadedImage(
  filePath: string,
  declaredMime: string
): Promise<boolean> {
  const isValid = await matchesSignature(filePath, declaredMime);

  if (!isValid) {
    await unlink(filePath).catch(() => {});
  }

  return isValid;
}
