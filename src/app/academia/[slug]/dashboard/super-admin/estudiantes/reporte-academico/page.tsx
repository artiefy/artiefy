import { Suspense } from 'react';

import { ReporteAcademicoAcademia } from '~/components/academy/ReporteAcademicoAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/estudiantes/reporte-academico —
// estudiantes en riesgo, rendimiento por curso y educador, y deserción.

type Props = { params: Promise<{ slug: string }> };

export default function ReporteAcademicoPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        anchoCompleto
        render={({ academia }) => (
          <ReporteAcademicoAcademia slug={academia.slug} />
        )}
      />
    </Suspense>
  );
}
