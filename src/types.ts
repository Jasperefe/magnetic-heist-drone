export type GameScreen = 'title' | 'playing' | 'paused' | 'gameover';

export type ThemeId = 'bank' | 'museum' | 'ship' | 'vault';

export type UpgradeKey = 'magnet' | 'tether' | 'thruster' | 'armorTimer' | 'pulse' | 'booster';

export type PerkId = 'blastGuard' | 'portalVortex' | 'comboMaster' | 'cashBroker';

export type SkinId =
  | 'yellow'
  | 'cyberpunk'
  | 'crimson'
  | 'skull'
  | 'arctic'
  | 'ufo'
  | 'phantom'
  | 'quantum';

export type WeightClass = 'light' | 'medium' | 'heavy';

export type LootModelType =
  | 'safe'
  | 'statue'
  | 'cargo_crate'
  | 'armored_vehicle'
  | 'cash_register'
  | 'gold_stack'
  | 'pedestal'
  | 'trash_can'
  | 'barrel'
  | 'explosive_barrel'
  | 'quantum_core'
  | 'diamond_vault'
  | 'antimatter_pod';

export interface LootPlacement {
  type: LootModelType;
  x: number;
  z: number;
  isTarget?: boolean;
  value: number;
  weight: number;
  weightClass: WeightClass;
  label: string;
}

export interface WallPlacement {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  kind: 'solid' | 'cracked' | 'glass';
}

export interface LaserPlacement {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  generatorX: number;
  generatorZ: number;
}

export interface EnemyPlacement {
  kind: 'drone' | 'turret';
  x: number;
  z: number;
  patrolX?: number;
  patrolZ?: number;
}

export interface ConveyorPlacement {
  x: number;
  z: number;
  w: number;
  d: number;
  dirX: number;
  dirZ: number;
  speed: number;
  kind?: 'push' | 'boost' | 'hazard';
}

export interface BossConfig {
  x: number;
  z: number;
  name: string;
  armorPlates: number;
  coreHp: number;
  lootValue: number;
  lootLabel: string;
}

export type PowerupType = 'magnet' | 'shield' | 'turbo' | 'emp' | 'repair';

export interface PowerupPlacement {
  type: PowerupType;
  x: number;
  z: number;
}

export interface LevelConfig {
  id: string;
  title: string;
  subtitle: string;
  theme: ThemeId;
  tag?: string;
  sectorId?: number;
  bulletinKey?: string;
  durationSec: number;
  endless?: boolean;
  isArena?: boolean;
  arenaWidth: number;
  arenaDepth: number;
  spawn: { x: number; z: number };
  portal: { x: number; z: number };
  walls: WallPlacement[];
  loot: LootPlacement[];
  lasers: LaserPlacement[];
  enemies: EnemyPlacement[];
  conveyors?: ConveyorPlacement[];
  powerups?: PowerupPlacement[];
  boss?: BossConfig;
}

export interface SaveData {
  schemaVersion: number;
  cash: number;
  upgrades: Record<UpgradeKey, number>;
  unlockedPerks: PerkId[];
  activePerks: PerkId[];
  unlockedSkins: SkinId[];
  equippedSkin: SkinId;
  selectedLevelId: string;
  bestLevelCash: Record<string, number>;
  completedLevels: string[];
  unlockedLevels: string[];
  survivalBestScore: number;
  survivalBestWave: number;
  arenaBestScore: number;
  arenaBestWave: number;
  muted: boolean;
  /** Reward-ad views counted toward skins that can be unlocked by watching ads. */
  adSkinProgress: Partial<Record<SkinId, number>>;
  /** Daily bonus: last claimed local day stamp and current streak (1..7). */
  dailyLastDay: number;
  dailyStreak: number;
  /** Free upgrades (reward ad) used on `freeUpgradeDay`. */
  freeUpgradeDay: number;
  freeUpgradesUsed: number;
}

export interface RunSummary {
  won: boolean;
  reason: string;
  levelId: string;
  levelTitle: string;
  endless: boolean;
  arena?: boolean;
  waveReached: number;
  lootValue: number;
  comboBonus: number;
  timeBonus: number;
  totalEarned: number;
  targetsExtracted: number;
  targetsTotal: number;
  destructionCount: number;
  maxCombo: number;
  newlyUnlockedLevelTitle?: string | null;
  /** Cash actually added to the bank for this run (50% on a failed campaign heist). */
  bankedCash?: number;
  /** Why a run failed, so the summary can offer the matching reward ad. */
  failKind?: 'armor' | 'time' | null;
  canRevive?: boolean;
  canAddTime?: boolean;
}

export interface WorldPopupSnap {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  scale: number;
  opacity: number;
}

export interface BossHudSnap {
  name: string;
  armorPlates: number;
  maxArmorPlates: number;
  coreHp: number;
  maxCoreHp: number;
  defeated: boolean;
}

export interface GuideSnap {
  kind: 'onboarding' | 'tip';
  step: number;
  title: string;
  body: string;
  accent: 'blue' | 'orange' | 'gold' | 'cyan';
}

export interface ActivePowerupSnap {
  type: PowerupType;
  label: string;
  remainingSec: number;
  maxSec: number;
}

export interface HudSnapshot {
  screen: GameScreen;
  levelId: string;
  levelTitle: string;
  endless: boolean;
  arena: boolean;
  wave: number;
  enemiesAlive: number;
  armor: number;
  maxArmor: number;
  timeRemaining: number;
  runCash: number;
  combo: number;
  comboTitle: string | null;
  comboTimer: number;
  comboTimerMax: number;
  targetsExtracted: number;
  targetsTotal: number;
  tetheredLabel: string | null;
  tetheredWeight: WeightClass | null;
  pulseCooldownRatio: number;
  pulseCooldownSec: number;
  boostRatio: number;
  bannerText: string | null;
  boss: BossHudSnap | null;
  guide: GuideSnap | null;
  powerups: ActivePowerupSnap[];
  targetLabel: string;
  targetScreenPos: { x: number; y: number; onScreen: boolean } | null;
  portalScreenPos: { x: number; y: number; onScreen: boolean } | null;
  popups: WorldPopupSnap[];
}

export interface GameStateDebug {
  screen: 'title' | 'playing' | 'gameover';
  score: number;
  lives: number;
  levelId: string;
  timeRemaining: number;
  targetsExtracted: number;
  targetsTotal: number;
  combo: number;
  maxCombo: number;
  explosiveBarrelsLeft: number;
  conveyorsCount: number;
  arena: boolean;
  wave: number;
  enemiesAlive: number;
  powerupsOnField: number;
  activePowerups: string[];
  boss: {
    armorPlates: number;
    coreHp: number;
    defeated: boolean;
    x: number;
    z: number;
  } | null;
  player: {
    x: number;
    y: number;
    z: number;
    armor: number;
    maxArmor: number;
    tethered: boolean;
    tetheredLabel: string | null;
  };
}

export interface GameHandle {
  state: GameStateDebug;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startLevel(levelId?: string): void;
  teleportPlayer?(x: number, z: number): void;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T | null>;
        set<T>(key: string, value: T): Promise<T>;
        delete(key: string): Promise<void>;
        onAutoSave(
          callback: (reason: string) => Record<string, unknown> | void | Promise<Record<string, unknown> | void>,
          options?: { intervalMs?: number; key?: string }
        ): () => void;
      };
      gamepad?: {
        setControls(controls: Record<string, unknown> | null): void;
      };
    };
  }
}
