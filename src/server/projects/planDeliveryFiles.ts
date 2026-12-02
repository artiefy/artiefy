import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import { env } from '~/env';

/** Every file delivered in a project created by Artie lives under this folder. */
export const PLAN_DELIVERY_KEY_ROOT = 'project-plan-deliveries/';

const DOWNLOAD_URL_TTL_SECONDS = 300;
const CLEANUP_TIMEOUT_MS = 8_000;

// The bucket's real region comes from the public S3 base URL: AWS_REGION may
// name another region and make S3 answer with a PermanentRedirect, as the
// guided submission upload found.
function getBucketRegion(): string {
  try {
    const host = new URL(env.NEXT_PUBLIC_AWS_S3_URL).hostname;
    const match = /\.?s3[.-]([a-z0-9-]+)\.amazonaws\.com$/i.exec(host);
    return match?.[1] ?? env.AWS_REGION;
  } catch {
    return env.AWS_REGION;
  }
}

function getS3Client() {
  return new S3Client({
    region: getBucketRegion(),
    credentials: {
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    },
  });
}

export function planDeliveryFileKey({
  projectId,
  activityId,
  userId,
  fileName,
  uploadId,
}: {
  projectId: number;
  activityId: number;
  userId: string;
  fileName: string;
  uploadId: string;
}): string {
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${PLAN_DELIVERY_KEY_ROOT}${projectId}/${activityId}/${safeUserId}/${uploadId}-${fileName}`;
}

export async function putPlanDeliveryFile({
  key,
  body,
  contentType,
  signal,
}: {
  key: string;
  body: Uint8Array;
  contentType: string;
  signal: AbortSignal;
}): Promise<void> {
  await getS3Client().send(
    new PutObjectCommand({
      Bucket: env.AWS_BUCKET_NAME,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
    { abortSignal: signal }
  );
}

/** Best effort: a file left behind is only storage, never a wrong state. */
export async function deletePlanDeliveryFile(key: string): Promise<void> {
  if (!key.startsWith(PLAN_DELIVERY_KEY_ROOT)) return;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CLEANUP_TIMEOUT_MS);
  try {
    await getS3Client().send(
      new DeleteObjectCommand({ Bucket: env.AWS_BUCKET_NAME, Key: key }),
      { abortSignal: controller.signal }
    );
  } catch (error) {
    console.error('[plan-delivery] cleanup_failed', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
  } finally {
    clearTimeout(timeout);
  }
}

/** Short-lived link that downloads the file with its original name. */
export async function getPlanDeliveryDownloadUrl(
  key: string,
  fileName: string
): Promise<string> {
  const asciiName = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
  return getSignedUrl(
    getS3Client(),
    new GetObjectCommand({
      Bucket: env.AWS_BUCKET_NAME,
      Key: key,
      ResponseContentDisposition: `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    }),
    { expiresIn: DOWNLOAD_URL_TTL_SECONDS }
  );
}
