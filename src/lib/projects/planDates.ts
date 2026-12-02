const shortDate = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** "2 dic" from YYYY-MM-DD. Pure: reads the date, never the clock. */
export function formatPlanDate(isoDate: string): string {
  const date = new Date(`${isoDate}T12:00:00Z`);
  return Number.isNaN(date.getTime())
    ? isoDate
    : shortDate.format(date).replace('.', '');
}

/** "2 dic – 15 dic" from two YYYY-MM-DD dates; '' when either is missing. */
export function formatPlanRange(
  startDate?: string | null,
  endDate?: string | null
): string {
  if (!startDate || !endDate) return '';
  return `${formatPlanDate(startDate)} – ${formatPlanDate(endDate)}`;
}

const dateTime = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Bogota',
});

/** "2 dic, 3:40 p. m." in Bogotá from an ISO timestamp; '' when invalid. */
export function formatPlanDateTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  return Number.isNaN(date.getTime())
    ? ''
    : dateTime.format(date).replace('.', '');
}
