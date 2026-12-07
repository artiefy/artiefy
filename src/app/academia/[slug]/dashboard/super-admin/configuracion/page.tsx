import { redirect } from 'next/navigation';

import type { Route } from 'next';

// /dashboard/super-admin/configuracion: las configuraciones viven en
// subpáginas (grupo "Configuraciones" del menú); esta lleva a la académica.

export default function ConfiguracionPage() {
  redirect('/dashboard/super-admin/configuracion/academica' as Route);
}
