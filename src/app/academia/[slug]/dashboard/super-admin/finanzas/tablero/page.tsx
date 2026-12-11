import { Suspense } from 'react';

import { TableroAcademia } from '~/components/academy/TableroAcademia';
import { type Academia } from '~/server/academy/academias';
import { tableroAcademia } from '~/server/academy/tablero';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/finanzas/tablero — tablero (8.1):
// activos, matrículas, recaudo del mes y cartera por edades. Antes iba en el
// Inicio; ahora el Inicio es para los datos y la configuración.

type Props = { params: Promise<{ slug: string }> };

export default function TableroFinanzasPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => <Tablero academia={academia} />}
      />
    </Suspense>
  );
}

async function Tablero({ academia }: { academia: Academia }) {
  const datos = await tableroAcademia(academia.id).catch((error: unknown) => {
    console.error('[ACADEMIAS] tablero:', error);
    return null;
  });
  return datos ? (
    <TableroAcademia datos={datos} />
  ) : (
    <p className="text-sm text-white/60">No se pudo cargar el tablero.</p>
  );
}
