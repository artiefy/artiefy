import { Suspense } from 'react';

import { LogosAcademia } from '~/components/academy/LogosAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/configuracion/logos — logo,
// favicon e isotipo de la academia.

type Props = { params: Promise<{ slug: string }> };

export default function ConfiguracionLogosPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => (
          <LogosAcademia slug={academia.slug} logoKey={academia.logoKey} />
        )}
      />
    </Suspense>
  );
}
