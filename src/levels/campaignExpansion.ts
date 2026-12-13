import type {
  BossConfig,
  ConveyorPlacement,
  EnemyPlacement,
  LaserPlacement,
  LevelConfig,
  LootModelType,
  LootPlacement,
  PowerupPlacement,
  PowerupType,
  ThemeId,
  WallPlacement,
} from '../types';

export type SectorKey =
  | 'sec4'
  | 'sec5'
  | 'sec6'
  | 'sec7'
  | 'sec8'
  | 'sec9'
  | 'sec10';

export type OperationKey =
  | 'breach'
  | 'gauntlet'
  | 'crossfire'
  | 'labyrinth'
  | 'lockdown'
  | 'blitz'
  | 'fortress'
  | 'siege'
  | 'overdrive'
  | 'bossVault';

export interface ExpansionLevelMeta {
  levelNum: number;
  sectorKey: SectorKey;
  opKey: OperationKey;
  isBoss: boolean;
  targets: number;
  lasers: number;
  turrets: number;
  drones: number;
  durationSec: number;
  bossName?: string;
  plates?: number;
}

interface SectorSpec {
  id: number;
  key: SectorKey;
  name: string;
  themes: ThemeId[];
  tag: string;
  bossTag: string;
  bossName: string;
  bossLootLabel: string;
  bossPlates: number;
  bossCoreHp: number;
  bossValue: number;
  featuredLoot: LootModelType;
  featuredLabel: string;
  bulletinKey: string;
  bossBulletinKey: string;
}

const SECTORS: SectorSpec[] = [
  {
    id: 4,
    key: 'sec4',
    name: 'Neon Foundry',
    themes: ['ship', 'vault', 'bank', 'ship', 'museum', 'vault', 'ship', 'bank', 'vault', 'vault'],
    tag: 'QUANTUM',
    bossTag: 'SECTOR BOSS',
    bossName: 'CYBER FORGE TITAN',
    bossLootLabel: 'Forge Quantum Core',
    bossPlates: 4,
    bossCoreHp: 4,
    bossValue: 42000,
    featuredLoot: 'quantum_core',
    featuredLabel: 'Quantum Core',
    bulletinKey: 'bulletinSec4',
    bossBulletinKey: 'bulletinBoss40',
  },
  {
    id: 5,
    key: 'sec5',
    name: 'Orbital Mint',
    themes: ['bank', 'vault', 'bank', 'ship', 'museum', 'bank', 'vault', 'ship', 'bank', 'vault'],
    tag: 'QUANTUM',
    bossTag: 'SECTOR BOSS',
    bossName: 'QUANTUM BANK WARDEN',
    bossLootLabel: 'Mint Reserve Core',
    bossPlates: 4,
    bossCoreHp: 5,
    bossValue: 52000,
    featuredLoot: 'quantum_core',
    featuredLabel: 'Reserve Core',
    bulletinKey: 'bulletinSec5',
    bossBulletinKey: 'bulletinBoss50',
  },
  {
    id: 6,
    key: 'sec6',
    name: 'Diamond Gallery',
    themes: ['museum', 'bank', 'museum', 'vault', 'ship', 'museum', 'bank', 'vault', 'museum', 'vault'],
    tag: 'DIAMOND',
    bossTag: 'SECTOR BOSS',
    bossName: 'IMPERIAL RELIC COLOSSUS',
    bossLootLabel: 'Imperial Diamond Core',
    bossPlates: 5,
    bossCoreHp: 5,
    bossValue: 64000,
    featuredLoot: 'diamond_vault',
    featuredLabel: 'Diamond Vault',
    bulletinKey: 'bulletinSec6',
    bossBulletinKey: 'bulletinBoss60',
  },
  {
    id: 7,
    key: 'sec7',
    name: 'Titan Fleet',
    themes: ['ship', 'ship', 'vault', 'bank', 'ship', 'museum', 'vault', 'ship', 'vault', 'vault'],
    tag: 'DIAMOND',
    bossTag: 'SECTOR BOSS',
    bossName: 'DREADNOUGHT LEVIATHAN',
    bossLootLabel: 'Leviathan Reactor',
    bossPlates: 5,
    bossCoreHp: 6,
    bossValue: 78000,
    featuredLoot: 'diamond_vault',
    featuredLabel: 'Fleet Prism Vault',
    bulletinKey: 'bulletinSec7',
    bossBulletinKey: 'bulletinBoss70',
  },
  {
    id: 8,
    key: 'sec8',
    name: 'Obsidian Black-Site',
    themes: ['vault', 'bank', 'ship', 'vault', 'museum', 'vault', 'ship', 'bank', 'vault', 'vault'],
    tag: 'ANTIMATTER',
    bossTag: 'SECTOR BOSS',
    bossName: 'OBSIDIAN OVERLORD',
    bossLootLabel: 'Obsidian Antimatter Core',
    bossPlates: 5,
    bossCoreHp: 6,
    bossValue: 94000,
    featuredLoot: 'antimatter_pod',
    featuredLabel: 'Antimatter Pod',
    bulletinKey: 'bulletinSec8',
    bossBulletinKey: 'bulletinBoss80',
  },
  {
    id: 9,
    key: 'sec9',
    name: 'Singularity Spire',
    themes: ['museum', 'vault', 'bank', 'ship', 'museum', 'vault', 'bank', 'ship', 'vault', 'vault'],
    tag: 'ANTIMATTER',
    bossTag: 'SECTOR BOSS',
    bossName: 'SINGULARITY TITAN',
    bossLootLabel: 'Singularity Matrix',
    bossPlates: 5,
    bossCoreHp: 7,
    bossValue: 115000,
    featuredLoot: 'antimatter_pod',
    featuredLabel: 'Singularity Pod',
    bulletinKey: 'bulletinSec9',
    bossBulletinKey: 'bulletinBoss90',
  },
  {
    id: 10,
    key: 'sec10',
    name: 'Omega Citadel',
    themes: ['vault', 'bank', 'museum', 'ship', 'vault', 'bank', 'museum', 'ship', 'vault', 'vault'],
    tag: 'CITADEL',
    bossTag: 'LVL 100 BOSS',
    bossName: 'OMEGA EMPEROR PRIME',
    bossLootLabel: 'Emperor Omega Core',
    bossPlates: 5,
    bossCoreHp: 8,
    bossValue: 150000,
    featuredLoot: 'antimatter_pod',
    featuredLabel: 'Omega Antimatter Pod',
    bulletinKey: 'bulletinSec10',
    bossBulletinKey: 'bulletinBoss100',
  },
];

