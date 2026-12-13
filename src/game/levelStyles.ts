// Distinct visual settings for every part of the campaign.
//
// Before: every level used a near-white stud floor, the same blue sky and the same toy-brick walls,
// so all 100 levels looked like one arena. Each setting below changes the floor, sky, fog, lighting,
// wall colors and the scenery around the arena, so you can tell at a glance where a heist takes place.

import * as THREE from 'three';
import type { LevelConfig } from '../types';

export type StyleId =
  | 'bank'
  | 'museum'
  | 'ship'
  | 'vault'
  | 'foundry'
  | 'penthouse'
  | 'neon'
  | 'orbital'
  | 'diamond'
  | 'fleet'
  | 'blacksite'
  | 'spire'
  | 'citadel'
  | 'arena';

type FloorSpec =
  | { tex: 'bank_floor' | 'museum_floor' | 'ship_deck' | 'vault_floor' | 'cracked_wall'; tint?: string; tile: number; emissive?: string; emissiveIntensity?: number }
  | { proc: ProcFloor; tile: number };

type ProcFloor =
  | { kind: 'neonGrid'; base: string; line1: string; line2: string }
  | { kind: 'panels'; base: string; alt: string; strip: string }
  | { kind: 'hex'; base: string; line: string }
  | { kind: 'rings'; base: string; ring: string }
  | { kind: 'checkerMarble'; a: string; b: string; vein: string }
  | { kind: 'planks'; base: string; alt: string }
  | { kind: 'sand'; base: string; alt: string };

export interface LevelStyle {
  id: StyleId;
  sky: [string, string, string]; // zenith, middle, horizon
  stars: number;
  clouds: boolean;
  fog: { color: number; near: number; far: number };
  exposure: number;
  env: number;
  hemi: { sky: number; ground: number; i: number };
  sun: { color: number; i: number };
  rim: { color: number; i: number };
  floor: FloorSpec;
  skirt: { color: string; alt: string; water?: boolean; emissive?: string };
  perimeter: { wall: string; wallAlt: string; trim: string; glow: number };
  solid: { base: string; alt: string; cap: string };
  cracked: { base: string; alt: string; emissive: number };
  glass: number;
}

const S = (s: LevelStyle) => s;

