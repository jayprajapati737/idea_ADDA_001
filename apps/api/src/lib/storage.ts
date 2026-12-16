import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { hmacSha256, sha256, timingSafeEqualHex } from './crypto.js';
import { AppError } from './errors.js';

const s3Client =
  env.STORAGE_DRIVER === 's3'
    ? new S3Client({
        region: env.S3_REGION,
        ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT } : {}),
        forcePathStyle: env.S3_FORCE_PATH_STYLE,
        credentials: {
          accessKeyId: env.S3_ACCESS_KEY_ID,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY,
        },
      })
    : null;

const EXECUTABLE_SIGNATURES = [
  Buffer.from([0x4d, 0x5a]), // MZ (Windows PE/EXE/DLL)
  Buffer.from([0x7f, 0x45, 0x4c, 0x46]), // ELF
  Buffer.from([0xfe, 0xed, 0xfa, 0xce]), // Mach-O
  Buffer.from([0xcf, 0xfa, 0xed, 0xfe]), // Mach-O 64
  Buffer.from('#!/'), // Shell script
  Buffer.from('<?php'), // PHP script
];

export interface ScanResult {
  clean: boolean;
  reason?: string;
  checksumSha256: string;
}

export function scanFileBuffer(buffer: Buffer, mimeType: string): ScanResult {
  const checksumSha256 = sha256(buffer);
  for (const sig of EXECUTABLE_SIGNATURES) {
    if (buffer.subarray(0, sig.length).equals(sig)) {
      return {
        clean: false,
        reason: 'Executable or script payload detected and blocked by security policy.',
        checksumSha256,
      };
    }
  }

  if (mimeType === 'application/pdf' && !buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
    return {
      clean: false,
      reason: 'File header does not match valid PDF signature.',
      checksumSha256,
    };
  }

  return { clean: true, checksumSha256 };
}

export async function uploadPrivateMaterial(
  key: string,
  buffer: Buffer,
  contentType: string
): Promise<void> {
  if (env.STORAGE_DRIVER === 's3' && s3Client) {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: env.S3_BUCKET_PRIVATE,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        ACL: 'private',
      })
    );
    return;
  }

  const target = path.resolve(env.LOCAL_STORAGE_ROOT, 'private', key);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, buffer);
}

export async function uploadPublicCover(
  key: string,
  buffer: Buffer,
  contentType: string
): Promise<string> {
  if (env.STORAGE_DRIVER === 's3' && s3Client) {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: env.S3_BUCKET_PUBLIC,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      })
    );
    if (env.S3_ENDPOINT) {
      return `${env.S3_ENDPOINT.replace(/\/$/, '')}/${env.S3_BUCKET_PUBLIC}/${key}`;
    }
    return `https://${env.S3_BUCKET_PUBLIC}.s3.${env.S3_REGION}.amazonaws.com/${key}`;
  }

  const target = path.resolve(env.LOCAL_STORAGE_ROOT, 'public', key);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, buffer);
  return `${env.API_URL.replace(/\/$/, '')}/public-assets/${key}`;
}

export async function deletePrivateMaterial(key: string): Promise<void> {
  if (env.STORAGE_DRIVER === 's3' && s3Client) {
    await s3Client.send(
      new DeleteObjectCommand({
        Bucket: env.S3_BUCKET_PRIVATE,
        Key: key,
      })
    );
    return;
  }
  const target = path.resolve(env.LOCAL_STORAGE_ROOT, 'private', key);
  await fs.rm(target, { force: true });
}

export async function getSignedMaterialDownloadUrl(params: {
  storageKey: string;
  originalName: string;
  buyerId: string;
  ttlSeconds?: number;
}): Promise<{ url: string; expiresAt: string }> {
  const ttl = params.ttlSeconds ?? env.SIGNED_URL_TTL_SECONDS;
  const expiresAtEpoch = Math.floor(Date.now() / 1000) + ttl;
  const expiresAt = new Date(expiresAtEpoch * 1000).toISOString();

  if (env.STORAGE_DRIVER === 's3' && s3Client) {
    const command = new GetObjectCommand({
      Bucket: env.S3_BUCKET_PRIVATE,
      Key: params.storageKey,
      ResponseContentDisposition: `attachment; filename="${encodeURIComponent(params.originalName)}"`,
    });
    const url = await getSignedUrl(s3Client, command, { expiresIn: ttl });
    return { url, expiresAt };
  }

  const payload = `${params.storageKey}|${params.buyerId}|${expiresAtEpoch}`;
  const sig = hmacSha256(env.JWT_ACCESS_SECRET, payload);
  const query = new URLSearchParams({
    key: params.storageKey,
    buyerId: params.buyerId,
    exp: String(expiresAtEpoch),
    name: params.originalName,
    sig,
  });
  return {
    url: `${env.API_URL.replace(/\/$/, '')}/api/v1/delivery/signed-download?${query.toString()}`,
    expiresAt,
  };
}

export function verifyLocalSignedDownload(params: {
  storageKey: string;
  buyerId: string;
  exp: string;
  sig: string;
}): string {
  const expNum = Number(params.exp);
  if (!Number.isFinite(expNum) || expNum < Math.floor(Date.now() / 1000)) {
    throw new AppError(403, 'SIGNED_URL_EXPIRED', 'Download link has expired. Request a new link.');
  }
  const expected = hmacSha256(
    env.JWT_ACCESS_SECRET,
    `${params.storageKey}|${params.buyerId}|${expNum}`
  );
  if (!timingSafeEqualHex(expected, params.sig)) {
    throw new AppError(403, 'INVALID_SIGNATURE', 'Invalid download signature.');
  }

  const resolvedRoot = path.resolve(env.LOCAL_STORAGE_ROOT, 'private');
  const resolvedTarget = path.resolve(resolvedRoot, params.storageKey);
  if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    throw new AppError(400, 'INVALID_KEY', 'Invalid storage key');
  }
  return resolvedTarget;
}
