import { Suspense } from 'react';

import { EstadoCuentaAula } from '~/components/academy/aula/EstadoCuentaAula';
import { calcularCartera } from '~/lib/academy/cartera-calculo';
import { carteraEstudiante } from '~/server/academy/cartera';

import { PanelEstudiante } from '../../_components/PanelEstudiante';

// <slug>.artiefy.com/dashboard/student/estado-de-cuenta — cuotas, pagos y
// saldo del estudiante (solo lectura).

type Props = { params: Promise<{ slug: string }> };

export default function EstadoDeCuentaPage({ params }: Props) {
  return (
    <Suspense>
      <PanelEstudiante
        params={params}
        permitirSuspendido
        render={({ academia, cuenta }) => (
          <EstadoDeCuenta
            academyId={academia.id}
            nombreAcademia={academia.nombre}
            userId={cuenta.userId}
          />
        )}
      />
    </Suspense>
  );
}

async function EstadoDeCuenta({
  academyId,
  nombreAcademia,
  userId,
}: {
  academyId: number;
  nombreAcademia: string;
  userId: string;
}) {
  const cartera = await carteraEstudiante(academyId, userId);
  const resumen = calcularCartera({
    valorPrograma: cartera.valorPrograma,
    numeroCuotas: cartera.numeroCuotas,
    fechaInicio: cartera.estudiante.fechaInicio,
    programadas: cartera.programadas,
    pagos: cartera.pagos,
  });
  return (
    <EstadoCuentaAula
      nombreAcademia={nombreAcademia}
      programa={cartera.estudiante.programa}
      valorPrograma={cartera.valorPrograma}
      resumen={resumen}
    />
  );
}
