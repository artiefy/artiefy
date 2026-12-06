import { Suspense } from 'react';

import { ReporteCarteraAcademia } from '~/components/academy/ReporteCarteraAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/finanzas/cartera — reporte de
// cartera de la academia (vencida por edades, filtros y Excel).

type Props = { params: Promise<{ slug: string }> };

export default function ReporteCarteraPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        anchoCompleto
        render={({ academia }) => (
          <ReporteCarteraAcademia slug={academia.slug} />
        )}
      />
    </Suspense>
  );
}