const OP_KEYS: OperationKey[] = [
  'breach',
  'gauntlet',
  'crossfire',
  'labyrinth',
  'lockdown',
  'blitz',
  'fortress',
  'siege',
  'overdrive',
  'bossVault',
];

const OP_TITLES_EN: Record<OperationKey, string> = {
  breach: 'Perimeter Breach',
  gauntlet: 'Conveyor Gauntlet',
  crossfire: 'Turret Crossfire',
  labyrinth: 'Laser Labyrinth',
  lockdown: 'Sector Lockdown',
  blitz: 'High-Speed Blitz',
  fortress: 'Armored Fortress',
  siege: 'Siege Corridor',
  overdrive: 'Core Overdrive',
  bossVault: 'Boss Vault',
};

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function buildStandardLevel(
  levelNum: number,
  sector: SectorSpec,
  posInSector: number
): { config: LevelConfig; meta: ExpansionLevelMeta } {
  // Smooth progress t in [0..1] across Levels 31..100
  const progress = (levelNum - 31) / 69;
  const theme = sector.themes[posInSector];
  const opKey = OP_KEYS[posInSector];
  const variant = (levelNum - 31) % 7;

  // Arena grows gently from 50x34 to 58x38
  const arenaWidth = levelNum >= 81 ? 58 : levelNum >= 61 ? 54 : levelNum >= 41 ? 52 : 50;
  const arenaDepth = levelNum >= 81 ? 38 : levelNum >= 61 ? 36 : 34;
  const halfW = arenaWidth * 0.5;
  const halfD = arenaDepth * 0.5;

  const portalNorth = posInSector % 2 === 0;
  const spawnX = round1(-halfW + 4.5);
  const spawnZ = portalNorth ? round1(halfD * 0.25) : round1(-halfD * 0.25);
  const portalX = round1(-halfW + 4.5);
  const portalZ = portalNorth ? round1(-halfD + 5.2) : round1(halfD - 5.2);

  // Escalating target count: 3 targets in L31-69, 4 targets in L70-99
  const targetCount = levelNum >= 71 ? 4 : 3;
  // Escalating hazards strictly trending up with levelNum
  const laserCount = Math.min(6, 3 + Math.floor((levelNum - 31) / 18) + (posInSector >= 4 ? 1 : 0));
  const turretCount = Math.min(9, 4 + Math.floor((levelNum - 31) / 14) + (posInSector >= 5 ? 1 : 0));
  const droneCount = Math.min(9, 4 + Math.floor((levelNum - 31) / 15) + (posInSector >= 3 ? 1 : 0));
  const beltSpeed = round1(10.5 + progress * 3.8);

  // Fair, passable timer: enough for 3 or 4 heavy extractions + breaching walls
  const baseSec = targetCount === 4 ? 82 : 72;
  const durationSec = Math.max(66, Math.round(baseSec + (arenaWidth - 50) * 0.7 - posInSector * 0.6));

  const walls: WallPlacement[] = [];
  const lasers: LaserPlacement[] = [];
  const conveyors: ConveyorPlacement[] = [];
  const loot: LootPlacement[] = [];
  const enemies: EnemyPlacement[] = [];
  const powerups: PowerupPlacement[] = [];

  // Structural column X coordinates scaled to arenaWidth
  const col1 = round1(-halfW * 0.44);
  const col2 = round1(0);
  const col3 = round1(halfW * 0.44);
  const vaultX = round1(halfW - 4.8);

  // 7 distinct architectural layouts so consecutive levels feel varied
  if (variant === 0) {
    // Twin-Wing Vault: 3 vertical security spines with cracked center shortcuts & glass east pods
    walls.push(
      { x: col1, z: round1(-halfD + 5.5), w: 1.6, h: 3.2, d: 9.0, kind: 'solid' },
      { x: col1, z: 0, w: 1.6, h: 3.2, d: 5.5, kind: 'cracked' },
      { x: col1, z: round1(halfD - 5.5), w: 1.6, h: 3.2, d: 9.0, kind: 'solid' },
      { x: col2, z: round1(-halfD + 6.5), w: 1.6, h: 3.2, d: 8.0, kind: 'cracked' },
      { x: col2, z: round1(halfD - 6.5), w: 1.6, h: 3.2, d: 8.0, kind: 'cracked' },
      { x: col3, z: 0, w: 1.8, h: 3.2, d: 8.5, kind: 'cracked' },
      { x: round1(vaultX - 2.2), z: round1(-halfD * 0.48), w: 6.5, h: 2.4, d: 0.45, kind: 'glass' },
      { x: round1(vaultX - 2.2), z: round1(halfD * 0.48), w: 6.5, h: 2.4, d: 0.45, kind: 'glass' }
    );
  } else if (variant === 1) {
    // Glass Rotunda Courtyard: central glass diamond + flanking cracked bunkers
    walls.push(
      { x: col1, z: round1(-halfD * 0.55), w: 1.6, h: 3.2, d: 8.5, kind: 'cracked' },
      { x: col1, z: round1(halfD * 0.55), w: 1.6, h: 3.2, d: 8.5, kind: 'solid' },
      { x: col2, z: -5.5, w: 8.5, h: 2.4, d: 0.45, kind: 'glass' },
      { x: col2, z: 5.5, w: 8.5, h: 2.4, d: 0.45, kind: 'glass' },
      { x: round1(col2 - 4.3), z: 0, w: 0.45, h: 2.4, d: 11.0, kind: 'glass' },
      { x: col3, z: round1(-halfD * 0.52), w: 1.6, h: 3.2, d: 8.5, kind: 'solid' },
      { x: col3, z: round1(halfD * 0.52), w: 1.6, h: 3.2, d: 8.5, kind: 'cracked' }
    );
  } else if (variant === 2) {
    // Staggered Slalom Bays (cargo/foundry style thick blocks + cracked bypasses)
    walls.push(
      { x: col1, z: round1(-halfD * 0.42), w: 2.2, h: 3.2, d: 10.5, kind: 'solid' },
      { x: col1, z: round1(halfD * 0.58), w: 2.0, h: 3.2, d: 7.5, kind: 'cracked' },
      { x: col2, z: round1(halfD * 0.35), w: 2.2, h: 3.2, d: 10.5, kind: 'solid' },
      { x: col2, z: round1(-halfD * 0.55), w: 2.0, h: 3.2, d: 7.5, kind: 'cracked' },
      { x: col3, z: round1(-halfD * 0.32), w: 2.0, h: 3.2, d: 9.0, kind: 'cracked' },
      { x: col3, z: round1(halfD * 0.55), w: 2.0, h: 3.2, d: 7.5, kind: 'solid' },
      { x: round1(vaultX - 2.0), z: 0, w: 6.5, h: 2.4, d: 0.45, kind: 'glass' }
    );
  } else if (variant === 3) {
    // Citadel Chambers: horizontal corridor dividers + vertical blast gates
    walls.push(
      { x: col1, z: 0, w: 1.6, h: 3.2, d: 9.5, kind: 'cracked' },
      { x: round1((col1 + col2) * 0.5), z: -7.5, w: 9.0, h: 3.2, d: 1.5, kind: 'solid' },
      { x: round1((col1 + col2) * 0.5), z: 7.5, w: 9.0, h: 3.2, d: 1.5, kind: 'cracked' },
      { x: col3, z: round1(-halfD * 0.52), w: 1.6, h: 3.2, d: 8.5, kind: 'cracked' },
      { x: col3, z: round1(halfD * 0.52), w: 1.6, h: 3.2, d: 8.5, kind: 'cracked' },
      { x: round1(col3 + 4.5), z: -5.5, w: 6.5, h: 2.4, d: 0.45, kind: 'glass' },
      { x: round1(col3 + 4.5), z: 5.5, w: 6.5, h: 2.4, d: 0.45, kind: 'glass' }
    );
  } else if (variant === 4) {
    // Double Fortress: twin solid flanking bunkers + 4 cracked breach lanes
    walls.push(
      { x: col1, z: round1(-halfD * 0.52), w: 1.8, h: 3.2, d: 8.5, kind: 'solid' },
      { x: col1, z: round1(halfD * 0.52), w: 1.8, h: 3.2, d: 8.5, kind: 'solid' },
      { x: col2, z: -6.0, w: 1.8, h: 3.2, d: 6.5, kind: 'cracked' },
      { x: col2, z: 6.0, w: 1.8, h: 3.2, d: 6.5, kind: 'cracked' },
      { x: col3, z: round1(-halfD * 0.54), w: 1.8, h: 3.2, d: 8.0, kind: 'cracked' },
      { x: col3, z: 0, w: 1.8, h: 3.2, d: 6.0, kind: 'solid' },
      { x: col3, z: round1(halfD * 0.54), w: 1.8, h: 3.2, d: 8.0, kind: 'cracked' }
    );
  } else if (variant === 5) {
    // Glass Atrium Showcase: long horizontal display walls + cracked pillars
    walls.push(
      { x: col1, z: round1(-halfD * 0.56), w: 1.5, h: 3.2, d: 8.0, kind: 'cracked' },
      { x: col1, z: round1(halfD * 0.56), w: 1.5, h: 3.2, d: 8.0, kind: 'cracked' },
      { x: round1(col2 - 2.0), z: -8.0, w: 10.0, h: 2.4, d: 0.45, kind: 'glass' },
      { x: round1(col2 - 2.0), z: 8.0, w: 10.0, h: 2.4, d: 0.45, kind: 'glass' },
      { x: col3, z: -5.5, w: 1.6, h: 3.2, d: 7.0, kind: 'solid' },
      { x: col3, z: 5.5, w: 1.6, h: 3.2, d: 7.0, kind: 'solid' },
      { x: round1(vaultX - 2.2), z: 0, w: 0.45, h: 2.4, d: 12.0, kind: 'glass' }
    );
  } else {
    // Spiral Breach: alternating solid/cracked gates forcing crisp magnetic swings
    walls.push(
      { x: col1, z: -3.5, w: 1.7, h: 3.2, d: 11.0, kind: 'solid' },
      { x: col1, z: round1(halfD - 5.5), w: 1.7, h: 3.2, d: 6.5, kind: 'cracked' },
      { x: col2, z: 3.5, w: 1.7, h: 3.2, d: 11.0, kind: 'cracked' },
      { x: col2, z: round1(-halfD + 5.5), w: 1.7, h: 3.2, d: 6.5, kind: 'solid' },
      { x: col3, z: -4.5, w: 1.7, h: 3.2, d: 9.5, kind: 'cracked' },
      { x: col3, z: round1(halfD - 6.0), w: 1.7, h: 3.2, d: 7.5, kind: 'cracked' },
      { x: round1(vaultX - 2.4), z: round1(-halfD * 0.46), w: 6.0, h: 2.4, d: 0.45, kind: 'glass' },
      { x: round1(vaultX - 2.4), z: round1(halfD * 0.46), w: 6.0, h: 2.4, d: 0.45, kind: 'glass' }
    );
  }

  // Magnetic Conveyors: express boost lane back to portal + mid-arena push/hazard belts
  const boostZ = portalNorth ? round1(-halfD + 3.2) : round1(halfD - 3.2);
  const hazardZ = portalNorth ? round1(halfD - 3.5) : round1(-halfD + 3.5);
  conveyors.push(
    { x: round1(-halfW * 0.62), z: boostZ, w: 2.6, d: 10.5, dirX: -1, dirZ: 0, speed: round1(beltSpeed + 1.0), kind: 'boost' },
    { x: round1(-halfW * 0.12), z: boostZ, w: 2.6, d: 11.5, dirX: -1, dirZ: 0, speed: beltSpeed, kind: 'boost' },
    { x: round1(halfW * 0.36), z: boostZ, w: 2.6, d: 10.5, dirX: -1, dirZ: 0, speed: beltSpeed, kind: 'boost' },
    { x: round1(-halfW * 0.22), z: 0, w: 2.5, d: 10.0, dirX: 1, dirZ: 0, speed: round1(beltSpeed - 0.8), kind: 'hazard' },
    { x: round1(halfW * 0.22), z: hazardZ, w: 2.5, d: 11.0, dirX: 1, dirZ: 0, speed: round1(beltSpeed - 0.5), kind: 'push' }
  );
  if (levelNum >= 55) {
    conveyors.push({
      x: round1(col3 - 4.0),
      z: 0,
      w: 2.5,
      d: 10.5,
      dirX: 0,
      dirZ: portalNorth ? 1 : -1,
      speed: round1(beltSpeed - 0.5),
      kind: 'hazard',
    });
  }

  // Target Loot: mix of classic heavy vault items + new sector-featured high-value loot!
  const baseTargetVal = Math.round((15000 + (levelNum - 31) * 1450) / 100) * 100;
  const targetWeight = Math.min(27, Math.round(20 + progress * 6.5));
  const secondaryTypes: LootModelType[] =
    theme === 'museum'
      ? ['statue', 'safe', 'diamond_vault']
      : theme === 'ship'
      ? ['armored_vehicle', 'cargo_crate', 'quantum_core']
      : theme === 'bank'
      ? ['safe', 'armored_vehicle', 'quantum_core']
      : ['safe', 'statue', 'antimatter_pod'];

  const targetCoords: Array<{ x: number; z: number }> = [
    { x: vaultX, z: round1(-halfD + 5.2) },
    { x: vaultX, z: round1(halfD - 5.2) },
    { x: round1(vaultX - 1.2), z: 0 },
    { x: round1(col2 + 2.5), z: portalNorth ? round1(halfD - 5.5) : round1(-halfD + 5.5) },
  ];

  for (let i = 0; i < targetCount; i++) {
    const pos = targetCoords[i];
    const useFeatured = i === 0 || (i === 2 && levelNum >= 51);
    const lType = useFeatured ? sector.featuredLoot : secondaryTypes[i % secondaryTypes.length];
    const lLabel = useFeatured
      ? `${sector.featuredLabel} ${String.fromCharCode(65 + i)}`
      : lType === 'statue'
      ? `Imperial Relic ${i + 1}`
      : lType === 'armored_vehicle'
      ? `Armored Rig ${i + 1}`
      : lType === 'cargo_crate'
      ? `Titan Crate ${i + 1}`
      : `Apex Safe ${i + 1}`;
    loot.push({
      type: lType,
      x: pos.x,
      z: pos.z,
      isTarget: true,
      value: baseTargetVal + i * 500,
      weight: targetWeight + (i % 2),
      weightClass: 'heavy',
      label: lLabel,
    });
  }

  // Bonus loot & explosive barrels near breach walls
  const bonusVal = Math.round((1800 + (levelNum - 31) * 90) / 100) * 100;
  loot.push(
    { type: 'gold_stack', x: round1(spawnX + 4.8), z: round1(-spawnZ), value: bonusVal, weight: 8.5, weightClass: 'medium', label: 'Vault Bullion' },
    { type: 'gold_stack', x: round1(col2 - 3.0), z: round1(-halfD * 0.58), value: bonusVal, weight: 8.5, weightClass: 'medium', label: 'Alloy Ingots' },
    { type: 'pedestal', x: round1(spawnX + 4.2), z: round1(spawnZ + (spawnZ >= 0 ? -3.0 : 3.0)), value: 550, weight: 3.0, weightClass: 'light', label: 'Security Pylon' },
    { type: 'explosive_barrel', x: round1(col1 - 3.2), z: 0, value: 400, weight: 2.8, weightClass: 'light', label: 'Boom Barrel' },
    { type: 'explosive_barrel', x: round1(col2 - 3.0), z: -4.5, value: 400, weight: 2.8, weightClass: 'light', label: 'Boom Barrel' },
    { type: 'explosive_barrel', x: round1(col2 - 3.0), z: 4.5, value: 400, weight: 2.8, weightClass: 'light', label: 'Boom Barrel' },
    { type: 'explosive_barrel', x: round1(col3 - 3.2), z: -6.5, value: 400, weight: 2.8, weightClass: 'light', label: 'Boom Barrel' },
    { type: 'explosive_barrel', x: round1(col3 - 3.2), z: 6.5, value: 400, weight: 2.8, weightClass: 'light', label: 'Boom Barrel' }
  );
  if (levelNum >= 60) {
    loot.push({
      type: 'explosive_barrel',
      x: round1(vaultX - 4.5),
      z: 0,
      value: 450,
      weight: 2.8,
      weightClass: 'light',
      label: 'Boom Barrel',
    });
  }

  // Laser gates (each generator placed clearly on the west approach side)
  const laserCandidates: LaserPlacement[] = [
    { x1: col1, z1: -3.2, x2: col1, z2: 3.2, generatorX: round1(col1 - 3.8), generatorZ: round1(halfD * 0.32) },
    { x1: col2, z1: -3.6, x2: col2, z2: 3.6, generatorX: round1(col2 - 3.8), generatorZ: round1(-halfD * 0.25) },
    { x1: col3, z1: -3.8, x2: col3, z2: 3.8, generatorX: round1(col3 - 3.8), generatorZ: round1(halfD * 0.28) },
    { x1: col2, z1: round1(-halfD + 1.0), x2: col2, z2: round1(-halfD + 5.8), generatorX: round1(col2 - 3.8), generatorZ: round1(-halfD + 6.5) },
    { x1: col3, z1: round1(halfD - 5.8), x2: col3, z2: round1(halfD - 1.0), generatorX: round1(col3 - 3.8), generatorZ: round1(halfD - 6.8) },
    { x1: col3, z1: round1(-halfD + 1.0), x2: col3, z2: round1(-halfD + 5.8), generatorX: round1(col3 - 3.8), generatorZ: round1(-halfD + 6.8) },
  ];
  for (let i = 0; i < Math.min(laserCount, laserCandidates.length); i++) {
    lasers.push(laserCandidates[i]);
  }

  // Turrets in tactical crossfire lanes
  const turretCandidates: Array<{ x: number; z: number }> = [
    { x: round1(col1 + 4.8), z: round1(-halfD * 0.45) },
    { x: round1(col1 + 4.8), z: round1(halfD * 0.45) },
    { x: round1(col2 + 4.8), z: round1(-halfD * 0.48) },
    { x: round1(col2 + 4.8), z: round1(halfD * 0.48) },
    { x: round1(col3 + 4.5), z: round1(-halfD * 0.35) },
    { x: round1(col3 + 4.5), z: round1(halfD * 0.35) },
    { x: round1(col2 + 4.5), z: 0 },
    { x: round1(col3 + 4.2), z: round1(-halfD + 4.0) },
    { x: round1(col3 + 4.2), z: round1(halfD - 4.0) },
  ];
  for (let i = 0; i < Math.min(turretCount, turretCandidates.length); i++) {
    const tc = turretCandidates[i];
    enemies.push({ kind: 'turret', x: tc.x, z: tc.z });
  }

  // Patrol Security Drones
  const droneCandidates: Array<{ x: number; z: number; px: number; pz: number }> = [
    { x: round1(col1 + 3.2), z: round1(-halfD * 0.55), px: round1(col1 + 3.2), pz: round1(halfD * 0.55) },
    { x: round1(col2 + 3.0), z: round1(halfD * 0.55), px: round1(col2 + 3.0), pz: round1(-halfD * 0.55) },
    { x: round1(col3 + 3.0), z: round1(-halfD * 0.6), px: round1(col3 + 3.0), pz: round1(halfD * 0.6) },
    { x: round1(vaultX - 1.5), z: -6.0, px: round1(vaultX - 1.5), pz: 6.0 },
    { x: round1(col1 + 5.5), z: round1(-halfD + 4.5), px: round1(col3 - 2.0), pz: round1(-halfD + 4.5) },
    { x: round1(col1 + 5.5), z: round1(halfD - 4.5), px: round1(col3 - 2.0), pz: round1(halfD - 4.5) },
    { x: round1(col2 - 3.0), z: -7.5, px: round1(col2 - 3.0), pz: 7.5 },
    { x: round1(col3 - 3.0), z: 7.5, px: round1(col3 - 3.0), pz: -7.5 },
    { x: round1(vaultX - 4.5), z: round1(-halfD + 4.5), px: round1(vaultX - 4.5), pz: round1(halfD - 4.5) },
  ];
  for (let i = 0; i < Math.min(droneCount, droneCandidates.length); i++) {
    const dc = droneCandidates[i];
    enemies.push({ kind: 'drone', x: dc.x, z: dc.z, patrolX: dc.px, patrolZ: dc.pz });
  }

  // Tactical Powerups (4 pickups to keep gameplay dynamic & timers fair)
  const puCycle: PowerupType[] = ['shield', 'turbo', 'magnet', 'emp', 'repair'];
  powerups.push(
    { type: puCycle[levelNum % puCycle.length], x: round1(spawnX + 4.5), z: 0 },
    { type: puCycle[(levelNum + 1) % puCycle.length], x: round1(col1 + 4.2), z: round1(boostZ * 0.85) },
    { type: 'repair', x: round1(col2 + 3.5), z: round1(-boostZ * 0.55) },
    { type: puCycle[(levelNum + 3) % puCycle.length], x: round1(col3 + 2.5), z: 0 }
  );

  const title = `${sector.name}: ${OP_TITLES_EN[opKey]}`;
  const subtitle = `Extract ${targetCount} heavy targets in ${durationSec}s past ${laserCount} lasers, ${turretCount} turrets & ${droneCount} patrol bots.`;

  const config: LevelConfig = {
    id: `lvl_${levelNum}`,
    title,
    subtitle,
    theme,
    tag: sector.tag,
    sectorId: sector.id,
    bulletinKey: posInSector === 0 ? sector.bulletinKey : undefined,
    durationSec,
    arenaWidth,
    arenaDepth,
    spawn: { x: spawnX, z: spawnZ },
    portal: { x: portalX, z: portalZ },
    walls,
    loot,
    lasers,
    enemies,
    conveyors,
    powerups,
  };

  const meta: ExpansionLevelMeta = {
    levelNum,
    sectorKey: sector.key,
    opKey,
    isBoss: false,
    targets: targetCount,
    lasers: laserCount,
    turrets: turretCount,
    drones: droneCount,
    durationSec,
  };

  return { config, meta };
}

