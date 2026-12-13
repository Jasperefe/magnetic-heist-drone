import { FIGHT_ARENA_LEVEL, HEIST_LEVELS } from '../levels/heistLevels';
import type { PerkId, SaveData, SkinId, UpgradeKey } from '../types';
import { registerAutoSave, storageGet, storageSet } from '../platform';

const SAVE_KEY = 'magnetic_heist_save_v1';

export const DEFAULT_SAVE: SaveData = {
  schemaVersion: 1,
  cash: 0,
  upgrades: {
    magnet: 1,
    tether: 1,
    thruster: 1,
    armorTimer: 1,
    pulse: 1,
    booster: 1,
  },
  unlockedPerks: [],
  activePerks: [],
  unlockedSkins: ['yellow'],
  equippedSkin: 'yellow',
  selectedLevelId: HEIST_LEVELS[0].id,
  bestLevelCash: {},
  completedLevels: [],
  unlockedLevels: [HEIST_LEVELS[0].id],
  survivalBestScore: 0,
  survivalBestWave: 0,
  arenaBestScore: 0,
  arenaBestWave: 0,
  muted: false,
  adSkinProgress: {},
  dailyLastDay: 0,
  dailyStreak: 0,
  freeUpgradeDay: 0,
  freeUpgradesUsed: 0,
};

export interface UpgradeInfo {
  key: UpgradeKey;
  name: string;
  desc: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  statText: (lvl: number) => string;
}

export const UPGRADES: UpgradeInfo[] = [
  {
    key: 'magnet',
    name: 'Magnet Strength',
    desc: 'Stronger magnetic pull on heavy safes and faster fling impulse.',
    maxLevel: 5,
    baseCost: 1500,
    costStep: 1500,
    statText: (l) => `${100 + (l - 1) * 25}% Pull & Fling`,
  },
  {
    key: 'tether',
    name: 'Tether Length',
    desc: 'Longer wrecking-ball arc radius and heavier impact damage.',
    maxLevel: 5,
    baseCost: 1400,
    costStep: 1400,
    statText: (l) => `${(4.8 + (l - 1) * 0.65).toFixed(1)}m Arc • +${(l - 1) * 18}% DMG`,
  },
  {
    key: 'thruster',
    name: 'Thruster Speed',
    desc: 'Higher flight thrust and sharper whipping turns around corners.',
    maxLevel: 5,
    baseCost: 1300,
    costStep: 1300,
    statText: (l) => `${100 + (l - 1) * 12}% Thrust`,
  },
  {
    key: 'armorTimer',
    name: 'Armor & Timer',
    desc: 'Reinforced drone plating and extra heist countdown seconds.',
    maxLevel: 5,
    baseCost: 1500,
    costStep: 1500,
    statText: (l) => `${100 + (l - 1) * 20} HP • +${(l - 1) * 5}s`,
  },
  {
    key: 'pulse',
    name: 'Pulse Capacitor',
    desc: 'Faster Magnetic Pulse recharge, wider shockwave radius & stronger deflects.',
    maxLevel: 5,
    baseCost: 1400,
    costStep: 1400,
    statText: (l) => `${(1.35 - (l - 1) * 0.15).toFixed(2)}s CD • +${(l - 1) * 15}% Force`,
  },
  {
    key: 'booster',
    name: 'Afterburner Core',
    desc: 'Faster boost recharge, lower fuel drain & higher peak boost velocity.',
    maxLevel: 5,
    baseCost: 1350,
    costStep: 1350,
    statText: (l) => `+${(l - 1) * 18}% Recharge • ${(1.48 + (l - 1) * 0.08).toFixed(2)}x Boost`,
  },
];

export interface PerkInfo {
  id: PerkId;
  name: string;
  desc: string;
  cost: number;
  accent: string;
}

