import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');
const SAFE_KEY_REGEX = /^[a-zA-Z0-9._-]+$/;

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function getS3Config() {
  const endpoint = process.env.S3_ENDPOINT?.trim();
  const bucket = process.env.S3_BUCKET?.trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
  const region = process.env.S3_REGION?.trim() || 'eu-west-2';

  if (endpoint && bucket && accessKeyId && secretAccessKey) {
    return { endpoint, bucket, accessKeyId, secretAccessKey, region };
  }
  return null;
}

export async function storeEvidenceObject(params: {
  buffer: Buffer;
  mimeType: string;
  prefix: 'box' | 'receipt';
}): Promise<{ objectKey: string; url: string; backend: 's3' | 'local-bucket' }> {
  const ext = MIME_EXTENSIONS[params.mimeType];
  if (!ext) {
    throw new Error('صيغة الملف غير مدعومة. يرجى رفع صورة بصيغة JPG أو PNG أو WebP.');
  }

  const objectKey = `${params.prefix}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const s3Cfg = getS3Config();

  if (s3Cfg) {
    const client = new S3Client({
      region: s3Cfg.region,
      endpoint: s3Cfg.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: s3Cfg.accessKeyId,
        secretAccessKey: s3Cfg.secretAccessKey,
      },
    });

    await client.send(
      new PutObjectCommand({
        Bucket: s3Cfg.bucket,
        Key: objectKey,
        Body: params.buffer,
        ContentType: params.mimeType,
      }),
    );

    return {
      objectKey,
      url: `/api/storage/objects/${encodeURIComponent(objectKey)}`,
      backend: 's3',
    };
  }

  await fs.mkdir(UPLOAD_ROOT, { recursive: true });
  const resolved = path.resolve(UPLOAD_ROOT, objectKey);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) {
    throw new Error('Invalid storage path.');
  }

  await fs.writeFile(resolved, params.buffer);

  return {
    objectKey,
    url: `/api/storage/objects/${encodeURIComponent(objectKey)}`,
    backend: 'local-bucket',
  };
}

export async function readEvidenceObject(
  rawKey: string,
): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (!SAFE_KEY_REGEX.test(rawKey)) {
    return null;
  }

  const ext = path.extname(rawKey).toLowerCase();
  const contentType =
    ext === '.png'
      ? 'image/png'
      : ext === '.webp'
        ? 'image/webp'
        : 'image/jpeg';

  const s3Cfg = getS3Config();
  if (s3Cfg) {
    try {
      const client = new S3Client({
        region: s3Cfg.region,
        endpoint: s3Cfg.endpoint,
        forcePathStyle: true,
        credentials: {
          accessKeyId: s3Cfg.accessKeyId,
          secretAccessKey: s3Cfg.secretAccessKey,
        },
      });
      const response = await client.send(
        new GetObjectCommand({
          Bucket: s3Cfg.bucket,
          Key: rawKey,
        }),
      );
      if (!response.Body) {
        return null;
      }
      const bytes = await response.Body.transformToByteArray();
      return {
        buffer: Buffer.from(bytes),
        contentType: response.ContentType || contentType,
      };
    } catch {
      return null;
    }
  }

  const resolved = path.resolve(UPLOAD_ROOT, rawKey);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) {
    return null;
  }

  try {
    const buffer = await fs.readFile(resolved);
    return { buffer, contentType };
  } catch {
    return null;
  }
}
