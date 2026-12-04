import { type NextRequest, NextResponse } from 'next/server';

import { auth } from '@clerk/nextjs/server';
import { randomUUID } from 'node:crypto';

import {
  getGuidedSubmissionFileError,
  sanitizeGuidedSubmissionDisplayName,
  sanitizeGuidedSubmissionFilename,
} from '~/lib/guidedActivitySubmissions';
import {
  type DeliveryReviewInput,
  MAX_REVIEWED_FILE_TEXT,
} from '~/lib/projects/deliveryReview';
import {
  checkPlanDelivery,
  PLAN_DELIVERY_LIMITS,
  type PlanDeliveryResponse,
} from '~/lib/projects/planDelivery';
import {
  getPlanActivityForDelivery,
  getPlanDeliveryFile,
  rejectPlanDelivery,
  savePlanDelivery,
} from '~/server/projects/planDeliveries';
import {
  deletePlanDeliveryFile,
  getPlanDeliveryDownloadUrl,
  planDeliveryFileKey,
  putPlanDeliveryFile,
} from '~/server/projects/planDeliveryFiles';
import { approveDeliveryAndAdvance } from '~/server/projects/projectPlanProgress';
import { reviewPlanDelivery } from '~/server/projects/reviewPlanDelivery';
import { ratelimit } from '~/server/ratelimit/ratelimit';
import { hasValidGuidedSubmissionFileSignature } from '~/server/services/guided-projects/validateGuidedSubmissionFileContent';

interface RouteParams {
  params: Promise<{ id: string; activityId: string }>;
}

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);
const TEXT_EXTENSIONS = new Set(['txt', 'csv']);

const respondWithError = (
  error: string,
  status: number,
  headers?: HeadersInit
) =>
  NextResponse.json<PlanDeliveryResponse>(
    { ok: false, error },
    { status, headers }
  );

const parsePositiveInteger = (value: string) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

function hasStrictSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return false;
  try {
    const originUrl = new URL(origin);
    return (
      originUrl.origin === request.nextUrl.origin &&
      originUrl.host.toLowerCase() === host.toLowerCase()
    );
  } catch {
    return false;
  }
}

const extensionOf = (name: string) =>
  name.split('.').pop()?.toLowerCase() ?? '';

/**
 * Hands in the deliverable of an activity in a project created by Artie
 * (S7) and has the Coach review it against the expected result. Approved:
 * the activity is completed and the plan moves on. Not approved: it stays in
 * progress with the Coach feedback. Only the person who created the project
 * may deliver.
 */
