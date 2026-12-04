/**
 * The free signup trial (see `grantSignupTrial`): `SIGNUP_TRIAL_DAYS` of
 * Premium flagged with `isTrial` in the Clerk public metadata. Pure, so the
 * project-creation gate and the agent chat quota read it the same way.
 */

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** Free Premium days granted once, when the account is created. */
export const SIGNUP_TRIAL_DAYS = 10;

/**
 * Time allowed between the account creation and the trial grant: the Clerk
 * webhook grants it at once, the default-role fallback on the first visit.
 */
const TRIAL_GRANT_GRACE_MS = DAY_IN_MS;

const BOGOTA_DATE_TIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

/**
 * Reads `subscriptionEndDate`, stored both as ISO and as
 * "yyyy-MM-dd HH:mm:ss" in Bogotá time. The latter carries no offset, so
 * Bogotá's is added.
 */
export function parseSubscriptionEndDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !value) return null;
  const date = new Date(
    BOGOTA_DATE_TIME.test(value) ? `${value.replace(' ', 'T')}-05:00` : value
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Whether the plan in effect is still the signup trial.
 *
 * Plans granted by staff (enrollments, program payments, bulk updates) used to
 * leave `isTrial` set, so the flag alone is not enough. The trial cannot end
 * later than `SIGNUP_TRIAL_DAYS` after the account was created: an end date
 * past that window belongs to a later plan, and the flag is stale. When either
 * date is unknown the flag is trusted.
 */
export function isOnSignupTrial(
  metadata: Readonly<Record<string, unknown>> | null | undefined,
  accountCreatedAt: number | null | undefined
): boolean {
  if (metadata?.isTrial !== true) return false;

  const endDate = parseSubscriptionEndDate(metadata.subscriptionEndDate);
  if (!endDate || !accountCreatedAt) return true;

  const latestTrialEnd =
    accountCreatedAt + SIGNUP_TRIAL_DAYS * DAY_IN_MS + TRIAL_GRANT_GRACE_MS;
  return endDate.getTime() <= latestTrialEnd;
}