function buildBossLevel(
  levelNum: number,
  sector: SectorSpec
): { config: LevelConfig; meta: ExpansionLevelMeta } {
  const progress = (levelNum - 31) / 69;
  const isFinal100 = levelNum === 100;
  const arenaWidth = isFinal100 ? 60 : levelNum >= 70 ? 56 : 52;
  const arenaDepth = isFinal100 ? 40 : levelNum >= 70 ? 38 : 36;
  const halfW = arenaWidth * 0.5;
  const halfD = arenaDepth * 0.5;

  const spawnX = round1(-halfW + 4.8);
  const portalX = round1(-halfW + 4.8);
  const portalZ = round1(halfD - 5.2);
  const vaultX = round1(halfW - 4.8);

  // Sub-vault auxiliary targets (+1 boss core = 3 total for L40-60, 4 total for L70-100)
  const auxTargets = levelNum >= 70 ? 3 : 2;
  const totalTargets = auxTargets + 1;
  const durationSec = isFinal100 ? 105 : levelNum >= 70 ? 96 : 90;
  const beltSpeed = round1(11.0 + progress * 3.5);

  const walls: WallPlacement[] = [
    // Flanking cracked bunkers (keeping (-7.5, +-10.5) clear for barrel resupply!)
    { x: -3.5, z: -6.5, w: 1.8, h: 3.2, d: 4.5, kind: 'cracked' },
    { x: -3.5, z: 6.5, w: 1.8, h: 3.2, d: 4.5, kind: 'cracked' },
    { x: round1(-halfW + 12.5), z: -7.5, w: 1.8, h: 3.2, d: 5.0, kind: 'solid' },
    { x: round1(-halfW + 12.5), z: 7.5, w: 1.8, h: 3.2, d: 5.0, kind: 'solid' },
    // East Armored Glass Sub-Vaults
    { x: round1(vaultX - 0.8), z: -8.5, w: 9.5, h: 2.4, d: 0.45, kind: 'glass' },
    { x: round1(vaultX - 0.8), z: 8.5, w: 9.5, h: 2.4, d: 0.45, kind: 'glass' },
    { x: round1(vaultX - 5.5), z: round1(-halfD + 5.2), w: 0.45, h: 2.4, d: 9.0, kind: 'glass' },
    { x: round1(vaultX - 5.5), z: round1(halfD - 5.2), w: 0.45, h: 2.4, d: 9.0, kind: 'glass' },
  ];

  const conveyors: ConveyorPlacement[] = [
    { x: round1(-halfW * 0.46), z: round1(halfD - 3.4), w: 2.6, d: 11.5, dirX: -1, dirZ: 0, speed: round1(beltSpeed + 1.0), kind: 'boost' },
    { x: round1(halfW * 0.06), z: round1(halfD - 3.4), w: 2.6, d: 12.0, dirX: -1, dirZ: 0, speed: beltSpeed, kind: 'boost' },
    { x: round1(-halfW * 0.42), z: round1(-halfD + 3.4), w: 2.6, d: 11.0, dirX: 1, dirZ: 0, speed: round1(beltSpeed - 0.8), kind: 'push' },
    { x: round1(halfW * 0.48), z: 0, w: 2.5, d: 12.0, dirX: 0, dirZ: 1, speed: round1(beltSpeed - 0.5), kind: 'hazard' },
  ];

  const targetVal = Math.round((18000 + (levelNum - 40) * 1600) / 100) * 100;
  const loot: LootPlacement[] = [
    { type: sector.featuredLoot, x: vaultX, z: round1(-halfD + 5.2), isTarget: true, value: targetVal, weight: 23, weightClass: 'heavy', label: `${sector.featuredLabel} North` },
    { type: 'safe', x: vaultX, z: round1(halfD - 5.2), isTarget: true, value: targetVal + 1000, weight: 25, weightClass: 'heavy', label: 'Citadel Vault' },
    // Heavy wrecking balls ready to smash Boss Mech
    { type: 'armored_vehicle', x: round1(-halfW + 15.5), z: -4.2, value: 3200, weight: 20, weightClass: 'heavy', label: 'Breaker Van' },
    { type: 'safe', x: round1(-halfW + 15.5), z: 4.2, value: 3200, weight: 19, weightClass: 'heavy', label: 'Wrecking Safe' },
    { type: 'gold_stack', x: 1.5, z: round1(-halfD + 4.5), value: 2400, weight: 8.5, weightClass: 'medium', label: 'Boss Bullion' },
    { type: 'gold_stack', x: 1.5, z: round1(halfD - 6.8), value: 2400, weight: 8.5, weightClass: 'medium', label: 'Boss Bullion' },
    // Explosive barrels around boss arena
    { type: 'explosive_barrel', x: -1.5, z: -2.8, value: 450, weight: 2.8, weightClass: 'light', label: 'Boom Barrel' },
    { type: 'explosive_barrel', x: -1.5, z: 2.8, value: 450, weight: 2.8, weightClass: 'light', label: 'Boom Barrel' },
    { type: 'explosive_barrel', x: 11.5, z: -6.5, value: 450, weight: 2.8, weightClass: 'light', label: 'Boom Barrel' },
    { type: 'explosive_barrel', x: 11.5, z: 6.5, value: 450, weight: 2.8, weightClass: 'light', label: 'Boom Barrel' },
    { type: 'explosive_barrel', x: round1(vaultX - 6.8), z: round1(-halfD + 5.5), value: 450, weight: 2.8, weightClass: 'light', label: 'Boom Barrel' },
    { type: 'explosive_barrel', x: round1(vaultX - 6.8), z: round1(halfD - 5.5), value: 450, weight: 2.8, weightClass: 'light', label: 'Boom Barrel' },
  ];

  if (auxTargets >= 3) {
    loot.push({
      type: sector.featuredLoot,
      x: vaultX,
      z: 0,
      isTarget: true,
      value: targetVal + 2000,
      weight: 24,
      weightClass: 'heavy',
      label: `${sector.featuredLabel} Core`,
    });
  }

  const lasers: LaserPlacement[] = [
    { x1: round1(vaultX - 9.0), z1: round1(-halfD + 0.8), x2: round1(vaultX - 9.0), z2: -9.5, generatorX: round1(vaultX - 13.0), generatorZ: round1(-halfD + 4.5) },
    { x1: round1(vaultX - 9.0), z1: 9.5, x2: round1(vaultX - 9.0), z2: round1(halfD - 0.8), generatorX: round1(vaultX - 13.0), generatorZ: round1(halfD - 4.5) },
    { x1: round1(-halfW + 12.5), z1: round1(-halfD + 0.8), x2: round1(-halfW + 12.5), z2: -10.5, generatorX: round1(-halfW + 9.0), generatorZ: round1(-halfD + 4.8) },
  ];
  if (levelNum >= 80) {
    lasers.push({
      x1: round1(-halfW + 12.5),
      z1: 10.5,
      x2: round1(-halfW + 12.5),
      z2: round1(halfD - 0.8),
      generatorX: round1(-halfW + 9.0),
      generatorZ: round1(halfD - 5.5),
    });
  }

  const enemies: EnemyPlacement[] = [
    { kind: 'turret', x: round1(vaultX - 4.2), z: -4.2 },
    { kind: 'turret', x: round1(vaultX - 4.2), z: 4.2 },
    { kind: 'turret', x: -1.0, z: round1(-halfD + 3.2) },
    { kind: 'turret', x: round1(vaultX - 10.0), z: -3.8 },
    { kind: 'drone', x: 3.0, z: round1(-halfD + 7.2), px: -5.5, pz: round1(-halfD + 7.2) } as unknown as EnemyPlacement,
  ];
  // Properly construct drone placements with patrolX/patrolZ
  enemies.pop();
  enemies.push(
    { kind: 'drone', x: 3.0, z: round1(-halfD + 7.2), patrolX: -5.5, patrolZ: round1(-halfD + 7.2) },
    { kind: 'drone', x: 3.0, z: round1(halfD - 7.2), patrolX: -5.5, patrolZ: round1(halfD - 7.2) },
    { kind: 'drone', x: round1(vaultX - 1.0), z: -5.5, patrolX: round1(vaultX - 1.0), patrolZ: 5.5 },
    { kind: 'drone', x: round1(vaultX - 8.0), z: -8.0, patrolX: round1(vaultX - 8.0), patrolZ: 8.0 }
  );
  if (levelNum >= 60) {
    enemies.push({ kind: 'turret', x: round1(vaultX - 10.0), z: 3.8 });
  }
  if (levelNum >= 80) {
    enemies.push({ kind: 'turret', x: -1.0, z: round1(halfD - 3.2) });
  }
  if (isFinal100) {
    enemies.push(
      { kind: 'drone', x: round1(-halfW + 15.0), z: -9.5, patrolX: round1(-halfW + 15.0), patrolZ: 9.5 }
    );
  }

  const powerups: PowerupPlacement[] = [
    { type: 'shield', x: round1(spawnX + 4.5), z: -5.5 },
    { type: 'magnet', x: round1(spawnX + 4.5), z: 5.5 },
    { type: 'turbo', x: 5.0, z: round1(-halfD + 4.2) },
    { type: 'repair', x: round1(vaultX - 9.0), z: 5.5 },
    { type: 'emp', x: round1(spawnX + 8.5), z: 0 },
  ];

  const boss: BossConfig = {
    x: 6.5,
    z: 0,
    name: sector.bossName,
    armorPlates: sector.bossPlates,
    coreHp: sector.bossCoreHp,
    lootValue: sector.bossValue,
    lootLabel: sector.bossLootLabel,
  };

  const title = isFinal100
    ? `Level 100 Finale: ${sector.bossName}`
    : `${sector.name} Boss: ${sector.bossName}`;
  const subtitle = isFinal100
    ? `Ultimate Level 100 Boss! Shatter the ${sector.bossPlates}-Plate ${sector.bossName}, breach the Citadel Vaults & extract all ${totalTargets} Targets!`
    : `Boss Vault! Smash the ${sector.bossPlates}-Plate ${sector.bossName}, breach twin laser sub-vaults & extract ${totalTargets} Targets!`;

  const config: LevelConfig = {
    id: `lvl_${levelNum}`,
    title,
    subtitle,
    theme: 'vault',
    tag: sector.bossTag,
    sectorId: sector.id,
    bulletinKey: sector.bossBulletinKey,
    durationSec,
    arenaWidth,
    arenaDepth,
    spawn: { x: spawnX, z: 0 },
    portal: { x: portalX, z: portalZ },
    walls,
    loot,
    lasers,
    enemies,
    conveyors,
    powerups,
    boss,
  };

  const meta: ExpansionLevelMeta = {
    levelNum,
    sectorKey: sector.key,
    opKey: 'bossVault',
    isBoss: true,
    targets: totalTargets,
    lasers: lasers.length,
    turrets: enemies.filter((e) => e.kind === 'turret').length,
    drones: enemies.filter((e) => e.kind === 'drone').length,
    durationSec,
    bossName: sector.bossName,
    plates: sector.bossPlates,
  };

  return { config, meta };
}

