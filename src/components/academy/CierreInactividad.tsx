'use client';

import { useEffect } from 'react';

import { useClerk } from '@clerk/nextjs';

// Cierre de sesión por inactividad de los administradores (2.7): si pasan
// `minutos` sin mover el mouse, teclear, tocar ni desplazarse, se cierra la
// sesión y vuelve al inicio de sesión.

const EVENTOS = ['mousemove', 'keydown', 'pointerdown', 'scroll', 'touchstart'];

export function CierreInactividad({ minutos }: { minutos: number }) {
  const { signOut } = useClerk();

  useEffect(() => {
    if (minutos <= 0) return;
    let temporizador: ReturnType<typeof setTimeout>;
    const reiniciar = () => {
      clearTimeout(temporizador);
      temporizador = setTimeout(
        () => void signOut({ redirectUrl: '/sign-in' }),
        minutos * 60_000
      );
    };
    reiniciar();
    for (const e of EVENTOS) {
      window.addEventListener(e, reiniciar, { passive: true });
    }
    return () => {
      clearTimeout(temporizador);
      for (const e of EVENTOS) window.removeEventListener(e, reiniciar);
    };
  }, [minutos, signOut]);

  return null;
}
