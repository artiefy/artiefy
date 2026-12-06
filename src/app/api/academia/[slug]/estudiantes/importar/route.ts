/**
 * POST /api/academia/[slug]/estudiantes/importar  (super-admin de la academia)
 *
 * { modo: 'validar', filas[] }
 *   → { filas: FilaImportada[] } revisa el archivo completo, sin escribir.
 * { modo: 'importar', filas[], numeros[], enviarCorreo }
 *   → { resultados[] } importa una tanda (máx. 20) de filas ya revisadas.
 *
 * `filas` son los objetos del archivo tal cual ({ encabezado: valor }).
 */

import { type NextRequest, NextResponse } from 'next/server';

import { ErrorAcademia } from '~/server/academy/academias';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  importarTanda,
  MAX_FILAS_IMPORTAR,
  MAX_FILAS_VALIDAR,
  validarImportacion,
} from '~/server/academy/importacion';
import { registrarLog } from '~/server/academy/logs';

type Ctx = { params: Promise<{ slug: string }> };

export const maxDuration = 60;

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const body = (await request.json().catch(() => ({}))) as {
      modo?: unknown;
      filas?: unknown;
      numeros?: unknown;
      enviarCorreo?: unknown;
    };
    const filas = Array.isArray(body.filas) ? (body.filas as unknown[]) : [];
    if (filas.length === 0) {
      throw new ErrorAcademia('El archivo no tiene filas.');
    }

    if (body.modo === 'validar') {
      if (filas.length > MAX_FILAS_VALIDAR) {
        throw new ErrorAcademia(
          `Máximo ${MAX_FILAS_VALIDAR} filas por archivo; divídelo.`
        );
      }
      return NextResponse.json({
        filas: await validarImportacion(academia.id, filas),
      });
    }

    if (body.modo === 'importar') {
      if (filas.length > MAX_FILAS_IMPORTAR) {
        throw new ErrorAcademia(
          `Máximo ${MAX_FILAS_IMPORTAR} filas por tanda.`
        );
      }
      const numeros = Array.isArray(body.numeros)
        ? body.numeros.map((n) => Number(n))
        : [];
      const enviarCorreo = body.enviarCorreo === true;
      const resultados = await importarTanda(
        academia,
        filas,
        numeros,
        enviarCorreo
      );
      const ok = resultados.filter((r) => r.ok).length;
      if (ok > 0) {
        await registrarLog(
          academia.id,
          'Importación de usuarios',
          `${ok} de ${resultados.length} filas (filas ${numeros[0] ?? '?'}–${numeros.at(-1) ?? '?'})${enviarCorreo ? ' · con correo de acceso' : ' · sin correo'}`
        );
      }
      return NextResponse.json({ resultados });
    }

    throw new ErrorAcademia('Modo inválido.');
  } catch (error) {
    return respuestaDeError(error, 'academia: importar estudiantes');
  }
}
