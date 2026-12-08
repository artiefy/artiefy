import { Suspense } from 'react';

import { PlanesPagoAcademia } from '~/components/academy/seccion/PlanesPagoAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/finanzas/planes — plantillas de
// plan de pago (4.2).

type Props = { params: Promise<{ slug: string }> };

export default function PlanesPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => <PlanesPagoAcademia slug={academia.slug} />}
      />
    </Suspense>
  );
}
