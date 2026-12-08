import { desc, eq } from 'drizzle-orm';

import { db } from '~/server/db';
import { academyContratos } from '~/server/db/schema';

import { type Academia, ErrorAcademia } from './academias';
import { registrarLog } from './logs';

import 'server-only';

// Contrato entre Artiefy y cada academia (requisito 7.4). La academia es
// responsable del tratamiento de los datos de sus estudiantes y Artiefy es
// el encargado. Hasta que el super-admin de la academia acepta los términos
// de servicio y el acuerdo de tratamiento de datos, su panel no se puede
// usar. La academia propia de Artiefy no lo necesita.

export const VERSION_CONTRATO = '2026-12';

export function textoContrato(academia: string) {
  return [
    'TÉRMINOS DE SERVICIO',
    `1. Artiefy presta a ${academia} el servicio de plataforma educativa en la nube (aulas, matrículas, cartera, certificados y reportes) bajo su propio subdominio y marca.`,
    '2. La academia es la única responsable de su oferta educativa, de las licencias y registros que exige la ley (incluido el registro de sus programas de educación para el trabajo), de sus precios y del cobro a sus estudiantes. El dinero de los estudiantes llega a las cuentas de la academia.',
    '3. La academia mantiene al día su suscripción con Artiefy. En mora, Artiefy puede limitar las funciones de gestión, pero nunca borra los datos y la exportación sigue disponible.',
    '4. La academia puede exportar todos sus datos en cualquier momento y llevarse la información al terminar el servicio.',
    '',
    'ACUERDO DE TRATAMIENTO DE DATOS PERSONALES (Ley 1581 de 2012 y Decreto 1074 de 2015)',
    `5. ${academia} es la RESPONSABLE del tratamiento de los datos personales de sus estudiantes, acudientes, educadores y usuarios. Artiefy actúa como ENCARGADA del tratamiento por cuenta de la academia.`,
    '6. Artiefy trata los datos solo para prestar el servicio y según las instrucciones de la academia; no los vende, no los cede a terceros y no los usa para fines propios.',
    '7. La academia obtiene la autorización previa, expresa e informada de los titulares (y de los acudientes en el caso de menores) y publica su política de tratamiento en su subdominio.',
    '8. Artiefy aplica medidas de seguridad (control de acceso por academia, cifrado en tránsito, copias de seguridad y registro de auditoría) y avisa a la academia de cualquier incidente que afecte sus datos.',
    '9. Las consultas y reclamos de los titulares los atiende la academia dentro de los plazos legales (10 días hábiles para consultas y 15 para reclamos); Artiefy le da las herramientas para hacerlo.',
    '10. Al terminar el servicio, Artiefy entrega los datos a la academia y luego los suprime, salvo lo que la ley obligue a conservar.',
  ].join('\n');
}

export async function contratoVigente(academyId: number) {
  const fila = await db
    .select({
      version: academyContratos.version,
      nombre: academyContratos.nombre,
      createdAt: academyContratos.createdAt,
    })
    .from(academyContratos)
    .where(eq(academyContratos.academyId, academyId))
    .orderBy(desc(academyContratos.createdAt))
    .limit(1)
    // SQL pendiente: no se exige (no hay dónde guardarlo).
    .catch(() => null);
  if (fila === null) return { exigible: false as const, aceptado: null };
  const f = fila[0];
  return {
    exigible: true as const,
    aceptado:
      f && f.version === VERSION_CONTRATO
        ? { ...f, createdAt: f.createdAt.toISOString() }
        : null,
  };
}

/** ¿El panel de la academia debe pedir aceptar el contrato? */
export async function contratoPendiente(academia: Academia) {
  if (academia.esArtiefy) return false;
  const c = await contratoVigente(academia.id);
  return c.exigible && !c.aceptado;
}

export async function aceptarContrato(
  academia: Academia,
  userId: string,
  entrada: {
    nombre: unknown;
    documento: unknown;
    cargo: unknown;
    ip: string | null;
  }
) {
  const texto = (v: unknown, max: number) =>
    typeof v === 'string' ? v.trim().slice(0, max) : '';
  const nombre = texto(entrada.nombre, 200);
  const documento = texto(entrada.documento, 40);
  if (nombre.length < 3 || !documento) {
    throw new ErrorAcademia(
      'Escribe el nombre y el documento de quien acepta en nombre de la academia.'
    );
  }
  await db.insert(academyContratos).values({
    academyId: academia.id,
    version: VERSION_CONTRATO,
    terminos: textoContrato(academia.nombre),
    aceptadoPor: userId,
    nombre,
    documento,
    cargo: texto(entrada.cargo, 120) || null,
    ip: entrada.ip?.slice(0, 100) ?? null,
  });
  await registrarLog(
    academia.id,
    'Contrato con Artiefy aceptado',
    `Versión ${VERSION_CONTRATO} por ${nombre} (${documento})`
  );
}
