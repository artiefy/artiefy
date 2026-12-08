/**
 * DELETE /api/academia/[slug]/soporte — termina la sesión de soporte de
 * Artiefy desde el aviso del panel de la academia (2.3).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { registrarLog } from '~/server/academy/logs';
import { terminarSoporte } from '~/server/academy/soporte';

type Ctx = { params: Promise<{ slug: string }> };

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDeAcademia(
      (await params).slug,
      ['super-admin'],
      { permitirEnMora: true }
    );
    await registrarLog(academia.id, 'Fin de sesión de soporte');
    await terminarSoporte(academia.id, cuenta.userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'soporte: terminar');
  }
}
