import { Suspense } from 'react';

import { FacturasAcademia } from '~/components/academy/seccion/FacturasAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/finanzas/facturas — cola de
// facturación electrónica (6.6).

type Props = { params: Promise<{ slug: string }> };

export default function FacturasPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => <FacturasAcademia slug={academia.slug} />}
      />
    </Suspense>
  );
}
