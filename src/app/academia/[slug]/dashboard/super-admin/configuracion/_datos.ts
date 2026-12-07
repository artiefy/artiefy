import { type DatosAcademiaInicio } from '~/components/academy/InicioSuperAdminAcademia';
import { type Academia } from '~/server/academy/academias';

// Datos y colores de la academia para los formularios de Configuraciones.
export const datosDeAcademia = (a: Academia): DatosAcademiaInicio => ({
  slug: a.slug,
  nombre: a.nombre,
  acronimo: a.acronimo,
  tipo: a.tipo,
  documentoTipo: a.documentoTipo,
  documentoNumero: a.documentoNumero,
  esArtiefy: a.esArtiefy,
  colorPrimario: a.colorPrimario,
  colorFondo: a.colorFondo,
});
