import {
  calcularCartera,
  type EstadoMora,
  estadoMoraPorDias,
  hoyBogota,
} from '~/lib/academy/cartera-calculo';
import { type AcademyRole } from '~/server/db/schema';

import { type Academia, ErrorAcademia } from './academias';
import { cuentaDeAcademia } from './autorizacion';
import { carteraEstudiante } from './cartera';
import { configuracionMora } from './configuracion';
import { estadoSuscripcion } from './suscripcion';
import { type UsuarioAcademia } from './usuarios';

import 'server-only';

// Estado de mora del estudiante de una academia (requisitos 5.1, 5.4–5.6 y
// 5.8), calculado al momento desde su cartera: días desde la cuota vencida
// más antigua → al día / en gracia / restringido / suspendido. Una prórroga
// (datos.prorroga_hasta) lo deja al día hasta esa fecha.
//
// Restringido: aviso fijo y sin inscripción a cursos nuevos.
// Suspendido: sin aulas, clases ni tareas; quedan estado de cuenta, perfil
// (notas y constancias) y certificados. Nunca se retienen notas ni
// certificados por deuda (7.1).

export interface MoraEstudiante {
  estado: EstadoMora;
  diasMora: number;
  vencido: number;
  prorrogaHasta: string | null;
}

const AL_DIA: MoraEstudiante = {
  estado: 'al_dia',
  diasMora: 0,
  vencido: 0,
  prorrogaHasta: null,
};

export async function moraEstudiante(
  academyId: number,
  cuenta: Pick<UsuarioAcademia, 'userId' | 'role'>
): Promise<MoraEstudiante> {
  if (cuenta.role !== 'estudiante') return AL_DIA;
  try {
    const [c, config] = await Promise.all([
      carteraEstudiante(academyId, cuenta.userId),
      configuracionMora(academyId),
    ]);
    if (!c.valorPrograma) return AL_DIA;
    const hoy = hoyBogota();
    const r = calcularCartera(
      {
        valorPrograma: c.valorNeto,
        numeroCuotas: c.numeroCuotas,
        fechaInicio: c.estudiante.fechaInicio,
        programadas: c.programadas,
        pagos: c.pagos,
        fechaRetiro: c.retiro?.fecha,
        plan: c.plan,
        acuerdo: c.acuerdo,
      },
      hoy
    );
    const prorroga = c.prorrogaHasta;
    if (prorroga && prorroga >= hoy) {
      return { ...AL_DIA, vencido: r.vencido, prorrogaHasta: prorroga };
    }
    return {
      estado: estadoMoraPorDias(r.diasMora, config),
      diasMora: r.diasMora,
      vencido: r.vencido,
      prorrogaHasta: null,
    };
  } catch (error) {
    // La mora nunca debe tumbar el aula: si no se puede calcular, al día.
    console.error('[ACADEMIAS] no se pudo calcular la mora:', error);
    return AL_DIA;
  }
}

/**
 * cuentaDeAcademia para las APIs del aula del estudiante: además rechaza
 * (403) al estudiante suspendido por mora, o también al restringido cuando
 * `bloquearDesde` es 'restringido' (inscribirse a cursos nuevos).
 */
export async function cuentaDelAula(
  slug: string,
  roles: readonly AcademyRole[],
  bloquearDesde: 'suspendido' | 'restringido' = 'suspendido'
): Promise<{ academia: Academia; cuenta: UsuarioAcademia }> {
  const s = await cuentaDeAcademia(slug, roles);
  // Academia suspendida con Artiefy (5.9): aviso neutral, sin hablar de
  // deudas.
  if (
    !s.academia.esArtiefy &&
    (await estadoSuscripcion(s.academia.id)).estado === 'suspendida'
  ) {
    throw new ErrorAcademia(
      'La plataforma de la academia no está disponible por ahora. Tus datos están seguros; comunícate con la academia.',
      403
    );
  }
  const mora = await moraEstudiante(s.academia.id, s.cuenta);
  if (mora.estado === 'suspendido') {
    throw new ErrorAcademia(
      'Tu acceso está suspendido por cuotas vencidas. Revisa tu estado de cuenta o comunícate con la academia.',
      403
    );
  }
  if (bloquearDesde === 'restringido' && mora.estado === 'restringido') {
    throw new ErrorAcademia(
      'Tienes cuotas vencidas: ponte al día para inscribirte en cursos nuevos.',
      403
    );
  }
  return s;
}
