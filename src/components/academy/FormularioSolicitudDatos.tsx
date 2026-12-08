'use client';

import { useState } from 'react';

import { Loader2 } from 'lucide-react';

// Formulario público de consultas y reclamos de datos personales (7.3), en
// la página de política de datos de la academia.

const TIPOS = [
  ['consulta', 'Consulta (10 días hábiles)'],
  ['reclamo', 'Reclamo (15 días hábiles)'],
  ['actualizacion', 'Actualizar o corregir mis datos (15 días hábiles)'],
  ['supresion', 'Suprimir mis datos (15 días hábiles)'],
] as const;

export function FormularioSolicitudDatos({ slug }: { slug: string }) {
  const [tipo, setTipo] = useState<string>('consulta');
  const [nombre, setNombre] = useState('');
  const [documento, setDocumento] = useState('');
  const [email, setEmail] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [listo, setListo] = useState<string | null>(null);

  const enviar = async () => {
    setEnviando(true);
    setError('');
    try {
      const res = await fetch(`/api/academia/${slug}/solicitudes-datos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo, nombre, documento, email, descripcion }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        error?: string;
        fechaLimite?: string;
      };
      if (!res.ok) throw new Error(j.error ?? 'No se pudo enviar');
      setListo(j.fechaLimite ?? '');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  if (listo !== null) {
    return (
      <p className="mt-4 rounded-lg border border-current/15 p-3 text-sm">
        Recibimos tu solicitud. Te responderemos al correo {email}
        {listo &&
          ` a más tardar el ${new Date(`${listo}T12:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })}`}
        .
      </p>
    );
  }

  const campo =
    'mt-1 h-10 w-full rounded-lg border border-current/20 bg-transparent px-3 text-sm';
  return (
    <div className="mt-4 space-y-3 text-sm">
      <label className="block">
        Tipo de solicitud
        <select
          value={tipo}
          onChange={(e) => setTipo(e.target.value)}
          className={campo}
        >
          {TIPOS.map(([v, t]) => (
            <option key={v} value={v} className="text-black">
              {t}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          Nombre completo
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className={campo}
          />
        </label>
        <label className="block">
          Número de documento
          <input
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
            className={campo}
          />
        </label>
      </div>
      <label className="block">
        Correo para la respuesta
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={campo}
        />
      </label>
      <label className="block">
        Describe tu solicitud
        <textarea
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          className="mt-1 min-h-24 w-full rounded-lg border border-current/20 bg-transparent px-3 py-2 text-sm"
        />
      </label>
      {error && <p className="text-red-500">{error}</p>}
      <button
        type="button"
        onClick={() => void enviar()}
        disabled={
          enviando ||
          nombre.trim().length < 3 ||
          !documento.trim() ||
          !email.trim() ||
          descripcion.trim().length < 10
        }
        className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 font-semibold text-[var(--ac-primario-texto)] disabled:opacity-40"
      >
        {enviando && <Loader2 className="size-4 animate-spin" />}
        Enviar solicitud
      </button>
    </div>
  );
}
