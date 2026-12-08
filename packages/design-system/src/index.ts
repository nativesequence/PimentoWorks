import type { EpistemicStatus } from '../../schemas/src/index.ts';

/**
 * Locked Pimento Works Brand Tokens (ADR-001).
 * Shared across apps/web, apps/ops, and static root surfaces.
 */
export const EDITORIAL_TOKENS = {
  paper: '#f2e8d2',
  paper2: '#e8dcc1',
  paperSoft: '#faf5e8',
  white: '#fffdf8',
  ink: '#221f1a',
  ink2: '#3d3830',
  muted: '#696255',
  dusk: '#1c2219',
  espresso: '#24201c',
  pimento: '#a33226',
  pimentoHi: '#c44234',
  pine: '#3d5635',
  gold: '#cfa14b'
} as const;

export const STUDIO_TOKENS = {
  bg: '#141713',
  surface: '#1c201a',
  surface2: '#242921',
  surface3: '#2d3429',
  ink: '#f5f1e6',
  inkDim: 'rgba(245, 241, 230, 0.72)',
  inkMuted: 'rgba(245, 241, 230, 0.56)',
  pimento: '#c94432',
  pimentoHi: '#e25944',
  pine: '#5aa36d',
  gold: '#d9ac52',
  line: 'rgba(245, 241, 230, 0.12)',
  lineStrong: 'rgba(245, 241, 230, 0.24)'
} as const;

export const EPISTEMIC_BADGE_META: Record<
  EpistemicStatus,
  { label: string; tone: 'demo' | 'observed' | 'modeled' | 'verified' | 'unavailable'; bg: string; fg: string; border: string }
> = {
  demo: {
    label: 'Demo Data',
    tone: 'demo',
    bg: 'rgba(145, 168, 208, 0.16)',
    fg: '#bfd4f6',
    border: 'rgba(145, 168, 208, 0.36)'
  },
  observed: {
    label: 'Observed',
    tone: 'observed',
    bg: 'rgba(90, 163, 109, 0.16)',
    fg: '#9de2b0',
    border: 'rgba(90, 163, 109, 0.34)'
  },
  modeled: {
    label: 'Modeled',
    tone: 'modeled',
    bg: 'rgba(217, 172, 82, 0.16)',
    fg: '#f0cf82',
    border: 'rgba(217, 172, 82, 0.34)'
  },
  verified: {
    label: 'Verified',
    tone: 'verified',
    bg: 'rgba(90, 163, 109, 0.22)',
    fg: '#b8f0c7',
    border: 'rgba(90, 163, 109, 0.48)'
  },
  unavailable: {
    label: 'Unavailable',
    tone: 'unavailable',
    bg: 'rgba(245, 241, 230, 0.08)',
    fg: '#d4cfc3',
    border: 'rgba(245, 241, 230, 0.24)'
  }
};

export function formatUsd(amount: number): string {
  const rounded = Math.round(amount);
  const abs = '$' + Math.abs(rounded).toLocaleString('en-US');
  return rounded < 0 ? '-' + abs : abs;
}
