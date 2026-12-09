import { Suspense } from 'react';

import Link from 'next/link';

import { BotonPagarPayU } from '~/components/academy/aula/BotonPagarPayU';
import { EstadoCuentaAula } from '~/components/academy/aula/EstadoCuentaAula';
import { HistorialAula } from '~/components/academy/aula/HistorialAula';
import { calcularCartera, recargoMora } from '~/lib/academy/cartera-calculo';
import { estudiantesACargo } from '~/server/academy/acudientes';
import { carteraEstudiante } from '~/server/academy/cartera';
import { reglaRecargoConTope } from '~/server/academy/cobro';
import { historialAcademico } from '~/server/academy/historial';
import { puedePagarEnLinea } from '~/server/academy/payu';

import { PanelDeRol } from '../_components/PanelDeRol';

import type { Route } from 'next';

// <slug>.artiefy.com/dashboard/acudiente — panel del acudiente (2.6): elige
// a uno de sus estudiantes a cargo y ve su estado de cuenta (cuotas,
// saldo, recibos) y su historial académico (notas y asistencia).

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ e?: string }>;
};

export default function AcudientePage({ params, searchParams }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="acudiente"
        render={({ academia, cuenta }) => (
          <Contenido
            slug={academia.slug}
            academyId={academia.id}
            nombreAcademia={academia.nombre}
            email={cuenta.email}
            searchParams={searchParams}
          />
        )}
      />
    </Suspense>
  );
}

async function Contenido({
  slug,
  academyId,
  nombreAcademia,
  email,
  searchParams,
}: {
  slug: string;
  academyId: number;
  nombreAcademia: string;
  email: string;
  searchParams: Props['searchParams'];
}) {
  const estudiantes = await estudiantesACargo(academyId, email);
  if (!estudiantes.length) {
    return (
      <p className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center text-white/60">
        No tienes estudiantes a cargo. La academia debe registrar tu correo (
        {email}) como acudiente en la ficha del estudiante.
      </p>
    );
  }
  const { e } = await searchParams;
  // Solo uno de los suyos: nunca se usa un userId que no esté en la lista.
  const actual = estudiantes.find((x) => x.userId === e) ?? estudiantes[0]!;
  const [cartera, historial, regla, cobro] = await Promise.all([
    carteraEstudiante(academyId, actual.userId),
    historialAcademico(academyId, actual.userId),
    reglaRecargoConTope(academyId),
    puedePagarEnLinea(academyId, actual.userId).catch(() => null),
  ]);
  const resumen = calcularCartera({
    valorPrograma: cartera.valorNeto,
    numeroCuotas: cartera.numeroCuotas,
    fechaInicio: cartera.estudiante.fechaInicio,
    programadas: cartera.programadas,
    pagos: cartera.pagos,
    fechaRetiro: cartera.retiro?.fecha,
    acuerdo: cartera.acuerdo,
    plan: cartera.plan,
  });

  return (
    <div className="space-y-6">
      {estudiantes.length > 1 && (
        <nav className="flex flex-wrap gap-2">
          {estudiantes.map((x) => (
            <Link
              key={x.userId}
              href={
                `/dashboard/acudiente?e=${encodeURIComponent(x.userId)}` as Route
              }
              className={`rounded-full border px-4 py-1.5 text-sm ${
                x.userId === actual.userId
                  ? 'border-[var(--ac-primario)] bg-[var(--ac-primario)]/15 text-[var(--ac-primario)]'
                  : 'border-white/15 text-white/70 hover:bg-white/5'
              }`}
            >
              {x.nombre}
            </Link>
          ))}
        </nav>
      )}
      <EstadoCuentaAula
        nombreAcademia={nombreAcademia}
        programa={cartera.estudiante.programa}
        valorPrograma={cartera.valorPrograma}
        descuento={cartera.descuento}
        resumen={resumen}
        recargo={recargoMora(resumen.cuotas, regla)}
        retiro={cartera.retiro}
        pagar={
          cobro && (
            <BotonPagarPayU
              slug={slug}
              userId={actual.userId}
              concepto={cobro.concepto}
              monto={cobro.monto}
            />
          )
        }
      />
      <HistorialAula
        nombre={actual.nombre}
        email={actual.email}
        documento={cartera.estudiante.documento}
        historial={historial}
      />
    </div>
  );
}