export const PERKS: PerkInfo[] = [
  {
    id: 'blastGuard',
    name: 'Blast Shielding',
    desc: 'Immune to your own barrel explosions & -25% Boss shockwave damage.',
    cost: 15000,
    accent: '#f97316',
  },
  {
    id: 'portalVortex',
    name: 'Portal Vortex',
    desc: 'Expands Extraction Portal capture radius & pulls nearby loot inward.',
    cost: 30000,
    accent: '#22c55e',
  },
  {
    id: 'comboMaster',
    name: 'Combo Overdrive',
    desc: 'Extends smash combo timer by +50% & grants +25% bonus combo cash.',
    cost: 50000,
    accent: '#ec4899',
  },
  {
    id: 'cashBroker',
    name: 'Heist Broker',
    desc: 'Boosts all extracted loot values and smash cash rewards by +25%.',
    cost: 75000,
    accent: '#eab308',
  },
];

export interface SkinInfo {
  id: SkinId;
  name: string;
  desc: string;
  cost: number;
  /** If set, the skin can also be unlocked by watching this many reward ads. */
  adViews?: number;
  swatch: string;
}

export const SKINS: SkinInfo[] = [
  {
    id: 'yellow',
    name: 'Industrial Amber',
    desc: 'Brushed titanium electromagnet chassis with high-vis amber armor.',
    cost: 0,
    swatch: '#f59e0b',
  },
  {
    id: 'cyberpunk',
    name: 'Cyberpunk Neon',
    desc: 'Obsidian stealth frame laced with glowing magenta plasma coils & neon ring.',
    cost: 5000,
    swatch: '#ec4899',
  },
  {
    id: 'crimson',
    name: 'Crimson Striker',
    desc: 'Anodized racing-red hull with blazing solar rotor discs & ember trail.',
    cost: 10000,
    adViews: 3,
    swatch: '#ef4444',
  },
  {
    id: 'skull',
    name: 'Golden Skull',
    desc: '24-karat sculpted gold cranium shell with crimson targeting optics.',
    cost: 20000,
    swatch: '#fbbf24',
  },
  {
    id: 'arctic',
    name: 'Arctic Cryo',
    desc: 'Glacier-white chassis with crystalline cyan halo & frost-spark trail.',
    cost: 35000,
    adViews: 5,
    swatch: '#38bdf8',
  },
  {
    id: 'ufo',
    name: 'UFO Saucer',
    desc: 'Sleek extraterrestrial disc with emerald tractor emitters.',
    cost: 60000,
    swatch: '#34d399',
  },
  {
    id: 'phantom',
    name: 'Void Phantom',
    desc: 'Obsidian skull frame orbited by dual counter-spinning violet energy rings.',
    cost: 100000,
    swatch: '#a855f7',
  },
  {
    id: 'quantum',
    name: 'Quantum Nova',
    desc: 'Solar-gold alien saucer with dual gyroscope plasma rings & starlight trail.',
    cost: 160000,
    swatch: '#10b981',
  },
];

const VALID_SKIN_IDS: SkinId[] = [
  'yellow',
  'cyberpunk',
  'crimson',
  'skull',
  'arctic',
  'ufo',
  'phantom',
  'quantum',
];
const VALID_PERK_IDS: PerkId[] = ['blastGuard', 'portalVortex', 'comboMaster', 'cashBroker'];

export function getUpgradeCost(info: UpgradeInfo, currentLevel: number): number {
  // Each level costs ~2.9x the previous one, so upgrades keep pace with the rising difficulty and are
  // typically maxed around levels 50–65 (was a flat +base per level: everything maxed by level ~11).
  void info.costStep;
  return Math.round((info.baseCost * Math.pow(2.9, Math.max(0, currentLevel - 1))) / 50) * 50;
}