export const LEVEL_STYLES: Record<StyleId, LevelStyle> = {
  bank: S({
    id: 'bank', sky: ['#0284c7', '#38bdf8', '#bae6fd'], stars: 0, clouds: true,
    fog: { color: 0x9bdcff, near: 95, far: 210 }, exposure: 1.02, env: 0.3,
    hemi: { sky: 0xffffff, ground: 0x86efac, i: 1.05 }, sun: { color: 0xfff7dc, i: 1.65 }, rim: { color: 0x38bdf8, i: 0.38 },
    floor: { tex: 'bank_floor', tile: 5 },
    skirt: { color: '#22c55e', alt: '#16a34a' },
    perimeter: { wall: '#2563eb', wallAlt: '#1d4ed8', trim: '#facc15', glow: 0x38bdf8 },
    solid: { base: '#3b82f6', alt: '#2563eb', cap: '#facc15' },
    cracked: { base: '#f97316', alt: '#fb923c', emissive: 0x7c2d12 },
    glass: 0x7dd3fc,
  }),
  museum: S({
    id: 'museum', sky: ['#c2410c', '#fb923c', '#fde68a'], stars: 0, clouds: true,
    fog: { color: 0xfcd9a8, near: 90, far: 200 }, exposure: 1.0, env: 0.3,
    hemi: { sky: 0xfff1d6, ground: 0xd6a36a, i: 1.0 }, sun: { color: 0xffd9a0, i: 1.7 }, rim: { color: 0xfb923c, i: 0.4 },
    floor: { tex: 'museum_floor', tile: 9 },
    skirt: { color: '#b91c1c', alt: '#991b1b' },
    perimeter: { wall: '#f5f0e6', wallAlt: '#e7dcc8', trim: '#d4a017', glow: 0xfbbf24 },
    solid: { base: '#e7e5e4', alt: '#d6d3d1', cap: '#d4a017' },
    cracked: { base: '#b45309', alt: '#d97706', emissive: 0x78350f },
    glass: 0xfde68a,
  }),
  ship: S({
    id: 'ship', sky: ['#075985', '#0ea5e9', '#e0f2fe'], stars: 0, clouds: true,
    fog: { color: 0xb6e3f7, near: 90, far: 200 }, exposure: 1.02, env: 0.32,
    hemi: { sky: 0xffffff, ground: 0x0e7490, i: 1.0 }, sun: { color: 0xfffbeb, i: 1.7 }, rim: { color: 0x22d3ee, i: 0.4 },
    floor: { tex: 'ship_deck', tile: 6 },
    skirt: { color: '#0369a1', alt: '#075985', water: true },
    perimeter: { wall: '#ef4444', wallAlt: '#dc2626', trim: '#f8fafc', glow: 0xfacc15 },
    solid: { base: '#f97316', alt: '#ea580c', cap: '#facc15' },
    cracked: { base: '#a16207', alt: '#ca8a04', emissive: 0x713f12 },
    glass: 0x67e8f9,
  }),
  vault: S({
    id: 'vault', sky: ['#020617', '#1e1b4b', '#3730a3'], stars: 120, clouds: false,
    fog: { color: 0x1e1b4b, near: 70, far: 170 }, exposure: 1.05, env: 0.4,
    hemi: { sky: 0xc7d2fe, ground: 0x312e81, i: 0.9 }, sun: { color: 0xe0e7ff, i: 1.6 }, rim: { color: 0xfacc15, i: 0.55 },
    floor: { tex: 'vault_floor', tile: 6, tint: '#c7d2fe' },
    skirt: { color: '#312e81', alt: '#1e1b4b' },
    perimeter: { wall: '#64748b', wallAlt: '#475569', trim: '#facc15', glow: 0xfacc15 },
    solid: { base: '#94a3b8', alt: '#64748b', cap: '#facc15' },
    cracked: { base: '#f59e0b', alt: '#fbbf24', emissive: 0x92400e },
    glass: 0xa5b4fc,
  }),
  foundry: S({
    id: 'foundry', sky: ['#1c0a05', '#7c2d12', '#f97316'], stars: 0, clouds: false,
    fog: { color: 0x7c2d12, near: 60, far: 150 }, exposure: 1.05, env: 0.3,
    hemi: { sky: 0xffd2a8, ground: 0x7c2d12, i: 0.95 }, sun: { color: 0xffb070, i: 1.7 }, rim: { color: 0xff5a1f, i: 0.9 },
    floor: { tex: 'cracked_wall', tile: 6, emissive: '#ff7a1a', emissiveIntensity: 0.35 },
    skirt: { color: '#292524', alt: '#1c1917', emissive: '#3b0a00' },
    perimeter: { wall: '#57534e', wallAlt: '#44403c', trim: '#f97316', glow: 0xff7a1a },
    solid: { base: '#78716c', alt: '#57534e', cap: '#f97316' },
    cracked: { base: '#ea580c', alt: '#f97316', emissive: 0xc2410c },
    glass: 0xfdba74,
  }),
  penthouse: S({
    id: 'penthouse', sky: ['#1e1b4b', '#7e22ce', '#f472b6'], stars: 80, clouds: false,
    fog: { color: 0x6b21a8, near: 75, far: 180 }, exposure: 1.05, env: 0.45,
    hemi: { sky: 0xfbcfe8, ground: 0x4c1d95, i: 0.95 }, sun: { color: 0xffd6e7, i: 1.55 }, rim: { color: 0xf472b6, i: 0.7 },
    floor: { proc: { kind: 'planks', base: '#3f2a1d', alt: '#56392a' }, tile: 4 },
    skirt: { color: '#1f2937', alt: '#111827' },
    perimeter: { wall: '#e2e8f0', wallAlt: '#cbd5e1', trim: '#f472b6', glow: 0xf472b6 },
    solid: { base: '#f1f5f9', alt: '#e2e8f0', cap: '#f472b6' },
    cracked: { base: '#db2777', alt: '#ec4899', emissive: 0x831843 },
    glass: 0xf9a8d4,
  }),
  neon: S({
    id: 'neon', sky: ['#030014', '#1e0b3a', '#4c1d95'], stars: 160, clouds: false,
    fog: { color: 0x1e0b3a, near: 60, far: 160 }, exposure: 1.1, env: 0.35,
    hemi: { sky: 0xc4b5fd, ground: 0x1e0b3a, i: 0.85 }, sun: { color: 0xe9d5ff, i: 1.45 }, rim: { color: 0x22d3ee, i: 0.9 },
    floor: { proc: { kind: 'neonGrid', base: '#0f0a24', line1: '#22d3ee', line2: '#e879f9' }, tile: 6 },
    skirt: { color: '#0b0820', alt: '#120c30', emissive: '#1a0b40' },
    perimeter: { wall: '#1e1b4b', wallAlt: '#312e81', trim: '#22d3ee', glow: 0xe879f9 },
    solid: { base: '#312e81', alt: '#3730a3', cap: '#22d3ee' },
    cracked: { base: '#c026d3', alt: '#e879f9', emissive: 0xa21caf },
    glass: 0x22d3ee,
  }),
  orbital: S({
    id: 'orbital', sky: ['#000000', '#020617', '#0c1a3a'], stars: 400, clouds: false,
    fog: { color: 0x020617, near: 80, far: 200 }, exposure: 1.08, env: 0.45,
    hemi: { sky: 0xe0f2fe, ground: 0x0f172a, i: 0.85 }, sun: { color: 0xffffff, i: 1.9 }, rim: { color: 0x60a5fa, i: 0.8 },
    floor: { proc: { kind: 'panels', base: '#cbd5e1', alt: '#94a3b8', strip: '#38bdf8' }, tile: 6 },
    skirt: { color: '#1e293b', alt: '#0f172a' },
    perimeter: { wall: '#e2e8f0', wallAlt: '#cbd5e1', trim: '#38bdf8', glow: 0x38bdf8 },
    solid: { base: '#cbd5e1', alt: '#94a3b8', cap: '#38bdf8' },
    cracked: { base: '#0ea5e9', alt: '#38bdf8', emissive: 0x0369a1 },
    glass: 0x93c5fd,
  }),
  diamond: S({
    id: 'diamond', sky: ['#831843', '#ec4899', '#fbcfe8'], stars: 0, clouds: true,
    fog: { color: 0xf9a8d4, near: 90, far: 200 }, exposure: 0.95, env: 0.5,
    hemi: { sky: 0xffffff, ground: 0xf9a8d4, i: 1.05 }, sun: { color: 0xfff5fb, i: 1.6 }, rim: { color: 0xa5f3fc, i: 0.6 },
    floor: { tex: 'bank_floor', tile: 5, tint: '#ffb3dc' },
    skirt: { color: '#f0abfc', alt: '#e879f9' },
    perimeter: { wall: '#fdf2f8', wallAlt: '#fce7f3', trim: '#eab308', glow: 0x67e8f9 },
    solid: { base: '#f9a8d4', alt: '#f472b6', cap: '#eab308' },
    cracked: { base: '#a855f7', alt: '#c084fc', emissive: 0x6b21a8 },
    glass: 0x67e8f9,
  }),
  fleet: S({
    id: 'fleet', sky: ['#1e293b', '#475569', '#94a3b8'], stars: 0, clouds: true,
    fog: { color: 0x64748b, near: 65, far: 170 }, exposure: 1.05, env: 0.35,
    hemi: { sky: 0xe2e8f0, ground: 0x1e3a5f, i: 1.0 }, sun: { color: 0xf1f5f9, i: 1.6 }, rim: { color: 0x93c5fd, i: 0.5 },
    floor: { tex: 'ship_deck', tile: 6, tint: '#7c8a9e' },
    skirt: { color: '#1e3a8a', alt: '#172554', water: true },
    perimeter: { wall: '#475569', wallAlt: '#334155', trim: '#facc15', glow: 0xef4444 },
    solid: { base: '#64748b', alt: '#475569', cap: '#facc15' },
    cracked: { base: '#b91c1c', alt: '#dc2626', emissive: 0x7f1d1d },
    glass: 0x93c5fd,
  }),
  blacksite: S({
    id: 'blacksite', sky: ['#000000', '#0a0a0a', '#3f0d12'], stars: 60, clouds: false,
    fog: { color: 0x1a0505, near: 55, far: 150 }, exposure: 1.12, env: 0.3,
    hemi: { sky: 0xfca5a5, ground: 0x1f0a0a, i: 0.8 }, sun: { color: 0xf5f5f5, i: 1.55 }, rim: { color: 0xef4444, i: 1.0 },
    floor: { proc: { kind: 'hex', base: '#18181b', line: '#ef4444' }, tile: 5 },
    skirt: { color: '#0a0a0a', alt: '#171717' },
    perimeter: { wall: '#27272a', wallAlt: '#18181b', trim: '#ef4444', glow: 0xef4444 },
    solid: { base: '#3f3f46', alt: '#27272a', cap: '#ef4444' },
    cracked: { base: '#dc2626', alt: '#ef4444', emissive: 0x991b1b },
    glass: 0xfca5a5,
  }),
  spire: S({
    id: 'spire', sky: ['#0b0016', '#3b0764', '#a21caf'], stars: 260, clouds: false,
    fog: { color: 0x2e1065, near: 65, far: 170 }, exposure: 1.1, env: 0.4,
    hemi: { sky: 0xf0abfc, ground: 0x2e1065, i: 0.9 }, sun: { color: 0xf5d0fe, i: 1.5 }, rim: { color: 0xa855f7, i: 1.0 },
    floor: { proc: { kind: 'rings', base: '#1e0b3a', ring: '#c084fc' }, tile: 8 },
    skirt: { color: '#0b0016', alt: '#1e0b3a', emissive: '#2e1065' },
    perimeter: { wall: '#4c1d95', wallAlt: '#3b0764', trim: '#f0abfc', glow: 0xc084fc },
    solid: { base: '#6d28d9', alt: '#5b21b6', cap: '#f0abfc' },
    cracked: { base: '#22d3ee', alt: '#67e8f9', emissive: 0x0e7490 },
    glass: 0xe9d5ff,
  }),
  citadel: S({
    id: 'citadel', sky: ['#7c2d12', '#f59e0b', '#fef3c7'], stars: 0, clouds: true,
    fog: { color: 0xfcd34d, near: 80, far: 190 }, exposure: 1.0, env: 0.5,
    hemi: { sky: 0xfff7d6, ground: 0x78350f, i: 1.0 }, sun: { color: 0xffe0a0, i: 1.75 }, rim: { color: 0xfbbf24, i: 0.6 },
    floor: { proc: { kind: 'checkerMarble', a: '#111827', b: '#f8e7b0', vein: '#d4a017' }, tile: 4 },
    skirt: { color: '#1f2937', alt: '#111827' },
    perimeter: { wall: '#111827', wallAlt: '#1f2937', trim: '#eab308', glow: 0xeab308 },
    solid: { base: '#1f2937', alt: '#111827', cap: '#eab308' },
    cracked: { base: '#b91c1c', alt: '#dc2626', emissive: 0x7f1d1d },
    glass: 0xfde68a,
  }),
  arena: S({
    id: 'arena', sky: ['#9a3412', '#fb923c', '#fed7aa'], stars: 0, clouds: true,
    fog: { color: 0xfdba74, near: 85, far: 190 }, exposure: 1.0, env: 0.3,
    hemi: { sky: 0xfff1e0, ground: 0xc2410c, i: 1.0 }, sun: { color: 0xffe4c4, i: 1.75 }, rim: { color: 0xf97316, i: 0.5 },
    floor: { proc: { kind: 'sand', base: '#e8c48a', alt: '#d9ad6b' }, tile: 6 },
    skirt: { color: '#a16207', alt: '#854d0e' },
    perimeter: { wall: '#b91c1c', wallAlt: '#991b1b', trim: '#facc15', glow: 0xf97316 },
    solid: { base: '#d6d3d1', alt: '#a8a29e', cap: '#b91c1c' },
    cracked: { base: '#f97316', alt: '#fb923c', emissive: 0x7c2d12 },
    glass: 0xfed7aa,
  }),
};

