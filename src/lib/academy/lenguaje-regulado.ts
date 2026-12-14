// Lenguaje regulado (requisito 7.6). Las academias de educación para el
// trabajo y cursos libres no otorgan títulos de la educación formal: estos
// términos no se aceptan en nombres de certificado, tipos de certificado ni
// tipos de certificación. Se usa en cliente y servidor.

const RESERVADOS: [RegExp, string][] = [
  [/certificaci[oó]n profesional/i, 'certificación profesional'],
  [/t[ií]tulo profesional/i, 'título profesional'],
  [/t[eé]cnico profesional/i, 'técnico profesional'],
  [/\btecn[oó]log[oa]\b/i, 'tecnólogo'],
  [/\bprofesional en\b/i, 'profesional en'],
  [/\blicenciad[oa]\b|\blicenciatura\b/i, 'licenciado / licenciatura'],
  [/\bpregrado\b/i, 'pregrado'],
  [/\bposgrado\b|\bpostgrado\b/i, 'posgrado'],
  [/\bespecializaci[oó]n\b|\bespecialista en\b/i, 'especialización'],
  [/\bmaestr[ií]a\b|\bmag[ií]ster\b/i, 'maestría / magíster'],
  [/\bdoctorado\b/i, 'doctorado'],
  [/\bbachiller(ato)?\b/i, 'bachiller'],
  [/\bingenier[oa] (en|de)\b/i, 'ingeniero'],
];

/** Término reservado que aparece en el texto, o null si no hay ninguno. */
export function terminoReservado(texto: string | null | undefined) {
  if (!texto) return null;
  return RESERVADOS.find(([re]) => re.test(texto))?.[1] ?? null;
}

export const mensajeReservado = (termino: string) =>
  `«${termino}» es un título de la educación formal: no se puede usar en un certificado de esta academia (usa, por ejemplo, «Certificado de aptitud ocupacional» o «Constancia de asistencia»).`;
