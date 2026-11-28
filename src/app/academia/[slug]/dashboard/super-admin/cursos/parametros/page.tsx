import { Suspense } from 'react';

import { ParametrosAcademia } from '~/components/academy/ParametrosAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/cursos/parametros
// Parámetros de evaluación de los cursos de la academia.

type Props = { params: Promise<{ slug: string }> };

export default function Page({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => <ParametrosAcademia slug={academia.slug} />}
      />
    </Suspense>
  );
}