/** Picks the setting from the level's title / sector so the look matches the level's name. */
export function styleIdForLevel(level: LevelConfig, levelIndex: number): StyleId {
  if (level.isArena) return 'arena';
  const title = level.title.toLowerCase();
  if (levelIndex >= 30) {
    const sector = Math.floor((levelIndex - 30) / 10);
    return (['neon', 'orbital', 'diamond', 'fleet', 'blacksite', 'spire', 'citadel'] as StyleId[])[Math.min(6, sector)];
  }
  if (title.includes('foundry')) return 'foundry';
  if (title.includes('penthouse') || title.includes('skyline')) return 'penthouse';
  if (title.includes('black-site')) return 'blacksite';
  if (title.includes('citadel') || title.includes('apex omega') || title.includes('fortress')) return 'citadel';
  if (title.includes('cryo')) return 'orbital';
  if (title.includes('imperial') || title.includes('mirror')) return 'diamond';
  if (title.includes('dreadnought') || title.includes('storm')) return 'fleet';
  if (level.theme === 'museum') return 'museum';
  if (level.theme === 'ship') return 'ship';
  if (level.theme === 'vault') return 'vault';
  return 'bank';
}

// ───────────────────────── Textures ─────────────────────────

const texLoader = new THREE.TextureLoader();
const fileTexCache = new Map<string, THREE.Texture>();
const procCache = new Map<string, { map: THREE.CanvasTexture; emissive?: THREE.CanvasTexture }>();
const skyCache = new Map<StyleId, THREE.CanvasTexture>();

