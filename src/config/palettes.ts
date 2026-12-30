/**
 * Colour palettes named after the machines whose panels inspired them.
 * Set `activePalette` to choose the published one. In development every palette is available in the switcher.
 */
interface Mode {
  bg: string;
  ink: string;
  accent: string;
  /** Large colour field behind the research and contact pages. */
  stage: string;
  stageInk: string;
  /** Block tones, dark to light, and the colour of anything not yet upgraded. */
  low: string;
  mid: string;
  high: string;
  old: string;
}

export interface Palette {
  id: string;
  name: string;
  dark: Mode;
  light: Mode;
}

export const palettes: Palette[] = [
  {
    id: 'pdp-11',
    name: 'PDP-11',
    dark: { bg: '#230a1c', ink: '#ffeaf1', accent: '#ff86ad', stage: '#a80f5c', stageInk: '#fff0f5', low: '#5a1744', mid: '#d01f72', high: '#ffc8da', old: '#8b7096' },
    light: { bg: '#fbe6ee', ink: '#3a0a28', accent: '#a80f5c', stage: '#a80f5c', stageInk: '#fff0f5', low: '#3a0a28', mid: '#c21c6c', high: '#f9b4cc', old: '#a88a9f' },
  },
  {
    id: 'system-360',
    name: 'System/360',
    dark: { bg: '#0a2342', ink: '#eef4fb', accent: '#ffc927', stage: '#1c5fb4', stageInk: '#ffffff', low: '#174074', mid: '#2f7fd6', high: '#dcebff', old: '#e2452f' },
    light: { bg: '#e8eef4', ink: '#0b2340', accent: '#14539f', stage: '#1c5fb4', stageInk: '#ffffff', low: '#0b2340', mid: '#2a73c9', high: '#a9cff7', old: '#d8402b' },
  },
  {
    id: 'pdp-12',
    name: 'PDP-12',
    dark: { bg: '#0a2a22', ink: '#eefaf0', accent: '#8fe3a8', stage: '#0d6f4e', stageInk: '#f1fff5', low: '#175443', mid: '#2aa873', high: '#dcf8c6', old: '#c79a54' },
    light: { bg: '#e6f3e8', ink: '#0a2a22', accent: '#0c6a4a', stage: '#0d6f4e', stageInk: '#f1fff5', low: '#0a2a22', mid: '#21935f', high: '#b9e8a6', old: '#bd8734' },
  },
];

/** `null` keeps the original orange and stone colours defined in cinema.css. */
export const activePalette: string | null = null;

type Rgb = [number, number, number];
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const mix = (a: string, b: string, t: number) => {
  const [from, to] = [rgb(a), rgb(b)];
  return `#${from.map((v, i) => Math.round(v + (to[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`;
};
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

function variables(m: Mode, scheme: 'dark' | 'light') {
  const card = scheme === 'dark' ? m.bg : mix(m.bg, '#ffffff', 0.65);
  const muted = mix(m.stageInk, m.stage, 0.14);
  const field = mix('#ffffff', m.stage, 0.04);
  const fieldInk = mix(m.stage, '#000000', 0.8);
  const onAccent = luminance(m.accent) > 0.25 ? mix(m.bg, '#000000', 0.3) : '#ffffff';
  const triplets: Record<string, string> = {
    'surface-950': m.bg, 'surface-900': mix(m.bg, m.ink, 0.05), 'surface-850': mix(m.bg, m.ink, 0.09), 'surface-800': mix(m.bg, m.ink, 0.15),
    'surface-700': mix(m.bg, m.ink, 0.24), 'surface-600': mix(m.bg, m.ink, 0.4),
    'ink-100': m.ink, 'ink-200': mix(m.ink, m.bg, 0.1), 'ink-300': mix(m.ink, m.bg, 0.22), 'ink-400': mix(m.ink, m.bg, 0.32),
    'accent-300': m.accent, 'accent-400': mix(m.accent, m.bg, 0.1), 'accent-500': mix(m.accent, m.bg, 0.2), 'accent-600': mix(m.accent, m.bg, 0.3),
    signal: m.accent, paper: m.ink, 'line-rgb': m.ink,
    'research-stage': m.stage, 'research-stage-ink': m.stageInk, 'research-stage-muted': muted, 'research-stage-accent': m.stageInk,
    'research-card': card, 'research-card-ink': m.ink, 'research-card-secondary': mix(m.ink, card, 0.12), 'research-card-muted': mix(m.ink, card, 0.3),
    'research-card-accent': m.accent, 'research-card-line': m.ink, 'research-card-shadow': mix(m.stage, '#000000', 0.7),
    'contact-stage': m.stage, 'contact-primary': m.stageInk, 'contact-secondary': muted, 'contact-line': m.stageInk,
  };
  const colors: Record<string, string> = {
    'research-card-border': mix(card, m.ink, 0.18), 'research-button': m.stageInk, 'research-button-ink': m.stage, 'research-button-hover': muted,
    'research-card-hover': mix(m.accent, m.ink, 0.3), 'research-card-button-ink': onAccent, 'research-focus': m.ink, 'research-summary-hover': mix(card, m.ink, 0.07),
    'contact-field': field, 'contact-field-ink': fieldInk, 'contact-field-border': mix(m.stage, '#000000', 0.35), 'contact-placeholder': mix(fieldInk, field, 0.35),
    'contact-control': m.stageInk, 'contact-control-ink': m.stage, 'contact-disabled': mix(m.stage, '#000000', 0.3), 'contact-focus': m.stageInk,
    'on-accent': onAccent, 'scene-low': m.low, 'scene-mid': m.mid, 'scene-high': m.high, 'scene-old': m.old,
  };
  return [
    ...Object.entries(triplets).map(([key, value]) => `--${key}:${rgb(value).join(' ')}`),
    ...Object.entries(colors).map(([key, value]) => `--${key}:${value}`),
  ].join(';');
}

export const paletteCss = (list: Palette[]) =>
  list
    .map(({ id, dark, light }) => {
      const root = `:root[data-palette='${id}']`;
      return `${root}:not([data-theme]),${root}[data-theme='light']{${variables(light, 'light')}}`
        + `@media(prefers-color-scheme:dark){${root}:not([data-theme]){${variables(dark, 'dark')}}}`
        + `${root}[data-theme='dark']{${variables(dark, 'dark')}}`;
    })
    .join('');
