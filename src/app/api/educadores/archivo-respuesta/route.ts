/**
 * GET /api/educadores/archivo-respuesta?actividad=<id>&estudiante=<userId>&modo=ver|descargar&nombre=
 *
 * Archivo que un estudiante entregó en una actividad. El archivo vive en S3
 * (otro dominio), donde el navegador ignora `download`: por eso se redirige a
 * una URL firmada con Content-Disposition `attachment` (descargar) o `inline`
 * (ver dentro del modal de calificación). Solo admin/super-admin o el educador
 * del curso de la actividad, y solo el archivo que ese estudiante entregó en
 * esa actividad (se lee de Redis, no se acepta cualquier URL del bucket).
 */

import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Redis } from '@upstash/redis';
import { NextResponse } from 'next/server';
import { env } from '~/env';
import { autorizarEntregasDeActividad } from '~/server/lib/entregas-access';

const s3 = new S3Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
  },
});

const redis = new Redis({
  url: env.UPSTASH_REDIS_REST_URL,
  token: env.UPSTASH_REDIS_REST_TOKEN,
});

// Saca la key del objeto si la URL apunta al bucket de Artiefy (estilo
// path, virtual-hosted o la URL pública configurada); si no, null.
function keyDelBucket(valor: string): string | null {
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  const bucket = env.AWS_BUCKET_NAME;
  const ruta = decodeURIComponent(url.pathname).replace(/^\/+/, '');

  const publica = env.NEXT_PUBLIC_AWS_S3_URL.replace(/\/+$/, '');
  if (`${url.origin}${url.pathname}`.startsWith(`${publica}/`)) {
    const prefijo = new URL(publica).pathname.replace(/^\/+/, '');
    const key = prefijo ? ruta.slice(prefijo.length).replace(/^\/+/, '') : ruta;
    return key || null;
  }
  const host = url.hostname.toLowerCase();
  if (/^s3[.-][a-z0-9-]+\.amazonaws\.com$/.test(host)) {
    return ruta.startsWith(`${bucket}/`)
      ? ruta.slice(bucket.length + 1) || null
      : null;
  }
  if (
    host.startsWith(`${bucket.toLowerCase()}.s3`) &&
    host.endsWith('.amazonaws.com')
  ) {
    return ruta || null;
  }
  return null;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const activityId = Number(params.get('actividad'));
  const estudiante = params.get('estudiante') ?? '';

  const acceso = await autorizarEntregasDeActividad(activityId);
  if (!acceso.ok) {
    return NextResponse.json(
      { error: 'No autorizado' },
      { status: acceso.status }
    );
  }
  if (!estudiante || /[:*?[\]\s]/.test(estudiante)) {
    return NextResponse.json({ error: 'Archivo inválido' }, { status: 400 });
  }

  // Solo el archivo que ese estudiante entregó en esa actividad.
  const entrega = await redis.get<{ fileUrl?: unknown }>(
    `activity:${activityId}:user:${estudiante}:submission`
  );
  const fileUrl =
    entrega && typeof entrega.fileUrl === 'string' ? entrega.fileUrl : '';
  const key = keyDelBucket(fileUrl);
  if (!key) {
    return NextResponse.json({ error: 'Archivo inválido' }, { status: 404 });
  }
  const modo = params.get('modo') === 'ver' ? 'inline' : 'attachment';
  const nombre = (params.get('nombre') ?? key.split('/').pop() ?? 'archivo')
    .replace(/["\\\r\n]/g, '')
    .slice(0, 150);

  try {
    const firmada = await getSignedUrl(
      s3,
      new GetObjectCommand({
        Bucket: env.AWS_BUCKET_NAME,
        Key: key,
        ResponseContentDisposition: `${modo}; filename="${nombre}"; filename*=UTF-8''${encodeURIComponent(nombre)}`,
      }),
      { expiresIn: 300 }
    );
    return NextResponse.redirect(firmada, 302);
  } catch (error) {
    console.error('[archivo-respuesta] no se pudo firmar:', error);
    return NextResponse.json(
      { error: 'No se pudo obtener el archivo' },
      { status: 500 }
    );
  }
}