function fileTexture(name: string): THREE.Texture {
  let t = fileTexCache.get(name);
  if (!t) {
    t = texLoader.load(`assets/textures/${name}.jpg`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    fileTexCache.set(name, t);
  }
  return t;
}

function canvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')!];
}

function toTex(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function proceduralFloor(p: ProcFloor): { map: THREE.CanvasTexture; emissive?: THREE.CanvasTexture } {
  const key = JSON.stringify(p);
  const hit = procCache.get(key);
  if (hit) return hit;
  const N = 512;
  const [c, g] = canvas(N);
  const [ec, eg] = canvas(N);
  eg.fillStyle = '#000';
  eg.fillRect(0, 0, N, N);
  let hasEmissive = false;
  const r = rng(N + key.length);

  if (p.kind === 'neonGrid') {
    g.fillStyle = p.base;
    g.fillRect(0, 0, N, N);
    for (let i = 0; i <= 4; i++) {
      const v = (i * N) / 4;
      for (const ctx of [g, eg]) {
        ctx.strokeStyle = i % 2 ? p.line2 : p.line1;
        ctx.lineWidth = i % 4 === 0 ? 10 : 5;
        ctx.beginPath();
        ctx.moveTo(v, 0);
        ctx.lineTo(v, N);
        ctx.moveTo(0, v);
        ctx.lineTo(N, v);
        ctx.stroke();
      }
    }
    hasEmissive = true;
  } else if (p.kind === 'panels') {
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        g.fillStyle = (x + y) % 2 ? p.alt : p.base;
        g.fillRect(x * 256, y * 256, 256, 256);
        g.strokeStyle = 'rgba(15,23,42,0.45)';
        g.lineWidth = 6;
        g.strokeRect(x * 256 + 3, y * 256 + 3, 250, 250);
        g.fillStyle = 'rgba(15,23,42,0.5)';
        for (const [dx, dy] of [[18, 18], [238, 18], [18, 238], [238, 238]]) {
          g.beginPath();
          g.arc(x * 256 + dx, y * 256 + dy, 6, 0, Math.PI * 2);
          g.fill();
        }
      }
    for (const ctx of [g, eg]) {
      ctx.fillStyle = p.strip;
      ctx.fillRect(0, 250, N, 12);
      ctx.fillRect(250, 0, 12, N);
    }
    hasEmissive = true;
  } else if (p.kind === 'hex') {
    g.fillStyle = p.base;
    g.fillRect(0, 0, N, N);
    const R = 64;
    const w = Math.sqrt(3) * R;
    for (let row = -1; row < 7; row++)
      for (let col = -1; col < 6; col++) {
        const cx = col * w + (row % 2 ? w / 2 : 0);
        const cy = row * R * 1.5;
        for (const ctx of [g, eg]) {
          ctx.strokeStyle = p.line;
          ctx.lineWidth = 3;
          ctx.beginPath();
          for (let k = 0; k <= 6; k++) {
            const a = Math.PI / 6 + (k * Math.PI) / 3;
            const px = cx + R * 0.92 * Math.cos(a);
            const py = cy + R * 0.92 * Math.sin(a);
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        g.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.04})`;
        g.fill();
      }
    hasEmissive = true;
  } else if (p.kind === 'rings') {
    g.fillStyle = p.base;
    g.fillRect(0, 0, N, N);
    for (let i = 1; i <= 5; i++) {
      for (const ctx of [g, eg]) {
        ctx.strokeStyle = p.ring;
        ctx.globalAlpha = 1 - i * 0.13;
        ctx.lineWidth = i === 5 ? 8 : 4;
        ctx.beginPath();
        ctx.arc(N / 2, N / 2, i * 48, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    hasEmissive = true;
  } else if (p.kind === 'checkerMarble') {
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        g.fillStyle = (x + y) % 2 ? p.b : p.a;
        g.fillRect(x * 256, y * 256, 256, 256);
      }
    g.strokeStyle = 'rgba(255,255,255,0.12)';
    g.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      g.beginPath();
      let x = r() * N;
      let y = r() * N;
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        x += (r() - 0.5) * 120;
        y += (r() - 0.5) * 120;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.strokeStyle = p.vein;
    g.lineWidth = 8;
    g.strokeRect(0, 0, N, N);
    g.beginPath();
    g.moveTo(256, 0);
    g.lineTo(256, N);
    g.moveTo(0, 256);
    g.lineTo(N, 256);
    g.stroke();
  } else if (p.kind === 'planks') {
    const h = N / 8;
    for (let i = 0; i < 8; i++) {
      const off = (i % 2) * (N / 2);
      for (let k = -1; k < 2; k++) {
        g.fillStyle = (i + k) % 2 ? p.alt : p.base;
        g.fillRect(off + k * (N / 2) * 1, i * h, N / 2, h);
      }
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, i * h, N, 3);
    }
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 300; i++) g.fillRect(r() * N, r() * N, 40 + r() * 80, 1);
  } else {
    g.fillStyle = p.base;
    g.fillRect(0, 0, N, N);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = r() > 0.5 ? p.alt : 'rgba(255,255,255,0.25)';
      g.fillRect(r() * N, r() * N, 2 + r() * 3, 2 + r() * 3);
    }
    g.strokeStyle = 'rgba(120,53,15,0.18)';
    g.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.arc(r() * N, r() * N, 60 + r() * 120, 0, Math.PI);
      g.stroke();
    }
  }
  const out = { map: toTex(c), emissive: hasEmissive ? toTex(ec) : undefined };
  procCache.set(key, out);
  return out;
}

export function floorMaterial(style: LevelStyle, aw: number, ad: number): THREE.MeshStandardMaterial {
  const f = style.floor;
  const repX = Math.max(2, Math.round(aw / f.tile));
  const repY = Math.max(2, Math.round(ad / f.tile));
  if ('tex' in f) {
    const map = fileTexture(f.tex).clone();
    map.needsUpdate = true;
    map.repeat.set(repX, repY);
    const mat = new THREE.MeshStandardMaterial({
      map,
      color: new THREE.Color(f.tint ?? '#ffffff'),
      roughness: 0.42,
      metalness: 0.06,
    });
    if (f.emissive) {
      mat.emissive = new THREE.Color(f.emissive);
      mat.emissiveMap = map;
      mat.emissiveIntensity = f.emissiveIntensity ?? 0.3;
    }
    return mat;
  }
  const { map, emissive } = proceduralFloor(f.proc);
  const m = map.clone();
  m.needsUpdate = true;
  m.repeat.set(repX, repY);
  const mat = new THREE.MeshStandardMaterial({ map: m, roughness: 0.38, metalness: 0.12 });
  if (emissive) {
    const e = emissive.clone();
    e.needsUpdate = true;
    e.repeat.set(repX, repY);
    mat.emissive = new THREE.Color('#ffffff');
    mat.emissiveMap = e;
    mat.emissiveIntensity = 0.9;
  }
  return mat;
}

export function skyTexture(style: LevelStyle): THREE.CanvasTexture {
  const hit = skyCache.get(style.id);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, style.sky[0]);
  grad.addColorStop(0.45, style.sky[1]);
  grad.addColorStop(0.62, style.sky[2]);
  grad.addColorStop(1, style.sky[2]);
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 256);
  const r = rng(style.id.length * 97 + 13);
  for (let i = 0; i < style.stars; i++) {
    const y = r() * 140;
    g.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.65})`;
    const s = r() < 0.08 ? 2 : 1;
    g.fillRect(r() * 512, y, s, s);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  skyCache.set(style.id, t);
  return t;
}

// ───────────────────────── Scenery around the arena ─────────────────────────

const geoBox = new THREE.BoxGeometry(1, 1, 1);
const geoCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const geoCone = new THREE.ConeGeometry(0.5, 1, 16);
const matCache = new Map<string, THREE.Material>();

function mat(color: string, emissive?: string, ei = 1): THREE.Material {
  const k = `${color}|${emissive ?? ''}|${ei}`;
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.45,
      metalness: 0.1,
      emissive: emissive ? new THREE.Color(emissive) : undefined,
      emissiveIntensity: emissive ? ei : 0,
    });
    matCache.set(k, m);
  }
  return m;
}

