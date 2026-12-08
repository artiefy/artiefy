import { Suspense } from 'react';

import { CajaAcademia } from '~/components/academy/seccion/CajaAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/finanzas/caja — recaudo del día
// por medio de pago y cierre de caja (6.7).

type Props = { params: Promise<{ slug: string }> };

export default function CajaPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => <CajaAcademia slug={academia.slug} />}
      />
    </Suspense>
  );
}
