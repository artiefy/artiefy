import { Suspense } from 'react';

import { AnunciosAcademia } from '~/components/academy/seccion/AnunciosAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/estudiantes/anuncios — anuncios a
// un grupo, programa o todos, con su historial de envíos (8.4).

type Props = { params: Promise<{ slug: string }> };

export default function AnunciosPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => <AnunciosAcademia slug={academia.slug} />}
      />
    </Suspense>
  );
}
