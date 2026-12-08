import { Suspense } from 'react';

import { SeguridadAcademia } from '~/components/academy/seccion/SeguridadAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/configuracion/seguridad — segundo
// factor obligatorio y cierre por inactividad (2.7).

type Props = { params: Promise<{ slug: string }> };

export default function SeguridadPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => <SeguridadAcademia slug={academia.slug} />}
      />
    </Suspense>
  );
}
