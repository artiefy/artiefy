import { redirect } from 'next/navigation';

import type { Route } from 'next';

// <slug>.artiefy.com/dashboard/student — el estudiante entra directo a sus
// cursos. El catálogo para inscribirse está en /dashboard/student/catalogo.

export default function EstudianteAcademiaPage() {
  redirect('/dashboard/student/mi-aprendizaje' as Route);
}
