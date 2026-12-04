import { normalizeGuidedSubmissionUrl } from '~/lib/guidedActivitySubmissions';

import type { DeliveryReviewStatus } from '~/lib/projects/projectPlan';

/**
 * Deliverable of an activity in a project created by Artie (S7): written
 * text, one file or one link. Text may also go along with a file or a link
 * as a note for the Coach. Pure, so the browser and the API apply the same
 * rules.
 */

export const PLAN_DELIVERY_LIMITS = {
  maxTextLength: 8000,
  // Vercel Functions reject request bodies over 4.5 MB.
  maxFileSizeBytes: 4 * 1024 * 1024,
  maxRequestBodyBytes: 4 * 1024 * 1024 + 64 * 1024,
} as const;

export type PlanDeliveryUploadSource = 'texto' | 'archivo' | 'enlace';

/** Answer of `POST /api/projects/[id]/activities/[activityId]/plan-delivery`. */
export type PlanDeliveryResponse =
  | { ok: true; reviewStatus: DeliveryReviewStatus; feedback: string | null }
  | { ok: false; error: string };

export type PlanDeliveryCheck =
  | {
      ok: true;
      source: PlanDeliveryUploadSource;
      text: string | null;
      url: string | null;
    }
  | { ok: false; error: string };

export function checkPlanDelivery({
  text,
  url,
  hasFile,
}: {
  text: string;
  url: string;
  hasFile: boolean;
}): PlanDeliveryCheck {
  const trimmedText = text.trim();
  const trimmedUrl = url.trim();

  if (trimmedText.length > PLAN_DELIVERY_LIMITS.maxTextLength) {
    return {
      ok: false,
      error: 'El texto puede tener hasta 8.000 caracteres.',
    };
  }

  let normalizedUrl: string | null = null;
  if (trimmedUrl) {
    normalizedUrl = normalizeGuidedSubmissionUrl(trimmedUrl);
    if (!normalizedUrl) {
      return {
        ok: false,
        error: 'El enlace debe empezar con http:// o https://.',
      };
    }
  }

  if (hasFile && normalizedUrl) {
    return {
      ok: false,
      error: 'Entrega un archivo o un enlace, no los dos a la vez.',
    };
  }

  const source: PlanDeliveryUploadSource | null = hasFile
    ? 'archivo'
    : normalizedUrl
      ? 'enlace'
      : trimmedText
        ? 'texto'
        : null;

  if (!source) {
    return {
      ok: false,
      error: 'Escribe tu entrega, sube un archivo o pega un enlace.',
    };
  }

  return {
    ok: true,
    source,
    text: trimmedText || null,
    url: normalizedUrl,
  };
}
