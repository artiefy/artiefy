import { Suspense } from 'react';

import { AceptarAcuerdoAula } from '~/components/academy/aula/AceptarAcuerdoAula';
import { AceptarPlanAula } from '~/components/academy/aula/AceptarPlanAula';
import { EstadoCuentaAula } from '~/components/academy/aula/EstadoCuentaAula';
import { calcularCartera, recargoMora } from '~/lib/academy/cartera-calculo';
import { carteraEstudiante } from '~/server/academy/cartera';
import { reglaRecargoConTope } from '~/server/academy/cobro';
import {
  estadoAceptacion,
  terminosPlan,
} from '~/server/academy/plan-aceptacion';
import { recibosDe } from '~/server/academy/recibos';

import { PanelEstudiante } from '../../_components/PanelEstudiante';

// <slug>.artiefy.com/dashboard/student/estado-de-cuenta — cuotas, pagos y
// saldo del estudiante (solo lectura) y la aceptación en línea del plan (4.3).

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
            slug={academia.slug}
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
  slug,
  nombreAcademia,
  userId,
}: {
  academyId: number;
  slug: string;
  nombreAcademia: string;
  userId: string;
}) {
  const cartera = await carteraEstudiante(academyId, userId);
  const aceptacion = await estadoAceptacion(academyId, userId, cartera);
  const resumen = calcularCartera({
    valorPrograma: cartera.valorNeto,
    numeroCuotas: cartera.numeroCuotas,
    fechaInicio: cartera.estudiante.fechaInicio,
    programadas: cartera.programadas,
    pagos: cartera.pagos,
    fechaRetiro: cartera.retiro?.fecha,
    plan: cartera.plan,
    acuerdo: cartera.acuerdo,
  });
  // Recargo por mora (4.7), aparte del valor de las cuotas.
  const recargo = recargoMora(
    resumen.cuotas,
    await reglaRecargoConTope(academyId)
  );
  return (
    <EstadoCuentaAula
      nombreAcademia={nombreAcademia}
      programa={cartera.estudiante.programa}
      valorPrograma={cartera.valorPrograma}
      descuento={cartera.descuento}
      recargo={recargo}
      retiro={cartera.retiro}
      recibos={(await recibosDe(academyId, userId)).map((r) => ({
        ...r,
        url: `/api/academia/${slug}/recibos/${r.id}`,
      }))}
      resumen={resumen}
      aceptacion={
        <>
          {/* Acuerdo de pago propuesto por la academia (4.8). */}
          {cartera.acuerdoPropuesto && (
            <AceptarAcuerdoAula
              slug={slug}
              nombreEstudiante={cartera.estudiante.nombre}
              acuerdo={cartera.acuerdoPropuesto}
            />
          )}
          {aceptacion.cronograma.length > 0 && (
            <AceptarPlanAula
              slug={slug}
              nombreEstudiante={cartera.estudiante.nombre}
              acudiente={aceptacion.acudiente}
              terminos={terminosPlan(
                nombreAcademia,
                aceptacion.valorTotal,
                aceptacion.cronograma.length
              )}
              pendiente={aceptacion.pendiente}
              cambio={aceptacion.cambio}
              ultima={aceptacion.ultima}
            />
          )}
        </>
      }
    />
  );
}