class Decor {
  root = new THREE.Group();
  constructor(public aw: number, public ad: number, seed: number) {
    this.r = rng(seed);
  }
  r: () => number;
  box(x: number, y: number, z: number, w: number, h: number, d: number, m: THREE.Material, ry = 0): THREE.Mesh {
    const mesh = new THREE.Mesh(geoBox, m);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y + h / 2, z);
    mesh.rotation.y = ry;
    this.root.add(mesh);
    return mesh;
  }
  cyl(x: number, y: number, z: number, rad: number, h: number, m: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(geoCyl, m);
    mesh.scale.set(rad * 2, h, rad * 2);
    mesh.position.set(x, y + h / 2, z);
    this.root.add(mesh);
    return mesh;
  }
  cone(x: number, y: number, z: number, rad: number, h: number, m: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(geoCone, m);
    mesh.scale.set(rad * 2, h, rad * 2);
    mesh.position.set(x, y + h / 2, z);
    this.root.add(mesh);
    return mesh;
  }
  /** Points along the far side (behind the arena) and the left/right sides. */
  far(count: number, gap = 4): number[][] {
    const out: number[][] = [];
    const z = -this.ad / 2 - gap;
    for (let i = 0; i < count; i++) out.push([-this.aw / 2 - 4 + ((this.aw + 8) * (i + 0.5)) / count, z]);
    return out;
  }
  sides(countPerSide: number, gap = 4): number[][] {
    const out: number[][] = [];
    for (const s of [-1, 1])
      for (let i = 0; i < countPerSide; i++)
        // Only the back two-thirds of each side: scenery near the camera would hide the action.
        out.push([s * (this.aw / 2 + gap), -this.ad / 2 - 2 + (this.ad * 0.62 * (i + 0.5)) / countPerSide]);
    return out;
  }
}

