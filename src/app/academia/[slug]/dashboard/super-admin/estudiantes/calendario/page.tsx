import { Suspense } from 'react';

import { CalendarioAcademia } from '~/components/academy/seccion/CalendarioAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/estudiantes/calendario — semana
// de clases por educador, grupo o estudiante (3.5).

type Props = { params: Promise<{ slug: string }> };

export default function CalendarioPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        anchoCompleto
        render={({ academia }) => <CalendarioAcademia slug={academia.slug} />}
      />
    </Suspense>
  );
}
