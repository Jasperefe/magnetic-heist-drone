// Smooth difficulty progression across the 100-level campaign.
//
// Problems this fixes (measured by scoring every level's enemies, turrets, lasers, targets, timer and boss):
//  • Enemy behaviour (fire rate, bullet speed, aim lead) stopped scaling at level 8, stayed flat until 30,
//    then jumped at level 31.
//  • Hand-built levels 1–30 zig-zag: e.g. level 12 was about half as hard as level 11.
//  • Each new sector restarted easier than the end of the previous one, and 60→65 was a cliff.
//
// Approach: one smoothly rising enemy-skill curve for all levels, then a per-level correction that
// nudges enemy strength and the timer toward a smooth target, so levels with lighter content get
// tougher enemies / tighter timers and over-stuffed levels get a little slack.

import type { LevelConfig } from '../types';
import { HEIST_LEVELS } from '../levels/heistLevels';

export interface LevelDifficulty {
  /** Early-game skill ramp (same meaning as the old per-level `diffScale`, 0..~7.5). */
  ds: number;
  /** Late-game tier 0..1 (was 0 until level 30, then jumped). Now rises smoothly from level 10. */
  ht: number;
  /** Multiplies enemy fire rate (higher = shoots more often). */
  fireMul: number;
  /** Multiplies enemy bullet speed. */
  speedMul: number;
  /** Multiplies the level timer. */
  timeMul: number;
}

/** Least-squares quadratic fit y ≈ a + b·i + c·i² (the smooth "expected" curve). */
function fitQuadratic(xs: number[], ys: number[]): (i: number) => number {
  const n = xs.length;
  let s0 = n, s1 = 0, s2 = 0, s3 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0;
  for (let k = 0; k < n; k++) {
    const x = xs[k], y = ys[k];
    s1 += x; s2 += x * x; s3 += x ** 3; s4 += x ** 4;
    t0 += y; t1 += x * y; t2 += x * x * y;
  }
  // Solve the 3×3 normal equations with Cramer's rule.
  const det = (m: number[][]) =>
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const A = [[s0, s1, s2], [s1, s2, s3], [s2, s3, s4]];
  const D = det(A) || 1;
  const a = det([[t0, s1, s2], [t1, s2, s3], [t2, s3, s4]]) / D;
  const b = det([[s0, t0, s2], [s1, t1, s3], [s2, t2, s4]]) / D;
  const c = det([[s0, s1, t0], [s1, s2, t1], [s2, s3, t2]]) / D;
  return (i) => a + b * i + c * i * i;
}

let table: LevelDifficulty[] | null = null;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Enemy skill curve: early ramp (ds) plus a late tier (ht) that now rises smoothly from level 10. */
const skill = (i: number) => ({ ds: Math.min(7.5, i), ht: Math.pow(clamp((i - 9) / 90, 0, 1), 1.4) });

/**
 * Rough challenge score of a level with the given enemy multipliers. Mirrors the enemy formulas in
 * HeistWorld.updateEnemiesAndProjectiles (fire interval, bullet speed, aim lead, turret bursts).
 */
function score(l: LevelConfig, i: number, fireMul: number, speedMul: number, timeMul: number): number {
  const { ds, ht } = skill(i);
  const dFire = Math.max(1.05, Math.max(1.5, 2.25 - ds * 0.1) - ht * 0.42) / fireMul;
  const dSp = (11.2 + Math.min(4.2, ds * 0.65) + ht * 4.2) * speedMul;
  const dLead = Math.min(0.32, Math.min(0.24, ds * 0.04) + ht * 0.08);
  const tFire = Math.max(0.92, Math.max(1.25, 2.0 - ds * 0.11) - ht * 0.32) / fireMul;
  const tSp = (12.2 + Math.min(4.5, ds * 0.65) + ht * 4.5) * speedMul;
  const tLead = Math.min(0.4, Math.min(0.32, ds * 0.055) + ht * 0.08);
  const burst = i >= 60 ? 3 : ds >= 4 ? 2 : 1;
  const drone = (1 / dFire) * (dSp / 11.2) * (1 + dLead) * (1 + ht * 0.4);
  const turret = (1 / tFire) * burst * 0.6 * (tSp / 12.2) * (1 + tLead);
  const en = l.enemies ?? [];
  const nd = en.filter((e) => e.kind === 'drone').length;
  const nt = en.filter((e) => e.kind === 'turret').length;
  const boss = l.boss ? (l.boss.armorPlates ?? 3) * (l.boss.coreHp ?? 3) * 0.25 * (1 + ht) * fireMul : 0;
  const threat = nd * drone + nt * turret + (l.lasers?.length ?? 0) * 0.5 + boss;
  const targets = (l.loot ?? []).filter((x) => x.isTarget).length + (l.boss ? 1 : 0);
  const press = (Math.max(1, targets) / ((l.durationSec * timeMul) / 60)) * (1 + (l.arenaWidth * l.arenaDepth) / 3000);
  return threat * 0.6 + press * 2.2;
}

function build(): LevelDifficulty[] {
  const idx: number[] = [];
  const raw: number[] = [];
  HEIST_LEVELS.forEach((l, i) => {
    if (l.endless || l.isArena) return;
    idx.push(i);
    raw.push(score(l, i, 1, 1, 1));
  });
  // Smooth target curve, made strictly rising.
  const fit = fitQuadratic(idx, raw);
  let floor = 0;
  const target = new Map<number, number>();
  for (const i of idx) {
    floor = Math.max(floor * 1.0 + 0.0001, fit(i));
    target.set(i, floor);
  }

  return HEIST_LEVELS.map((l, i) => {
    const { ds, ht } = skill(i);
    if (l.endless || l.isArena) return { ds, ht, fireMul: 1, speedMul: 1, timeMul: 1 };
    // r > 1: this level is easier than the curve expects → stronger enemies and a tighter timer.
    const r = (target.get(i) ?? 1) / Math.max(0.5, score(l, i, 1, 1, 1));
    // Hand-built levels 1–30 vary more in content, so they get a wider correction range.
    const early = i < 30;
    // New players: the first 3 levels are never made harder than designed, and levels 4–10 only a little.
    const maxUp = i < 3 ? 1 : i < 10 ? 1.3 : early ? 1.8 : 1.5;
    const minTime = i < 3 ? 1 : i < 10 ? 0.9 : early ? 0.8 : 0.85;
    const fireMul = clamp(Math.pow(r, 0.9), early ? 0.6 : 0.75, maxUp);
    return {
      ds,
      ht,
      fireMul,
      speedMul: 1 + (fireMul - 1) * 0.4,
      timeMul: clamp(Math.pow(r, -0.35), minTime, early ? 1.2 : 1.15),
    };
  });
}

export function difficultyFor(levelIndex: number, level: LevelConfig): LevelDifficulty {
  if (!table) table = build();
  if (level.isArena || level.endless || levelIndex < 0 || levelIndex >= table.length) {
    return { ds: Math.min(7.5, Math.max(0, levelIndex)), ht: 0, fireMul: 1, speedMul: 1, timeMul: 1 };
  }
  return table[levelIndex];
}

/** For tools/tests. */
export const _debug = { score };