/**
 * The generator sometimes drops turrets, drones or loot inside a wall (67 cases in 27 levels), which buries
 * turrets and traps safes inside glass panes. Move each one to the nearest free spot inside the arena.
 */
function resolveWallOverlaps(cfg: LevelConfig): void {
  const hw = cfg.arenaWidth / 2;
  const hd = cfg.arenaDepth / 2;
  const blocked = (x: number, z: number, r: number) =>
    Math.abs(x) > hw - 1 - r ||
    Math.abs(z) > hd - 1 - r ||
    cfg.walls.some((w) => Math.abs(x - w.x) < w.w / 2 + r && Math.abs(z - w.z) < w.d / 2 + r) ||
    Math.hypot(x - cfg.portal.x, z - cfg.portal.z) < 2.6 + r ||
    Math.hypot(x - cfg.spawn.x, z - cfg.spawn.z) < 1.8 + r;
  const fix = (p: { x: number; z: number }, r: number) => {
    if (!blocked(p.x, p.z, r)) return;
    for (let rad = 0.5; rad <= 9; rad += 0.5) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const x = round1(p.x + Math.cos(a) * rad);
        const z = round1(p.z + Math.sin(a) * rad);
        if (!blocked(x, z, r)) {
          const dx = x - p.x;
          const dz = z - p.z;
          p.x = x;
          p.z = z;
          // Keep a drone's patrol route the same shape.
          const e = p as { patrolX?: number; patrolZ?: number };
          if (typeof e.patrolX === 'number') e.patrolX = round1(e.patrolX + dx);
          if (typeof e.patrolZ === 'number') e.patrolZ = round1(e.patrolZ + dz);
          return;
        }
      }
    }
  };
  for (const l of cfg.loot) fix(l, 0.8);
  for (const e of cfg.enemies) fix(e, e.kind === 'turret' ? 0.8 : 0.7);
  for (const p of cfg.powerups ?? []) fix(p, 0.6);
}

