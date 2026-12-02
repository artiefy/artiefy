/**
 * Opening lines of the Coach when a person works an activity of a project
 * created by Artie (S9): brief, with the activity's expected result, and no
 * exaggerated phrases.
 */

interface GreetingActivity {
  title: string;
  expectedResult: string;
}

/** "Un mensaje con…" → "un mensaje con…", keeping acronyms such as "MVP". */
function asClause(sentence: string): string {
  const text = sentence.trim().replace(/[.\s]+$/u, '');
  if (!text) return '';
  const [first = '', second = ''] = text;
  return second && second === second.toUpperCase() && /\p{L}/u.test(second)
    ? text
    : `${first.toLowerCase()}${text.slice(1)}`;
}

/** First message when the person opens the Coach to build the activity. */
export function buildActivityGreeting(
  activity: GreetingActivity,
  firstName: string | null
): string {
  const hello = firstName?.trim() ? `Hola, ${firstName.trim()}.` : 'Hola.';
  const goal = asClause(activity.expectedResult);
  return goal
    ? `${hello} Vamos con «${activity.title}»: la meta es ${goal}. ¿Por dónde quieres empezar?`
    : `${hello} Vamos con «${activity.title}». ¿Por dónde quieres empezar?`;
}

/** First message when the person asks the Coach how to do the activity. */
export function howToActivityGreeting(activity: GreetingActivity): string {
  const goal = asClause(activity.expectedResult);
  return goal
    ? `Te ayudo con «${activity.title}». Para darla por completada necesitas ${goal}. Cuéntame qué tienes hasta ahora y te propongo los pasos.`
    : `Te ayudo con «${activity.title}». Cuéntame qué tienes hasta ahora y te propongo los pasos.`;
}