export async function POST(request: NextRequest, context: RouteParams) {
  if (!hasStrictSameOrigin(request)) {
    return respondWithError('Origen de solicitud no permitido.', 403);
  }

  const { id, activityId: activityIdParam } = await context.params;
  const projectId = parsePositiveInteger(id);
  const activityId = parsePositiveInteger(activityIdParam);
  if (!projectId || !activityId) {
    return respondWithError('Proyecto o actividad inválidos.', 400);
  }

  const { userId } = await auth();
  if (!userId) return respondWithError('Inicia sesión para entregar.', 401);

  try {
    const limit = await ratelimit.limit(`plan-delivery:${userId}`);
    if (!limit.success) {
      const retryAfter = Math.max(
        1,
        Math.ceil((limit.reset - Date.now()) / 1000)
      );
      return respondWithError(
        'Hiciste muchas entregas seguidas. Espera un momento y vuelve a intentarlo.',
        429,
        { 'Retry-After': String(retryAfter) }
      );
    }
  } catch {
    return respondWithError(
      'No pudimos recibir la entrega ahora. Intenta de nuevo en un momento.',
      503
    );
  }

  const access = await getPlanActivityForDelivery({
    projectId,
    activityId,
    userId,
  });
  if (!access.ok) return respondWithError(access.error, access.status);
  const { activity } = access;

  const contentLength = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(contentLength) || contentLength <= 0) {
    return respondWithError('La solicitud debe indicar su tamaño.', 411);
  }
  if (contentLength > PLAN_DELIVERY_LIMITS.maxRequestBodyBytes) {
    return respondWithError('La entrega puede pesar hasta 4 MB.', 413);
  }
  if (
    !request.headers.get('content-type')?.startsWith('multipart/form-data;')
  ) {
    return respondWithError('No se pudo leer la entrega.', 400);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return respondWithError('No se pudo leer la entrega.', 400);
  }

  const textValue = formData.get('text');
  const urlValue = formData.get('url');
  const fileValue = formData.get('file');
  const file =
    fileValue instanceof File && fileValue.size > 0 ? fileValue : null;

  const check = checkPlanDelivery({
    text: typeof textValue === 'string' ? textValue : '',
    url: typeof urlValue === 'string' ? urlValue : '',
    hasFile: file !== null,
  });
  if (!check.ok) return respondWithError(check.error, 400);

  let upload: {
    key: string;
    name: string;
    bytes: Uint8Array;
    extension: string;
    contentType: string;
  } | null = null;
  if (file) {
    if (file.size > PLAN_DELIVERY_LIMITS.maxFileSizeBytes) {
      return respondWithError('El archivo puede pesar hasta 4 MB.', 400);
    }
    const fileError = getGuidedSubmissionFileError(file);
    if (fileError) return respondWithError(fileError, 400);

    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      return respondWithError('No se pudo leer el archivo.', 400);
    }
    if (!hasValidGuidedSubmissionFileSignature(file, bytes)) {
      return respondWithError(
        'El contenido del archivo no coincide con su tipo.',
        400
      );
    }

    const name = sanitizeGuidedSubmissionDisplayName(file.name);
    upload = {
      key: planDeliveryFileKey({
        projectId,
        activityId,
        userId,
        fileName: sanitizeGuidedSubmissionFilename(name),
        uploadId: randomUUID(),
      }),
      name,
      bytes,
      extension: extensionOf(name),
      contentType: file.type.toLowerCase(),
    };

    try {
      await putPlanDeliveryFile({
        key: upload.key,
        body: upload.bytes,
        contentType: upload.contentType,
        signal: request.signal,
      });
    } catch (error) {
      console.error('[plan-delivery] upload_failed', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      await deletePlanDeliveryFile(upload.key);
      return respondWithError(
        'No se pudo subir el archivo. Intenta de nuevo.',
        502
      );
    }
  }

  let deliveredAt: Date | null;
  try {
    deliveredAt = await savePlanDelivery(activity, userId, {
      source: check.source,
      text: check.text,
      url: check.url,
      file: upload ? { key: upload.key, name: upload.name } : null,
    });
  } catch (error) {
    console.error('[plan-delivery] save_failed', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
    if (upload) await deletePlanDeliveryFile(upload.key);
    return respondWithError(
      'No se pudo guardar la entrega. Intenta de nuevo.',
      500
    );
  }

  if (!deliveredAt) {
    if (upload) await deletePlanDeliveryFile(upload.key);
    return respondWithError('Esta actividad ya está completada.', 409);
  }

  if (activity.previousFileKey && activity.previousFileKey !== upload?.key) {
    await deletePlanDeliveryFile(activity.previousFileKey);
  }

  const reviewInput: DeliveryReviewInput = {
    projectTitle: activity.projectTitle,
    objectiveTitle: activity.objectiveTitle,
    activityTitle: activity.title,
    activityDescription: activity.description,
    expectedResult: activity.expectedResult,
    text: check.text,
    url: check.url,
    fileName: upload?.name ?? null,
    fileText:
      upload && TEXT_EXTENSIONS.has(upload.extension)
        ? new TextDecoder()
            .decode(upload.bytes)
            .slice(0, MAX_REVIEWED_FILE_TEXT)
        : null,
    imageDataUrl:
      upload && IMAGE_EXTENSIONS.has(upload.extension)
        ? `data:${upload.contentType};base64,${Buffer.from(upload.bytes).toString('base64')}`
        : null,
  };

  const review = await reviewPlanDelivery(reviewInput);
  if (!review) {
    return NextResponse.json<PlanDeliveryResponse>(
      { ok: true, reviewStatus: 'pendiente', feedback: null },
      { status: 202 }
    );
  }

  try {
    if (review.approved) {
      await approveDeliveryAndAdvance({
        projectId,
        activityId,
        userId,
        feedback: review.feedback,
        deliveredAt,
      });
    } else {
      await rejectPlanDelivery(activity, userId, review, deliveredAt);
    }
  } catch (error) {
    console.error('[plan-delivery] review_save_failed', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
    return NextResponse.json<PlanDeliveryResponse>(
      { ok: true, reviewStatus: 'pendiente', feedback: null },
      { status: 202 }
    );
  }

  return NextResponse.json<PlanDeliveryResponse>({
    ok: true,
    reviewStatus: review.approved ? 'aprobada' : 'rechazada',
    feedback: review.feedback,
  });
}

/** Downloads the delivered file; only for the person who created the project. */
export async function GET(_request: NextRequest, context: RouteParams) {
  const { id, activityId: activityIdParam } = await context.params;
  const projectId = parsePositiveInteger(id);
  const activityId = parsePositiveInteger(activityIdParam);
  if (!projectId || !activityId) {
    return respondWithError('Proyecto o actividad inválidos.', 400);
  }

  const { userId } = await auth();
  if (!userId)
    return respondWithError('Inicia sesión para ver la entrega.', 401);

  const file = await getPlanDeliveryFile({ projectId, activityId, userId });
  if (!file) return respondWithError('Esta entrega no tiene archivo.', 404);

  const url = await getPlanDeliveryDownloadUrl(file.key, file.name);
  return NextResponse.redirect(url, 302);
}
