// Validación estricta de la fecha de nacimiento del formulario de
// inscripción. Se usa en el navegador y en el servidor.
//
// Un input type="date" deja escribir años de 5 o más dígitos (20121) y
// `new Date('20121-04-13').toISOString()` los convierte en "+020121-04-13",
// que Postgres rechaza (error 22009) y tumbaba la inscripción con un 500.
// Aquí solo pasa AAAA-MM-DD real, desde 1900 y hasta hoy en Colombia. No se
// corrige ni se adivina nada: una fecha mala se rechaza.

export const MENSAJE_FECHA_NACIMIENTO =
  'La fecha de nacimiento no es válida. Verifica el día, mes y año (el año debe tener 4 dígitos y la fecha no puede ser posterior a hoy).';

export const FECHA_NACIMIENTO_MINIMA = '1900-01-01';

/** Hoy en Colombia como AAAA-MM-DD. */
export function hoyColombia(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function esFechaNacimientoValida(
  valor: unknown,
  hoy = hoyColombia()
): valor is string {
  if (typeof valor !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!m) return false;
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  if (anio < 1900 || mes < 1 || mes > 12 || dia < 1) return false;
  // Último día del mes (contempla años bisiestos).
  const diasDelMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  if (dia > diasDelMes) return false;
  // Comparación de texto: AAAA-MM-DD ordena igual que la fecha.
  return valor <= hoy;
}