/** Flips a level front-to-back (z → -z) including movement directions. */
function mirrorLevelZ(cfg: LevelConfig): void {
  const flip = (o: unknown): void => {
    if (Array.isArray(o)) {
      o.forEach(flip);
      return;
    }
    if (!o || typeof o !== 'object') return;
    const rec = o as Record<string, unknown>;
    for (const k of Object.keys(rec)) {
      const v = rec[k];
      if (typeof v === 'number' && (k === 'z' || k === 'z1' || k === 'z2' || k === 'generatorZ' || k === 'patrolZ' || k === 'dirZ')) {
        rec[k] = v === 0 ? 0 : -v;
      } else if (v && typeof v === 'object') {
        flip(v);
      }
    }
  };
  flip(cfg);
}

export const EXPANSION_LEVELS: LevelConfig[] = [];
export const EXPANSION_LEVEL_META: Record<string, ExpansionLevelMeta> = {};

for (let levelNum = 31; levelNum <= 100; levelNum++) {
  const sectorIdx = Math.floor((levelNum - 31) / 10); // 0..6 for Sectors 4..10
  const posInSector = (levelNum - 31) % 10; // 0..9 (9 is milestone Boss Vault!)
  const sector = SECTORS[sectorIdx];
  const built =
    posInSector === 9
      ? buildBossLevel(levelNum, sector)
      : buildStandardLevel(levelNum, sector, posInSector);
  // The generator has 7 floor plans (+1 boss plan). Mirror every other cycle front-to-back so no two
  // levels share a layout (previously e.g. levels 40/50 and 80/90 were identical).
  const mirror = posInSector === 9 ? sectorIdx % 2 === 1 : Math.floor((levelNum - 31) / 7) % 2 === 1;
  resolveWallOverlaps(built.config);
  if (mirror) mirrorLevelZ(built.config);
  EXPANSION_LEVELS.push(built.config);
  EXPANSION_LEVEL_META[built.config.id] = built.meta;
}
