'use client';

import type {
  ArtieChatMode,
  ArtieProjectDraft,
} from '~/lib/agents/artieActions';
import {
  type ArtieCreationResult,
  createProjectFromArtie,
} from '~/lib/projects/createProjectFromArtie';

/**
 * A project Artie drafted for someone who was not signed in. Nothing can be
 * saved without an account, so the draft waits in this browser through
 * sign-in or sign-up and is created in the account right after, so the
 * person lands on their project instead of losing it.
 */
interface PendingArtieDraft {
  draft: ArtieProjectDraft;
  fallbackMode: ArtieChatMode | null;
  savedAt: number;
  /**
   * Creation key of the chat card the draft came from. Claiming under the
   * card's own key means that card later finds the project instead of
   * creating it a second time.
   */
  key?: string;
}

const PENDING_STORAGE_KEY = 'artiefy.artie-pending-project';

/** A draft left unclaimed this long belongs to another visit. */
const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * A brand-new account gets its trial from the Clerk webhook, which can land
 * a few seconds after the session exists. Until then the plan gate refuses,
 * so the claim waits for it quietly before creating anything.
 */
const ACCESS_ATTEMPTS = 6;
const ACCESS_RETRY_MS = 1500;

const isChatMode = (value: unknown): value is ArtieChatMode =>
  value === 'guided' || value === 'copilot';

export function savePendingArtieDraft(
  draft: ArtieProjectDraft,
  fallbackMode: ArtieChatMode | null,
  key?: string
): void {
  try {
    const pending: PendingArtieDraft = {
      draft,
      fallbackMode,
      savedAt: Date.now(),
      key,
    };
    window.localStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(pending));
  } catch {
    // Storage blocked: the draft only lives in the open chat.
  }
}

/** Reads and removes the pending draft, so only one caller claims it. */
function takePendingArtieDraft(): PendingArtieDraft | null {
  try {
    const raw = window.localStorage.getItem(PENDING_STORAGE_KEY);
    if (!raw) return null;
    window.localStorage.removeItem(PENDING_STORAGE_KEY);

    const parsed = JSON.parse(raw) as Partial<PendingArtieDraft> | null;
    if (
      !parsed ||
      typeof parsed.savedAt !== 'number' ||
      Date.now() - parsed.savedAt > PENDING_MAX_AGE_MS
    ) {
      return null;
    }
    const draft = parsed.draft;
    if (
      !draft ||
      typeof draft.titulo !== 'string' ||
      !Array.isArray(draft.objetivos)
    ) {
      return null;
    }
    return {
      draft,
      fallbackMode: isChatMode(parsed.fallbackMode)
        ? parsed.fallbackMode
        : null,
      savedAt: parsed.savedAt,
      key: typeof parsed.key === 'string' ? parsed.key : undefined,
    };
  } catch {
    return null;
  }
}

/** Puts a draft back when the session is not usable yet. */
function restorePendingArtieDraft(pending: PendingArtieDraft) {
  try {
    window.localStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(pending));
  } catch {
    // Storage blocked: nothing more to keep.
  }
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

async function waitForCreationAccess() {
  for (let attempt = 0; attempt < ACCESS_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch('/api/projects/creation-access');
      const data = (await response.json()) as { allowed?: boolean };
      if (data.allowed) return;
    } catch {
      // Network hiccup: the creation itself still asks and explains.
      return;
    }
    await wait(ACCESS_RETRY_MS);
  }
}

/**
 * Creates the pending draft in the account that just signed in, if there is
 * one. Returns null when nothing was waiting. Call it only with a session.
 */
export async function claimPendingArtieDraft(): Promise<ArtieCreationResult | null> {
  const pending = takePendingArtieDraft();
  if (!pending) return null;

  await waitForCreationAccess();

  try {
    const result = await createProjectFromArtie(pending.draft, {
      key: pending.key ?? `artie-pending:${pending.savedAt}`,
      fallbackMode: pending.fallbackMode,
    });
    if (result.status === 'needs_account') restorePendingArtieDraft(pending);
    return result;
  } catch {
    return {
      status: 'error',
      message: 'No pudimos guardar el proyecto que armaste con Artie.',
    };
  }
}
