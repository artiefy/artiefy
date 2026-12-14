import { Suspense } from 'react';

import { InicioAula } from '~/components/academy/aula/InicioAula';
import { inicioEstudiante, programasEstudiante } from '~/server/academy/aula';
import { idsDestacados } from '~/server/academy/destacados';

import { PanelEstudiante } from '../../_components/PanelEstudiante';

// <slug>.artiefy.com/dashboard/student/catalogo — catálogo del estudiante (como
// /estudiantes de Artiefy): sus cursos con progreso y el catálogo.

type Props = { params: Promise<{ slug: string }> };

export default function CatalogoEstudiantePage({ params }: Props) {
  return (
    <Suspense>
      <PanelEstudiante
        params={params}
        render={({ academia, cuenta, previa }) => (
          <Inicio
            previa={previa}
            academyId={academia.id}
            userId={cuenta.userId}
            nombre={cuenta.name?.split(' ')[0] ?? 'bienvenido'}
          />
        )}
      />
    </Suspense>
  );
}

async function Inicio({
  previa,
  academyId,
  userId,
  nombre,
}: {
  previa: boolean;
  academyId: number;
  userId: string;
  nombre: string;
}) {
  const [datos, programas, marcados] = await Promise.all([
    inicioEstudiante(academyId, userId, previa),
    programasEstudiante(academyId),
    idsDestacados(academyId),
  ]);
  return (
    <InicioAula
      nombre={nombre}
      datos={datos}
      programas={programas}
      topIds={marcados.top}
    />
  );
}