export function getPlayerStats(save: SaveData) {
  const m = save.upgrades.magnet;
  const t = save.upgrades.tether;
  const th = save.upgrades.thruster;
  const at = save.upgrades.armorTimer;
  const p = save.upgrades.pulse ?? 1;
  const b = save.upgrades.booster ?? 1;
  return {
    magnetPower: 1 + (m - 1) * 0.25,
    flingMultiplier: 1 + (m - 1) * 0.14,
    tetherLength: 4.8 + (t - 1) * 0.65,
    latchRange: 8.5 + (t - 1) * 0.85,
    impactDamageMult: 1 + (t - 1) * 0.18,
    moveSpeed: 15.0 + (th - 1) * 1.8,
    maxArmor: 100 + (at - 1) * 20,
    bonusTimeSec: (at - 1) * 5,
    pulseCooldownSec: Math.max(0.65, 1.35 - (p - 1) * 0.15),
    pulseRadiusBonus: (p - 1) * 0.85,
    pulseForceMult: 1 + (p - 1) * 0.15,
    boostDrainMult: Math.max(0.58, 1 - (b - 1) * 0.10),
    boostRegenMult: 1 + (b - 1) * 0.18,
    boostSpeedMult: 1.48 + (b - 1) * 0.08,
  };
}

export function isLevelUnlocked(save: SaveData, levelId: string): boolean {
  if (levelId === FIGHT_ARENA_LEVEL.id) return true;
  if (levelId === HEIST_LEVELS[0].id) return true;
  return save.unlockedLevels.includes(levelId);
}

export function unlockNextLevel(save: SaveData, completedLevelId: string): string | null {
  if (!save.completedLevels.includes(completedLevelId)) {
    save.completedLevels.push(completedLevelId);
  }
  if (!save.unlockedLevels.includes(completedLevelId)) {
    save.unlockedLevels.push(completedLevelId);
  }
  const idx = HEIST_LEVELS.findIndex((l) => l.id === completedLevelId);
  if (idx >= 0 && idx + 1 < HEIST_LEVELS.length) {
    const nextLevel = HEIST_LEVELS[idx + 1];
    if (!save.unlockedLevels.includes(nextLevel.id)) {
      save.unlockedLevels.push(nextLevel.id);
      return nextLevel.id;
    }
  }
  return null;
}

