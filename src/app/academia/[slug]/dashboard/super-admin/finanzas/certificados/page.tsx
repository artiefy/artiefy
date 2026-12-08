import { Suspense } from 'react';

import { SolicitudesCertificadoAcademia } from '~/components/academy/seccion/SolicitudesCertificadoAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/finanzas/certificados —
// solicitudes de certificado de los estudiantes (7.1).

type Props = { params: Promise<{ slug: string }> };

export default function SolicitudesCertificadoPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => (
          <SolicitudesCertificadoAcademia slug={academia.slug} />
        )}
      />
    </Suspense>
  );
}