/** Builds the scenery for a style. Nothing here has physics; it only frames the arena. */
export function buildDecor(style: LevelStyle, aw: number, ad: number, seed: number): THREE.Group {
  const d = new Decor(aw, ad, seed);
  const R = d.r;
  switch (style.id) {
    case 'bank': {
      const marble = mat('#f8fafc');
      const gold = mat('#facc15', '#a16207', 0.25);
      for (const [x, z] of [...d.far(7, 4.5), ...d.sides(3, 4.5)]) {
        d.cyl(x, 0, z, 0.9, 8, marble);
        d.box(x, 8, z, 2.6, 0.6, 2.6, marble);
        d.box(x, 0, z, 2.4, 0.5, 2.4, marble);
      }
      d.box(0, 8.6, -ad / 2 - 4.5, aw + 10, 1.2, 2.8, marble);
      for (const [x, z] of d.sides(2, 8)) for (let k = 0; k < 4; k++) for (let j = 0; j < 4 - k; j++) d.box(x - 1.5 + j + k * 0.5, k * 0.5, z, 0.9, 0.45, 1.6, gold);
      break;
    }
    case 'museum': {
      const wall = mat('#f5ecd9');
      const frame = mat('#d4a017', '#78350f', 0.2);
      d.box(0, 0, -ad / 2 - 5, aw + 14, 9, 1, wall);
      const colors = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#f59e0b', '#0891b2'];
      const n = Math.round(aw / 8);
      for (let i = 0; i < n; i++) {
        const x = -aw / 2 + 4 + (i * (aw - 8)) / Math.max(1, n - 1);
        d.box(x, 3, -ad / 2 - 4.4, 4.4, 3.4, 0.3, frame);
        d.box(x, 3.3, -ad / 2 - 4.2, 3.8, 2.8, 0.2, mat(colors[i % colors.length]));
      }
      for (const [x, z] of d.sides(3, 4.5)) {
        d.box(x, 0, z, 2, 1.2, 2, wall);
        d.cyl(x, 1.2, z, 0.5, 1.4, mat('#facc15', '#a16207', 0.3));
        d.cone(x, 2.6, z, 0.7, 1.2, mat('#facc15', '#a16207', 0.3));
      }
      break;
    }
    case 'ship':
    case 'fleet': {
      const cols = style.id === 'ship' ? ['#ef4444', '#2563eb', '#16a34a', '#f59e0b', '#7c3aed'] : ['#475569', '#64748b', '#334155'];
      for (const [x, z] of d.sides(3, 6)) {
        const h = 1 + Math.floor(R() * 3);
        for (let k = 0; k < h; k++) d.box(x, k * 2.6, z, 2.6, 2.6, 5.6, mat(cols[Math.floor(R() * cols.length)]));
      }
      if (style.id === 'ship') {
        const yellow = mat('#facc15');
        for (const x of [-aw / 4, aw / 4]) {
          const z = -ad / 2 - 6;
          d.box(x, 0, z, 1.2, 14, 1.2, yellow);
          d.box(x + 4, 14, z, 12, 1, 1.2, yellow);
          d.box(x + 9.5, 9, z, 0.15, 5, 0.15, mat('#1f2937'));
          d.box(x + 8.5, 6.5, z - 0.6, 3, 2.6, 2.6, mat(cols[Math.floor(R() * cols.length)]));
        }
      } else {
        const grey = mat('#475569');
        d.box(0, -2, -ad / 2 - 12, aw + 20, 5, 8, grey);
        for (const x of [-aw / 3, 0, aw / 3]) {
          d.box(x, 3, -ad / 2 - 12, 5, 3, 5, mat('#334155'));
          d.box(x + 2.5, 4.5, -ad / 2 - 12, 6, 0.8, 0.8, mat('#1e293b'));
        }
        d.box(aw / 2 - 6, 3, -ad / 2 - 12, 4, 10, 4, mat('#64748b'));
        d.cyl(aw / 2 - 6, 13, -ad / 2 - 12, 1.6, 0.4, mat('#ef4444', '#ef4444', 1.2));
      }
      break;
    }
    case 'vault': {
      const steel = mat('#94a3b8');
      const z = -ad / 2 - 6;
      const door = d.cyl(0, 6, z, 7, 1.6, steel);
      door.rotation.x = Math.PI / 2;
      door.position.y = 7;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(7, 0.6, 12, 40), mat('#facc15', '#a16207', 0.4));
      ring.position.set(0, 7, z + 0.9);
      d.root.add(ring);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        d.box(Math.cos(a) * 3.2, 7 + Math.sin(a) * 3.2 - 0.3, z + 1, 0.6, 0.6, 0.6, mat('#e2e8f0'));
      }
      d.box(0, 6.4, z + 1.1, 6, 1.2, 0.4, mat('#cbd5e1'));
      for (const [x, zz] of d.sides(3, 5)) for (let k = 0; k < 5; k++) d.cyl(x + (R() - 0.5) * 2, k * 0.25, zz + (R() - 0.5) * 2, 0.7, 0.22, mat('#facc15', '#a16207', 0.3));
      break;
    }
    case 'foundry': {
      const brick = mat('#7f1d1d');
      for (const [x, z] of d.far(5, 6)) {
        d.cyl(x, 0, z, 1.6, 12 + R() * 6, brick);
        d.cyl(x, 12, z - 0.01, 1.8, 0.6, mat('#ff7a1a', '#ff5a00', 2));
      }
      for (const [x, z] of d.sides(2, 6)) {
        d.cyl(x, 0, z, 3, 0.3, mat('#ff6a00', '#ff4d00', 2.2));
        d.box(x, 0, z + 4, 1, 5, 1, mat('#44403c'));
      }
      break;
    }
    case 'penthouse':
    case 'neon': {
      const neon = style.id === 'neon';
      const winTex = windowTexture(neon);
      const n = Math.round(aw / 4);
      for (let i = 0; i < n; i++) {
        const x = -aw / 2 - 8 + ((aw + 16) * i) / (n - 1);
        const h = 10 + R() * 22;
        const m = new THREE.MeshStandardMaterial({ color: neon ? '#1e1b4b' : '#1f2937', emissive: '#ffffff', emissiveMap: winTex, emissiveIntensity: neon ? 1.2 : 0.9, map: winTex });
        const b = d.box(x, -4, -ad / 2 - 9 - R() * 8, 3.5 + R() * 2.5, h, 3.5 + R() * 2, m);
        void b;
      }
      for (const [x, z] of d.sides(3, 5)) {
        if (neon) {
          d.box(x, 0, z, 0.35, 7, 0.35, mat('#22d3ee', '#22d3ee', 2));
          d.box(x, 7, z, 2.6, 0.35, 0.35, mat('#e879f9', '#e879f9', 2));
        } else {
          d.box(x, 0, z, 2.2, 0.9, 2.2, mat('#e2e8f0'));
          d.cone(x, 0.9, z, 1.1, 2.4, mat('#16a34a'));
        }
      }
      break;
    }
    case 'orbital': {
      const planet = new THREE.Mesh(new THREE.SphereGeometry(16, 32, 24), mat('#2563eb', '#1d4ed8', 0.35));
      planet.position.set(aw * 0.35, 10, -ad / 2 - 45);
      d.root.add(planet);
      const ringM = new THREE.Mesh(new THREE.TorusGeometry(24, 1.2, 8, 60), mat('#93c5fd', '#60a5fa', 0.6));
      ringM.position.copy(planet.position);
      ringM.rotation.set(1.2, 0.3, 0);
      d.root.add(ringM);
      const panel = mat('#1e40af', '#1d4ed8', 0.35);
      for (const [x, z] of d.sides(3, 6)) {
        d.box(x, 0, z, 0.4, 3, 0.4, mat('#cbd5e1'));
        d.box(x, 3, z, 3.2, 0.15, 5, panel);
      }
      break;
    }
    case 'diamond': {
      const crystalCols = ['#67e8f9', '#f0abfc', '#a5b4fc'];
      for (const [x, z] of [...d.far(6, 5), ...d.sides(3, 5)]) {
        for (let k = 0; k < 3; k++) {
          const c = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), mat(crystalCols[k % 3], crystalCols[k % 3], 0.6));
          const s = 1 + R() * 1.6;
          c.scale.set(s * 0.7, s * 1.8, s * 0.7);
          c.position.set(x + (R() - 0.5) * 3, s * 1.6, z + (R() - 0.5) * 3);
          c.rotation.set((R() - 0.5) * 0.5, R() * 3, (R() - 0.5) * 0.5);
          d.root.add(c);
        }
        d.box(x, 0, z, 2.4, 0.6, 2.4, mat('#eab308', '#a16207', 0.3));
      }
      break;
    }
    case 'blacksite': {
      const rack = serverTexture();
      const rm = new THREE.MeshStandardMaterial({ color: '#0a0a0a', map: rack, emissive: '#ffffff', emissiveMap: rack, emissiveIntensity: 1.2 });
      for (const [x, z] of [...d.far(8, 4.5), ...d.sides(4, 4.5)]) d.box(x, 0, z, 2.2, 5, 1.4, rm);
      const beam = new THREE.MeshBasicMaterial({ color: '#ff3b3b', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false });
      for (const x of [-aw / 3, aw / 3]) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(4, 18, 24, 1, true), beam);
        c.position.set(x, 9, -ad / 2 - 3);
        c.rotation.x = 0.5;
        d.root.add(c);
        d.cyl(x, 0, -ad / 2 - 6, 0.5, 18, mat('#27272a'));
        d.cyl(x, 18, -ad / 2 - 6, 0.9, 0.8, mat('#ef4444', '#ef4444', 2.2));
      }
      break;
    }
    case 'spire': {
      for (let i = 0; i < 14; i++) {
        const c = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), mat('#c084fc', '#a855f7', 1.2));
        const s = 0.8 + R() * 2;
        c.scale.set(s, s * 2, s);
        const side = R() < 0.5 ? -1 : 1;
        c.position.set(side * (aw / 2 + 4 + R() * 8), 4 + R() * 10, -ad / 2 + R() * ad * 0.6 - 6);
        c.rotation.set(R() * 3, R() * 3, R() * 3);
        d.root.add(c);
      }
      for (let i = 0; i < 3; i++) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(8 + i * 5, 0.25, 8, 64), mat('#f0abfc', '#e879f9', 1.6));
        t.position.set(0, 10 + i * 3, -ad / 2 - 18);
        t.rotation.x = 0.2;
        d.root.add(t);
      }
      break;
    }
    case 'citadel': {
      const black = mat('#111827');
      const gold = mat('#eab308', '#a16207', 0.4);
      for (const [x, z] of [...d.far(5, 6), ...d.sides(2, 6)]) {
        const h = 8 + R() * 8;
        d.box(x, 0, z, 3.2, h, 3.2, black);
        d.box(x, h, z, 3.8, 0.6, 3.8, gold);
        d.cone(x, h + 0.6, z, 1.8, 4, gold);
        d.box(x + 1.7, h - 5, z, 0.1, 4, 1.6, mat('#b91c1c'));
      }
      break;
    }
    case 'arena': {
      const stone = mat('#d6d3d1');
      for (let k = 0; k < 4; k++) {
        d.box(0, k * 1.4, -ad / 2 - 4 - k * 1.8, aw + 12 + k * 3, 1.4, 1.8, stone);
        for (const s of [-1, 1]) d.box(s * (aw / 2 + 4 + k * 1.8), k * 1.4, 0, 1.8, 1.4, ad + 6, stone);
      }
      for (const [x, z] of d.far(6, 11)) {
        d.box(x, 0, z, 0.2, 10, 0.2, mat('#78350f'));
        d.box(x + 1.2, 7.5, z, 2.2, 2.2, 0.1, mat(R() < 0.5 ? '#dc2626' : '#facc15'));
      }
      break;
    }
  }
  d.root.traverse((o) => {
    o.castShadow = false;
    o.receiveShadow = false;
  });
  return d.root;
}