export function hydrateSave(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') return structuredClone(DEFAULT_SAVE);
  const r = raw as Partial<SaveData>;
  const up = r.upgrades && typeof r.upgrades === 'object' ? r.upgrades : ({} as Partial<SaveData['upgrades']>);
  const clampLvl = (v: unknown) =>
    Number.isFinite(v) ? Math.max(1, Math.min(5, Math.floor(Number(v)))) : 1;
  const validLevelIds = new Set(HEIST_LEVELS.map((l) => l.id));
  const unlockedSkins = Array.isArray(r.unlockedSkins)
    ? Array.from(new Set(['yellow', ...r.unlockedSkins])).filter((s): s is SkinId =>
        VALID_SKIN_IDS.includes(s as SkinId)
      )
    : (['yellow'] as SkinId[]);
  const equippedSkin =
    r.equippedSkin && unlockedSkins.includes(r.equippedSkin as SkinId)
      ? (r.equippedSkin as SkinId)
      : 'yellow';

  const unlockedPerks = Array.isArray(r.unlockedPerks)
    ? Array.from(new Set(r.unlockedPerks)).filter((p): p is PerkId => VALID_PERK_IDS.includes(p as PerkId))
    : [];
  const activePerks = Array.isArray(r.activePerks)
    ? Array.from(new Set(r.activePerks)).filter(
        (p): p is PerkId => unlockedPerks.includes(p as PerkId)
      )
    : [];

  const completedLevels = Array.isArray(r.completedLevels)
    ? Array.from(new Set(r.completedLevels.filter((id): id is string => typeof id === 'string' && validLevelIds.has(id))))
    : [];

  const unlockedSet = new Set<string>([HEIST_LEVELS[0].id]);
  if (Array.isArray(r.unlockedLevels)) {
    for (const id of r.unlockedLevels) {
      if (typeof id === 'string' && validLevelIds.has(id)) unlockedSet.add(id);
    }
  }
  // Ensure sequential consistency: any completed level unlocks itself and the next level
  for (const cid of completedLevels) {
    unlockedSet.add(cid);
    const idx = HEIST_LEVELS.findIndex((l) => l.id === cid);
    if (idx >= 0 && idx + 1 < HEIST_LEVELS.length) {
      unlockedSet.add(HEIST_LEVELS[idx + 1].id);
    }
  }
  const unlockedLevels = HEIST_LEVELS.map((l) => l.id).filter((id) => unlockedSet.has(id));

  const rawSelected = typeof r.selectedLevelId === 'string' ? r.selectedLevelId : HEIST_LEVELS[0].id;
  const selectedLevelId = unlockedSet.has(rawSelected)
    ? rawSelected
    : unlockedLevels[unlockedLevels.length - 1] ?? HEIST_LEVELS[0].id;

  return {
    schemaVersion: 1,
    cash: Number.isFinite(r.cash) ? Math.max(0, Math.floor(Number(r.cash))) : 0,
    upgrades: {
      magnet: clampLvl(up.magnet),
      tether: clampLvl(up.tether),
      thruster: clampLvl(up.thruster),
      armorTimer: clampLvl(up.armorTimer),
      pulse: clampLvl(up.pulse),
      booster: clampLvl(up.booster),
    },
    unlockedPerks,
    activePerks,
    unlockedSkins,
    equippedSkin,
    selectedLevelId,
    bestLevelCash:
      r.bestLevelCash && typeof r.bestLevelCash === 'object' ? { ...r.bestLevelCash } : {},
    completedLevels,
    unlockedLevels,
    survivalBestScore: Number.isFinite(r.survivalBestScore) ? Math.max(0, Number(r.survivalBestScore)) : 0,
    survivalBestWave: Number.isFinite(r.survivalBestWave) ? Math.max(0, Number(r.survivalBestWave)) : 0,
    arenaBestScore: Number.isFinite(r.arenaBestScore) ? Math.max(0, Number(r.arenaBestScore)) : 0,
    arenaBestWave: Number.isFinite(r.arenaBestWave) ? Math.max(0, Number(r.arenaBestWave)) : 0,
    muted: Boolean(r.muted),
    adSkinProgress: hydrateAdProgress(r.adSkinProgress),
    dailyLastDay: finiteInt(r.dailyLastDay),
    dailyStreak: Math.min(7, finiteInt(r.dailyStreak)),
    freeUpgradeDay: finiteInt(r.freeUpgradeDay),
    freeUpgradesUsed: finiteInt(r.freeUpgradesUsed),
  };
}

function finiteInt(v: unknown): number {
  return Number.isFinite(v) ? Math.max(0, Math.floor(Number(v))) : 0;
}

function hydrateAdProgress(v: unknown): Partial<Record<SkinId, number>> {
  const out: Partial<Record<SkinId, number>> = {};
  if (v && typeof v === 'object') {
    for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
      if (VALID_SKIN_IDS.includes(k as SkinId)) out[k as SkinId] = finiteInt(n);
    }
  }
  return out;
}

export class MetaStore {
  data: SaveData = structuredClone(DEFAULT_SAVE);
  private unsubAutoSave: (() => void) | null = null;

  async load(): Promise<SaveData> {
    const raw = await storageGet<unknown>(SAVE_KEY, null);
    this.data = hydrateSave(raw);
    this.unsubAutoSave = registerAutoSave(() => ({ [SAVE_KEY]: this.data }));
    return this.data;
  }

  async saveNow(): Promise<void> {
    await storageSet(SAVE_KEY, this.data);
  }

