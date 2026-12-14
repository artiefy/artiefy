// Cálculo de descuentos y becas (4.4). Se usa en cliente y servidor. Cada
// descuento aprobado se calcula sobre el valor del programa (no se encadenan)
// y el total nunca pasa del valor del programa.

export interface DescuentoAplicable {
  tipo: 'porcentaje' | 'valor';
  valor: number;
}

export function montoDescuento(
  valorPrograma: number,
  descuentos: DescuentoAplicable[]
): number {
  const total = descuentos.reduce(
    (t, d) =>
      t +
      (d.tipo === 'porcentaje'
        ? Math.round((valorPrograma * d.valor) / 100)
        : d.valor),
    0
  );
  return Math.min(Math.max(total, 0), Math.max(valorPrograma, 0));
}
