import { Suspense } from 'react';

import { ConfigPayuAcademia } from '~/components/academy/seccion/PagosEnLineaAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/configuracion/payu — cuenta PayU
// propia de la academia (6.1).

type Props = { params: Promise<{ slug: string }> };

export default function ConfigPayuPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => <ConfigPayuAcademia slug={academia.slug} />}
      />
    </Suspense>
  );
}
