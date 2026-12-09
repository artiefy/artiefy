'use client';

import { useState } from 'react';

import { CreditCard, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

// «Pagar ahora» (4.5 / 2.6): pide al servidor el formulario firmado de
// PayU de la academia (el monto lo calcula el servidor) y lo envía al
// checkout. Tarjeta, PSE y los demás medios los ofrece PayU.

export function BotonPagarPayU({
  slug,
  userId,
  concepto,
  monto,
}: {
  slug: string;
  userId?: string;
  concepto: string;
  monto: number;
}) {
  const [enviando, setEnviando] = useState(false);
  const pagar = async () => {
    setEnviando(true);
    try {
      const res = await fetch(`/api/academia/${slug}/pagos/payu`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        error?: string;
        url?: string;
        campos?: Record<string, string>;
      };
      if (!res.ok || !j.url || !j.campos) {
        throw new Error(j.error ?? 'No se pudo iniciar el pago');
      }
      const form = document.createElement('form');
      form.method = 'POST';
      form.action = j.url;
      for (const [k, v] of Object.entries(j.campos)) {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = k;
        input.value = v;
        form.appendChild(input);
      }
      document.body.appendChild(form);
      form.submit();
    } catch (e) {
      toast.error((e as Error).message);
      setEnviando(false);
    }
  };
  return (
    <button
      type="button"
      onClick={() => void pagar()}
      disabled={enviando}
      className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-[var(--ac-primario-texto)] disabled:opacity-50"
    >
      {enviando ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <CreditCard className="size-4" />
      )}
      Pagar ahora {concepto} · ${monto.toLocaleString('es-CO')}
    </button>
  );
}