let winTexCache: Record<string, THREE.CanvasTexture> = {};
function windowTexture(neon: boolean): THREE.CanvasTexture {
  const k = neon ? 'n' : 'p';
  if (winTexCache[k]) return winTexCache[k];
  const [c, g] = canvas(128);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 128);
  const r = rng(neon ? 7 : 3);
  const lit = neon ? ['#22d3ee', '#e879f9', '#a78bfa'] : ['#fde68a', '#fbbf24', '#fef3c7'];
  for (let y = 4; y < 128; y += 12)
    for (let x = 4; x < 128; x += 12) {
      if (r() < 0.55) {
        g.fillStyle = lit[Math.floor(r() * lit.length)];
        g.fillRect(x, y, 7, 8);
      }
    }
  const t = toTex(c);
  t.repeat.set(1, 2);
  winTexCache[k] = t;
  return t;
}

let serverTex: THREE.CanvasTexture | null = null;
function serverTexture(): THREE.CanvasTexture {
  if (serverTex) return serverTex;
  const [c, g] = canvas(64);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 64, 64);
  const r = rng(11);
  for (let y = 3; y < 64; y += 6)
    for (let x = 4; x < 60; x += 7) {
      if (r() < 0.6) {
        g.fillStyle = r() < 0.7 ? '#22c55e' : '#ef4444';
        g.fillRect(x, y, 3, 2);
      }
    }
  serverTex = toTex(c);
  return serverTex;
}

void winTexCache;
