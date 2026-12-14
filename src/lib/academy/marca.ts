import type { CSSProperties } from 'react';

// Marca de una academia: logo (en S3) y colores. Los colores se exponen como
// variables CSS (--ac-primario, --ac-fondo, ...) para que cualquier componente
// los use con clases tipo bg-[var(--ac-primario)].

export const COLORES_POR_DEFECTO = {
  primario: '#22C4D3',
  fondo: '#01142B',
} as const;

// Se usa en cliente y servidor: ~/env no se puede importar en componentes de
// cliente, así que se lee la variable pública directo (Next la inlinea en el
// build), igual que el resto de componentes que muestran archivos de S3.
export function urlLogo(logoKey: string | null | undefined): string | null {
  return logoKey ? `${process.env.NEXT_PUBLIC_AWS_S3_URL}/${logoKey}` : null;
}

/** Mezcla un color hex con blanco/negro (factor -1..1) para tonos derivados. */
function ajustar(hex: string, factor: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const canal = (c: number) => {
    const v = factor >= 0 ? c + (255 - c) * factor : c * (1 + factor);
    return Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, '0');
  };
  return `#${canal(n >> 16)}${canal((n >> 8) & 255)}${canal(n & 255)}`;
}

/** Luminosidad percibida de un color hex (0 oscuro … 255 claro). */
function luminosidad(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** Texto legible (oscuro o claro) sobre el color primario. */
function textoSobre(hex: string): string {
  return luminosidad(hex) > 150 ? '#04101F' : '#FFFFFF';
}

/**
 * Modo de la academia según su color secundario (fondo): claro si el fondo es
 * claro, oscuro si no. No se guarda aparte: siempre se deduce del color.
 */
export function modoDeFondo(colorFondo: string): 'claro' | 'oscuro' {
  return luminosidad(colorFondo) > 150 ? 'claro' : 'oscuro';
}

/** Fondos de los botones "Claro" / "Oscuro" de Configuraciones. */
export const FONDOS_POR_MODO = {
  claro: '#FFFFFF',
  oscuro: COLORES_POR_DEFECTO.fondo,
} as const;

// Texto principal en modo claro (reemplaza al blanco del tema).
const TEXTO_MODO_CLARO = '#0B1726';

/**
 * Variables CSS de la marca. Sobrescribe los tokens del tema de Artiefy
 * (src/styles/globals.css, @theme) dentro de la academia: así los mismos
 * componentes y clases de Artiefy (bg-background, text-primary, bg-card…) se
 * ven con los colores de la academia. --ac-* son alias para código propio.
 */
export function variablesDeMarca(
  colorPrimario: string,
  colorFondo: string
): CSSProperties {
  const claro = modoDeFondo(colorFondo) === 'claro';
  // En modo claro las superficies se oscurecen un poco en vez de aclararse.
  const superficie = ajustar(colorFondo, claro ? -0.04 : 0.06);
  const borde = ajustar(colorFondo, claro ? -0.14 : 0.16);
  return {
    // Modo claro: el "blanco" del tema (text-white, text-white/60, bg-white/5…)
    // pasa a ser el color de texto oscuro, así todo el texto sigue legible.
    '--color-white': claro ? TEXTO_MODO_CLARO : '#FFFFFF',
    // Texto del tema (text-foreground / text-muted-foreground de los
    // componentes de Artiefy): oscuro en modo claro, los de Artiefy si no.
    '--color-foreground': claro
      ? TEXTO_MODO_CLARO
      : 'oklch(0.9842 0.003 247.86)',
    '--color-card-foreground': claro
      ? TEXTO_MODO_CLARO
      : 'oklch(0.9842 0.003 247.86)',
    '--color-muted-foreground': claro
      ? '#475569'
      : 'oklch(0.7107 0.0351 256.79)',
    '--color-primary-foreground': textoSobre(colorPrimario),
    // Tokens del tema de Artiefy.
    '--color-primary': colorPrimario,
    '--color-background': colorFondo,
    '--color-secondary': colorFondo,
    '--color-card': superficie,
    '--color-muted': borde,
    '--color-border': borde,
    '--color-input': borde,
    '--color-holo-surface': superficie,
    '--color-holo-surface2': ajustar(colorFondo, claro ? -0.08 : 0.1),
    // Alias propios.
    '--ac-primario': colorPrimario,
    '--ac-primario-texto': textoSobre(colorPrimario),
    '--ac-fondo': colorFondo,
    '--ac-superficie': superficie,
    '--ac-borde': borde,
    // Modo claro: los grises claros de Tailwind (iconos y textos del menú,
    // pensados para fondo oscuro) pasan a grises oscuros para que se lean.
    // Modo oscuro: se ponen explícitos los de Tailwind, para que la vista
    // previa (que cambia el modo en vivo) no se quede con los oscuros.
    ...(claro ? GRISES_MODO_CLARO : GRISES_MODO_OSCURO),
    ...(claro ? COLORES_MODO_CLARO : COLORES_MODO_OSCURO),
  } as CSSProperties;
}

// Grises por defecto de Tailwind (los del tema oscuro de Artiefy).
// Colores de Tailwind en tonos claros (200-400: textos y botones de estado,
// pensados para fondo oscuro). En modo claro pasan a los tonos oscuros
// (800-600) para que se lean sobre blanco; en modo oscuro se ponen explícitos
// los originales, para que la vista previa que cambia el modo en vivo no se
// quede con los oscuros.
export const COLORES_MODO_OSCURO: Record<string, string> = {
  '--color-red-200': 'oklch(88.5% 0.062 18.334)',
  '--color-red-300': 'oklch(80.8% 0.114 19.571)',
  '--color-red-400': 'oklch(70.4% 0.191 22.216)',
  '--color-orange-200': 'oklch(90.1% 0.076 70.697)',
  '--color-orange-300': 'oklch(83.7% 0.128 66.29)',
  '--color-orange-400': 'oklch(75% 0.183 55.934)',
  '--color-amber-200': 'oklch(92.4% 0.12 95.746)',
  '--color-amber-300': 'oklch(87.9% 0.169 91.605)',
  '--color-amber-400': 'oklch(82.8% 0.189 84.429)',
  '--color-yellow-200': 'oklch(94.5% 0.129 101.54)',
  '--color-yellow-300': 'oklch(90.5% 0.182 98.111)',
  '--color-yellow-400': 'oklch(85.2% 0.199 91.936)',
  '--color-lime-200': 'oklch(93.8% 0.127 124.321)',
  '--color-lime-300': 'oklch(89.7% 0.196 126.665)',
  '--color-lime-400': 'oklch(84.1% 0.238 128.85)',
  '--color-green-200': 'oklch(92.5% 0.084 155.995)',
  '--color-green-300': 'oklch(87.1% 0.15 154.449)',
  '--color-green-400': 'oklch(79.2% 0.209 151.711)',
  '--color-emerald-200': 'oklch(90.5% 0.093 164.15)',
  '--color-emerald-300': 'oklch(84.5% 0.143 164.978)',
  '--color-emerald-400': 'oklch(76.5% 0.177 163.223)',
  '--color-teal-200': 'oklch(91% 0.096 180.426)',
  '--color-teal-300': 'oklch(85.5% 0.138 181.071)',
  '--color-teal-400': 'oklch(77.7% 0.152 181.912)',
  '--color-cyan-200': 'oklch(91.7% 0.08 205.041)',
  '--color-cyan-300': 'oklch(86.5% 0.127 207.078)',
  '--color-cyan-400': 'oklch(78.9% 0.154 211.53)',
  '--color-sky-200': 'oklch(90.1% 0.058 230.902)',
  '--color-sky-300': 'oklch(82.8% 0.111 230.318)',
  '--color-sky-400': 'oklch(74.6% 0.16 232.661)',
  '--color-blue-200': 'oklch(88.2% 0.059 254.128)',
  '--color-blue-300': 'oklch(80.9% 0.105 251.813)',
  '--color-blue-400': 'oklch(70.7% 0.165 254.624)',
  '--color-indigo-200': 'oklch(87% 0.065 274.039)',
  '--color-indigo-300': 'oklch(78.5% 0.115 274.713)',
  '--color-indigo-400': 'oklch(67.3% 0.182 276.935)',
  '--color-violet-200': 'oklch(89.4% 0.057 293.283)',
  '--color-violet-300': 'oklch(81.1% 0.111 293.571)',
  '--color-violet-400': 'oklch(70.2% 0.183 293.541)',
  '--color-purple-200': 'oklch(90.2% 0.063 306.703)',
  '--color-purple-300': 'oklch(82.7% 0.119 306.383)',
  '--color-purple-400': 'oklch(71.4% 0.203 305.504)',
  '--color-fuchsia-200': 'oklch(90.3% 0.076 319.62)',
  '--color-fuchsia-300': 'oklch(83.3% 0.145 321.434)',
  '--color-fuchsia-400': 'oklch(74% 0.238 322.16)',
  '--color-pink-200': 'oklch(89.9% 0.061 343.231)',
  '--color-pink-300': 'oklch(82.3% 0.12 346.018)',
  '--color-pink-400': 'oklch(71.8% 0.202 349.761)',
  '--color-rose-200': 'oklch(89.2% 0.058 10.001)',
  '--color-rose-300': 'oklch(81% 0.117 11.638)',
  '--color-rose-400': 'oklch(71.2% 0.194 13.428)',
};

const COLORES_MODO_CLARO: Record<string, string> = {
  '--color-red-200': 'oklch(44.4% 0.177 26.899)',
  '--color-red-300': 'oklch(50.5% 0.213 27.518)',
  '--color-red-400': 'oklch(57.7% 0.245 27.325)',
  '--color-orange-200': 'oklch(47% 0.157 37.304)',
  '--color-orange-300': 'oklch(55.3% 0.195 38.402)',
  '--color-orange-400': 'oklch(64.6% 0.222 41.116)',
  '--color-amber-200': 'oklch(47.3% 0.137 46.201)',
  '--color-amber-300': 'oklch(55.5% 0.163 48.998)',
  '--color-amber-400': 'oklch(66.6% 0.179 58.318)',
  '--color-yellow-200': 'oklch(47.6% 0.114 61.907)',
  '--color-yellow-300': 'oklch(55.4% 0.135 66.442)',
  '--color-yellow-400': 'oklch(68.1% 0.162 75.834)',
  '--color-lime-200': 'oklch(45.3% 0.124 130.933)',
  '--color-lime-300': 'oklch(53.2% 0.157 131.589)',
  '--color-lime-400': 'oklch(64.8% 0.2 131.684)',
  '--color-green-200': 'oklch(44.8% 0.119 151.328)',
  '--color-green-300': 'oklch(52.7% 0.154 150.069)',
  '--color-green-400': 'oklch(62.7% 0.194 149.214)',
  '--color-emerald-200': 'oklch(43.2% 0.095 166.913)',
  '--color-emerald-300': 'oklch(50.8% 0.118 165.612)',
  '--color-emerald-400': 'oklch(59.6% 0.145 163.225)',
  '--color-teal-200': 'oklch(43.7% 0.078 188.216)',
  '--color-teal-300': 'oklch(51.1% 0.096 186.391)',
  '--color-teal-400': 'oklch(60% 0.118 184.704)',
  '--color-cyan-200': 'oklch(45% 0.085 224.283)',
  '--color-cyan-300': 'oklch(52% 0.105 223.128)',
  '--color-cyan-400': 'oklch(60.9% 0.126 221.723)',
  '--color-sky-200': 'oklch(44.3% 0.11 240.79)',
  '--color-sky-300': 'oklch(50% 0.134 242.749)',
  '--color-sky-400': 'oklch(58.8% 0.158 241.966)',
  '--color-blue-200': 'oklch(42.4% 0.199 265.638)',
  '--color-blue-300': 'oklch(48.8% 0.243 264.376)',
  '--color-blue-400': 'oklch(54.6% 0.245 262.881)',
  '--color-indigo-200': 'oklch(39.8% 0.195 277.366)',
  '--color-indigo-300': 'oklch(45.7% 0.24 277.023)',
  '--color-indigo-400': 'oklch(51.1% 0.262 276.966)',
  '--color-violet-200': 'oklch(43.2% 0.232 292.759)',
  '--color-violet-300': 'oklch(49.1% 0.27 292.581)',
  '--color-violet-400': 'oklch(54.1% 0.281 293.009)',
  '--color-purple-200': 'oklch(43.8% 0.218 303.724)',
  '--color-purple-300': 'oklch(49.6% 0.265 301.924)',
  '--color-purple-400': 'oklch(55.8% 0.288 302.321)',
  '--color-fuchsia-200': 'oklch(45.2% 0.211 324.591)',
  '--color-fuchsia-300': 'oklch(51.8% 0.253 323.949)',
  '--color-fuchsia-400': 'oklch(59.1% 0.293 322.896)',
  '--color-pink-200': 'oklch(45.9% 0.187 3.815)',
  '--color-pink-300': 'oklch(52.5% 0.223 3.958)',
  '--color-pink-400': 'oklch(59.2% 0.249 0.584)',
  '--color-rose-200': 'oklch(45.5% 0.188 13.697)',
  '--color-rose-300': 'oklch(51.4% 0.222 16.935)',
  '--color-rose-400': 'oklch(58.6% 0.253 17.585)',
};

export const GRISES_MODO_OSCURO = {
  '--color-gray-100': '#f3f4f6',
  '--color-gray-200': '#e5e7eb',
  '--color-gray-300': '#d1d5db',
  '--color-gray-400': '#9ca3af',
  '--color-slate-100': '#f1f5f9',
  '--color-slate-200': '#e2e8f0',
  '--color-slate-300': '#cbd5e1',
  '--color-slate-400': '#94a3b8',
};

const GRISES_MODO_CLARO = {
  '--color-gray-100': '#111827',
  '--color-gray-200': '#1f2937',
  '--color-gray-300': '#1f2937',
  '--color-gray-400': '#374151',
  '--color-slate-100': '#0f172a',
  '--color-slate-200': '#1e293b',
  '--color-slate-300': '#1e293b',
  '--color-slate-400': '#334155',
};

/**
 * Las mismas variables como regla `:root { … }`. Lo usa el layout de la
 * academia para que también las tomen los portales (modales, popovers,
 * menús) que se montan en <body>, fuera del contenedor de la academia. Los
 * colores llegan validados como #RRGGBB (academias.ts), así que el CSS es
 * seguro de insertar.
 */
export function cssDeMarca(colorPrimario: string, colorFondo: string): string {
  const reglas = Object.entries(variablesDeMarca(colorPrimario, colorFondo))
    .map(([k, v]) => `${k}:${String(v)}`)
    .join(';');
  // color-scheme: controles nativos (selects, fechas, scroll) del modo.
  const esquema = modoDeFondo(colorFondo) === 'claro' ? 'light' : 'dark';
  return `:root{${reglas};color-scheme:${esquema}}${BLANCO_EN_FONDOS_DE_COLOR}`;
}

// Botones y etiquetas con fondo de color sólido (bg-emerald-600, bg-red-500…)
// y text-white: en modo claro "white" es el texto oscuro y quedaba oscuro
// sobre oscuro. Dentro de esos fondos el blanco vuelve a ser blanco (en modo
// oscuro ya lo es, así que la regla no cambia nada).
const TONOS_SOLIDOS = [
  'red',
  'orange',
  'amber',
  'yellow',
  'lime',
  'green',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'violet',
  'purple',
  'fuchsia',
  'pink',
  'rose',
  'slate',
  'gray',
  'zinc',
  'neutral',
  'stone',
];
const BLANCO_EN_FONDOS_DE_COLOR = `${TONOS_SOLIDOS.flatMap((tono) =>
  ['500', '600', '700', '800', '900'].flatMap((n) =>
    ['', '/80', '/90'].map((op) => `[class~="bg-${tono}-${n}${op}"]`)
  )
)
  .concat(['[class~="bg-black"]', '[class~="bg-black/80"]'])
  .join(',')}{--color-white:#FFFFFF}`;
