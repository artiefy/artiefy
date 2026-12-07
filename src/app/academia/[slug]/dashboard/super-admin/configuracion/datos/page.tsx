import { Suspense } from 'react';

import { ConfiguracionesAcademia } from '~/components/academy/InicioSuperAdminAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';
import { datosDeAcademia } from '../_datos';

// <slug>.artiefy.com/dashboard/super-admin/configuracion/datos

type Props = { params: Promise<{ slug: string }> };

export default function ConfiguracionDatosPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => (
          <ConfiguracionesAcademia
            academia={datosDeAcademia(academia)}
            seccion="datos"
          />
        )}
      />
    </Suspense>
  );
}
