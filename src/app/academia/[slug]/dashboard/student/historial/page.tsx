import { Suspense } from 'react';

import { HistorialAula } from '~/components/academy/aula/HistorialAula';
import { SolicitarCertificadoAula } from '~/components/academy/aula/SolicitarCertificadoAula';
import { carteraEstudiante } from '~/server/academy/cartera';
import { historialAcademico } from '~/server/academy/historial';

import { PanelEstudiante } from '../../_components/PanelEstudiante';

// <slug>.artiefy.com/dashboard/student/historial — hoja de vida académica
// (cursos, notas, asistencia y constancias) para descargar en PDF. Sigue
// disponible aunque el estudiante tenga cuotas vencidas.

type Props = { params: Promise<{ slug: string }> };

export default function HistorialPage({ params }: Props) {
  return (
    <Suspense>
      <PanelEstudiante
        params={params}
        permitirSuspendido
        render={({ academia, cuenta }) => (
          <Historial
            slug={academia.slug}
            academyId={academia.id}
            userId={cuenta.userId}
            nombre={cuenta.name ?? cuenta.email}
            email={cuenta.email}
          />
        )}
      />
    </Suspense>
  );
}

async function Historial({
  slug,
  academyId,
  userId,
  nombre,
  email,
}: {
  slug: string;
  academyId: number;
  userId: string;
  nombre: string;
  email: string;
}) {
  const [historial, cartera] = await Promise.all([
    historialAcademico(academyId, userId),
    carteraEstudiante(academyId, userId).catch(() => null),
  ]);
  return (
    <>
      <HistorialAula
        nombre={nombre}
        email={email}
        documento={cartera?.estudiante.documento ?? null}
        historial={historial}
      />
      {/* 7.1: pedir un certificado, aun con deuda. */}
      <SolicitarCertificadoAula slug={slug} />
    </>
  );
}
