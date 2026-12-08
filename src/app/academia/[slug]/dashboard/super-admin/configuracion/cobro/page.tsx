import { Suspense } from 'react';

import { CobroAcademia } from '~/components/academy/seccion/CobroAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/configuracion/cobro — recargo por
// mora con tope de usura (4.7) y devolución por retiro (4.9).

type Props = { params: Promise<{ slug: string }> };

export default function CobroPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => <CobroAcademia slug={academia.slug} />}
      />
    </Suspense>
  );
}
