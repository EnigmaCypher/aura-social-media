import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { UPLOAD_DIR } from './db.js';
import { HttpError } from './utils.js';

const TYPES = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (req, file, cb) => {
    const name = `${Date.now().toString(36)}-${crypto.randomBytes(8).toString('hex')}${TYPES[file.mimetype]}`;
    cb(null, name);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 10, fieldSize: 64 * 1024 },
  fileFilter: (req, file, cb) => {
    if (TYPES[file.mimetype]) cb(null, true);
    else cb(new HttpError(400, 'Only JPG, PNG, GIF or WEBP images are allowed'));
  },
});

/** Checks the file's magic bytes so only real images are kept. */
export async function assertImage(file) {
  if (!file) return;
  const handle = await fs.promises.open(file.path, 'r');
  try {
    const buf = Buffer.alloc(12);
    await handle.read(buf, 0, 12, 0);
    const ok =
      (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) ||
      buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) ||
      buf.subarray(0, 4).toString('ascii') === 'GIF8' ||
      (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP');
    if (!ok) throw new HttpError(400, 'That file does not look like a valid image');
  } finally {
    await handle.close();
  }
}

export const fileUrl = (file) => (file ? `/uploads/${file.filename}` : null);

export function discardFile(file) {
  if (file?.path) fs.promises.unlink(file.path).catch(() => {});
}

/** Deletes a previously stored upload by its public URL. */
export function removeUpload(url) {
  if (typeof url === 'string' && url.startsWith('/uploads/')) {
    fs.promises.unlink(path.join(UPLOAD_DIR, path.basename(url))).catch(() => {});
  }
}
