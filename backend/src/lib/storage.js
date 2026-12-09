import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getEnv, getProviderCapabilities } from '@placepilot/backend/config/env';
import { AppError } from '@placepilot/backend/lib/errors';

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

const ALLOWED_DOCUMENT_TYPES = {
  'application/pdf': {
    extensions: ['.pdf'],
    // %PDF-
    magic: (buf) => buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-',
  },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    extensions: ['.docx'],
    // ZIP PK\x03\x04 signature for OOXML DOCX
    magic: (buf) => buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04,
  },
};

const WORKSPACE_STORAGE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../.storage'
);

function getLocalStorageRoot() {
  return process.env.LOCAL_STORAGE_DIR
    ? path.resolve(process.env.LOCAL_STORAGE_DIR)
    : WORKSPACE_STORAGE_ROOT;
}

function getS3Client() {
  const env = getEnv();
  return new S3Client({
    region: env.S3_REGION || 'auto',
    ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT, forcePathStyle: true } : {}),
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    },
  });
}

/**
 * Validates file upload size, extension, declared MIME type, and actual binary magic bytes.
 * Also executes a malware scan hook if FEATURE_VIRUS_SCAN_WEBHOOK is configured, or heuristic checks.
 */
export async function validateUploadedDocument({ fileName, mimeType, buffer }) {
  if (!fileName || typeof fileName !== 'string') {
    throw new AppError('File name is required', 400, 'INVALID_FILE');
  }
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError('Uploaded file is empty', 400, 'INVALID_FILE');
  }
  if (buffer.length > MAX_DOCUMENT_BYTES) {
    throw new AppError('File exceeds maximum allowed size of 5 MB', 400, 'FILE_TOO_LARGE');
  }

  const baseName = path.basename(path.win32.basename(fileName));
  const ext = path.extname(baseName).toLowerCase();
  const cleanName = `${path.basename(baseName, path.extname(baseName)).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 130)}${ext}`;
  const rule = Object.hasOwn(ALLOWED_DOCUMENT_TYPES, mimeType) ? ALLOWED_DOCUMENT_TYPES[mimeType] : null;

  if (!rule || !rule.extensions.includes(ext)) {
    throw new AppError('Only PDF and DOCX files are permitted', 400, 'UNSUPPORTED_FILE_TYPE');
  }

  if (!rule.magic(buffer)) {
    throw new AppError('File binary signature does not match declared document type', 400, 'INVALID_FILE_SIGNATURE');
  }

  // Basic active-content / macro / embedded script heuristic for PDFs
  if (ext === '.pdf') {
    const headSample = buffer.subarray(0, Math.min(buffer.length, 65536)).toString('latin1');
    if (/\/JavaScript\b|\/JS\b|\/Launch\b/i.test(headSample)) {
      throw new AppError('Documents containing embedded executable scripts are rejected', 400, 'UNSAFE_FILE_CONTENT');
    }
  }

  const scanWebhook = process.env.FEATURE_VIRUS_SCAN_WEBHOOK;
  if (scanWebhook) {
    const res = await fetch(scanWebhook, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream', 'x-file-name': cleanName },
      body: buffer,
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw new AppError('Document failed malware scanning', 400, 'MALWARE_SCAN_REJECTED');
    }
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  return { cleanName, ext, sha256, sizeBytes: buffer.length };
}

export async function putPrivateObject({ userId, folder = 'resumes', cleanName, mimeType, buffer }) {
  const caps = getProviderCapabilities();
  const env = getEnv();
  const key = `users/${userId}/${folder}/${Date.now()}-${crypto.randomUUID()}-${cleanName}`;

  if (caps.s3) {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
        Metadata: { uploadedBy: userId },
      })
    );
    return { storageKey: key, storageProvider: 's3' };
  }

  if (process.env.VERCEL === '1' || process.env.REQUIRE_REMOTE_STORAGE === 'true') {
    throw new AppError('Private object storage (S3/R2) is not configured for serverless deployment', 500, 'STORAGE_NOT_CONFIGURED');
  }

  const fullPath = path.resolve(getLocalStorageRoot(), key);
  const rootPath = getLocalStorageRoot();
  if (!fullPath.startsWith(rootPath + path.sep)) {
    throw new AppError('Invalid storage path', 400, 'INVALID_PATH');
  }
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, buffer);
  return { storageKey: key, storageProvider: 'local-private' };
}

export async function getPrivateObjectSignedUrl({ storageKey, storageProvider, expiresInSeconds = 120 }) {
  const caps = getProviderCapabilities();
  const env = getEnv();

  if (storageProvider === 's3') {
    if (!caps.s3) throw new AppError('Private object storage is unavailable', 503, 'STORAGE_UNAVAILABLE');
    const client = getS3Client();
    return getSignedUrl(
      client,
      new GetObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: storageKey,
        ResponseContentDisposition: 'attachment',
        ResponseCacheControl: 'private, no-store',
      }),
      { expiresIn: expiresInSeconds }
    );
  }

  // Local private storage uses an authenticated, short-lived HMAC signed API download token
  const exp = Date.now() + expiresInSeconds * 1000;
  const sig = crypto
    .createHmac('sha256', env.BETTER_AUTH_SECRET)
    .update(`${storageKey}:${exp}`)
    .digest('hex');
  return `/api/v1/files/download?key=${encodeURIComponent(storageKey)}&exp=${exp}&sig=${sig}`;
}

export async function readLocalPrivateObject({ storageKey, exp, sig }) {
  const env = getEnv();
  if (!storageKey || typeof exp !== 'string' || !/^\d{13}$/.test(exp) ||
      typeof sig !== 'string' || !/^[a-f0-9]{64}$/.test(sig)) {
    throw new AppError('Invalid signed file parameters', 400, 'INVALID_SIGNATURE');
  }
  if (Date.now() > Number(exp)) {
    throw new AppError('Signed file link has expired', 403, 'LINK_EXPIRED');
  }
  const expected = crypto
    .createHmac('sha256', env.BETTER_AUTH_SECRET)
    .update(`${storageKey}:${exp}`)
    .digest('hex');
  if (!crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'))) {
    throw new AppError('Invalid file signature', 403, 'INVALID_SIGNATURE');
  }

  const fullPath = path.resolve(getLocalStorageRoot(), storageKey);
  const rootPath = getLocalStorageRoot();
  if (!fullPath.startsWith(rootPath + path.sep)) {
    throw new AppError('Forbidden path access', 403, 'FORBIDDEN');
  }
  return fs.readFile(fullPath);
}

export async function deletePrivateObject({ storageKey, storageProvider }) {
  const caps = getProviderCapabilities();
  const env = getEnv();
  if (!storageKey) return;

  if (storageProvider === 's3') {
    if (!caps.s3) throw new AppError('Private object storage is unavailable', 503, 'STORAGE_UNAVAILABLE');
    const client = getS3Client();
    await client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: storageKey }));
    return;
  }

  const fullPath = path.resolve(getLocalStorageRoot(), storageKey);
  const rootPath = getLocalStorageRoot();
  if (fullPath.startsWith(rootPath + path.sep)) {
    await fs.unlink(fullPath).catch(() => {});
  }
}