  buyUpgrade(key: UpgradeKey): boolean {
    const info = UPGRADES.find((u) => u.key === key);
    if (!info) return false;
    const lvl = this.data.upgrades[key] ?? 1;
    if (lvl >= info.maxLevel) return false;
    const cost = getUpgradeCost(info, lvl);
    if (this.data.cash < cost) return false;
    this.data.cash -= cost;
    this.data.upgrades[key] = lvl + 1;
    void this.saveNow();
    return true;
  }

  buyOrTogglePerk(id: PerkId): 'bought' | 'toggled' | false {
    if (this.data.unlockedPerks.includes(id)) {
      if (this.data.activePerks.includes(id)) {
        this.data.activePerks = this.data.activePerks.filter((p) => p !== id);
      } else {
        this.data.activePerks.push(id);
      }
      void this.saveNow();
      return 'toggled';
    }
    const info = PERKS.find((p) => p.id === id);
    if (!info || this.data.cash < info.cost) return false;
    this.data.cash -= info.cost;
    this.data.unlockedPerks.push(id);
    this.data.activePerks.push(id);
    void this.saveNow();
    return 'bought';
  }

  selectOrBuySkin(id: SkinId): boolean {
    if (this.data.unlockedSkins.includes(id)) {
      this.data.equippedSkin = id;
      void this.saveNow();
      return true;
    }
    const info = SKINS.find((s) => s.id === id);
    if (!info || this.data.cash < info.cost) return false;
    this.data.cash -= info.cost;
    this.data.unlockedSkins.push(id);
    this.data.equippedSkin = id;
    void this.saveNow();
    return true;
  }

  addCash(amount: number): void {
    this.data.cash += Math.max(0, Math.round(amount));
    void this.saveNow();
  }

  /** Counts one reward-ad view toward an ad-unlockable skin; unlocks & equips it when complete. */
  addSkinAdView(id: SkinId): 'progress' | 'unlocked' | false {
    const info = SKINS.find((s) => s.id === id);
    if (!info?.adViews || this.data.unlockedSkins.includes(id)) return false;
    const n = (this.data.adSkinProgress[id] ?? 0) + 1;
    this.data.adSkinProgress[id] = n;
    if (n >= info.adViews) {
      this.data.unlockedSkins.push(id);
      this.data.equippedSkin = id;
      void this.saveNow();
      return 'unlocked';
    }
    void this.saveNow();
    return 'progress';
  }

  freeUpgradesLeft(today: number, perDay: number): number {
    if (this.data.freeUpgradeDay !== today) return perDay;
    return Math.max(0, perDay - this.data.freeUpgradesUsed);
  }

  /** Raises an upgrade one level for free (reward ad). */
  grantFreeUpgrade(key: UpgradeKey, today: number, perDay: number): boolean {
    const info = UPGRADES.find((u) => u.key === key);
    if (!info) return false;
    const lvl = this.data.upgrades[key] ?? 1;
    if (lvl >= info.maxLevel || this.freeUpgradesLeft(today, perDay) <= 0) return false;
    if (this.data.freeUpgradeDay !== today) {
      this.data.freeUpgradeDay = today;
      this.data.freeUpgradesUsed = 0;
    }
    this.data.freeUpgradesUsed++;
    this.data.upgrades[key] = lvl + 1;
    void this.saveNow();
    return true;
  }

  /** Daily bonus state for `today`: which streak day is claimable, or null if already claimed. */
  dailyBonusDay(today: number): number | null {
    if (this.data.dailyLastDay === today) return null;
    const continues = this.data.dailyLastDay === today - 1;
    return continues ? Math.min(7, this.data.dailyStreak + 1) : 1;
  }

  claimDaily(today: number, amount: number): void {
    const day = this.dailyBonusDay(today);
    if (day === null) return;
    this.data.dailyStreak = day;
    this.data.dailyLastDay = today;
    this.addCash(amount);
  }

  dispose(): void {
    this.unsubAutoSave?.();
  }
}
