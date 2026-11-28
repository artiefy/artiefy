'use client';

import dynamic from 'next/dynamic';

// Fondo de constelación (red neuronal) de la portada de Artiefy en el aula
// del estudiante; con el color de la academia y visible también en fondos
// claros (ver NeuralNetwork.setColor).
const NeuralNetworkBackground = dynamic(
  () => import('~/components/landing/neural-network/NeuralNetworkBackground'),
  { ssr: false }
);

export function FondoAula() {
  return <NeuralNetworkBackground />;
}
