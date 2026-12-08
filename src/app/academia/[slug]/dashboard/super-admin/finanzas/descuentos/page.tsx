import { Suspense } from 'react';

import { DescuentosAcademia } from '~/components/academy/seccion/DescuentosAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/finanzas/descuentos — descuentos
// y becas con aprobación de Finanzas (4.4).

type Props = { params: Promise<{ slug: string }> };

export default function DescuentosPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => <DescuentosAcademia slug={academia.slug} />}
      />
    </Suspense>
  );
}
