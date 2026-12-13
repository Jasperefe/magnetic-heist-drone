// Central economy tuning for Magnetic Heist Drone.
//
// Before this file existed, level loot values grew ~100x across the 100-level campaign
// (≈5k on level 1 → ≈500k on level 100) while everything in the Garage cost ≈141k in total.
// Players could buy every upgrade, perk and skin by level ~11 and then had nothing left
// to earn for. These helpers flatten the payout curve and give the ad rewards sensible,
// progress-scaled amounts.

import type { LevelConfig, SaveData } from '../types';
import { HEIST_LEVELS } from '../levels/heistLevels';

/** Cash a typical player should be able to bank from a level (loot + boss), before smash/time bonuses. */
export function levelPayoutTarget(levelIndex: number, hasBoss: boolean): number {
  const base = 4000 + 110 * Math.max(0, levelIndex);
  return Math.round(base * (hasBoss ? 1.3 : 1));
}

/** Multiplier applied to every loot/boss payout in a campaign level (never above 1). */
export function levelPayoutScale(level: LevelConfig, levelIndex: number): number {
  if (level.isArena || level.endless) return 1;
  const lootTotal = (level.loot ?? []).reduce((sum, l) => sum + (l.value || 0), 0);
  const bossTotal = level.boss?.lootValue ?? 0;
  const raw = lootTotal + bossTotal;
  if (raw <= 0) return 1;
  return Math.min(1, levelPayoutTarget(levelIndex, Boolean(level.boss)) / raw);
}

// Fight Arena & Survival payouts (previously 1000+400w per wave clear, 3000+400w per Titan,
// 2800+600w per survival safe — a day-one farm that outpaced the campaign).
export const arenaWaveClearCash = (wave: number) => 400 + wave * 120;
export const arenaTitanCash = (wave: number) => 1200 + wave * 200;
export const survivalSafeCash = (wave: number) => 1000 + wave * 250;

/** Share of loot kept when a campaign heist fails (the rest can be recovered with a reward ad). */
export const FAIL_KEEP_RATIO = 0.5;

/** Index of the furthest level the player has unlocked — used to scale ad rewards. */
export function progressIndex(save: SaveData): number {
  let idx = 0;
  HEIST_LEVELS.forEach((l, i) => {
    if (save.unlockedLevels.includes(l.id)) idx = i;
  });
  return idx;
}

const round50 = (v: number) => Math.max(50, Math.round(v / 50) * 50);

/** Garage "watch ad for cash" amount: ~45% of what the current level pays. */
export function adCashReward(save: SaveData): number {
  return round50(levelPayoutTarget(progressIndex(save), false) * 0.45);
}

/** Daily bonus for streak day 1..7 (resets after a missed day). */
export function dailyBonusAmount(save: SaveData, streakDay: number): number {
  const day = Math.max(1, Math.min(7, streakDay));
  return round50(levelPayoutTarget(progressIndex(save), false) * (0.25 + 0.1 * (day - 1)));
}

export const FREE_UPGRADES_PER_DAY = 3;
export const SKIP_LEVEL_AFTER_FAILS = 3;
export const EXTRA_TIME_SEC = 20;
export const REVIVE_ARMOR_RATIO = 0.5;
export const POWER_PACK_SEC = 20;

/** Local calendar day number, used for daily limits. */
export function dayStamp(d = new Date()): number {
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
}
