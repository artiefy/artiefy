import { Suspense } from 'react';

import { DestacadosAcademia } from '~/components/academy/DestacadosAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/cursos/destacados
// Top / Destacados de cursos de la academia.

type Props = { params: Promise<{ slug: string }> };

export default function Page({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => <DestacadosAcademia slug={academia.slug} />}
      />
    </Suspense>
  );
}
