import Link from 'next/link';
import { notFound } from 'next/navigation';

import { sesionEnAcademia } from '~/app/academia/_cache/academia';
import { AsistenteAula } from '~/components/academy/aula/AsistenteAula';
import { EncabezadoAula } from '~/components/academy/aula/EncabezadoAula';
import { FondoAula } from '~/components/academy/aula/FondoAula';
import { SinAcceso } from '~/components/academy/SinAcceso';
import Footer from '~/components/estudiantes/layout/Footer';
import { GRISES_MODO_OSCURO } from '~/lib/academy/marca';
import { type Academia } from '~/server/academy/academias';
import {
  RUTA_DASHBOARD,
  type UsuarioAcademia,
} from '~/server/academy/usuarios';

import type { Route } from 'next';

/**
 * Marco del estudiante de una academia: como el área /estudiantes de Artiefy
 * (barra superior, sin el menú lateral de administración). Exige una cuenta
 * de ESTA academia; el personal la ve en vista previa.
 */
export async function PanelEstudiante({
  params,
  render,
}: {
  params: Promise<{ slug: string }>;
  render: (s: {
    academia: Academia;
    cuenta: UsuarioAcademia;
    // true: super-admin o educador viendo el área del estudiante.
    previa: boolean;
  }) => React.ReactNode;
}) {
  const sesion = await sesionEnAcademia((await params).slug);
  if (!sesion) notFound();
  const { academia, cuenta } = sesion;
  if (!cuenta) {
    return <SinAcceso academia={academia} desactivada={sesion.desactivada} />;
  }
  // Como en Artiefy, el personal puede ver el área del estudiante: en vista
  // previa (todo abierto, sin guardar avance ni entregas).
  const previa = cuenta.role !== 'estudiante';
  return (
    <div className="min-h-dvh bg-background text-white">
      {/* Constelación de fondo (fixed, z-0); el contenido va encima. */}
      <FondoAula />
      <div className="relative z-10">
        <EncabezadoAula slug={academia.slug} />
        {previa && (
          <div className="border-b border-amber-500/30 bg-amber-500/15 px-4 py-2 text-center text-sm font-medium text-amber-600">
            Vista previa del estudiante: ves todos los cursos con las clases
            abiertas. No se guarda avance ni entregas.{' '}
            <Link
              href={RUTA_DASHBOARD[cuenta.role] as Route}
              className="font-semibold underline"
            >
              Volver a mi panel
            </Link>
          </div>
        )}
        {render({ academia, cuenta, previa })}
      </div>
      <AsistenteAula slug={academia.slug} />
      {/* Mismo pie de página de Artiefy (ya usa la marca de la academia).
          Su fondo es oscuro siempre: con los grises y el blanco originales
          aunque la academia esté en modo claro. */}
      <div
        style={
          {
            ...GRISES_MODO_OSCURO,
            '--color-white': '#FFFFFF',
          } as React.CSSProperties
        }
      >
        <Footer />
      </div>
    </div>
  );
}
