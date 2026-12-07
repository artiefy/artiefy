'use client';

import { useRef, useState } from 'react';

import { useRouter } from 'next/navigation';

import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import useSWR from 'swr';

import { urlLogo } from '~/lib/academy/marca';
import { subirLogo } from '~/lib/academy/subir-logo';

import { enviar } from './seccion/comun';

// Configuraciones › Logo, favicon e isotipo. Cada imagen se sube a S3 y
// reemplaza a la anterior en toda la academia: el logo en el menú, el
// encabezado, el inicio de sesión, el formulario y las constancias; el
// isotipo en el menú lateral cerrado; el favicon en la pestaña del navegador
// (sin favicon se usa el isotipo y, sin isotipo, el logo).

type Tipo = 'logo' | 'favicon' | 'isotipo';

interface Ajustes {
  faviconKey: string | null;
  isotipoKey: string | null;
}

const PIEZAS: {
  tipo: Tipo;
  titulo: string;
  ayuda: string;
  caja: string;
  img: string;
}[] = [
  {
    tipo: 'logo',
    titulo: 'Logo',
    ayuda:
      'Horizontal, PNG o SVG con fondo transparente. Se ve en el menú, el encabezado, el inicio de sesión, el formulario y las constancias.',
    caja: 'h-24 w-full max-w-xs',
    img: 'max-h-16 max-w-[90%]',
  },
  {
    tipo: 'isotipo',
    titulo: 'Isotipo',
    ayuda:
      'El ícono de tu marca, sin texto (cuadrado). Se ve con el menú lateral cerrado y como favicon si no subes uno.',
    caja: 'size-24',
    img: 'size-14',
  },
  {
    tipo: 'favicon',
    titulo: 'Favicon',
    ayuda:
      'El ícono de la pestaña del navegador (cuadrado, PNG o SVG). Sin favicon se usa el isotipo o el logo.',
    caja: 'size-24',
    img: 'size-10',
  },
];

export function LogosAcademia({
  slug,
  logoKey,
}: {
  slug: string;
  logoKey: string | null;
}) {
  const router = useRouter();
  const apiAjustes = `/api/academia/${slug}/ajustes`;
  const { data, mutate } = useSWR(
    [apiAjustes, 'ajustes'],
    async ([url]: [string, string]) => {
      const res = await fetch(url);
      const j = (await res.json().catch(() => ({}))) as Ajustes & {
        error?: string;
      };
      if (!res.ok) throw new Error(j.error ?? 'No se pudo cargar');
      return j;
    }
  );
  const [logo, setLogo] = useState(logoKey);
  const [ocupado, setOcupado] = useState<Tipo | null>(null);
  const entradas = useRef<Partial<Record<Tipo, HTMLInputElement | null>>>({});

  const keyDe = (t: Tipo) =>
    t === 'logo'
      ? logo
      : t === 'favicon'
        ? (data?.faviconKey ?? null)
        : (data?.isotipoKey ?? null);

  // Guarda la key (o null para quitarla) y refresca la página para que el
  // cambio se vea en el menú, el encabezado y el favicon.
  const guardar = async (t: Tipo, key: string | null) => {
    if (t === 'logo') {
      await enviar(`/api/academia/${slug}`, 'PATCH', { logoKey: key });
      setLogo(key);
    } else {
      const nuevos = (await enviar(apiAjustes, 'PATCH', {
        [t === 'favicon' ? 'faviconKey' : 'isotipoKey']: key,
      })) as Ajustes;
      await mutate(nuevos, { revalidate: false });
    }
    router.refresh();
  };

  const subir = async (t: Tipo, file: File | undefined) => {
    if (!file) return;
    setOcupado(t);
    try {
      await guardar(t, await subirLogo(file));
      toast.success(`${PIEZAS.find((p) => p.tipo === t)!.titulo} actualizado`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setOcupado(null);
    }
  };

  const quitar = async (t: Tipo) => {
    setOcupado(t);
    try {
      await guardar(t, null);
      toast.success(`${PIEZAS.find((p) => p.tipo === t)!.titulo} quitado`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setOcupado(null);
    }
  };

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">
          Logo, favicon e isotipo
        </h2>
        <p className="text-sm text-white/60">
          Al subir una imagen reemplaza a la anterior en toda la academia. PNG,
          JPG, WEBP o SVG de hasta 2 MB.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {PIEZAS.map((p) => {
          const url = urlLogo(keyDe(p.tipo));
          const cargando = p.tipo !== 'logo' && !data;
          return (
            <div
              key={p.tipo}
              className="space-y-3 rounded-2xl border border-[var(--ac-borde)] bg-[var(--ac-superficie)] p-5"
            >
              <p className="font-semibold text-white">{p.titulo}</p>
              <div
                className={`${p.caja} flex items-center justify-center rounded-xl border border-dashed border-[var(--ac-borde)] bg-[var(--ac-fondo)]`}
              >
                {cargando ? (
                  <Loader2 className="size-5 animate-spin text-white/40" />
                ) : url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={url}
                    alt={p.titulo}
                    className={`${p.img} object-contain`}
                  />
                ) : (
                  <span className="text-xs text-white/40">Sin imagen</span>
                )}
              </div>
              <p className="text-xs text-white/50">{p.ayuda}</p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => entradas.current[p.tipo]?.click()}
                  disabled={ocupado !== null || cargando}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--ac-primario)] px-4 text-sm font-semibold text-[var(--ac-primario-texto)] disabled:opacity-50"
                >
                  {ocupado === p.tipo ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ImagePlus className="size-4" />
                  )}
                  {url ? 'Reemplazar' : 'Subir'}
                </button>
                {url && (
                  <button
                    type="button"
                    onClick={() => void quitar(p.tipo)}
                    disabled={ocupado !== null}
                    className="inline-flex items-center gap-1 text-sm text-red-400 hover:underline disabled:opacity-50"
                  >
                    <Trash2 className="size-4" /> Quitar
                  </button>
                )}
                <input
                  ref={(el) => {
                    entradas.current[p.tipo] = el;
                  }}
                  type="file"
                  accept="image/png,image/svg+xml,image/webp,image/jpeg"
                  className="hidden"
                  onChange={(e) => {
                    void subir(p.tipo, e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
