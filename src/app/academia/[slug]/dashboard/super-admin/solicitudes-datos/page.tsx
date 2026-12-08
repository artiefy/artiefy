import { Suspense } from 'react';

import { SolicitudesDatosAcademia } from '~/components/academy/seccion/SolicitudesDatosAcademia';

import { PanelDeRol } from '../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/solicitudes-datos — consultas y
// reclamos de los titulares de datos (7.3).

type Props = { params: Promise<{ slug: string }> };

export default function SolicitudesDatosPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => (
          <SolicitudesDatosAcademia slug={academia.slug} />
        )}
      />
    </Suspense>
  );
}
