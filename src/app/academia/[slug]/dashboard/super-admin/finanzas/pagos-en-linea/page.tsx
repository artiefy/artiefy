import { Suspense } from 'react';

import { PagosEnLineaAcademia } from '~/components/academy/seccion/PagosEnLineaAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/finanzas/pagos-en-linea —
// transacciones de PayU y conciliación (6.4).

type Props = { params: Promise<{ slug: string }> };

export default function PagosEnLineaPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => <PagosEnLineaAcademia slug={academia.slug} />}
      />
    </Suspense>
  );
}
