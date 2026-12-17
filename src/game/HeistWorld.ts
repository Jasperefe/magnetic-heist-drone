import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { audio } from '../audio';
import { buildDroneMesh, getSkinVisualConfig, type LoadedAssets } from '../assets';
import { getLanguage, t, tPowerup } from '../i18n/translations';
import { tItemLabel } from '../i18n/itemTranslations';
import { getCampaignPack } from '../i18n/campaignI18n';
import { tLevelTitle } from '../i18n/levelTranslations';
import { HEIST_LEVELS, getLevelById } from '../levels/heistLevels';
import { pollHardwareGamepad } from '../platform';
import {
  createBlockyClouds,
  createBrickBoxGeometry,
  createConveyorTexture,
  createHazardBarrelTexture,
  createSkyDome,
  createStudAlbedoTexture,
  getStudBumpTexture,
  type BlockyCloud,
} from './blockTextures';
import { getPlayerStats } from './meta';
import { difficultyFor, type LevelDifficulty } from './difficulty';
import { buildDecor, floorMaterial, LEVEL_STYLES, skyTexture, styleIdForLevel, type LevelStyle } from './levelStyles';
import { arenaTitanCash, arenaWaveClearCash, EXTRA_TIME_SEC, levelPayoutScale, POWER_PACK_SEC, REVIVE_ARMOR_RATIO, survivalSafeCash } from './economy';
import type {
  ActivePowerupSnap,
  BossConfig,
  ConveyorPlacement,
  GameScreen,
  GuideSnap,
  HudSnapshot,
  LevelConfig,
  LootPlacement,
  PerkId,
  PowerupPlacement,
  PowerupType,
  RunSummary,
  SaveData,
  SkinId,
  WeightClass,
  WorldPopupSnap,
} from '../types';

interface LootEntity {
  id: number;
  rb: RAPIER.RigidBody;
  colliderHandle: number;
  mesh: THREE.Group;
  outlineRing: THREE.Mesh | null;
  beacon: THREE.Mesh | null;
  isTarget: boolean;
  isExplosive: boolean;
  exploded: boolean;
  fuseTimer: number;
  warningCap: THREE.Mesh | null;
  bodyMesh: THREE.Mesh | null;
  lastHeldByPlayerTime: number;
  value: number;
  weight: number;
  weightClass: WeightClass;
  label: string;
  radius: number;
  halfH: number;
  spawnX: number;
  spawnZ: number;
  extracted: boolean;
  lastSpeed: number;
  lastBonkTime: number;
}

interface WallEntity {
  rb: RAPIER.RigidBody;
  colliderHandle: number;
  mesh: THREE.Mesh;
  kind: 'solid' | 'cracked' | 'glass';
  hp: number;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  broken: boolean;
}

interface LaserEntity {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  beamGroup: THREE.Group;
  genRb: RAPIER.RigidBody;
  genColliderHandle: number;
  genMesh: THREE.Group;
  genX: number;
  genZ: number;
  active: boolean;
  empTimer: number;
}

interface EnemyEntity {
  kind: 'drone' | 'turret';
  rb: RAPIER.RigidBody;
  colliderHandle: number;
  mesh: THREE.Group;
  headPivot: THREE.Object3D | null;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  patrolT: number;
  fireTimer: number;
  staggerTimer: number;
  burstLeft: number;
  hp: number;
  maxHp: number;
  alive: boolean;
}

interface ConveyorEntity {
  x: number;
  z: number;
  w: number;
  d: number;
  dirX: number;
  dirZ: number;
  speed: number;
  tex: THREE.CanvasTexture;
}

interface PowerupEntity {
  id: number;
  type: PowerupType;
  x: number;
  z: number;
  group: THREE.Group;
  core: THREE.Object3D;
  ring: THREE.Mesh;
  collected: boolean;
}

type BossState =
  | 'idle'
  | 'telegraph_laser'
  | 'firing_laser'
  | 'telegraph_slam'
  | 'charging_slam'
  | 'staggered';

interface BossArmorPlate {
  mesh: THREE.Group;
  broken: boolean;
}

interface BossMechEntity {
  cfg: BossConfig;
  rb: RAPIER.RigidBody;
  colliderHandle: number;
  mesh: THREE.Group;
  bodyGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  coreMesh: THREE.Mesh;
  plates: BossArmorPlate[];
  armorPlatesLeft: number;
  maxArmorPlates: number;
  plateHp: number;
  coreHp: number;
  maxCoreHp: number;
  defeated: boolean;
  state: BossState;
  stateTimer: number;
  attackIndex: number;
  laserAngle: number;
  laserSweepDir: number;
  laserBurstCooldown: number;
  laserWarnMesh: THREE.Mesh;
  laserBeamMesh: THREE.Mesh;
  slamLaneMesh: THREE.Mesh;
  slamDirX: number;
  slamDirZ: number;
  barrelResupplyTimer: number;
  lastHitTime: number;
}

interface ProjectileEntity {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  reflected: boolean;
}

interface DebrisParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface PulseRing {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

interface WorldPopup {
  id: number;
  wx: number;
  wy: number;
  wz: number;
  vy: number;
  text: string;
  color: string;
  age: number;
  maxAge: number;
  baseScale: number;
}

const COMBO_WINDOW_SEC = 3.6;
const POWERUP_DURATIONS: Record<'magnet' | 'shield' | 'turbo', number> = {
  magnet: 10.0,
  shield: 8.0,
  turbo: 9.0,
};

export class HeistWorld {
  private canvas: HTMLCanvasElement;
  private assets: LoadedAssets;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private dirLight: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private skyDome!: THREE.Mesh;
  private cloudRoot!: THREE.Group;
  private style: LevelStyle = LEVEL_STYLES.bank;

  private world: RAPIER.World | null = null;
  private eventQueue: RAPIER.EventQueue | null = null;
  private levelGroup = new THREE.Group();
  private clouds: BlockyCloud[] = [];

  // Player state
  private droneRb: RAPIER.RigidBody | null = null;
  private droneColliderHandle = -1;
  private droneVisual = new THREE.Group();
  private droneRotors: THREE.Object3D[] = [];
  private droneAccents: THREE.Object3D[] = [];
  private trailSpawnTimer = 0;
  private droneShadowRing: THREE.Mesh;
  private droneShieldMesh: THREE.Mesh;
  private magnetRangeRing: THREE.Mesh;
  private aimReticle: THREE.Mesh;
  private targetHighlightRing: THREE.Mesh;
  private tetherBeam: THREE.Mesh;
  private flingGuide: THREE.Group;
  private portalGroup = new THREE.Group();
  private portalCore: THREE.Mesh | null = null;
  private portalSpinner: THREE.Group | null = null;
  private portalVortexRing: THREE.Mesh | null = null;

  // Entities
  private lootList: LootEntity[] = [];
  private wallList: WallEntity[] = [];
  private laserList: LaserEntity[] = [];
  private enemyList: EnemyEntity[] = [];
  private conveyorList: ConveyorEntity[] = [];
  private powerupList: PowerupEntity[] = [];
  private boss: BossMechEntity | null = null;
  private projectiles: ProjectileEntity[] = [];
  private debris: DebrisParticle[] = [];
  private skinParticles: DebrisParticle[] = [];
  private pulseRings: PulseRing[] = [];
  private worldPopups: WorldPopup[] = [];
  private colliderOwner = new Map<
    number,
    { kind: 'loot' | 'wall' | 'enemy' | 'gen' | 'drone' | 'boss'; ref: unknown }
  >();

  // Run state
  private save: SaveData;
  private currentLevel: LevelConfig;
  private levelIndex = 0;
  public screen: GameScreen = 'title';
  /** Flattens the campaign loot curve (see economy.ts). */
  private payoutScale = 1;
  /** Smooth per-level difficulty (see difficulty.ts). */
  private diff: LevelDifficulty = { ds: 0, ht: 0, fireMul: 1, speedMul: 1, timeMul: 1 };
  /** Why the last run ended in failure, for the revive / extra-time reward ads. */
  private lastFailKind: 'armor' | 'time' | null = null;
  private revivesUsed = 0;
  private timeExtensionsUsed = 0;
  private armor = 100;
  private maxArmor = 100;
  private timeRemaining = 60;
  private runCash = 0;
  private lootCashEarned = 0;
  private comboBonusEarned = 0;
  private combo = 0;
  private comboTimer = 0;
  private maxComboReached = 1;
  private destructionCount = 0;
  private targetsExtracted = 0;
  private targetsTotal = 1;
  private wave = 1;
  private arenaKills = 0;
  private arenaWaveCooldown = 0;
  private arenaBarrelTimer = 6.0;
  private dynamicPowerupTimer = 10.0;
  private invulnTimer = 0;
  private hitStopTimer = 0;
  private slowMoTimer = 0;
  private shakeIntensity = 0;
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private simTime = 0;
  private nextLootId = 1;
  private nextPopupId = 1;
  private nextPowerupId = 1;

  // Active timed powerups
  private powerupTimers: Record<'magnet' | 'shield' | 'turbo', number> = {
    magnet: 0,
    shield: 0,
    turbo: 0,
  };

  // Onboarding & contextual mechanic guides
  private onboardingStep = 0;
  private onboardingTimer = 0;
  private hasTetheredOnce = false;
  private hasFlungOnce = false;
  private hasPulsedOnce = false;
  private activeTip: GuideSnap | null = null;
  private activeTipTimer = 0;
  private seenTips = new Set<string>();
  private levelElapsed = 0;

  // Tether, Boost & Pulse state
  private tetheredLoot: LootEntity | null = null;
  private pulseCooldown = 0;
  private boostEnergy = 1;
  private boostLockout = false;
  private isBoosting = false;

  // Inputs
  private keys = new Set<string>();
  private mouseNdc = new THREE.Vector2(0, 0);
  private mouseMoved = false;
  private mouseLeftDown = false;
  private pulseQueued = false;
  private raycaster = new THREE.Raycaster();
  private aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.1);
  private cursorWorld = new THREE.Vector3(0, 1.1, 0);
  private lastAimDir = new THREE.Vector2(1, 0);
  private camFocus = new THREE.Vector3(0, 0.5, 0);
  private resizeHandler: () => void;

  // Callbacks
  private onRunEnd: (summary: RunSummary) => void;
  private onPauseToggle?: () => void;
  private contextLost = false;

  // Shared high-poly metallic/crystal shard debris geometries & brushed metal bump map
  private studBumpTex: THREE.CanvasTexture;
  private brickDebrisGeos: THREE.BufferGeometry[];

  constructor(
    canvas: HTMLCanvasElement,
    assets: LoadedAssets,
    save: SaveData,
    onRunEnd: (summary: RunSummary) => void,
    onPauseToggle?: () => void
  ) {
    this.canvas = canvas;
    this.assets = assets;
    this.save = save;
    this.onRunEnd = onRunEnd;
    this.onPauseToggle = onPauseToggle;
    this.currentLevel = getLevelById(save.selectedLevelId);
    this.studBumpTex = getStudBumpTexture();
    this.brickDebrisGeos = [
      new THREE.BoxGeometry(0.36, 0.24, 0.36),
      new THREE.BoxGeometry(0.52, 0.22, 0.28),
      new THREE.BoxGeometry(0.28, 0.28, 0.28),
    ];

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x38bdf8);
    this.scene.fog = new THREE.Fog(0x7dd3fc, 95, 210);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.28;
    pmrem.dispose();

    // Bright sunny skybox dome + floating blocky clouds
    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome);
    const cloudData = createBlockyClouds();
    this.clouds = cloudData.clouds;
    this.cloudRoot = cloudData.root;
    this.scene.add(cloudData.root);

    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.5, 220);
    this.camera.position.set(0, 15.5, 20.5);
    this.camera.lookAt(0, 1.0, 0);

    // Warm, bright toy-brick sunny lighting so saturated colors pop cleanly
    const hemi = new THREE.HemisphereLight(0xffffff, 0x60a5fa, 1.05);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    this.dirLight = new THREE.DirectionalLight(0xfff7dc, 1.65);
    this.dirLight.position.set(16, 28, 18);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 75;
    const frustum = 26;
    this.dirLight.shadow.camera.left = -frustum;
    this.dirLight.shadow.camera.right = frustum;
    this.dirLight.shadow.camera.top = frustum;
    this.dirLight.shadow.camera.bottom = -frustum;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.38);
    rimLight.position.set(-18, 14, -18);
    this.rimLight = rimLight;
    this.scene.add(rimLight);

    this.scene.add(this.levelGroup);

    // Drone visual + indicators
    this.scene.add(this.droneVisual);

    const initSkinVis = getSkinVisualConfig(save.equippedSkin);
    this.droneShadowRing = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.78, 24),
      new THREE.MeshBasicMaterial({ color: initSkinVis.shadowColor, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    this.droneShadowRing.rotation.x = -Math.PI / 2;
    this.scene.add(this.droneShadowRing);

    this.droneShieldMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.22, 0),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.36,
        wireframe: true,
      })
    );
    this.droneShieldMesh.visible = false;
    this.scene.add(this.droneShieldMesh);

    this.magnetRangeRing = new THREE.Mesh(
      new THREE.RingGeometry(8.25, 8.5, 48),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.26, side: THREE.DoubleSide })
    );
    this.magnetRangeRing.rotation.x = -Math.PI / 2;
    this.scene.add(this.magnetRangeRing);

    this.aimReticle = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.56, 20),
      new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.88, side: THREE.DoubleSide })
    );
    this.aimReticle.rotation.x = -Math.PI / 2;
    this.scene.add(this.aimReticle);

    this.targetHighlightRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.24, 24),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
    );
    this.targetHighlightRing.rotation.x = -Math.PI / 2;
    this.targetHighlightRing.visible = false;
    this.scene.add(this.targetHighlightRing);

    // Glowing magnetic tether beam cylinder
    const beamGeo = new THREE.CylinderGeometry(0.14, 0.14, 1, 8);
    beamGeo.rotateX(Math.PI / 2);
    this.tetherBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({ color: initSkinVis.tetherColor, transparent: true, opacity: 0.95 })
    );
    this.tetherBeam.visible = false;
    this.scene.add(this.tetherBeam);
    this.rebuildDroneSkin(save.equippedSkin);

    // Chunky blocky fling trajectory guide arrow shown while holding loot
    this.flingGuide = new THREE.Group();
    const guideMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.92 });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 3.0), guideMat);
    shaft.position.z = 1.5;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.72, 4), guideMat);
    tip.rotation.x = Math.PI / 2;
    tip.rotation.y = Math.PI / 4;
    tip.position.z = 3.25;
    this.flingGuide.add(shaft, tip);
    this.flingGuide.visible = false;
    this.scene.add(this.flingGuide);

    // Postprocessing composer (RenderPass + OutputPass for crisp tone-mapped PBR colors & fast mobile WebGL frame time)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new OutputPass());

    this.resizeHandler = () => this.handleResize();
    window.addEventListener('resize', this.resizeHandler);
    this.handleResize();

    this.bindInputs();
    this.loadLevel(this.currentLevel.id, 'title');
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    const w = Math.max(1, parent?.clientWidth || window.innerWidth);
    const h = Math.max(1, parent?.clientHeight || window.innerHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Smooth FOV scaling across portrait phones, tablets, and widescreen landscape displays
    if (aspect < 0.72) {
      this.camera.fov = 60;
    } else if (aspect < 1.0) {
      this.camera.fov = THREE.MathUtils.lerp(60, 52, (aspect - 0.72) / 0.28);
    } else if (aspect < 1.45) {
      this.camera.fov = THREE.MathUtils.lerp(52, 46, (aspect - 1.0) / 0.45);
    } else {
      this.camera.fov = 44;
    }
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
  }

  public setPaused(paused: boolean): void {
    if (paused && this.screen === 'playing') {
      this.screen = 'paused';
      this.keys.clear();
      this.mouseLeftDown = false;
      this.pulseQueued = false;
      this.tetheredLoot = null;
      this.tetherBeam.visible = false;
      this.flingGuide.visible = false;
      audio.setMagneticHum(false);
    } else if (!paused && this.screen === 'paused') {
      this.screen = 'playing';
      this.keys.clear();
      this.mouseLeftDown = false;
      this.pulseQueued = false;
    }
  }

  public clearBanner(): void {
    this.bannerText = null;
    this.bannerTimer = 0;
  }

  private bindInputs(): void {
    window.addEventListener('keydown', (e) => {
      if (
        this.screen === 'playing' &&
        (e.code === 'Space' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight')
      ) {
        e.preventDefault();
      }
      this.keys.add(e.code);
      if (e.code === 'KeyK' || e.code === 'KeyQ') {
        if (!e.repeat && this.screen === 'playing') this.pulseQueued = true;
      }
      if (e.code === 'Escape' && !e.repeat) {
        if (this.onPauseToggle) {
          this.onPauseToggle();
        } else if (this.screen === 'playing') {
          this.setPaused(true);
        } else if (this.screen === 'paused') {
          this.setPaused(false);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseLeftDown = false;
      this.pulseQueued = false;
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.mouseNdc.x = THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
        this.mouseNdc.y = THREE.MathUtils.clamp(-((e.clientY - rect.top) / rect.height) * 2 + 1, -1, 1);
        this.mouseMoved = true;
      }
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      audio.unlock();
      if (this.screen !== 'playing') return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.mouseNdc.x = THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
        this.mouseNdc.y = THREE.MathUtils.clamp(-((e.clientY - rect.top) / rect.height) * 2 + 1, -1, 1);
        this.mouseMoved = true;
      }
      if (e.button === 0) {
        this.mouseLeftDown = true;
      } else if (e.button === 2) {
        this.pulseQueued = true;
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.button === 0) {
        this.mouseLeftDown = false;
      }
      if (e.pointerType === 'touch') {
        this.mouseMoved = false;
      }
    });

    window.addEventListener('pointercancel', (e) => {
      this.mouseLeftDown = false;
      if (e.pointerType === 'touch') {
        this.mouseMoved = false;
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    });

    this.canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
    });
  }

  rebuildDroneSkin(skin: SkinId): void {
    this.droneVisual.clear();
    const { root, rotors, accents } = buildDroneMesh(this.assets, skin);
    this.droneVisual.add(root);
    this.droneRotors = rotors;
    this.droneAccents = accents;
    const vis = getSkinVisualConfig(skin);
    if (this.tetherBeam) {
      (this.tetherBeam.material as THREE.MeshBasicMaterial).color.setHex(vis.tetherColor);
    }
    if (this.droneShadowRing) {
      (this.droneShadowRing.material as THREE.MeshBasicMaterial).color.setHex(vis.shadowColor);
    }
  }

  private hasPerk(id: PerkId): boolean {
    return this.save.activePerks.includes(id);
  }

  private getComboWindowSec(): number {
    return this.hasPerk('comboMaster') ? COMBO_WINDOW_SEC * 1.5 : COMBO_WINDOW_SEC;
  }

  updateSaveRef(save: SaveData): void {
    this.save = save;
    const stats = getPlayerStats(this.save);
    const rScale = stats.latchRange / 8.5;
    this.magnetRangeRing.scale.set(rScale, rScale, 1);
    if (this.screen === 'playing' || this.screen === 'paused') {
      if (stats.maxArmor > this.maxArmor) {
        const diff = stats.maxArmor - this.maxArmor;
        this.maxArmor = stats.maxArmor;
        this.armor = Math.min(this.maxArmor, this.armor + diff);
      }
    }
  }

  loadLevel(levelId: string, nextScreen: GameScreen): void {
    this.currentLevel = getLevelById(levelId);
    this.levelIndex = Math.max(0, HEIST_LEVELS.findIndex((l) => l.id === this.currentLevel.id));
    this.payoutScale = levelPayoutScale(this.currentLevel, this.levelIndex);
    this.diff = difficultyFor(this.levelIndex, this.currentLevel);
    this.lastFailKind = null;
    this.revivesUsed = 0;
    this.timeExtensionsUsed = 0;
    this.screen = nextScreen;
    const stats = getPlayerStats(this.save);

    // Clear old scene meshes & particles
    this.levelGroup.clear();
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
    for (const d of this.debris) this.scene.remove(d.mesh);
    this.debris = [];
    for (const sp of this.skinParticles) {
      this.scene.remove(sp.mesh);
      (sp.mesh.material as THREE.Material).dispose();
    }
    this.skinParticles = [];
    for (const r of this.pulseRings) this.scene.remove(r.mesh);
    this.pulseRings = [];
    this.worldPopups = [];
    this.portalVortexRing = null;

    this.lootList = [];
    this.wallList = [];
    this.laserList = [];
    this.enemyList = [];
    this.conveyorList = [];
    this.powerupList = [];
    this.boss = null;
    this.colliderOwner.clear();
    this.tetheredLoot = null;
    this.tetherBeam.visible = false;
    this.flingGuide.visible = false;
    this.targetHighlightRing.visible = false;
    this.droneShieldMesh.visible = false;
    this.droneVisual.visible = true;
    this.mouseLeftDown = false;
    this.pulseQueued = false;
    this.lastAimDir.set(1, 0);
    audio.setMagneticHum(false);

    // Reset stats
    this.maxArmor = stats.maxArmor;
    this.armor = stats.maxArmor;
    this.timeRemaining = Math.round(this.currentLevel.durationSec * this.diff.timeMul) + stats.bonusTimeSec;
    this.runCash = 0;
    this.lootCashEarned = 0;
    this.comboBonusEarned = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxComboReached = 1;
    this.destructionCount = 0;
    this.targetsExtracted = 0;
    this.wave = 1;
    this.arenaKills = 0;
    this.arenaWaveCooldown = 0;
    this.arenaBarrelTimer = 6.0;
    this.dynamicPowerupTimer = 10.0;
    this.powerupTimers = { magnet: 0, shield: 0, turbo: 0 };
    // Short spawn protection so a turret near the start can't hit before the player can react.
    this.invulnTimer = nextScreen === 'playing' ? 2.5 : 0;
    this.hitStopTimer = 0;
    this.slowMoTimer = 0;
    this.shakeIntensity = 0;
    this.pulseCooldown = 0;
    this.boostEnergy = 1;
    this.boostLockout = false;
    this.isBoosting = false;
    const locTitle = tLevelTitle(this.currentLevel.id, this.currentLevel.title);
    this.bannerText =
      nextScreen === 'playing'
        ? this.currentLevel.isArena
          ? t('arenaStarted')
          : t('heistStarted', { title: locTitle })
        : null;
    this.bannerTimer = nextScreen === 'playing' ? 2.6 : 0;
    this.levelElapsed = 0;
    this.activeTip = null;
    this.activeTipTimer = 0;
    this.hasTetheredOnce = false;
    this.hasFlungOnce = false;
    this.hasPulsedOnce = false;
    if (nextScreen === 'playing' && this.currentLevel.id === 'bank_1' && !this.seenTips.has('onboarding_done')) {
      this.onboardingStep = 1;
      this.onboardingTimer = 0;
    } else {
      this.onboardingStep = 0;
    }

    // Each part of the campaign has its own setting (see levelStyles.ts): sky, fog, lighting, floor, walls, scenery.
    const style = LEVEL_STYLES[styleIdForLevel(this.currentLevel, this.levelIndex)];
    this.style = style;
    this.scene.background = new THREE.Color(style.sky[2]);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.setHex(style.fog.color);
    fog.near = style.fog.near;
    fog.far = style.fog.far;
    (this.skyDome.material as THREE.MeshBasicMaterial).map = skyTexture(style);
    (this.skyDome.material as THREE.MeshBasicMaterial).needsUpdate = true;
    this.cloudRoot.visible = style.clouds;
    this.renderer.toneMappingExposure = style.exposure;
    this.scene.environmentIntensity = style.env;
    this.hemiLight.color.setHex(style.hemi.sky);
    this.hemiLight.groundColor.setHex(style.hemi.ground);
    this.hemiLight.intensity = style.hemi.i;
    this.dirLight.color.setHex(style.sun.color);
    this.dirLight.intensity = style.sun.i;
    this.rimLight.color.setHex(style.rim.color);
    this.rimLight.intensity = style.rim.i;

    // Fresh Rapier world (guard free() in case a prior world was left in an invalid state)
    if (this.eventQueue) {
      try {
        this.eventQueue.free();
      } catch {
        // ignore Rapier cleanup errors
      }
      this.eventQueue = null;
    }
    if (this.world) {
      try {
        this.world.free();
      } catch {
        // ignore Rapier cleanup errors
      }
      this.world = null;
    }
    this.world = new RAPIER.World({ x: 0, y: -22, z: 0 });
    this.eventQueue = new RAPIER.EventQueue(true);

    const aw = this.currentLevel.arenaWidth;
    const ad = this.currentLevel.arenaDepth;

    // Floor collider
    const floorRb = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(aw / 2 + 2, 0.5, ad / 2 + 2), floorRb);

    const floorMat = floorMaterial(style, aw, ad);
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(aw, ad), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    this.levelGroup.add(floorMesh);

    // Chunky colorful studded toy-brick baseplate skirt outside arena edges
    const skirtColors = { baseColor: style.skirt.color, altColor: style.skirt.alt };
    const skirtTex = createStudAlbedoTexture({
      baseColor: skirtColors.baseColor,
      altColor: skirtColors.altColor,
      checker: true,
    });
    skirtTex.repeat.set(Math.round((aw + 14) / 2.4), Math.round((ad + 14) / 2.4));
    const skirtMat = style.skirt.water
      ? new THREE.MeshStandardMaterial({ color: style.skirt.color, roughness: 0.08, metalness: 0.35, emissive: style.skirt.alt, emissiveIntensity: 0.25 })
      : new THREE.MeshStandardMaterial({
          map: skirtTex,
          bumpMap: this.studBumpTex,
          bumpScale: 0.08,
          roughness: 0.34,
          metalness: 0.03,
          emissive: style.skirt.emissive ?? '#000000',
          emissiveIntensity: style.skirt.emissive ? 0.6 : 0,
        });
    // Water / void settings extend much further so the arena floats in them.
    const skirtExtent = style.skirt.water ? 140 : 10;
    const skirtMesh = new THREE.Mesh(new THREE.BoxGeometry(aw + skirtExtent, 0.8, ad + skirtExtent), skirtMat);
    skirtMesh.position.y = -0.42;
    skirtMesh.receiveShadow = true;
    this.levelGroup.add(skirtMesh);
    this.levelGroup.add(buildDecor(style, aw, ad, this.levelIndex + 7));

    // Perimeter boundary toy-brick walls (bright saturated bricks with yellow studded trim)
    const wallPalette = style.perimeter;

    const perimThick = 1.6;
    const perimHeight = 2.6;
    const perimColliderHeight = 16.0;
    const perims: Array<[number, number, number, number]> = [
      [0, -ad / 2 - perimThick / 2, aw + perimThick * 2, perimThick],
      [0, ad / 2 + perimThick / 2, aw + perimThick * 2, perimThick],
      [-aw / 2 - perimThick / 2, 0, perimThick, ad],
      [aw / 2 + perimThick / 2, 0, perimThick, ad],
    ];
    const perimTex = createStudAlbedoTexture({
      baseColor: wallPalette.wall,
      altColor: wallPalette.wallAlt,
      brickRows: true,
    });
    const perimMat = new THREE.MeshStandardMaterial({
      map: perimTex,
      bumpMap: this.studBumpTex,
      bumpScale: 0.1,
      roughness: 0.28,
      metalness: 0.05,
    });
    const trimTex = createStudAlbedoTexture({
      baseColor: wallPalette.trim,
      altColor: wallPalette.trim,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      map: trimTex,
      bumpMap: this.studBumpTex,
      bumpScale: 0.1,
      roughness: 0.24,
      metalness: 0.06,
    });

    for (const [px, pz, pw, pd] of perims) {
      const rb = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(px, perimColliderHeight / 2 - 1.0, pz)
      );
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(pw / 2, perimColliderHeight / 2, pd / 2), rb);
      const m = new THREE.Mesh(createBrickBoxGeometry(pw, perimHeight, pd, 2.4), perimMat);
      m.position.set(px, perimHeight / 2, pz);
      m.castShadow = true;
      m.receiveShadow = true;
      this.levelGroup.add(m);

      const trim = new THREE.Mesh(createBrickBoxGeometry(pw + 0.08, 0.36, pd + 0.08, 2.4), trimMat);
      trim.position.set(px, perimHeight + 0.18, pz);
      trim.castShadow = true;
      trim.receiveShadow = true;
      this.levelGroup.add(trim);
    }

    // Chunky square toy-brick corner & mid-span towers with studded beacon tops
    const pilasterBeaconMat = new THREE.MeshBasicMaterial({ color: wallPalette.glow });
    const pilasterGeo = createBrickBoxGeometry(1.88, perimHeight + 0.45, 1.88, 2.0);
    const pilasterCapGeo = createBrickBoxGeometry(2.04, 0.32, 2.04, 2.0);
    const pilasterStudGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.20, 12);
    const cornerCoords: Array<[number, number]> = [
      [-aw / 2 - perimThick / 2, -ad / 2 - perimThick / 2],
      [aw / 2 + perimThick / 2, -ad / 2 - perimThick / 2],
      [-aw / 2 - perimThick / 2, ad / 2 + perimThick / 2],
      [aw / 2 + perimThick / 2, ad / 2 + perimThick / 2],
      [0, -ad / 2 - perimThick / 2],
      [0, ad / 2 + perimThick / 2],
    ];
    for (const [cx, cz] of cornerCoords) {
      const pMesh = new THREE.Mesh(pilasterGeo, perimMat);
      pMesh.position.set(cx, (perimHeight + 0.45) / 2, cz);
      pMesh.castShadow = true;
      pMesh.receiveShadow = true;
      const pCap = new THREE.Mesh(pilasterCapGeo, trimMat);
      pCap.position.set(cx, perimHeight + 0.52, cz);
      pCap.castShadow = true;
      const pBeacon = new THREE.Mesh(pilasterStudGeo, pilasterBeaconMat);
      pBeacon.position.set(cx, perimHeight + 0.76, cz);
      this.levelGroup.add(pMesh, pCap, pBeacon);
    }

    // Magnetic Conveyor Belts
    for (const conv of this.currentLevel.conveyors ?? []) {
      this.spawnConveyor(conv);
    }

    // Interior walls (solid / cracked / glass)
    for (const wDef of this.currentLevel.walls) {
      this.spawnWall(wDef);
    }

    // Extraction Portal (omitted in Fight Arena)
    if (!this.currentLevel.isArena) {
      this.buildPortal(this.currentLevel.portal.x, this.currentLevel.portal.z);
    }

    // Loot items
    let targets = 0;
    for (const lDef of this.currentLevel.loot) {
      this.spawnLoot(lDef);
      if (lDef.isTarget) targets++;
    }
    this.targetsTotal = this.currentLevel.isArena
      ? 0
      : Math.max(1, targets + (this.currentLevel.boss ? 1 : 0));

    // Laser grids & generators
    for (const las of this.currentLevel.lasers) {
      this.spawnLaser(las);
    }

    // Security Drones & Turrets
    for (const en of this.currentLevel.enemies) {
      this.spawnEnemy(en);
    }

    // Boss Vault Mech
    if (this.currentLevel.boss) {
      this.spawnBossMech(this.currentLevel.boss);
    }

    // Collectible Powerups (explicitly placed, plus 1 tactical drop on legacy levels 2–11)
    if (this.currentLevel.powerups && this.currentLevel.powerups.length > 0) {
      for (const pu of this.currentLevel.powerups) {
        this.spawnPowerup(pu);
      }
    } else if (!this.currentLevel.isArena && this.levelIndex >= 1) {
      const legacyTypes: PowerupType[] = ['magnet', 'shield', 'turbo', 'emp', 'repair'];
      const pType = legacyTypes[this.levelIndex % legacyTypes.length];
      const sp = this.currentLevel.spawn;
      const px = THREE.MathUtils.clamp(sp.x + 3.2, -aw * 0.5 + 2.5, aw * 0.5 - 2.5);
      const pz = THREE.MathUtils.clamp(sp.z + (sp.z >= 0 ? -3.0 : 3.0), -ad * 0.5 + 2.5, ad * 0.5 - 2.5);
      this.spawnPowerup({ type: pType, x: px, z: pz });
    }

    // Player Drone Rigid Body
    const sp = this.currentLevel.spawn;
    const droneDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(sp.x, 1.85, sp.z)
      .setLinearDamping(3.8)
      .lockRotations()
      .setGravityScale(0)
      .setCcdEnabled(true);
    this.droneRb = this.world.createRigidBody(droneDesc);
    const dCol = this.world.createCollider(
      RAPIER.ColliderDesc.ball(0.68).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      this.droneRb
    );
    this.droneColliderHandle = dCol.handle;
    this.colliderOwner.set(dCol.handle, { kind: 'drone', ref: null });

    this.droneVisual.position.set(sp.x, 1.85, sp.z);
    this.droneVisual.rotation.set(0, 0, 0);
    this.camFocus.set(sp.x, 0.5, sp.z);
    this.cursorWorld.set(sp.x + 3, 1.1, sp.z);

    const rScale = stats.latchRange / 8.5;
    this.magnetRangeRing.scale.set(rScale, rScale, 1);

    this.updateCamera(1.0);
    if (this.screen === 'playing' && this.currentLevel.bulletinKey) {
      const pack = getCampaignPack(getLanguage());
      const msg = pack.bulletins[this.currentLevel.bulletinKey];
      if (msg) this.showBanner(msg);
    }
  }

  private buildPortal(x: number, z: number): void {
    this.portalGroup = new THREE.Group();
    this.portalGroup.position.set(x, 0.04, z);

    const padTex = createStudAlbedoTexture({ baseColor: '#16a34a', altColor: '#15803d', checker: true });
    const pad = new THREE.Mesh(
      createBrickBoxGeometry(5.2, 0.28, 5.2, 2.2),
      new THREE.MeshStandardMaterial({ map: padTex, bumpMap: this.studBumpTex, bumpScale: 0.08, roughness: 0.28, metalness: 0.05 })
    );
    pad.position.y = 0.08;
    pad.receiveShadow = true;
    this.portalGroup.add(pad);

    this.portalCore = new THREE.Mesh(
      new THREE.CircleGeometry(2.2, 24),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    this.portalCore.rotation.x = -Math.PI / 2;
    this.portalCore.position.y = 0.24;
    this.portalGroup.add(this.portalCore);

    this.portalSpinner = new THREE.Group();
    this.portalSpinner.position.y = 0.28;
    const segMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x4ade80,
      emissiveIntensity: 0.5,
      roughness: 0.25,
    });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const arc = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 0.36), segMat);
      arc.position.set(Math.cos(ang) * 2.35, 0, Math.sin(ang) * 2.35);
      arc.rotation.y = -ang + Math.PI / 2;
      this.portalSpinner.add(arc);
    }
    this.portalGroup.add(this.portalSpinner);

    // Rising bright lime extraction beam
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(2.05, 2.25, 3.6, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = 1.9;
    this.portalGroup.add(beam);

    this.portalVortexRing = new THREE.Mesh(
      new THREE.RingGeometry(3.48, 3.72, 28),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    this.portalVortexRing.rotation.x = -Math.PI / 2;
    this.portalVortexRing.position.y = 0.08;
    this.portalVortexRing.visible = this.hasPerk('portalVortex');
    this.portalGroup.add(this.portalVortexRing);

    this.levelGroup.add(this.portalGroup);
  }

  private spawnWall(wDef: LevelConfig['walls'][number]): void {
    if (!this.world) return;
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(wDef.x, wDef.h / 2, wDef.z)
    );
    const col = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(wDef.w / 2, wDef.h / 2, wDef.d / 2).setActiveEvents(
        RAPIER.ActiveEvents.COLLISION_EVENTS
      ),
      rb
    );

    let mat: THREE.Material;
    if (wDef.kind === 'glass') {
      mat = new THREE.MeshPhysicalMaterial({
        color: this.style.glass,
        transparent: true,
        opacity: 0.48,
        roughness: 0.12,
        metalness: 0.05,
      });
    } else if (wDef.kind === 'cracked') {
      const crackedTex = createStudAlbedoTexture({
        baseColor: this.style.cracked.base,
        altColor: this.style.cracked.alt,
        brickRows: true,
        cracked: true,
      });
      mat = new THREE.MeshStandardMaterial({
        map: crackedTex,
        bumpMap: this.studBumpTex,
        bumpScale: 0.12,
        roughness: 0.3,
        metalness: 0.05,
        emissive: this.style.cracked.emissive,
        emissiveIntensity: 0.18,
      });
    } else {
      const solidHex = this.style.solid.base;
      const altHex = this.style.solid.alt;
      const solidTex = createStudAlbedoTexture({
        baseColor: solidHex,
        altColor: altHex,
        brickRows: true,
      });
      mat = new THREE.MeshStandardMaterial({
        map: solidTex,
        bumpMap: this.studBumpTex,
        bumpScale: 0.1,
        roughness: 0.28,
        metalness: 0.05,
      });
    }

    const geo = createBrickBoxGeometry(wDef.w, wDef.h, wDef.d, 2.2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(wDef.x, wDef.h / 2, wDef.z);
    mesh.castShadow = wDef.kind !== 'glass';
    mesh.receiveShadow = true;

    if (wDef.kind === 'glass') {
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(mesh.geometry),
        new THREE.LineBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.95 })
      );
      mesh.add(edges);
      const capMat = new THREE.MeshStandardMaterial({
        map: createStudAlbedoTexture({ baseColor: '#38bdf8' }),
        bumpMap: this.studBumpTex,
        bumpScale: 0.08,
        roughness: 0.25,
      });
      const cap = new THREE.Mesh(createBrickBoxGeometry(wDef.w + 0.12, 0.24, wDef.d + 0.12, 2.0), capMat);
      cap.position.y = wDef.h / 2 + 0.08;
      mesh.add(cap);
    } else if (wDef.kind === 'solid') {
      const capColor = this.style.solid.cap;
      const capMat = new THREE.MeshStandardMaterial({
        map: createStudAlbedoTexture({ baseColor: capColor }),
        bumpMap: this.studBumpTex,
        bumpScale: 0.08,
        roughness: 0.24,
        metalness: 0.06,
      });
      const cap = new THREE.Mesh(createBrickBoxGeometry(wDef.w + 0.10, 0.24, wDef.d + 0.10, 2.0), capMat);
      cap.position.y = wDef.h / 2 + 0.08;
      mesh.add(cap);
    }
    this.levelGroup.add(mesh);

    const wallEnt: WallEntity = {
      rb,
      colliderHandle: col.handle,
      mesh,
      kind: wDef.kind,
      hp: wDef.kind === 'glass' ? 1 : 3,
      x: wDef.x,
      z: wDef.z,
      w: wDef.w,
      h: wDef.h,
      d: wDef.d,
      broken: false,
    };
    this.wallList.push(wallEnt);
    this.colliderOwner.set(col.handle, { kind: 'wall', ref: wallEnt });
  }

  private spawnLoot(def: LootPlacement): void {
    if (!this.world) return;
    let mesh: THREE.Group;
    let radius = 0.65;
    let halfH = 0.55;
    let warningCap: THREE.Mesh | null = null;
    let bodyMesh: THREE.Mesh | null = null;
    const isExplosive = def.type === 'explosive_barrel';

    if (def.type === 'safe') {
      mesh = this.assets.models.bankSafe.clone(true);
      radius = 0.92;
      halfH = 0.88;
    } else if (def.type === 'statue') {
      mesh = this.assets.models.goldStatue.clone(true);
      radius = 0.78;
      halfH = 1.02;
    } else if (def.type === 'cargo_crate') {
      mesh = this.assets.models.cargoCrate.clone(true);
      radius = 0.88;
      halfH = 0.80;
    } else if (def.type === 'armored_vehicle') {
      mesh = this.assets.models.armoredVehicle.clone(true);
      radius = 0.96;
      halfH = 0.72;
    } else if (def.type === 'quantum_core') {
      mesh = new THREE.Group();
      const baseTex = createStudAlbedoTexture({ baseColor: '#1e293b', altColor: '#0f172a', checker: true });
      const baseMat = new THREE.MeshStandardMaterial({ map: baseTex, bumpMap: this.studBumpTex, bumpScale: 0.08, roughness: 0.28, metalness: 0.08 });
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.22, metalness: 0.12 });
      const coreMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.8, roughness: 0.16, metalness: 0.1 });
      const cradle = new THREE.Mesh(createBrickBoxGeometry(1.48, 0.28, 1.48, 1.4), baseMat);
      cradle.position.y = 0.14;
      cradle.castShadow = true;
      const coreCube = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.68), coreMat);
      coreCube.position.y = 0.96;
      coreCube.rotation.set(0.4, 0.6, 0);
      coreCube.castShadow = true;
      const frameA = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.09, 4, 4), frameMat);
      frameA.position.y = 0.96;
      frameA.rotation.x = Math.PI / 3;
      const frameB = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.09, 4, 4), frameMat);
      frameB.position.y = 0.96;
      frameB.rotation.y = Math.PI / 3;
      frameB.rotation.x = -Math.PI / 4;
      mesh.add(cradle, coreCube, frameA, frameB);
      radius = 0.86;
      halfH = 0.86;
    } else if (def.type === 'diamond_vault') {
      mesh = new THREE.Group();
      const goldTex = createStudAlbedoTexture({ baseColor: '#facc15' });
      const goldMat = new THREE.MeshStandardMaterial({ map: goldTex, bumpMap: this.studBumpTex, bumpScale: 0.08, metalness: 0.35, roughness: 0.22 });
      const crystalMat = new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.35,
        roughness: 0.10,
        metalness: 0.10,
      });
      const plinth = new THREE.Mesh(createBrickBoxGeometry(1.36, 0.34, 1.36, 1.4), goldMat);
      plinth.position.y = 0.17;
      plinth.castShadow = true;
      const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.76, 0), crystalMat);
      prism.scale.set(1.0, 1.28, 1.0);
      prism.position.y = 1.08;
      prism.castShadow = true;
      for (const [px, pz] of [[-0.52, -0.52], [0.52, -0.52], [-0.52, 0.52], [0.52, 0.52]]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 0.22), goldMat);
        post.position.set(px, 0.58, pz);
        post.castShadow = true;
        mesh.add(post);
      }
      mesh.add(plinth, prism);
      radius = 0.88;
      halfH = 0.96;
    } else if (def.type === 'antimatter_pod') {
      mesh = new THREE.Group();
      const darkTex = createStudAlbedoTexture({ baseColor: '#312e81', altColor: '#1e1b4b', checker: true });
      const darkMat = new THREE.MeshStandardMaterial({ map: darkTex, bumpMap: this.studBumpTex, bumpScale: 0.08, roughness: 0.28, metalness: 0.08 });
      const glowMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.85, roughness: 0.18 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.25 });
      const botCap = new THREE.Mesh(createBrickBoxGeometry(1.40, 0.32, 1.40, 1.4), darkMat);
      botCap.position.y = 0.16;
      botCap.castShadow = true;
      const coreBlock = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.02, 0.92), glowMat);
      coreBlock.position.y = 0.84;
      coreBlock.castShadow = true;
      const topCap = new THREE.Mesh(createBrickBoxGeometry(1.36, 0.30, 1.36, 1.4), darkMat);
      topCap.position.y = 1.50;
      topCap.castShadow = true;
      const band1 = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.14, 1.06), goldMat);
      band1.position.y = 0.62;
      const band2 = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.14, 1.06), goldMat);
      band2.position.y = 1.10;
      const topStud = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 10), goldMat);
      topStud.position.y = 1.72;
      mesh.add(botCap, coreBlock, topCap, band1, band2, topStud);
      radius = 0.88;
      halfH = 0.92;
    } else if (def.type === 'cash_register') {
      mesh = new THREE.Group();
      const bodyTex = createStudAlbedoTexture({ baseColor: '#38bdf8' });
      const body = new THREE.Mesh(
        createBrickBoxGeometry(0.95, 0.68, 0.80, 1.4),
        new THREE.MeshStandardMaterial({ map: bodyTex, bumpMap: this.studBumpTex, bumpScale: 0.06, roughness: 0.25 })
      );
      body.position.y = 0.42;
      body.castShadow = true;
      const drawer = new THREE.Mesh(
        createBrickBoxGeometry(0.98, 0.26, 0.88, 1.4),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.15 })
      );
      drawer.position.y = 0.14;
      drawer.castShadow = true;
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.28, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.45, roughness: 0.2 })
      );
      screen.position.set(0, 0.86, -0.18);
      mesh.add(body, drawer, screen);
      radius = 0.56;
      halfH = 0.44;
    } else if (def.type === 'gold_stack') {
      mesh = new THREE.Group();
      const palletTex = createStudAlbedoTexture({ baseColor: '#ef4444' });
      const base = new THREE.Mesh(
        createBrickBoxGeometry(1.22, 0.26, 1.02, 1.4),
        new THREE.MeshStandardMaterial({ map: palletTex, bumpMap: this.studBumpTex, bumpScale: 0.08, roughness: 0.28 })
      );
      base.position.y = 0.13;
      base.castShadow = true;
      mesh.add(base);
      const goldTex = createStudAlbedoTexture({ baseColor: '#facc15' });
      const goldMat = new THREE.MeshStandardMaterial({
        map: goldTex,
        bumpMap: this.studBumpTex,
        bumpScale: 0.06,
        metalness: 0.42,
        roughness: 0.20,
      });
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          const bar = new THREE.Mesh(createBrickBoxGeometry(0.46, 0.30, 0.78, 1.2), goldMat);
          bar.position.set(-0.26 + c * 0.52, 0.40 + r * 0.28, 0);
          bar.castShadow = true;
          mesh.add(bar);
        }
      }
      radius = 0.70;
      halfH = 0.48;
    } else if (def.type === 'pedestal') {
      mesh = new THREE.Group();
      const pedTex = createStudAlbedoTexture({ baseColor: '#f8fafc', altColor: '#e2e8f0', brickRows: true });
      const pedMat = new THREE.MeshStandardMaterial({
        map: pedTex,
        bumpMap: this.studBumpTex,
        bumpScale: 0.08,
        roughness: 0.26,
      });
      const ped = new THREE.Mesh(createBrickBoxGeometry(0.88, 0.92, 0.88, 1.4), pedMat);
      ped.position.y = 0.46;
      ped.castShadow = true;
      const cap = new THREE.Mesh(
        createBrickBoxGeometry(1.02, 0.20, 1.02, 1.4),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.24, metalness: 0.25 })
      );
      cap.position.y = 0.94;
      const trophy = new THREE.Mesh(
        new THREE.BoxGeometry(0.50, 0.52, 0.50),
        new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.18, metalness: 0.2 })
      );
      trophy.position.y = 1.28;
      trophy.rotation.y = Math.PI / 4;
      trophy.castShadow = true;
      mesh.add(ped, cap, trophy);
      radius = 0.56;
      halfH = 0.70;
    } else if (def.type === 'explosive_barrel') {
      mesh = new THREE.Group();
      const barrelMat = new THREE.MeshStandardMaterial({
        map: createHazardBarrelTexture(),
        bumpMap: this.studBumpTex,
        bumpScale: 0.07,
        roughness: 0.26,
        metalness: 0.08,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.18,
      });
      bodyMesh = new THREE.Mesh(createBrickBoxGeometry(0.92, 1.12, 0.92, 1.3), barrelMat);
      bodyMesh.position.y = 0.56;
      bodyMesh.castShadow = true;
      const rimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.30, metalness: 0.12 });
      const topRim = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.98), rimMat);
      topRim.position.y = 1.10;
      const botRim = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.98), rimMat);
      botRim.position.y = 0.07;
      warningCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.20, 0.20, 0.18, 10),
        new THREE.MeshBasicMaterial({ color: 0xff4500 })
      );
      warningCap.position.y = 1.24;
      const warnBase = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 0.08, 0.54),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      warnBase.position.y = 1.18;
      mesh.add(bodyMesh, topRim, botRim, warningCap, warnBase);
      radius = 0.56;
      halfH = 0.58;
    } else if (def.type === 'barrel') {
      mesh = new THREE.Group();
      const drumMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.12, roughness: 0.26 });
      const drum = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.08, 0.86), drumMat);
      drum.position.y = 0.54;
      drum.castShadow = true;
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.26, 0.92),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25 })
      );
      band.position.y = 0.54;
      const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 12), drumMat);
      stud.position.y = 1.13;
      mesh.add(drum, band, stud);
      radius = 0.52;
      halfH = 0.54;
    } else {
      // Chunky blocky toy bin
      mesh = new THREE.Group();
      const binTex = createStudAlbedoTexture({ baseColor: '#64748b' });
      const can = new THREE.Mesh(
        createBrickBoxGeometry(0.78, 0.90, 0.78, 1.4),
        new THREE.MeshStandardMaterial({ map: binTex, bumpMap: this.studBumpTex, bumpScale: 0.06, roughness: 0.28 })
      );
      can.position.y = 0.45;
      can.castShadow = true;
      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.16, 0.86),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25 })
      );
      lid.position.y = 0.96;
      mesh.add(can, lid);
      radius = 0.48;
      halfH = 0.48;
    }

    // Offset visual vertically so mesh center matches collider center
    const visualWrap = new THREE.Group();
    const inner = mesh;
    inner.position.y = -halfH;
    visualWrap.add(inner);

    let outlineRing: THREE.Mesh | null = null;
    let beacon: THREE.Mesh | null = null;
    if (def.isTarget) {
      outlineRing = new THREE.Mesh(
        new THREE.RingGeometry(radius + 0.16, radius + 0.46, 24),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
      );
      outlineRing.rotation.x = -Math.PI / 2;
      outlineRing.position.y = -halfH + 0.07;
      visualWrap.add(outlineRing);

      beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36, 0),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      beacon.position.y = halfH + 0.95;
      visualWrap.add(beacon);
    }

    visualWrap.position.set(def.x, halfH + 0.02, def.z);
    this.levelGroup.add(visualWrap);

    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(def.x, halfH + 0.04, def.z)
        .setLinearDamping(1.1)
        .setAngularDamping(1.8)
        .setCcdEnabled(true)
    );
    const col = this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(halfH, radius)
        .setDensity(Math.max(0.8, def.weight * 0.65))
        .setRestitution(0.35)
        .setFriction(0.35)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      rb
    );

    const entity: LootEntity = {
      id: this.nextLootId++,
      rb,
      colliderHandle: col.handle,
      mesh: visualWrap,
      outlineRing,
      beacon,
      isTarget: Boolean(def.isTarget),
      isExplosive,
      exploded: false,
      fuseTimer: -1,
      warningCap,
      bodyMesh,
      lastHeldByPlayerTime: -10,
      value: def.value,
      weight: def.weight,
      weightClass: def.weightClass,
      label: def.label,
      radius,
      halfH,
      spawnX: def.x,
      spawnZ: def.z,
      extracted: false,
      lastSpeed: 0,
      lastBonkTime: -10,
    };
    this.lootList.push(entity);
    this.colliderOwner.set(col.handle, { kind: 'loot', ref: entity });
  }

  private spawnLaser(las: LevelConfig['lasers'][number]): void {
    if (!this.world) return;
    const beamGroup = new THREE.Group();
    const dx = las.x2 - las.x1;
    const dz = las.z2 - las.z1;
    const len = Math.hypot(dx, dz);
    const mx = (las.x1 + las.x2) / 2;
    const mz = (las.z1 + las.z2) / 2;

    // Chunky toy-brick emitter towers with yellow brick caps & top studs
    const postTex = createStudAlbedoTexture({ baseColor: '#334155', altColor: '#1e293b', brickRows: true });
    const postMat = new THREE.MeshStandardMaterial({ map: postTex, bumpMap: this.studBumpTex, bumpScale: 0.08, roughness: 0.28, metalness: 0.12 });
    const postCapMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.24, metalness: 0.08 });
    const emitterLensMat = new THREE.MeshBasicMaterial({ color: 0xff2a55 });
    for (const [px, pz] of [
      [las.x1, las.z1],
      [las.x2, las.z2],
    ]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.26, 0.66), postMat);
      base.position.set(px, 0.13, pz);
      const post = new THREE.Mesh(createBrickBoxGeometry(0.48, 2.95, 0.48, 1.4), postMat);
      post.position.set(px, 1.48, pz);
      post.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.26, 0.60), postCapMat);
      cap.position.set(px, 3.08, pz);
      const capStud = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 10), postCapMat);
      capStud.position.set(px, 3.27, pz);
      this.levelGroup.add(base, post, cap, capStud);
      for (const by of [0.65, 1.35, 2.05, 2.75]) {
        const ring = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.54), emitterLensMat);
        ring.position.set(px, by, pz);
        this.levelGroup.add(ring);
      }
    }

    // 4 Glowing red laser beams aligned cleanly along XZ segment
    const beamGeo = new THREE.CylinderGeometry(0.085, 0.085, len, 6);
    beamGeo.rotateX(Math.PI / 2);
    const haloGeo = new THREE.CylinderGeometry(0.15, 0.15, len, 6);
    haloGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xff4d6d });
    const haloMat = new THREE.MeshBasicMaterial({ color: 0xff2a55, transparent: true, opacity: 0.28 });
    for (const by of [0.65, 1.35, 2.05, 2.75]) {
      const b = new THREE.Mesh(beamGeo, beamMat);
      b.position.set(mx, by, mz);
      b.lookAt(las.x2, by, las.z2);
      const h = new THREE.Mesh(haloGeo, haloMat);
      h.position.set(mx, by, mz);
      h.lookAt(las.x2, by, las.z2);
      beamGroup.add(b, h);
    }
    this.levelGroup.add(beamGroup);

    // Blocky yellow cable strip from generator to emitter 1
    const cDx = las.x1 - las.generatorX;
    const cDz = las.z1 - las.generatorZ;
    const cLen = Math.hypot(cDx, cDz);
    const cable = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.08, cLen),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    cable.position.set((las.x1 + las.generatorX) / 2, 0.04, (las.z1 + las.generatorZ) / 2);
    cable.rotation.y = Math.atan2(cDx, cDz);
    this.levelGroup.add(cable);

    // Chunky studded Power Generator
    const genMesh = new THREE.Group();
    const genTex = createStudAlbedoTexture({ baseColor: '#facc15', altColor: '#f97316', hazardBorder: true });
    const box = new THREE.Mesh(
      createBrickBoxGeometry(1.25, 1.16, 1.25, 1.4),
      new THREE.MeshStandardMaterial({ map: genTex, bumpMap: this.studBumpTex, bumpScale: 0.08, roughness: 0.26, metalness: 0.06 })
    );
    box.position.y = 0.58;
    box.castShadow = true;
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.84), postMat);
    rim.position.y = 1.18;
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.42, 0.52),
      new THREE.MeshBasicMaterial({ color: 0xff2a55 })
    );
    core.position.y = 1.40;
    genMesh.add(box, rim, core);
    genMesh.position.set(las.generatorX, 0, las.generatorZ);
    this.levelGroup.add(genMesh);

    const genRb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(las.generatorX, 0.6, las.generatorZ)
    );
    const genCol = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.6, 0.65, 0.6).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      genRb
    );

    const laserEnt: LaserEntity = {
      x1: las.x1,
      z1: las.z1,
      x2: las.x2,
      z2: las.z2,
      beamGroup,
      genRb,
      genColliderHandle: genCol.handle,
      genMesh,
      genX: las.generatorX,
      genZ: las.generatorZ,
      active: true,
      empTimer: 0,
    };
    this.laserList.push(laserEnt);
    this.colliderOwner.set(genCol.handle, { kind: 'gen', ref: laserEnt });
  }

  private spawnEnemy(en: LevelConfig['enemies'][number]): void {
    if (!this.world) return;
    if (en.kind === 'drone') {
      const mesh = this.assets.models.securityDrone.clone(true);
      mesh.position.set(en.x, 1.15, en.z);
      this.levelGroup.add(mesh);

      const rb = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(en.x, 1.65, en.z)
          .setLinearDamping(3.0)
          .lockRotations()
          .setGravityScale(0)
      );
      const col = this.world.createCollider(
        RAPIER.ColliderDesc.ball(0.68).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
        rb
      );
      const ent: EnemyEntity = {
        kind: 'drone',
        rb,
        colliderHandle: col.handle,
        mesh,
        headPivot: null,
        x0: en.x,
        z0: en.z,
        x1: en.patrolX ?? en.x,
        z1: en.patrolZ ?? en.z,
        patrolT: Math.random() * Math.PI * 2,
        fireTimer: 1.0 + Math.random() * 1.0,
        staggerTimer: 0,
        burstLeft: 0,
        hp: 1,
        maxHp: 1,
        alive: true,
      };
      this.enemyList.push(ent);
      this.colliderOwner.set(col.handle, { kind: 'enemy', ref: ent });
    } else {
      const mesh = this.assets.models.turret.clone(true);
      mesh.position.set(en.x, 0, en.z);
      this.levelGroup.add(mesh);
      const headPivot = mesh.getObjectByName('HeadPivot') ?? null;

      const rb = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(en.x, 0.85, en.z)
      );
      const col = this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(0.85, 0.8).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
        rb
      );
      const ent: EnemyEntity = {
        kind: 'turret',
        rb,
        colliderHandle: col.handle,
        mesh,
        headPivot,
        x0: en.x,
        z0: en.z,
        x1: en.x,
        z1: en.z,
        patrolT: 0,
        fireTimer: 0.9 + Math.random() * 0.9,
        staggerTimer: 0,
        burstLeft: 0,
        hp: 2,
        maxHp: 2,
        alive: true,
      };
      this.enemyList.push(ent);
      this.colliderOwner.set(col.handle, { kind: 'enemy', ref: ent });
    }
  }

  private spawnConveyor(conv: ConveyorPlacement): void {
    const len = Math.hypot(conv.dirX, conv.dirZ) || 1;
    const dx = conv.dirX / len;
    const dz = conv.dirZ / len;
    const kind = conv.kind ?? 'push';

    const group = new THREE.Group();
    group.position.set(conv.x, 0.02, conv.z);
    // Rotate so local -Z points along (dx, dz)
    group.rotation.y = Math.atan2(-dx, -dz);

    const tex = createConveyorTexture(kind);
    tex.repeat.set(Math.max(1, conv.w / 2.6), Math.max(1, conv.d / 2.8));

    const frameTex = createStudAlbedoTexture({ baseColor: '#334155', altColor: '#1e293b' });
    const frameMat = new THREE.MeshStandardMaterial({
      map: frameTex,
      bumpMap: this.studBumpTex,
      bumpScale: 0.07,
      roughness: 0.28,
      metalness: 0.08,
    });
    const base = new THREE.Mesh(
      createBrickBoxGeometry(conv.w + 0.30, 0.14, conv.d + 0.26, 1.8),
      frameMat
    );
    base.position.y = 0.05;
    base.receiveShadow = true;
    group.add(base);

    const beltMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.26,
      metalness: 0.10,
      emissive: kind === 'hazard' ? 0xef4444 : kind === 'boost' ? 0xfacc15 : 0x0ea5e9,
      emissiveMap: tex,
      emissiveIntensity: 0.28,
    });
    const beltPlane = new THREE.Mesh(new THREE.PlaneGeometry(conv.w, conv.d), beltMat);
    beltPlane.rotation.x = -Math.PI / 2;
    beltPlane.position.y = 0.13;
    beltPlane.receiveShadow = true;
    group.add(beltPlane);

    // Chunky blocky end-bumpers & plastic side rails
    const capColor = kind === 'hazard' ? 0xf97316 : kind === 'boost' ? 0xfacc15 : 0x38bdf8;
    const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.24, metalness: 0.06 });
    const glowCapMat = new THREE.MeshStandardMaterial({
      color: capColor,
      emissive: capColor,
      emissiveIntensity: 0.55,
      roughness: 0.22,
    });
    const bumperGeo = new THREE.BoxGeometry(conv.w + 0.24, 0.20, 0.20);
    const exitBumper = new THREE.Mesh(bumperGeo, glowCapMat);
    exitBumper.position.set(0, 0.10, -conv.d * 0.5 - 0.06);
    const entryBumper = new THREE.Mesh(bumperGeo, railMat);
    entryBumper.position.set(0, 0.10, conv.d * 0.5 + 0.06);
    group.add(exitBumper, entryBumper);

    const sideRailGeo = createBrickBoxGeometry(0.16, 0.18, conv.d + 0.20, 1.4);
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(sideRailGeo, glowCapMat);
      rail.position.set(sx * (conv.w * 0.5 + 0.09), 0.11, 0);
      group.add(rail);
    }

    this.levelGroup.add(group);
    this.conveyorList.push({
      x: conv.x,
      z: conv.z,
      w: conv.w,
      d: conv.d,
      dirX: dx,
      dirZ: dz,
      speed: conv.speed,
      tex,
    });
  }

  private spawnPowerup(pu: PowerupPlacement): void {
    const colorMap: Record<PowerupType, number> = {
      magnet: 0x38bdf8,
      shield: 0x22d3ee,
      turbo: 0xfacc15,
      emp: 0xc084fc,
      repair: 0x4ade80,
    };
    const hex = colorMap[pu.type];
    const group = new THREE.Group();
    group.position.set(pu.x, 0.04, pu.z);

    // Chunky studded toy-brick powerup pad + glowing ring
    const padTex = createStudAlbedoTexture({ baseColor: '#1e293b', altColor: '#334155', checker: true });
    const pad = new THREE.Mesh(
      createBrickBoxGeometry(1.78, 0.14, 1.78, 1.4),
      new THREE.MeshStandardMaterial({ map: padTex, bumpMap: this.studBumpTex, bumpScale: 0.08, roughness: 0.28, metalness: 0.06 })
    );
    pad.position.y = 0.07;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1.08, 20),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.88, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.15;

    // Vertical beacon column
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.72, 2.1, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 1.12;

    // Chunky blocky floating 3D toy-brick emblem
    const core = new THREE.Group();
    core.position.y = 1.15;
    const emblemMat = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.08,
    });

    if (pu.type === 'magnet') {
      const tipMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.20, metalness: 0.1 });
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.20, 0.22), emblemMat);
      bridge.position.y = -0.26;
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.44, 0.22), emblemMat);
      armL.position.set(-0.28, 0.02, 0);
      const armR = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.44, 0.22), emblemMat);
      armR.position.set(0.28, 0.02, 0);
      const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.24), tipMat);
      tipL.position.set(-0.28, 0.28, 0);
      const tipR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.24), tipMat);
      tipR.position.set(0.28, 0.28, 0);
      core.add(bridge, armL, armR, tipL, tipR);
    } else if (pu.type === 'shield') {
      const dome = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), emblemMat);
      const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 4, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      orbit.rotation.x = Math.PI / 3;
      core.add(dome, orbit);
    } else if (pu.type === 'turbo') {
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.72, 0.26), emblemMat);
      shaft.rotation.z = -Math.PI / 4;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.42, 4), emblemMat);
      tip.rotation.z = -Math.PI / 4;
      tip.position.set(0.28, 0.28, 0);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      tail.position.set(-0.28, -0.28, 0);
      core.add(shaft, tip, tail);
    } else if (pu.type === 'emp') {
      const orb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), emblemMat);
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.06, 4, 4), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.06, 4, 4), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
      r1.rotation.x = Math.PI / 3;
      r2.rotation.y = Math.PI / 3;
      core.add(orb, r1, r2);
    } else {
      // chunky toy-brick repair cross
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.74, 0.26), emblemMat);
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.26, 0.26), emblemMat);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.06, 4, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      core.add(vBar, hBar, halo);
    }

    group.add(pad, ring, beam, core);
    this.levelGroup.add(group);
    this.powerupList.push({
      id: this.nextPowerupId++,
      type: pu.type,
      x: pu.x,
      z: pu.z,
      group,
      core,
      ring,
      collected: false,
    });
  }

  private spawnBossMech(cfg: BossConfig): void {
    if (!this.world) return;
    const root = new THREE.Group();
    root.position.set(cfg.x, 0, cfg.z);

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const slateTex = createStudAlbedoTexture({ baseColor: '#334155', altColor: '#1e293b', brickRows: true });
    const slateMat = new THREE.MeshStandardMaterial({
      map: slateTex,
      bumpMap: this.studBumpTex,
      bumpScale: 0.08,
      roughness: 0.28,
      metalness: 0.08,
    });
    const whiteMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.24,
      metalness: 0.12,
    });
    const crimsonTex = createStudAlbedoTexture({ baseColor: '#ef4444', altColor: '#dc2626', brickRows: true });
    const crimsonMat = new THREE.MeshStandardMaterial({
      map: crimsonTex,
      bumpMap: this.studBumpTex,
      bumpScale: 0.08,
      roughness: 0.24,
      metalness: 0.06,
    });
    const goldTex = createStudAlbedoTexture({ baseColor: '#facc15', altColor: '#eab308' });
    const goldMat = new THREE.MeshStandardMaterial({
      map: goldTex,
      bumpMap: this.studBumpTex,
      bumpScale: 0.08,
      roughness: 0.22,
      metalness: 0.28,
    });

    // Blocky toy-brick legs & chunky yellow boots
    for (const side of [-0.76, 0.76]) {
      const foot = new THREE.Mesh(createBrickBoxGeometry(0.88, 0.44, 1.24, 1.4), goldMat);
      foot.position.set(side, 0.22, 0.10);
      foot.castShadow = true;
      const shin = new THREE.Mesh(createBrickBoxGeometry(0.66, 0.96, 0.72, 1.4), slateMat);
      shin.position.set(side, 0.90, 0);
      shin.castShadow = true;
      const kneeBlock = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.26, 0.80), goldMat);
      kneeBlock.position.set(side, 1.22, 0.04);
      bodyGroup.add(foot, shin, kneeBlock);
    }

    // Blocky waist & giant studded crimson torso
    const pelvis = new THREE.Mesh(createBrickBoxGeometry(1.74, 0.44, 1.38, 1.6), slateMat);
    pelvis.position.set(0, 1.48, 0);
    const torso = new THREE.Mesh(createBrickBoxGeometry(2.24, 1.68, 1.72, 1.6), crimsonMat);
    torso.position.set(0, 2.35, 0);
    torso.castShadow = true;
    torso.receiveShadow = true;
    const chestCollar = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.22, 1.36), whiteMat);
    chestCollar.position.set(0, 3.22, 0);
    bodyGroup.add(pelvis, torso, chestCollar);

    // Central exposed blocky reactor core inside square silver frame
    const coreBezel = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.06, 0.18), whiteMat);
    coreBezel.position.set(0, 2.35, 0.86);
    const coreMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.78, 0.74, 0.28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    coreMesh.position.set(0, 2.35, 0.90);
    bodyGroup.add(coreBezel, coreMesh);

    // Blocky studded mech head + crimson brick visor + twin antenna blocks
    const head = new THREE.Mesh(createBrickBoxGeometry(1.20, 0.82, 1.06, 1.4), slateMat);
    head.position.set(0, 3.66, 0.04);
    head.castShadow = true;
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.98, 0.24, 0.20),
      new THREE.MeshBasicMaterial({ color: 0xff2a55 })
    );
    visor.position.set(0, 3.68, 0.52);
    bodyGroup.add(head, visor);
    for (const side of [-0.42, 0.42]) {
      const ant = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.14), goldMat);
      ant.position.set(side, 4.32, -0.04);
      const tip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.12, 10),
        new THREE.MeshBasicMaterial({ color: 0xff2a55 })
      );
      tip.position.set(side, 4.66, -0.04);
      bodyGroup.add(ant, tip);
    }

    // Articulated Blocky Left & Right Cannon Arms
    const buildArm = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 1.48, 2.74, 0);
      const shoulder = new THREE.Mesh(createBrickBoxGeometry(0.84, 0.84, 0.92, 1.4), slateMat);
      shoulder.castShadow = true;
      const forearm = new THREE.Mesh(createBrickBoxGeometry(0.70, 1.04, 0.88, 1.4), crimsonMat);
      forearm.position.set(0, -0.72, 0.24);
      forearm.castShadow = true;
      const cannonBarrel = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.46, 0.88),
        whiteMat
      );
      cannonBarrel.position.set(0, -0.96, 0.66);
      const muzzleGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.32, 0.14),
        new THREE.MeshBasicMaterial({ color: side > 0 ? 0xff2a55 : 0xfacc15 })
      );
      muzzleGlow.position.set(0, -0.96, 1.12);
      pivot.add(shoulder, forearm, cannonBarrel, muzzleGlow);
      bodyGroup.add(pivot);
      return pivot;
    };
    const leftArmPivot = buildArm(-1);
    const rightArmPivot = buildArm(1);

    // Detachable Studded Gold Armor Plates (with protruding red brick stud bolts)
    const plates: BossArmorPlate[] = [];
    const makePlate = (px: number, py: number, pz: number, bw: number, bh: number, bd: number) => {
      const pGroup = new THREE.Group();
      pGroup.position.set(px, py, pz);
      const slab = new THREE.Mesh(createBrickBoxGeometry(bw, bh, bd, 1.4), goldMat);
      slab.castShadow = true;
      const bolt = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.min(bw, bh) * 0.22, Math.min(bw, bh) * 0.22, bd + 0.16, 10),
        new THREE.MeshBasicMaterial({ color: 0xff2a55 })
      );
      if (bw > bd) bolt.rotation.x = Math.PI / 2;
      else bolt.rotation.z = Math.PI / 2;
      pGroup.add(slab, bolt);
      bodyGroup.add(pGroup);
      plates.push({ mesh: pGroup, broken: false });
    };
    makePlate(0, 2.35, 1.04, 1.56, 1.24, 0.32);
    makePlate(-1.66, 2.65, 0.1, 0.34, 1.32, 1.22);
    makePlate(1.66, 2.65, 0.1, 0.34, 1.32, 1.22);
    if (cfg.armorPlates >= 4) {
      makePlate(0, 3.32, 0.72, 1.48, 0.54, 0.34);
    }
    if (cfg.armorPlates >= 5) {
      makePlate(0, 2.35, -1.04, 1.56, 1.24, 0.32);
    }

    // Attack Telegraph Meshes (world-space under levelGroup)
    const laserWarnMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.08, 22),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.65 })
    );
    laserWarnMesh.visible = false;
    this.levelGroup.add(laserWarnMesh);

    const laserBeamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.34, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0xff2a55, transparent: true, opacity: 0.92 })
    );
    laserBeamMesh.geometry.rotateX(Math.PI / 2);
    laserBeamMesh.visible = false;
    this.levelGroup.add(laserBeamMesh);

    const slamLaneMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.3, 0.06, 12.5),
      new THREE.MeshBasicMaterial({ color: 0xff2a55, transparent: true, opacity: 0.46 })
    );
    slamLaneMesh.visible = false;
    this.levelGroup.add(slamLaneMesh);

    this.levelGroup.add(root);

    // Rapier Physics Body for Boss Mech
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(cfg.x, 1.75, cfg.z)
        .setLinearDamping(5.5)
        .lockRotations()
        .setGravityScale(0)
        .setCcdEnabled(true)
    );
    const col = this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(1.75, 1.65)
        .setDensity(14.0)
        .setRestitution(0.3)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      rb
    );

    const bossEnt: BossMechEntity = {
      cfg,
      rb,
      colliderHandle: col.handle,
      mesh: root,
      bodyGroup,
      leftArmPivot,
      rightArmPivot,
      coreMesh,
      plates,
      armorPlatesLeft: cfg.armorPlates,
      maxArmorPlates: cfg.armorPlates,
      plateHp: 2,
      coreHp: cfg.coreHp,
      maxCoreHp: cfg.coreHp,
      defeated: false,
      state: 'idle',
      stateTimer: 1.4,
      attackIndex: 0,
      laserAngle: 0,
      laserSweepDir: 1,
      laserBurstCooldown: 0,
      laserWarnMesh,
      laserBeamMesh,
      slamLaneMesh,
      slamDirX: -1,
      slamDirZ: 0,
      barrelResupplyTimer: 6.5,
      lastHitTime: -10,
    };
    this.boss = bossEnt;
    this.colliderOwner.set(col.handle, { kind: 'boss', ref: bossEnt });
  }

  private getMovementInput(): { mx: number; mz: number; boost: boolean; magnetHeld: boolean; pulse: boolean } {
    let mx = 0;
    let mz = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;

    let boost = this.keys.has('Space') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    let magnetHeld =
      this.mouseLeftDown || this.keys.has('KeyJ') || this.keys.has('KeyE');
    let pulse = this.pulseQueued;
    this.pulseQueued = false;

    const pad = pollHardwareGamepad();
    if (pad) {
      if (Math.abs(pad.moveX) > 0.1) mx += pad.moveX;
      if (Math.abs(pad.moveZ) > 0.1) mz += pad.moveZ;
      if (pad.boostHeld) boost = true;
      if (pad.magnetHeld) magnetHeld = true;
      if (pad.pulsePressed) pulse = true;
      if (pad.hasAim && this.droneRb) {
        const dp = this.droneRb.translation();
        this.cursorWorld.set(dp.x + pad.aimX * 6, 1.1, dp.z + pad.aimZ * 6);
        this.mouseMoved = false;
      }
    }

    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }

    return { mx, mz, boost, magnetHeld, pulse };
  }

  private updateCursorWorld(): void {
    const halfW = this.currentLevel.arenaWidth * 0.5 + 4;
    const halfD = this.currentLevel.arenaDepth * 0.5 + 4;
    if (!this.mouseMoved) {
      if (this.droneRb) {
        const dp = this.droneRb.translation();
        const v = this.droneRb.linvel();
        const spd = Math.hypot(v.x, v.z);
        if (Number.isFinite(spd) && spd > 0.8) {
          this.lastAimDir.set(v.x / spd, v.z / spd);
        }
        if (Number.isFinite(dp.x) && Number.isFinite(dp.z)) {
          this.cursorWorld.set(
            THREE.MathUtils.clamp(dp.x + this.lastAimDir.x * 4.5, -halfW, halfW),
            1.1,
            THREE.MathUtils.clamp(dp.z + this.lastAimDir.y * 4.5, -halfD, halfD)
          );
        }
      }
      return;
    }
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    const hit = new THREE.Vector3();
    if (
      this.raycaster.ray.intersectPlane(this.aimPlane, hit) &&
      Number.isFinite(hit.x) &&
      Number.isFinite(hit.z)
    ) {
      this.cursorWorld.set(
        THREE.MathUtils.clamp(hit.x, -halfW, halfW),
        1.1,
        THREE.MathUtils.clamp(hit.z, -halfD, halfD)
      );
    }
  }

  step(rawDt: number, renderFrame = true): void {
    const dt = Number.isFinite(rawDt) ? Math.min(0.05, Math.max(0, rawDt)) : 1 / 60;
    this.simTime += dt;

    // Spin rotors, skin orbital accents, animate portal, scroll conveyors & drift blocky clouds even on title screen
    const rotorRate = this.screen === 'playing' && this.isBoosting ? 40 : 24;
    for (const r of this.droneRotors) {
      r.rotation.y += dt * rotorRate;
    }
    for (const acc of this.droneAccents) {
      const spin = Number(acc.userData.spinSpeed ?? 2.2);
      acc.rotation.z += dt * spin;
    }
    if (this.portalSpinner) {
      this.portalSpinner.rotation.y += dt * 1.4;
    }
    if (this.portalCore) {
      this.portalCore.rotation.z -= dt * 1.8;
    }
    for (const conv of this.conveyorList) {
      conv.tex.offset.y -= (conv.speed / 2.8) * dt;
    }
    for (const c of this.clouds) {
      c.angle += dt * c.speed;
      c.group.position.set(Math.cos(c.angle) * c.radius, c.y, Math.sin(c.angle) * c.radius);
      c.group.rotation.y = -c.angle + Math.PI / 2;
    }

    // Animate target loot beacons, explosive barrel warning caps & powerup orbs
    for (const l of this.lootList) {
      if (l.extracted) continue;
      if (l.beacon) {
        l.beacon.rotation.y += dt * 2.5;
        l.beacon.position.y = 1.45 + Math.sin(this.simTime * 4 + l.id) * 0.22;
      }
      if (l.outlineRing) {
        const s = 1 + Math.sin(this.simTime * 5 + l.id) * 0.08;
        l.outlineRing.scale.set(s, s, 1);
      }
      if (l.isExplosive && l.warningCap) {
        const pulse = l.fuseTimer >= 0 ? 38 : 6;
        const s = 1 + Math.sin(this.simTime * pulse + l.id) * 0.16;
        l.warningCap.scale.setScalar(s);
      }
    }

    for (const pu of this.powerupList) {
      if (pu.collected) continue;
      pu.core.rotation.y += dt * 2.4;
      pu.core.position.y = 1.15 + Math.sin(this.simTime * 3.8 + pu.id) * 0.18;
      const rs = 1 + Math.sin(this.simTime * 5 + pu.id) * 0.09;
      pu.ring.scale.set(rs, rs, 1);
    }

    if (this.screen === 'title') {
      this.updateVfx(dt);
      // Gentle showcase hover orbit on title screen
      if (this.droneRb) {
        const sp = this.currentLevel.spawn;
        this.droneVisual.position.set(sp.x, 1.9 + Math.sin(this.simTime * 2.5) * 0.18, sp.z);
        this.droneVisual.rotation.y = Math.sin(this.simTime * 0.7) * 0.5;
        this.droneShadowRing.position.set(sp.x, 0.05, sp.z);
        this.droneShieldMesh.visible = false;
        this.magnetRangeRing.visible = false;
        this.aimReticle.visible = false;
        this.targetHighlightRing.visible = false;
        this.flingGuide.visible = false;

        this.trailSpawnTimer -= dt;
        if (this.trailSpawnTimer <= 0) {
          const vis = getSkinVisualConfig(this.save.equippedSkin);
          this.trailSpawnTimer = vis.trailRate * 2.4;
          this.spawnSkinTrailParticle(
            this.droneVisual.position.x,
            this.droneVisual.position.y,
            this.droneVisual.position.z,
            0,
            0,
            false
          );
        }
      }
      const titleOffsetX = (this.camera.aspect || 1) < 0.85 ? 2.0 : 5.5;
      this.camFocus.set(
        this.currentLevel.spawn.x + titleOffsetX + Math.sin(this.simTime * 0.35) * 2.0,
        0.5,
        this.currentLevel.spawn.z - 2.0
      );
      this.updateCamera(dt);
      if (renderFrame && !this.contextLost) this.composer.render();
      return;
    }

    if (this.screen !== 'playing') {
      this.droneShieldMesh.visible = false;
      this.magnetRangeRing.visible = false;
      this.aimReticle.visible = false;
      this.targetHighlightRing.visible = false;
      this.flingGuide.visible = false;
      if (renderFrame && !this.contextLost) this.composer.render();
      return;
    }

    this.magnetRangeRing.visible = true;
    this.aimReticle.visible = true;

    // Update particles & pulse rings even during hit-stop
    this.updateVfx(dt);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      this.updateCamera(dt);
      if (renderFrame && !this.contextLost) this.composer.render();
      return;
    }

    if (dt <= 0.0001) {
      this.updateCamera(0);
      if (renderFrame && !this.contextLost) this.composer.render();
      return;
    }

    // Brief slow-mo pop during multi-smash combos
    let simDtTotal = dt;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
      simDtTotal = dt * 0.38;
    }

    const substeps = simDtTotal > 0.022 ? Math.ceil(simDtTotal / (1 / 60)) : 1;
    const subDt = simDtTotal / substeps;

    for (let sIdx = 0; sIdx < substeps; sIdx++) {
      if (this.screen !== 'playing') break;

      // Countdown timer
      this.timeRemaining -= subDt;
      if (this.timeRemaining <= 0) {
        this.timeRemaining = 0;
        this.lastFailKind = 'time';
        this.finishRun(false, t('reasonTime'));
        break;
      }

      if (this.invulnTimer > 0) this.invulnTimer -= subDt;
      if (this.pulseCooldown > 0) this.pulseCooldown -= subDt;
      if (this.comboTimer > 0) {
        this.comboTimer -= subDt;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      // Tick active powerups & laser EMP timers
      this.powerupTimers.magnet = Math.max(0, this.powerupTimers.magnet - subDt);
      this.powerupTimers.shield = Math.max(0, this.powerupTimers.shield - subDt);
      this.powerupTimers.turbo = Math.max(0, this.powerupTimers.turbo - subDt);

      for (const las of this.laserList) {
        if (!las.active) continue;
        if (las.empTimer > 0) {
          las.empTimer = Math.max(0, las.empTimer - subDt);
          las.beamGroup.visible = las.empTimer <= 0;
        } else {
          las.beamGroup.visible = true;
        }
      }

      this.updateCursorWorld();
      const input = this.getMovementInput();
      const stats = this.getEffectiveStats();
      const skinVis = getSkinVisualConfig(this.save.equippedSkin);
      const rScale = stats.latchRange / 8.5;
      this.magnetRangeRing.scale.set(rScale, rScale, 1);
      (this.magnetRangeRing.material as THREE.MeshBasicMaterial).color.setHex(
        this.powerupTimers.magnet > 0 ? 0xfacc15 : skinVis.ringColor
      );

      // Rechargeable Thruster Boost (Turbo powerup grants unlimited boost!)
      const hasTurbo = this.powerupTimers.turbo > 0;
      const wantsBoost =
        hasTurbo || (input.boost && !this.boostLockout && this.boostEnergy > 0.02);
      this.isBoosting = wantsBoost;
      if (hasTurbo) {
        this.boostEnergy = 1;
        this.boostLockout = false;
      } else if (wantsBoost) {
        this.boostEnergy = Math.max(0, this.boostEnergy - subDt * 0.55 * stats.boostDrainMult);
        if (this.boostEnergy <= 0.01) {
          this.boostLockout = true;
          this.isBoosting = false;
        }
      } else {
        this.boostEnergy = Math.min(1, this.boostEnergy + subDt * 0.36 * stats.boostRegenMult);
        if (this.boostEnergy >= 0.28) {
          this.boostLockout = false;
        }
      }

      // Move drone (+ magnetic conveyor belt push/pull)
      if (this.droneRb) {
        const dp = this.droneRb.translation();
        const curVel = this.droneRb.linvel();
        if (
          !Number.isFinite(dp.x) ||
          !Number.isFinite(dp.y) ||
          !Number.isFinite(dp.z) ||
          !Number.isFinite(curVel.x) ||
          !Number.isFinite(curVel.y) ||
          !Number.isFinite(curVel.z)
        ) {
          const sp = this.currentLevel.spawn;
          this.droneRb.setTranslation({ x: sp.x, y: 1.85, z: sp.z }, true);
          this.droneRb.setLinvel({ x: 0, y: 0, z: 0 }, true);
        } else {
          const targetY = this.isBoosting ? 2.15 : 1.85;
          const vy = THREE.MathUtils.clamp((targetY - dp.y) * 9.0, -18, 18);
          const speedMult = this.isBoosting ? stats.boostSpeedMult : 1.0;
          const conv = this.getConveyorForceAt(dp.x, dp.z);
          const desiredVx = input.mx * stats.moveSpeed * speedMult + conv.fx * 0.92;
          const desiredVz = input.mz * stats.moveSpeed * speedMult + conv.fz * 0.92;
          const blend = 1 - Math.exp(-(this.isBoosting ? 14 : 11) * subDt);
          const nvx = THREE.MathUtils.clamp(curVel.x + (desiredVx - curVel.x) * blend, -36, 36);
          const nvz = THREE.MathUtils.clamp(curVel.z + (desiredVz - curVel.z) * blend, -36, 36);
          this.droneRb.setLinvel({ x: nvx, y: vy, z: nvz }, true);

          const spd = Math.hypot(nvx, nvz);
          if (spd > 1.4 || this.isBoosting) {
            this.trailSpawnTimer -= subDt;
            if (this.trailSpawnTimer <= 0) {
              this.trailSpawnTimer = this.isBoosting ? skinVis.trailRate * 0.55 : skinVis.trailRate;
              this.spawnSkinTrailParticle(dp.x, dp.y, dp.z, nvx, nvz, this.isBoosting);
            }
          }
        }

        // Tether latch / release / swing physics
        this.handleTether(input.magnetHeld, stats, subDt);

        // Magnetic Pulse
        if (input.pulse && this.pulseCooldown <= 0) {
          this.triggerMagneticPulse(stats);
        }
      }

      // Check powerup collection & periodic spawns in Endless / Fight Arena
      this.updatePowerups(subDt);

      // Update Fight Arena waves & weapon/barrel resupply
      if (this.currentLevel.isArena) {
        this.updateFightArena(subDt);
      }

      // Apply magnetic conveyor push to metal loot objects
      this.applyConveyorsToLoot(subDt);

      // Update primed explosive barrel fuses
      this.updateExplosiveBarrels(subDt);
      if (this.screen !== 'playing') break;

      // Update Boss Mech AI & telegraphed attacks
      if (this.boss && !this.boss.defeated) {
        this.updateBossMech(subDt);
        if (this.screen !== 'playing') break;
      }

      // Update enemies & projectiles
      this.updateEnemiesAndProjectiles(subDt);
      if (this.screen !== 'playing') break;

      // Step Rapier physics
      if (this.world && this.eventQueue) {
        this.world.timestep = subDt;
        this.world.step(this.eventQueue);
        this.processCollisions();
      }

      // Sync visuals & check proximity impacts + extraction + laser beams
      this.syncWorldAfterStep(subDt);

      // Update Level 1 onboarding & contextual mechanic callouts
      this.updateGuides(subDt);
    }

    this.updateCamera(dt);

    if (renderFrame && !this.contextLost) {
      this.composer.render();
    }
  }

  private getEffectiveStats(): ReturnType<typeof getPlayerStats> {
    const base = getPlayerStats(this.save);
    if (this.powerupTimers.magnet > 0) {
      base.magnetPower *= 1.5;
      base.flingMultiplier *= 1.32;
      base.tetherLength *= 1.35;
      base.latchRange *= 1.4;
      base.impactDamageMult *= 1.35;
    }
    if (this.powerupTimers.turbo > 0) {
      base.moveSpeed *= 1.38;
    }
    return base;
  }

  private updatePowerups(dt: number): void {
    if (this.droneRb) {
      const dp = this.droneRb.translation();
      for (const pu of this.powerupList) {
        if (pu.collected) continue;
        if (Math.hypot(dp.x - pu.x, dp.z - pu.z) < 1.85) {
          this.collectPowerup(pu);
        }
      }
    }

    // Periodic powerup drops in Fight Arena & Endless mode
    if (this.currentLevel.isArena || this.currentLevel.endless) {
      const activeOnField = this.powerupList.filter((p) => !p.collected).length;
      if (activeOnField < 2) {
        this.dynamicPowerupTimer -= dt;
        if (this.dynamicPowerupTimer <= 0) {
          this.dynamicPowerupTimer = this.currentLevel.isArena ? 9.5 : 13.0;
          const types: PowerupType[] = ['magnet', 'shield', 'turbo', 'emp', 'repair'];
          const pick = types[Math.floor(Math.random() * types.length)];
          const spots = this.currentLevel.isArena
            ? [
                { x: -12.0, z: -10.5 },
                { x: -12.0, z: 10.5 },
                { x: 0.0, z: -9.5 },
                { x: 0.0, z: 9.5 },
                { x: 12.0, z: 0.0 },
              ]
            : [
                { x: -9.5, z: 0.0 },
                { x: 2.0, z: -9.5 },
                { x: 2.0, z: 9.5 },
              ];
          const spot = spots[Math.floor(Math.random() * spots.length)];
          const occupied = this.powerupList.some(
            (p) => !p.collected && Math.hypot(p.x - spot.x, p.z - spot.z) < 2.0
          );
          if (!occupied) {
            this.spawnPowerup({ type: pick, x: spot.x, z: spot.z });
            this.spawnPulseRing(spot.x, 0.25, spot.z, 0x38bdf8, 0.4);
          }
        }
      }
    }
  }

  private collectPowerup(pu: PowerupEntity): void {
    if (pu.collected) return;
    pu.collected = true;
    this.levelGroup.remove(pu.group);
    audio.playPowerup(pu.type);

    const info = tPowerup(pu.type);
    const colorMap: Record<PowerupType, string> = {
      magnet: '#38bdf8',
      shield: '#22d3ee',
      turbo: '#facc15',
      emp: '#c084fc',
      repair: '#4ade80',
    };
    const hexMap: Record<PowerupType, number> = {
      magnet: 0x38bdf8,
      shield: 0x22d3ee,
      turbo: 0xfacc15,
      emp: 0xc084fc,
      repair: 0x4ade80,
    };

    this.spawnPulseRing(pu.x, 0.35, pu.z, hexMap[pu.type], 0.45);
    this.spawnPopup(pu.x, 2.0, pu.z, info.pickup, colorMap[pu.type], 1.3);
    this.showBanner(info.pickup);

    if (pu.type === 'magnet') {
      this.powerupTimers.magnet = POWERUP_DURATIONS.magnet;
    } else if (pu.type === 'shield') {
      this.powerupTimers.shield = POWERUP_DURATIONS.shield;
    } else if (pu.type === 'turbo') {
      this.powerupTimers.turbo = POWERUP_DURATIONS.turbo;
      this.boostEnergy = 1;
      this.boostLockout = false;
    } else if (pu.type === 'repair') {
      this.armor = Math.min(this.maxArmor, this.armor + 40);
      this.timeRemaining += 6;
    } else if (pu.type === 'emp') {
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.55);
      this.spawnPulseRing(pu.x, 0.4, pu.z, 0xc084fc, 0.65);
      // Clear enemy projectiles
      for (const p of this.projectiles) {
        this.scene.remove(p.mesh);
      }
      this.projectiles = [];
      // Stagger all alive enemies
      for (const en of this.enemyList) {
        if (!en.alive) continue;
        en.staggerTimer = Math.max(en.staggerTimer, 5.0);
        const ep = en.rb.translation();
        this.spawnDebrisBurst(ep.x, 1.4, ep.z, 0xc084fc, 6);
      }
      // Temporarily shut down active lasers for 5.5s
      for (const las of this.laserList) {
        if (!las.active) continue;
        las.empTimer = Math.max(las.empTimer, 5.5);
        las.beamGroup.visible = false;
      }
      // Damage Boss Mech if active
      if (this.boss && !this.boss.defeated) {
        const bp = this.boss.rb.translation();
        this.damageBoss(1, bp.x, bp.z, true);
      }
      this.awardSmash(350, info.pickup, pu.x, 1.8, pu.z);
    }
  }

  private updateFightArena(dt: number): void {
    // Keep explosive barrels stocked in Fight Arena
    const barrelsAlive = this.lootList.filter((l) => l.isExplosive && !l.exploded && !l.extracted).length;
    if (barrelsAlive < 2) {
      this.arenaBarrelTimer -= dt;
      if (this.arenaBarrelTimer <= 0) {
        this.arenaBarrelTimer = 7.5;
        const spots = [
          { x: -3.5, z: 0.0 },
          { x: 3.5, z: 0.0 },
          { x: 11.5, z: -6.5 },
          { x: 11.5, z: 6.5 },
        ];
        const spot = spots[Math.floor(Math.random() * spots.length)];
        this.spawnLoot({
          type: 'explosive_barrel',
          x: spot.x,
          z: spot.z,
          isTarget: false,
          value: 300,
          weight: 2.8,
          weightClass: 'light',
          label: 'Boom Barrel',
        });
        this.spawnPulseRing(spot.x, 0.25, spot.z, 0xf97316, 0.4);
      }
    }

    const enemiesAlive = this.enemyList.filter((e) => e.alive).length;
    const bossAlive = Boolean(this.boss && !this.boss.defeated);
    if (enemiesAlive === 0 && !bossAlive) {
      if (this.arenaWaveCooldown <= 0) {
        this.arenaWaveCooldown = 1.45;
        const timeGain = this.wave % 3 === 0 ? 24 : 18;
        const clearCash = arenaWaveClearCash(this.wave);
        this.timeRemaining = Math.min(95, this.timeRemaining + timeGain);
        this.armor = Math.min(this.maxArmor, this.armor + 20);
        this.lootCashEarned += clearCash;
        this.runCash += clearCash;
        audio.play('extract');
        this.showBanner(t('waveClearedBanner', { t: timeGain, c: clearCash.toLocaleString() }));
      } else {
        this.arenaWaveCooldown -= dt;
        if (this.arenaWaveCooldown <= 0) {
          this.wave++;
          this.spawnArenaWave();
        }
      }
    }
  }

  private spawnArenaWave(): void {
    const w = this.wave;
    const droneCount = Math.min(6, 2 + Math.floor((w + 1) / 2));
    const turretCount = Math.min(4, 1 + Math.floor(w / 2));

    const droneSpawns = [
      { x: 12.0, z: -10.0, px: 12.0, pz: 10.0 },
      { x: 16.5, z: 0.0, px: 4.0, pz: 0.0 },
      { x: 14.0, z: 10.0, px: -2.0, pz: 10.0 },
      { x: 4.0, z: -11.0, px: 16.0, pz: -11.0 },
      { x: -10.0, z: -11.5, px: 2.0, pz: -11.5 },
      { x: -10.0, z: 11.5, px: 2.0, pz: 11.5 },
    ];
    for (let i = 0; i < droneCount; i++) {
      const s = droneSpawns[i % droneSpawns.length];
      this.spawnEnemy({ kind: 'drone', x: s.x, z: s.z, patrolX: s.px, patrolZ: s.pz });
      this.spawnPulseRing(s.x, 0.3, s.z, 0xfb7185, 0.35);
    }

    const turretSpawns = [
      { x: 15.0, z: -10.5 },
      { x: 15.0, z: 10.5 },
      { x: 10.5, z: 0.0 },
      { x: 0.0, z: -10.5 },
    ];
    for (let i = 0; i < turretCount; i++) {
      const s = turretSpawns[i % turretSpawns.length];
      this.spawnEnemy({ kind: 'turret', x: s.x, z: s.z });
      this.spawnPulseRing(s.x, 0.3, s.z, 0xf97316, 0.35);
    }

    // Mini-Boss Mech every 3rd wave!
    if (w % 3 === 0) {
      const plates = Math.min(4, 2 + Math.floor(w / 6));
      const coreHp = Math.min(4, 2 + Math.floor(w / 6));
      this.spawnBossMech({
        x: 9.5,
        z: 0.0,
        name: `ARENA TITAN MK-${Math.floor(w / 3)}`,
        armorPlates: plates,
        coreHp,
        lootValue: arenaTitanCash(w),
        lootLabel: 'Titan Trophy',
      });
      audio.play('boss_warn');
      this.showBanner(t('bossWaveBanner', { w }));
    } else {
      this.showBanner(t('waveBanner', { w }));
    }

    // Ensure at least 3 heavy/medium wrecking objects remain in arena
    const solidWeapons = this.lootList.filter((l) => !l.extracted && !l.isExplosive).length;
    if (solidWeapons < 3) {
      this.spawnLoot({
        type: w % 2 === 0 ? 'safe' : 'armored_vehicle',
        x: -10.5,
        z: w % 2 === 0 ? -4.5 : 4.5,
        isTarget: false,
        value: 800,
        weight: 16,
        weightClass: 'heavy',
        label: 'Arena Wrecker',
      });
    }
  }

  private isLaserBlockingTether(x1: number, z1: number, x2: number, z2: number): boolean {
    for (const las of this.laserList) {
      if (!las.active || las.empTimer > 0) continue;
      if (this.segmentsIntersect(x1, z1, x2, z2, las.x1, las.z1, las.x2, las.z2)) {
        return true;
      }
    }
    return false;
  }

  private findBestLootCandidate(maxRange: number): LootEntity | null {
    if (!this.droneRb) return null;
    const dp = this.droneRb.translation();
    let best: LootEntity | null = null;
    let bestScore = Infinity;

    for (const l of this.lootList) {
      if (l.extracted) continue;
      const lp = l.rb.translation();
      const dDrone = Math.hypot(lp.x - dp.x, lp.z - dp.z);
      if (!Number.isFinite(dDrone) || dDrone > maxRange + l.radius) continue;
      if (this.isLaserBlockingTether(dp.x, dp.z, lp.x, lp.z)) continue;
      const dCursor = Math.hypot(lp.x - this.cursorWorld.x, lp.z - this.cursorWorld.z);
      const score = dCursor * 0.75 + dDrone * 0.45 - (l.isTarget ? 1.2 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = l;
      }
    }
    return best;
  }

  private computeFlingParams(
    loot: LootEntity,
    dp: { x: number; y: number; z: number },
    lp: { x: number; y: number; z: number },
    lv: { x: number; y: number; z: number },
    stats: ReturnType<typeof getPlayerStats>
  ): { fx: number; fz: number; speed: number } {
    const vx = Number.isFinite(lv.x) ? lv.x : 0;
    const vz = Number.isFinite(lv.z) ? lv.z : 0;
    const spd = Math.hypot(vx, vz);

    // Aim from the tethered object toward cursor when cursor is far enough from object, otherwise from drone
    const fromLootX = this.cursorWorld.x - lp.x;
    const fromLootZ = this.cursorWorld.z - lp.z;
    const fromLootLen = Math.hypot(fromLootX, fromLootZ);
    const fromDroneX = this.cursorWorld.x - dp.x;
    const fromDroneZ = this.cursorWorld.z - dp.z;
    const fromDroneLen = Math.hypot(fromDroneX, fromDroneZ);

    let nAimX = this.lastAimDir.x;
    let nAimZ = this.lastAimDir.y;
    if (this.mouseMoved && fromLootLen > 1.2) {
      nAimX = fromLootX / fromLootLen;
      nAimZ = fromLootZ / fromLootLen;
    } else if (fromDroneLen > 0.2) {
      nAimX = fromDroneX / fromDroneLen;
      nAimZ = fromDroneZ / fromDroneLen;
    }

    let fx: number;
    let fz: number;
    if (spd > 4.0) {
      const tx = vx / spd;
      const tz = vz / spd;
      const aimWeight = this.mouseMoved ? 0.56 : 0.35;
      fx = tx * (1 - aimWeight) + nAimX * aimWeight;
      fz = tz * (1 - aimWeight) + nAimZ * aimWeight;
    } else {
      const outX = lp.x - dp.x;
      const outZ = lp.z - dp.z;
      const outLen = Math.hypot(outX, outZ);
      const nOutX = outLen > 0.001 ? outX / outLen : nAimX;
      const nOutZ = outLen > 0.001 ? outZ / outLen : nAimZ;
      const aimWeight = this.mouseMoved ? 0.80 : 0.55;
      fx = nOutX * (1 - aimWeight) + nAimX * aimWeight;
      fz = nOutZ * (1 - aimWeight) + nAimZ * aimWeight;
    }

    const fLen = Math.hypot(fx, fz);
    if (fLen > 0.001) {
      fx /= fLen;
      fz /= fLen;
    } else {
      fx = nAimX;
      fz = nAimZ;
    }

    const swingFactor = Math.min(1, spd / 16);
    const speed =
      (19.0 * stats.flingMultiplier * (0.84 + 0.36 * swingFactor)) /
      Math.pow(Math.max(1, loot.weight / 5), 0.28);
    return { fx, fz, speed };
  }

  private handleTether(magnetHeld: boolean, stats: ReturnType<typeof getPlayerStats>, dt: number): void {
    if (!this.droneRb) return;
    const dp = this.droneRb.translation();

    if (this.tetheredLoot?.extracted) {
      this.tetheredLoot = null;
      this.tetherBeam.visible = false;
      this.flingGuide.visible = false;
      audio.setMagneticHum(false);
    }

    if (magnetHeld) {
      if (!this.tetheredLoot) {
        const cand = this.findBestLootCandidate(stats.latchRange);
        if (cand) {
          this.tetheredLoot = cand;
          this.hasTetheredOnce = true;
          cand.rb.wakeUp();
          audio.play('latch');
          audio.setMagneticHum(true, cand.weight / 18);
          const cp = cand.rb.translation();
          this.spawnPulseRing(cp.x, 0.4, cp.z, 0x38bdf8, 0.28);
        }
      }

      if (this.tetheredLoot && !this.tetheredLoot.extracted) {
        const loot = this.tetheredLoot;
        loot.lastHeldByPlayerTime = this.simTime;
        const lp = loot.rb.translation();
        const lv = loot.rb.linvel();
        const dv = this.droneRb.linvel();

        if (
          !Number.isFinite(lp.x) ||
          !Number.isFinite(lp.y) ||
          !Number.isFinite(lp.z) ||
          !Number.isFinite(lv.x) ||
          !Number.isFinite(lv.y) ||
          !Number.isFinite(lv.z)
        ) {
          this.tetheredLoot = null;
          this.tetherBeam.visible = false;
          this.flingGuide.visible = false;
          audio.setMagneticHum(false);
          return;
        }

        const dx = lp.x - dp.x;
        const dz = lp.z - dp.z;
        const rawDist = Math.hypot(dx, dz);
        const dist = Number.isFinite(rawDist) && rawDist > 0.001 ? rawDist : 0.001;
        const nx = dx / dist;
        const nz = dz / dist;

        const maxLen = stats.tetherLength;

        // Gently lift tethered object off the floor so it swings freely without snagging
        const hoverLift = (1.28 - lp.y) * 14.0;
        let vx = lv.x;
        let vz = lv.z;
        const yDamp = Math.exp(-11.9 * dt);
        const vy = THREE.MathUtils.clamp(lv.y * yDamp + hoverLift * dt * 14, -6, 8);

        // Maintain tether radius constraint + subtle pull-in toward drone
        const weightFactor = Math.max(0.32, Math.min(1.35, (stats.magnetPower * 8.5) / loot.weight));
        if (dist > maxLen * 0.72) {
          const stretch = dist - maxLen * 0.72;
          const pullSpeed = Math.min(26, stretch * 9.5 * weightFactor);
          vx -= nx * pullSpeed * dt * 12;
          vz -= nz * pullSpeed * dt * 12;
          // Dampen outward radial velocity so it orbits cleanly like a wrecking ball
          const radialVel = vx * nx + vz * nz;
          if (radialVel > 0) {
            vx -= nx * radialVel * Math.min(1, dt * 16);
            vz -= nz * radialVel * Math.min(1, dt * 16);
          }
        }

        // Cursor-guided swing boost so players can whip objects around cleanly
        const toCurX = this.cursorWorld.x - lp.x;
        const toCurZ = this.cursorWorld.z - lp.z;
        const toCurLen = Math.hypot(toCurX, toCurZ);
        if (Number.isFinite(toCurLen) && toCurLen > 0.6 && dist > 1.2) {
          // Project cursor direction onto tangent perpendicular to tether
          const tx = -nz;
          const tz = nx;
          const tangSign = (toCurX * tx + toCurZ * tz) / toCurLen;
          const tangAccel = 22 * weightFactor * tangSign;
          vx += tx * tangAccel * dt;
          vz += tz * tangAccel * dt;
        }

        // Clamp max swing speed cleanly
        const maxSwing = 26 / Math.pow(Math.max(1, loot.weight / 6), 0.25);
        const curSpd = Math.hypot(vx, vz);
        if (Number.isFinite(curSpd) && curSpd > maxSwing) {
          vx = (vx / curSpd) * maxSwing;
          vz = (vz / curSpd) * maxSwing;
        }
        if (Number.isFinite(vx) && Number.isFinite(vy) && Number.isFinite(vz)) {
          loot.rb.setLinvel({ x: vx, y: vy, z: vz }, true);
        }

        // Heavy safes pull back on the drone noticeably!
        if (loot.weight >= 12 && dist > maxLen * 0.55) {
          const dragBack = Math.min(11.5, (loot.weight * 0.42) / stats.magnetPower);
          const nextDvx = THREE.MathUtils.clamp(dv.x + nx * dragBack * dt * 9, -36, 36);
          const nextDvz = THREE.MathUtils.clamp(dv.z + nz * dragBack * dt * 9, -36, 36);
          if (Number.isFinite(nextDvx) && Number.isFinite(nextDvz) && Number.isFinite(dv.y)) {
            this.droneRb.setLinvel({ x: nextDvx, y: dv.y, z: nextDvz }, true);
          }
        }

        // Update magnetic beam mesh
        const start = new THREE.Vector3(dp.x, dp.y - 0.3, dp.z);
        const end = new THREE.Vector3(lp.x, lp.y, lp.z);
        const beamLen = start.distanceTo(end);
        if (Number.isFinite(beamLen) && beamLen > 0.001) {
          this.tetherBeam.visible = true;
          const mid = start.clone().lerp(end, 0.5);
          this.tetherBeam.position.copy(mid);
          this.tetherBeam.scale.set(1 + Math.sin(this.simTime * 35) * 0.2, 1, beamLen);
          this.tetherBeam.lookAt(end);
        } else {
          this.tetherBeam.visible = false;
        }

        // Show fling trajectory preview arrow from tethered object
        const fling = this.computeFlingParams(loot, dp, lp, { x: vx, y: vy, z: vz }, stats);
        this.flingGuide.visible = true;
        this.flingGuide.position.set(lp.x, 0.35, lp.z);
        this.flingGuide.rotation.y = Math.atan2(fling.fx, fling.fz);
      }
    } else {
      // Released -> Fling!
      if (this.tetheredLoot && !this.tetheredLoot.extracted) {
        const loot = this.tetheredLoot;
        this.hasFlungOnce = true;
        loot.lastHeldByPlayerTime = this.simTime;
        const lv = loot.rb.linvel();
        const lp = loot.rb.translation();
        const fling = this.computeFlingParams(loot, dp, lp, lv, stats);
        loot.rb.setLinvel({ x: fling.fx * fling.speed, y: 2.2, z: fling.fz * fling.speed }, true);
        audio.play('fling');
      }
      this.tetheredLoot = null;
      this.tetherBeam.visible = false;
      this.flingGuide.visible = false;
      audio.setMagneticHum(false);
    }
  }

  private triggerMagneticPulse(stats: ReturnType<typeof getPlayerStats>): void {
    if (!this.droneRb) return;
    this.hasPulsedOnce = true;
    this.pulseCooldown = stats.pulseCooldownSec;
    audio.play('pulse');
    const dp = this.droneRb.translation();
    this.spawnPulseRing(dp.x, dp.y - 0.3, dp.z, 0x22d3ee, 0.45);
    this.spawnPulseRing(dp.x, dp.y - 0.2, dp.z, 0xfacc15, 0.30);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.26);

    const aimX = this.cursorWorld.x - dp.x;
    const aimZ = this.cursorWorld.z - dp.z;
    const aimLen = Math.hypot(aimX, aimZ);
    const nAimX = aimLen > 0.001 ? aimX / aimLen : this.lastAimDir.x;
    const nAimZ = aimLen > 0.001 ? aimZ / aimLen : this.lastAimDir.y;

    // Blast tethered loot outward if holding one
    if (this.tetheredLoot && !this.tetheredLoot.extracted) {
      this.tetheredLoot.lastHeldByPlayerTime = this.simTime;
      const lp = this.tetheredLoot.rb.translation();
      const dx = lp.x - dp.x;
      const dz = lp.z - dp.z;
      const rawLen = Math.hypot(dx, dz);
      const nx = rawLen > 0.001 ? dx / rawLen : nAimX;
      const nz = rawLen > 0.001 ? dz / rawLen : nAimZ;
      const speed = (24 * stats.flingMultiplier * stats.pulseForceMult) / Math.pow(Math.max(1, this.tetheredLoot.weight / 5), 0.28);
      this.tetheredLoot.rb.setLinvel({ x: nx * speed, y: 2.5, z: nz * speed }, true);
      this.tetheredLoot = null;
      this.tetherBeam.visible = false;
      this.flingGuide.visible = false;
      audio.setMagneticHum(false);
    }

    // Repel stun projectiles & gently steer toward nearest enemy or boss in cone
    const projRadius = 8.0 + stats.pulseRadiusBonus;
    for (const p of this.projectiles) {
      const dx = p.pos.x - dp.x;
      const dz = p.pos.z - dp.z;
      const d = Math.hypot(dx, dz);
      if (d < projRadius) {
        let nx = d > 0.01 ? dx / d : nAimX;
        let nz = d > 0.01 ? dz / d : nAimZ;
        // Aim assist toward nearest enemy within a 35-degree cone of deflection
        let bestDot = 0.82;
        for (const en of this.enemyList) {
          if (!en.alive) continue;
          const ep = en.rb.translation();
          const ex = ep.x - p.pos.x;
          const ez = ep.z - p.pos.z;
          const ed = Math.hypot(ex, ez);
          if (ed > 0.2 && ed < 22) {
            const dot = (ex / ed) * nx + (ez / ed) * nz;
            if (dot > bestDot) {
              bestDot = dot;
              nx = ex / ed;
              nz = ez / ed;
            }
          }
        }
        if (this.boss && !this.boss.defeated) {
          const bp = this.boss.rb.translation();
          const bx = bp.x - p.pos.x;
          const bz = bp.z - p.pos.z;
          const bd = Math.hypot(bx, bz);
          if (bd > 0.2 && bd < 26) {
            const dot = (bx / bd) * nx + (bz / bd) * nz;
            if (dot > bestDot) {
              nx = bx / bd;
              nz = bz / bd;
            }
          }
        }
        const spd = Math.min(34, Math.max(18, p.vel.length() * 1.55) * stats.pulseForceMult);
        p.vel.set(nx * spd, 0, nz * spd);
        p.reflected = true;
        p.life = Math.max(p.life, 2.5);
        (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(0x22d3ee);
      }
    }

    // Knock back & stagger security drones
    const droneKnockRadius = 7.8 + stats.pulseRadiusBonus;
    const droneKnockSpeed = 19 * stats.pulseForceMult;
    for (const en of this.enemyList) {
      if (!en.alive || en.kind !== 'drone') continue;
      const ep = en.rb.translation();
      const dx = ep.x - dp.x;
      const dz = ep.z - dp.z;
      const d = Math.hypot(dx, dz);
      if (d < droneKnockRadius && d > 0.01) {
        en.rb.setLinvel({ x: (dx / d) * droneKnockSpeed, y: 0, z: (dz / d) * droneKnockSpeed }, true);
        en.staggerTimer = 1.25;
      }
    }

    // Shatter fragile glass walls right next to pulse blast
    const glassRadius = 3.6 + stats.pulseRadiusBonus * 0.6;
    for (const w of this.wallList) {
      if (w.broken || w.kind !== 'glass') continue;
      const cx = THREE.MathUtils.clamp(dp.x, w.x - w.w / 2, w.x + w.w / 2);
      const cz = THREE.MathUtils.clamp(dp.z, w.z - w.d / 2, w.z + w.d / 2);
      if (Math.hypot(dp.x - cx, dp.z - cz) < glassRadius) {
        this.breakWall(w);
      }
    }

    // Blast light metal objects & explosive barrels
    const lootPulseRadius = 7.5 + stats.pulseRadiusBonus;
    for (const l of this.lootList) {
      if (l.extracted || l.weight > 9) continue;
      const lp = l.rb.translation();
      const dx = lp.x - dp.x;
      const dz = lp.z - dp.z;
      const d = Math.hypot(dx, dz);
      if (d < lootPulseRadius && d > 0.01) {
        if (l.isExplosive) {
          l.lastHeldByPlayerTime = this.simTime;
        }
        const pushSpd = (l.isExplosive ? 21 : 17) * stats.pulseForceMult;
        l.rb.setLinvel({ x: (dx / d) * pushSpd, y: 2.2, z: (dz / d) * pushSpd }, true);
      }
    }
  }

  private getConveyorForceAt(x: number, z: number): { fx: number; fz: number } {
    let fx = 0;
    let fz = 0;
    for (const conv of this.conveyorList) {
      const rx = x - conv.x;
      const rz = z - conv.z;
      const along = rx * conv.dirX + rz * conv.dirZ;
      const across = rx * -conv.dirZ + rz * conv.dirX;
      if (Math.abs(across) <= conv.w * 0.5 + 0.25 && Math.abs(along) <= conv.d * 0.5 + 0.25) {
        fx += conv.dirX * conv.speed;
        fz += conv.dirZ * conv.speed;
      }
    }
    return { fx, fz };
  }

  private applyConveyorsToLoot(dt: number): void {
    if (this.conveyorList.length === 0) return;
    for (const l of this.lootList) {
      if (l.extracted || l === this.tetheredLoot) continue;
      const lp = l.rb.translation();
      if (lp.y > 2.4) continue;
      const conv = this.getConveyorForceAt(lp.x, lp.z);
      if (conv.fx === 0 && conv.fz === 0) continue;
      const lv = l.rb.linvel();
      const pullScale = Math.max(0.45, Math.min(1.15, 7.5 / l.weight));
      const nvx = THREE.MathUtils.clamp(lv.x + conv.fx * pullScale * 4.4 * dt, -28, 28);
      const nvz = THREE.MathUtils.clamp(lv.z + conv.fz * pullScale * 4.4 * dt, -28, 28);
      l.rb.setLinvel({ x: nvx, y: lv.y, z: nvz }, true);
    }
  }

  private updateExplosiveBarrels(dt: number): void {
    for (const l of [...this.lootList]) {
      if (!l.isExplosive || l.exploded || l.extracted || l.fuseTimer < 0) continue;
      l.fuseTimer -= dt;
      if (l.bodyMesh) {
        const mat = l.bodyMesh.material as THREE.MeshStandardMaterial;
        const flash = Math.sin(this.simTime * 55) > 0;
        mat.emissive.setHex(flash ? 0xfacc15 : 0xff2a55);
        mat.emissiveIntensity = flash ? 0.95 : 0.45;
      }
      const pulseScale = 1 + 0.16 * Math.abs(Math.sin(this.simTime * 36));
      l.mesh.scale.setScalar(pulseScale);
      if (l.fuseTimer <= 0) {
        this.detonateBarrel(l);
      }
    }
  }

  private primeBarrel(l: LootEntity, delaySec: number): void {
    if (!l.isExplosive || l.exploded || l.extracted) return;
    const firstPrime = l.fuseTimer < 0;
    if (firstPrime || delaySec < l.fuseTimer) {
      l.fuseTimer = delaySec;
    }
    if (firstPrime) {
      const lp = l.rb.translation();
      audio.play('clang', 0.15);
      this.spawnPopup(lp.x, lp.y + 1.5, lp.z, t('popupBoom'), '#fb7185', 1.0);
    }
  }

  private detonateBarrel(l: LootEntity): void {
    if (!l.isExplosive || l.exploded || l.extracted || !this.world) return;
    l.exploded = true;
    l.extracted = true;

    const lp = l.rb.translation();
    const bx = Number.isFinite(lp.x) ? lp.x : l.spawnX;
    const by = Number.isFinite(lp.y) ? lp.y : 0.8;
    const bz = Number.isFinite(lp.z) ? lp.z : l.spawnZ;

    if (this.tetheredLoot === l) {
      this.tetheredLoot = null;
      this.tetherBeam.visible = false;
      this.flingGuide.visible = false;
      audio.setMagneticHum(false);
    }

    this.levelGroup.remove(l.mesh);
    this.colliderOwner.delete(l.colliderHandle);
    this.world.removeRigidBody(l.rb);

    audio.play('explode');
    this.spawnBrickShatter(bx, by + 0.3, bz, [0xff2a55, 0xf97316, 0xfacc15, 0xffffff, 0x1e293b], 26);
    this.spawnPulseRing(bx, 0.25, bz, 0xf97316, 0.52);
    this.spawnPulseRing(bx, 0.35, bz, 0xfacc15, 0.36);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.06);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.65);

    const bonus = this.awardSmash(280, t('smashBarrel'), bx, by + 1.1, bz);
    this.spawnPopup(bx, by + 1.4, bz, t('popupKaboom', { c: bonus.toLocaleString() }), '#f97316', 1.35);

    const blastR = 5.8;

    // Damage breakable walls in blast radius
    for (const w of [...this.wallList]) {
      if (w.broken || w.kind === 'solid') continue;
      const cx = THREE.MathUtils.clamp(bx, w.x - w.w / 2, w.x + w.w / 2);
      const cz = THREE.MathUtils.clamp(bz, w.z - w.d / 2, w.z + w.d / 2);
      if (Math.hypot(bx - cx, bz - cz) < blastR) {
        this.breakWall(w);
      }
    }

    // Disable laser generators in blast radius
    for (const las of [...this.laserList]) {
      if (!las.active) continue;
      if (Math.hypot(las.genX - bx, las.genZ - bz) < blastR) {
        this.disableLaserGenerator(las);
      }
    }

    // Destroy enemies in blast radius
    for (const en of [...this.enemyList]) {
      if (!en.alive) continue;
      const ep = en.rb.translation();
      if (Math.hypot(ep.x - bx, ep.z - bz) < blastR) {
        this.destroyEnemy(en);
      }
    }

    // Damage Boss Mech if within blast radius
    if (this.boss && !this.boss.defeated) {
      const bp = this.boss.rb.translation();
      if (Math.hypot(bp.x - bx, bp.z - bz) < blastR + 1.7) {
        this.damageBoss(2, bx, bz, true);
      }
    }

    // Chain-trigger other explosive barrels (brief warning flash) & push nearby loot
    for (const other of this.lootList) {
      if (other === l || other.extracted) continue;
      const op = other.rb.translation();
      const dx = op.x - bx;
      const dz = op.z - bz;
      const d = Math.hypot(dx, dz);
      if (d < blastR) {
        if (other.isExplosive && !other.exploded) {
          this.primeBarrel(other, 0.24);
        }
        if (d > 0.05) {
          const ov = other.rb.linvel();
          const push = (1 - d / blastR) * 14;
          other.rb.setLinvel({ x: ov.x + (dx / d) * push, y: Math.max(ov.y, 3.0), z: ov.z + (dz / d) * push }, true);
        }
      }
    }

    // Mild knockback + damage to player drone only if very close, not freshly flung, and blastGuard inactive
    if (this.droneRb && !this.hasPerk('blastGuard') && this.simTime - l.lastHeldByPlayerTime > 0.65) {
      const dp = this.droneRb.translation();
      const dx = dp.x - bx;
      const dz = dp.z - bz;
      const d = Math.hypot(dx, dz);
      if (d < 2.6 && d > 0.01) {
        this.droneRb.setLinvel({ x: (dx / d) * 15, y: 0, z: (dz / d) * 15 }, true);
        this.damageDrone(12, t('dmgBarrel'));
      }
    }
  }

  private updateBossMech(dt: number): void {
    const boss = this.boss;
    if (!boss || boss.defeated || !this.droneRb) return;

    const dp = this.droneRb.translation();
    const bp = boss.rb.translation();

    // Resupply explosive barrels on side pads if player uses them up during boss fight
    const barrelsAlive = this.lootList.filter((l) => l.isExplosive && !l.exploded && !l.extracted).length;
    if (barrelsAlive < 2) {
      boss.barrelResupplyTimer -= dt;
      if (boss.barrelResupplyTimer <= 0) {
        boss.barrelResupplyTimer = 9.0;
        const padZ = Math.random() < 0.5 ? -10.5 : 10.5;
        const padX = -7.5;
        this.spawnLoot({
          type: 'explosive_barrel',
          x: padX,
          z: padZ,
          value: 300,
          weight: 2.8,
          weightClass: 'light',
          label: 'Boom Barrel',
        });
        this.spawnPulseRing(padX, 0.3, padZ, 0xf97316, 0.45);
        this.spawnPopup(padX, 1.8, padZ, t('popupBarrelDrop'), '#facc15', 1.05);
      }
    }

    // Core glow animation
    boss.coreMesh.rotation.y += dt * (boss.armorPlatesLeft === 0 ? 5.5 : 1.5);
    if (boss.armorPlatesLeft === 0) {
      const s = 1.2 + Math.sin(this.simTime * 12) * 0.18;
      boss.coreMesh.scale.setScalar(s);
      (boss.coreMesh.material as THREE.MeshBasicMaterial).color.setHex(
        Math.sin(this.simTime * 16) > 0 ? 0x22d3ee : 0xfde047
      );
    }

    boss.stateTimer -= dt;
    const toDx = dp.x - bp.x;
    const toDz = dp.z - bp.z;
    const dist = Math.hypot(toDx, toDz) || 1;
    const desiredYaw = Math.atan2(toDx, toDz);

    const bossTier = this.currentLevel.isArena ? 0 : this.diff.ht;

    if (boss.state === 'staggered') {
      boss.laserWarnMesh.visible = false;
      boss.laserBeamMesh.visible = false;
      boss.slamLaneMesh.visible = false;
      boss.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      boss.bodyGroup.position.y = Math.sin(this.simTime * 28) * 0.08;
      boss.leftArmPivot.rotation.x = 0.5;
      boss.rightArmPivot.rotation.x = 0.5;
      if (boss.stateTimer <= 0) {
        boss.state = 'idle';
        boss.stateTimer = Math.max(0.85, 1.25 - bossTier * 0.35);
        boss.bodyGroup.position.y = 0;
      }
    } else if (boss.state === 'idle') {
      boss.laserWarnMesh.visible = false;
      boss.laserBeamMesh.visible = false;
      boss.slamLaneMesh.visible = false;
      boss.bodyGroup.position.y = Math.abs(Math.sin(this.simTime * 5)) * 0.14;
      boss.leftArmPivot.rotation.x = Math.sin(this.simTime * 5) * 0.3;
      boss.rightArmPivot.rotation.x = -Math.sin(this.simTime * 5) * 0.3;

      // Slowly stalk toward ideal mid-range (faster in high-tier boss vaults)
      const spdMult = 1 + bossTier * 0.38;
      const moveSpd = (dist > 9.5 ? 3.2 : dist < 5.5 ? -2.0 : 1.2) * spdMult;
      boss.rb.setLinvel({ x: (toDx / dist) * moveSpd, y: 0, z: (toDz / dist) * moveSpd }, true);
      boss.mesh.rotation.y = desiredYaw;

      if (boss.stateTimer <= 0) {
        boss.attackIndex++;
        if (boss.attackIndex % 2 === 1) {
          // Telegraphed Sweeping Laser + Burst
          boss.state = 'telegraph_laser';
          boss.stateTimer = Math.max(0.72, 1.05 - bossTier * 0.28);
          boss.laserSweepDir = Math.random() < 0.5 ? 1 : -1;
          boss.laserAngle = Math.atan2(toDx, toDz) - boss.laserSweepDir * 0.62;
          boss.laserBurstCooldown = 0;
          audio.play('boss_warn');
          this.spawnPopup(bp.x, 4.2, bp.z, t('popupLaserSweep'), '#facc15', 1.25);
        } else {
          // Telegraphed Charge Slam
          boss.state = 'telegraph_slam';
          boss.stateTimer = Math.max(0.68, 0.95 - bossTier * 0.24);
          boss.slamDirX = toDx / dist;
          boss.slamDirZ = toDz / dist;
          audio.play('boss_warn');
          this.spawnPopup(bp.x, 4.2, bp.z, t('popupChargeSlam'), '#fb7185', 1.25);
        }
      }
    } else if (boss.state === 'telegraph_laser') {
      boss.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      boss.mesh.rotation.y = boss.laserAngle;
      boss.rightArmPivot.rotation.x = -Math.PI * 0.48;
      boss.leftArmPivot.rotation.x = 0;

      const beamLen = 22;
      const sx = Math.sin(boss.laserAngle);
      const sz = Math.cos(boss.laserAngle);
      boss.laserWarnMesh.visible = true;
      boss.laserWarnMesh.position.set(bp.x + sx * (beamLen * 0.5 + 1.2), 1.65, bp.z + sz * (beamLen * 0.5 + 1.2));
      boss.laserWarnMesh.rotation.y = boss.laserAngle;
      (boss.laserWarnMesh.material as THREE.MeshBasicMaterial).opacity =
        0.35 + 0.5 * Math.abs(Math.sin(this.simTime * 24));

      if (boss.stateTimer <= 0) {
        boss.laserWarnMesh.visible = false;
        boss.state = 'firing_laser';
        boss.stateTimer = 1.35;
        boss.laserBurstCooldown = 0.05;
        audio.play('laser_hit');
      }
    } else if (boss.state === 'firing_laser') {
      boss.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      boss.laserAngle += boss.laserSweepDir * 0.96 * dt;
      boss.mesh.rotation.y = boss.laserAngle;
      boss.rightArmPivot.rotation.x = -Math.PI * 0.48;

      const beamLen = 24;
      const sx = Math.sin(boss.laserAngle);
      const sz = Math.cos(boss.laserAngle);
      const x1 = bp.x + sx * 1.2;
      const z1 = bp.z + sz * 1.2;
      const x2 = bp.x + sx * (beamLen + 1.2);
      const z2 = bp.z + sz * (beamLen + 1.2);

      boss.laserBeamMesh.visible = true;
      boss.laserBeamMesh.position.set((x1 + x2) * 0.5, 1.65, (z1 + z2) * 0.5);
      boss.laserBeamMesh.rotation.y = boss.laserAngle;

      // Fire sweeping stun orbs
      boss.laserBurstCooldown -= dt;
      if (boss.laserBurstCooldown <= 0) {
        boss.laserBurstCooldown = 0.42;
        this.spawnProjectile(x1, 1.75, z1, sx, 0, sz, 15.5);
      }

      // Check laser beam hit on drone (respects intact walls as cover!)
      if (dp.y < 3.4 && this.pointToSegmentDist(dp.x, dp.z, x1, z1, x2, z2) < 0.85) {
        let blockedByWall = false;
        for (const w of this.wallList) {
          if (w.broken || w.kind === 'glass') continue;
          if (
            this.segmentsIntersect(
              x1,
              z1,
              dp.x,
              dp.z,
              w.x - w.w * 0.5,
              w.z - w.d * 0.5,
              w.x + w.w * 0.5,
              w.z + w.d * 0.5
            )
          ) {
            blockedByWall = true;
            break;
          }
        }
        if (!blockedByWall) {
          this.damageDrone(16, t('dmgBossLaser'));
        }
      }

      if (boss.stateTimer <= 0) {
        boss.laserBeamMesh.visible = false;
        boss.state = 'idle';
        boss.stateTimer = 1.6;
      }
    } else if (boss.state === 'telegraph_slam') {
      boss.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      const yaw = Math.atan2(boss.slamDirX, boss.slamDirZ);
      boss.mesh.rotation.y = yaw;
      boss.leftArmPivot.rotation.x = -Math.PI * 0.75;
      boss.rightArmPivot.rotation.x = -Math.PI * 0.75;
      boss.bodyGroup.position.y = -0.18;

      const laneLen = 12.5;
      boss.slamLaneMesh.visible = true;
      boss.slamLaneMesh.position.set(
        bp.x + boss.slamDirX * (laneLen * 0.5 + 0.5),
        0.07,
        bp.z + boss.slamDirZ * (laneLen * 0.5 + 0.5)
      );
      boss.slamLaneMesh.rotation.y = yaw;
      (boss.slamLaneMesh.material as THREE.MeshBasicMaterial).opacity =
        0.28 + 0.45 * Math.abs(Math.sin(this.simTime * 26));

      if (boss.stateTimer <= 0) {
        boss.slamLaneMesh.visible = false;
        boss.state = 'charging_slam';
        boss.stateTimer = 0.62;
        boss.bodyGroup.position.y = 0;
      }
    } else if (boss.state === 'charging_slam') {
      boss.rb.setLinvel({ x: boss.slamDirX * 19.5, y: 0, z: boss.slamDirZ * 19.5 }, true);
      boss.leftArmPivot.rotation.x = -Math.PI * 0.35;
      boss.rightArmPivot.rotation.x = -Math.PI * 0.35;

      // Contact during charge
      if (dist < 2.25) {
        this.droneRb.setLinvel({ x: (toDx / dist) * 18, y: 0, z: (toDz / dist) * 18 }, true);
        const chargeDmg = this.hasPerk('blastGuard') ? 14 : 18;
        this.damageDrone(chargeDmg, t('dmgBossCharge'));
      }

      if (boss.stateTimer <= 0) {
        // Ground Slam Shockwave!
        boss.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
        const spNow = boss.rb.translation();
        audio.play('boss_slam');
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.55);
        this.spawnPulseRing(spNow.x, 0.2, spNow.z, 0xff2a55, 0.48);
        this.spawnPulseRing(spNow.x, 0.25, spNow.z, 0xfacc15, 0.32);
        this.spawnBrickShatter(spNow.x, 0.4, spNow.z, [0xfacc15, 0xf97316, 0x334155], 12);

        const slamDist = Math.hypot(dp.x - spNow.x, dp.z - spNow.z);
        if (slamDist < 4.9) {
          const kLen = Math.max(0.01, slamDist);
          this.droneRb.setLinvel({ x: ((dp.x - spNow.x) / kLen) * 18, y: 0, z: ((dp.z - spNow.z) / kLen) * 18 }, true);
          const slamDmg = this.hasPerk('blastGuard') ? 15 : 20;
          this.damageDrone(slamDmg, t('dmgBossSlam'));
        }

        // Slam also sets off nearby explosive barrels!
        for (const l of this.lootList) {
          if (!l.isExplosive || l.exploded || l.extracted) continue;
          const lp = l.rb.translation();
          if (Math.hypot(lp.x - spNow.x, lp.z - spNow.z) < 4.6) {
            this.primeBarrel(l, 0.16);
          }
        }

        boss.state = 'idle';
        boss.stateTimer = 1.7;
      }
    }

    // Clamp boss inside arena and sync mesh
    const clamped = this.clampBodyToArena(boss.rb, 2.0, 1.75, 1.75, boss.cfg.x, 1.75, boss.cfg.z, 24);
    boss.mesh.position.set(clamped.x, 0, clamped.z);
  }

  private damageBoss(amount: number, hitX: number, hitZ: number, fromExplosion = false): void {
    const boss = this.boss;
    if (!boss || boss.defeated || !this.world) return;
    if (!fromExplosion && this.simTime - boss.lastHitTime < 0.24) return;
    boss.lastHitTime = this.simTime;

    const bp = boss.rb.translation();

    if (boss.armorPlatesLeft > 0) {
      boss.plateHp -= amount;
      if (boss.plateHp <= 0) {
        const plate = boss.plates.find((p) => !p.broken);
        if (plate) {
          plate.broken = true;
          plate.mesh.visible = false;
        }
        boss.armorPlatesLeft = Math.max(0, boss.armorPlatesLeft - 1);
        boss.plateHp = 2;

        audio.play('smash_heavy');
        this.spawnBrickShatter(hitX, 2.2, hitZ, [0xfacc15, 0xdc2626, 0x334155, 0xffffff], 22);
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.065);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.58);

        const bonus = this.awardSmash(500, t('smashBossArmor'), bp.x, 2.8, bp.z);
        this.spawnPopup(bp.x, 3.6, bp.z, t('popupPlateSmashed', { c: bonus.toLocaleString() }), '#facc15', 1.4);

        boss.state = 'staggered';
        boss.stateTimer = 0.95;

        if (boss.armorPlatesLeft === 0) {
          this.showBanner(t('bannerArmorGone'));
          this.spawnPopup(bp.x, 4.4, bp.z, t('popupCoreExposed'), '#22d3ee', 1.5);
        }
      } else {
        audio.play('clang');
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
        this.spawnBrickShatter(hitX, 2.0, hitZ, [0xfacc15, 0x94a3b8], 10);
        this.spawnPopup(bp.x, 3.4, bp.z, t('popupArmorCracked'), '#facc15', 1.15);
      }
    } else {
      boss.coreHp -= amount;
      if (boss.coreHp <= 0) {
        this.defeatBoss();
      } else {
        audio.play('smash_wall');
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.05);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.45);
        this.spawnBrickShatter(bp.x, 2.2, bp.z, [0x22d3ee, 0xfacc15, 0xffffff], 14);
        boss.state = 'staggered';
        boss.stateTimer = 0.7;
        this.spawnPopup(bp.x, 3.6, bp.z, t('popupCoreHit'), '#22d3ee', 1.3);
      }
    }
  }

  private defeatBoss(): void {
    const boss = this.boss;
    if (!boss || boss.defeated || !this.world) return;
    boss.defeated = true;
    const bp = boss.rb.translation();
    const bx = Number.isFinite(bp.x) ? bp.x : boss.cfg.x;
    const bz = Number.isFinite(bp.z) ? bp.z : boss.cfg.z;

    boss.laserWarnMesh.visible = false;
    boss.laserBeamMesh.visible = false;
    boss.slamLaneMesh.visible = false;
    this.levelGroup.remove(boss.mesh);
    this.colliderOwner.delete(boss.colliderHandle);
    this.world.removeRigidBody(boss.rb);

    audio.play('explode');
    audio.play('smash_heavy');
    this.spawnBrickShatter(bx, 2.0, bz, [0xfacc15, 0xdc2626, 0x22d3ee, 0x1e293b, 0xffffff], 36);
    this.spawnPulseRing(bx, 0.3, bz, 0xfacc15, 0.65);
    this.spawnPulseRing(bx, 0.4, bz, 0x22d3ee, 0.5);
    this.hitStopTimer = 0.085;
    this.slowMoTimer = 0.25;
    this.shakeIntensity = 0.85;

    const bonus = this.awardSmash(1500, t('smashBoss'), bx, 2.6, bz);
    this.spawnPopup(bx, 3.8, bz, t('popupBossWrecked', { c: bonus.toLocaleString() }), '#4ade80', 1.6);

    if (this.currentLevel.isArena) {
      const bossPayout = Math.round(boss.cfg.lootValue * (this.hasPerk('cashBroker') ? 1.25 : 1));
      this.lootCashEarned += bossPayout;
      this.runCash += bossPayout;
      this.spawnLoot({
        type: 'safe',
        x: bx,
        z: bz,
        isTarget: false,
        value: 600,
        weight: 18,
        weightClass: 'heavy',
        label: boss.cfg.lootLabel,
      });
      this.timeRemaining = Math.min(95, this.timeRemaining + 12);
    } else {
      // Drop the unlocked high-value Boss Loot!
      this.spawnLoot({
        type: 'safe',
        x: bx,
        z: bz,
        isTarget: true,
        value: boss.cfg.lootValue,
        weight: 18,
        weightClass: 'heavy',
        label: boss.cfg.lootLabel,
      });

      if (this.timeRemaining < 25) {
        this.timeRemaining = 25;
      }
      this.showBanner(t('bannerMechDestroyed', { label: tItemLabel(boss.cfg.lootLabel).toUpperCase() }));
    }
  }

  private updateEnemiesAndProjectiles(dt: number): void {
    if (!this.droneRb) return;
    const dp = this.droneRb.translation();
    const dv = this.droneRb.linvel();
    // Enemy skill: smooth curve across all 100 levels plus a per-level correction (difficulty.ts).
    // Endless keeps its own wave-based ramp.
    const diffScale = this.currentLevel.endless ? this.levelIndex + (this.wave - 1) * 0.45 : this.diff.ds;
    const highTier = this.currentLevel.endless || this.currentLevel.isArena ? 0 : this.diff.ht;
    const fireMul = this.diff.fireMul;
    const speedMul = this.diff.speedMul;

    for (const en of this.enemyList) {
      if (!en.alive) continue;
      if (en.staggerTimer > 0) {
        en.staggerTimer = Math.max(0, en.staggerTimer - dt);
      }

      if (en.kind === 'drone') {
        const patrolSpeed = 1.3 + Math.min(1.1, diffScale * 0.14) + highTier * 0.95;
        en.patrolT += dt * patrolSpeed;
        const alpha = 0.5 + 0.5 * Math.sin(en.patrolT);
        let tx = en.x0 + (en.x1 - en.x0) * alpha;
        let tz = en.z0 + (en.z1 - en.z0) * alpha;
        const ep = en.rb.translation();
        const dist = Math.hypot(dp.x - ep.x, dp.z - ep.z);

        // Aggro intercept when player gets within security zone
        const aggroDist = 13.5 + highTier * 3.5;
        if (en.staggerTimer <= 0 && dist < aggroDist && dist > 3.2) {
          const approachX = dp.x - ((dp.x - ep.x) / dist) * 4.8;
          const approachZ = dp.z - ((dp.z - ep.z) / dist) * 4.8;
          const aggroWeight = 0.35 + highTier * 0.18;
          tx = tx * (1 - aggroWeight) + approachX * aggroWeight;
          tz = tz * (1 - aggroWeight) + approachZ * aggroWeight;
        }

        if (en.staggerTimer <= 0) {
          const vx = (tx - ep.x) * (3.4 + highTier * 0.8);
          const vz = (tz - ep.z) * (3.4 + highTier * 0.8);
          const cur = en.rb.linvel();
          const blend = 1 - Math.exp(-9.75 * dt);
          en.rb.setLinvel(
            {
              x: cur.x + (vx - cur.x) * blend,
              y: THREE.MathUtils.clamp((1.65 - ep.y) * 8, -12, 12),
              z: cur.z + (vz - cur.z) * blend,
            },
            true
          );
        }

        en.mesh.position.set(ep.x, ep.y - 0.52, ep.z);
        en.mesh.lookAt(dp.x, ep.y - 0.52, dp.z);

        // Contact hazard if player flies right into a security drone
        if (en.staggerTimer <= 0 && dist < 1.38 && Math.abs(dp.y - ep.y) < 1.3) {
          const kLen = Math.max(0.01, dist);
          this.droneRb.setLinvel({ x: ((dp.x - ep.x) / kLen) * 14, y: 0, z: ((dp.z - ep.z) / kLen) * 14 }, true);
          this.damageDrone(12, t('dmgBot'));
        }

        en.fireTimer -= dt;
        const fireRange = 18.5 + highTier * 3.0;
        const telegraphing = en.staggerTimer <= 0 && en.fireTimer < 0.35 && dist < fireRange;
        en.mesh.scale.setScalar(telegraphing ? 1.12 : 1.0);
        if (en.staggerTimer <= 0 && en.fireTimer <= 0 && dist < fireRange) {
          en.fireTimer = Math.max(1.05, Math.max(1.5, 2.25 - diffScale * 0.1) - highTier * 0.42) / fireMul;
          const pSpeed = (11.2 + Math.min(4.2, diffScale * 0.65) + highTier * 4.2) * speedMul;
          const lead = Math.min(0.32, Math.min(0.24, diffScale * 0.04) + highTier * 0.08);
          this.spawnProjectile(
            ep.x,
            ep.y,
            ep.z,
            dp.x + dv.x * lead - ep.x,
            dp.y - ep.y,
            dp.z + dv.z * lead - ep.z,
            pSpeed
          );
        }
      } else {
        // Turret tracks player with lead aiming and 2-round / 3-round burst fire on higher levels
        const ep = en.rb.translation();
        const lead = Math.min(0.40, Math.min(0.32, diffScale * 0.055) + highTier * 0.08);
        const aimTx = dp.x + dv.x * lead;
        const aimTz = dp.z + dv.z * lead;
        const ang = Math.atan2(aimTx - ep.x, aimTz - ep.z);
        if (en.headPivot) {
          en.headPivot.rotation.y = ang + Math.PI;
        }
        const dist = Math.hypot(dp.x - ep.x, dp.z - ep.z);
        en.fireTimer -= dt;
        const turretRange = 21 + highTier * 3.5;
        const telegraphing = en.fireTimer < 0.35 && dist < turretRange;
        en.mesh.scale.setScalar(telegraphing ? 1.08 : 1.0);
        if (en.fireTimer <= 0 && dist < turretRange) {
          const pSpeed = (12.2 + Math.min(4.5, diffScale * 0.65) + highTier * 4.5) * speedMul;
          this.spawnProjectile(
            ep.x,
            1.42,
            ep.z,
            aimTx - ep.x,
            dp.y - 1.42,
            aimTz - ep.z,
            pSpeed
          );
          if (en.burstLeft > 0) {
            en.burstLeft--;
            en.fireTimer = Math.max(0.18, 0.24 - highTier * 0.05);
          } else {
            const hasTripleBurst = !this.currentLevel.endless && !this.currentLevel.isArena && this.levelIndex >= 60;
            const hasBurst = diffScale >= 4;
            en.burstLeft = hasTripleBurst ? 2 : hasBurst ? 1 : 0;
            en.fireTimer = Math.max(0.92, Math.max(1.25, 2.0 - diffScale * 0.11) - highTier * 0.32) / fireMul;
          }
        }
      }
    }

    const halfW = this.currentLevel.arenaWidth * 0.5 + 0.5;
    const halfD = this.currentLevel.arenaDepth * 0.5 + 0.5;

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);

      let remove =
        p.life <= 0 || Math.abs(p.pos.x) > halfW || Math.abs(p.pos.z) > halfD;

      // Shield check: swung, airborne, or tall loot blocks stun projectiles (and primes explosive barrels!)
      if (!remove && !p.reflected) {
        for (const l of this.lootList) {
          if (l.extracted) continue;
          const lp = l.rb.translation();
          const blocksHeight = l === this.tetheredLoot || p.pos.y <= lp.y + l.halfH + 0.35;
          if (blocksHeight && Math.hypot(p.pos.x - lp.x, p.pos.z - lp.z) < l.radius + 0.35) {
            if (l.isExplosive) {
              this.primeBarrel(l, 0.20);
            } else {
              audio.play('clang');
            }
            this.spawnDebrisBurst(p.pos.x, p.pos.y, p.pos.z, 0x38bdf8, 5);
            remove = true;
            break;
          }
        }
      }

      // Reflected projectile hits enemies or boss!
      if (!remove && p.reflected) {
        for (const en of this.enemyList) {
          if (!en.alive) continue;
          const ep = en.rb.translation();
          if (Math.hypot(p.pos.x - ep.x, p.pos.z - ep.z) < 1.1) {
            this.destroyEnemy(en, true);
            remove = true;
            break;
          }
        }
        if (!remove && this.boss && !this.boss.defeated) {
          const bp = this.boss.rb.translation();
          if (Math.hypot(p.pos.x - bp.x, p.pos.z - bp.z) < 1.85) {
            this.damageBoss(1, p.pos.x, p.pos.z, false);
            remove = true;
          }
        }
      }

      // Hit walls
      if (!remove) {
        for (const w of this.wallList) {
          if (w.broken) continue;
          if (
            Math.abs(p.pos.x - w.x) < w.w / 2 + 0.25 &&
            Math.abs(p.pos.z - w.z) < w.d / 2 + 0.25 &&
            p.pos.y < w.h + 0.3
          ) {
            remove = true;
            break;
          }
        }
      }

      // Hit player drone
      if (!remove && !p.reflected) {
        if (Math.hypot(p.pos.x - dp.x, p.pos.z - dp.z) < 0.88 && Math.abs(p.pos.y - dp.y) < 1.35) {
          this.damageDrone(18, t('dmgOrb'));
          remove = true;
        }
      }

      if (remove) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private spawnProjectile(x: number, y: number, z: number, dx: number, dy: number, dz: number, speed: number): void {
    const len = Math.hypot(dx, dy, dz) || 1;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xff6b35 })
    );
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      pos: new THREE.Vector3(x, y, z),
      vel: new THREE.Vector3((dx / len) * speed, (dy / len) * speed, (dz / len) * speed),
      life: 3.4,
      reflected: false,
    });
    audio.play('turret_fire', 0.12);
  }

  private processCollisions(): void {
    if (!this.eventQueue) return;
    const stats = getPlayerStats(this.save);
    const pendingEvents: Array<[number, number]> = [];
    this.eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (started) {
        pendingEvents.push([h1, h2]);
      }
    });

    for (const [h1, h2] of pendingEvents) {
      if (this.screen !== 'playing') break;
      const o1 = this.colliderOwner.get(h1);
      const o2 = this.colliderOwner.get(h2);
      if (!o1 || !o2) continue;

      // Player drone direct contact with enemies or Boss Mech
      if (
        (o1.kind === 'drone' && o2.kind === 'enemy') ||
        (o2.kind === 'drone' && o1.kind === 'enemy')
      ) {
        const en = (o1.kind === 'enemy' ? o1.ref : o2.ref) as EnemyEntity;
        if (en.alive && en.staggerTimer <= 0) {
          this.damageDrone(12, en.kind === 'turret' ? t('dmgTurret') : t('dmgBot'));
        }
        continue;
      }

      if (
        (o1.kind === 'drone' && o2.kind === 'boss') ||
        (o2.kind === 'drone' && o1.kind === 'boss')
      ) {
        const boss = (o1.kind === 'boss' ? o1.ref : o2.ref) as BossMechEntity;
        if (!boss.defeated && boss.state !== 'staggered') {
          this.damageDrone(14, t('dmgMech'));
        }
        continue;
      }

      // Loot vs Loot (explosive barrel triggers!)
      if (o1.kind === 'loot' && o2.kind === 'loot') {
        const l1 = o1.ref as LootEntity;
        const l2 = o2.ref as LootEntity;
        if (l1.extracted || l2.extracted) continue;
        const v1 = l1.rb.linvel();
        const v2 = l2.rb.linvel();
        const s1 = Math.max(l1.lastSpeed, Math.hypot(v1.x, v1.z));
        const s2 = Math.max(l2.lastSpeed, Math.hypot(v2.x, v2.z));
        const maxSpd = Math.max(s1, s2);
        const mom = Math.max(s1 * Math.sqrt(l1.weight), s2 * Math.sqrt(l2.weight)) * stats.impactDamageMult;
        if (maxSpd > 5.8 || mom > 11.5) {
          if (l1.isExplosive && !l1.exploded) {
            if (mom > 15 || s1 > 8.5) this.detonateBarrel(l1);
            else this.primeBarrel(l1, 0.16);
          }
          if (l2.isExplosive && !l2.exploded) {
            if (mom > 15 || s2 > 8.5) this.detonateBarrel(l2);
            else this.primeBarrel(l2, 0.16);
          }
        }
        continue;
      }

      let loot: LootEntity | null = null;
      let other: { kind: string; ref: unknown } | null = null;
      if (o1.kind === 'loot') {
        loot = o1.ref as LootEntity;
        other = o2;
      } else if (o2.kind === 'loot') {
        loot = o2.ref as LootEntity;
        other = o1;
      }
      if (!loot || !other || loot.extracted) continue;

      const lv = loot.rb.linvel();
      const curSpd = Math.hypot(lv.x, lv.z);
      const speed = Math.max(loot.lastSpeed, Number.isFinite(curSpd) ? curSpd : 0);
      const impactMomentum = speed * Math.sqrt(loot.weight) * stats.impactDamageMult;

      // Explosive barrel detonates on hard impact with wall, enemy, generator, or boss!
      if (
        loot.isExplosive &&
        !loot.exploded &&
        (other.kind === 'wall' || other.kind === 'enemy' || other.kind === 'gen' || other.kind === 'boss') &&
        (speed > 6.2 || impactMomentum > 10.5)
      ) {
        this.detonateBarrel(loot);
        continue;
      }

      if (other.kind === 'boss') {
        const boss = other.ref as BossMechEntity;
        if (boss.defeated) continue;
        const lp = loot.rb.translation();
        if (impactMomentum >= 13.5 || speed >= 12.5) {
          this.damageBoss(2, lp.x, lp.z, false);
        } else if (impactMomentum >= 7.0 || speed >= 5.5) {
          this.damageBoss(1, lp.x, lp.z, false);
        } else if (speed > 2.5) {
          audio.play('clang');
          this.spawnPopup(lp.x, 2.4, lp.z, t('popupFlingHarder'), '#38bdf8', 0.95);
        }
      } else if (other.kind === 'wall') {
        const w = other.ref as WallEntity;
        if (w.broken) continue;
        if (w.kind === 'glass' && speed > 3.2) {
          this.breakWall(w);
        } else if (w.kind === 'cracked' && impactMomentum > 9.0) {
          const dmg = impactMomentum >= 23 ? 3 : impactMomentum >= 15.5 ? 2 : 1;
          w.hp -= dmg;
          if (w.hp <= 0) this.breakWall(w);
          else {
            const mat = w.mesh.material as THREE.MeshStandardMaterial;
            mat.emissiveIntensity = Math.min(0.85, mat.emissiveIntensity + 0.3);
            audio.play('clang');
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
            this.spawnBrickShatter(w.x, 1.5, w.z, [0xf97316, 0xfacc15, 0xfef08a], 7);
            this.spawnPopup(w.x, 2.5, w.z, t('popupCrack', { n: w.hp }), '#facc15', 1.0);
          }
        } else if (speed > 7.5) {
          audio.play('clang');
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
          if (this.simTime - loot.lastBonkTime > 0.45) {
            loot.lastBonkTime = this.simTime;
            const lp = loot.rb.translation();
            this.spawnPopup(lp.x, 2.0, lp.z, t('popupBonk'), '#38bdf8', 0.95);
          }
        }
      } else if (other.kind === 'enemy') {
        const en = other.ref as EnemyEntity;
        if (!en.alive) continue;
        if (en.kind === 'drone') {
          if (speed > 4.5 || impactMomentum > 8.0) {
            this.destroyEnemy(en);
          } else if (speed > 2.2) {
            audio.play('clang');
            en.staggerTimer = 0.6;
          }
        } else {
          // Turrets are armored: heavy/fast hits 1-shot, lighter hits crack armor first
          if (impactMomentum >= 14.5 || speed >= 13.0) {
            this.destroyEnemy(en);
          } else if (speed > 4.2 || impactMomentum > 7.5) {
            en.hp -= 1;
            if (en.hp <= 0) {
              this.destroyEnemy(en);
            } else {
              const ep = en.rb.translation();
              audio.play('clang');
              this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
              this.spawnBrickShatter(ep.x, 1.2, ep.z, [0xfacc15, 0x334155], 8);
              this.spawnPopup(ep.x, 2.2, ep.z, t('popupArmorHit'), '#facc15', 1.05);
            }
          }
        }
      } else if (other.kind === 'gen') {
        const las = other.ref as LaserEntity;
        if (las.active && (speed > 4.2 || impactMomentum > 7.0)) {
          this.disableLaserGenerator(las);
        } else if (las.active && speed > 2.0) {
          audio.play('clang');
        }
      }
    }
  }

  private breakWall(w: WallEntity): void {
    if (w.broken || !this.world) return;
    w.broken = true;
    this.levelGroup.remove(w.mesh);
    this.colliderOwner.delete(w.colliderHandle);
    this.world.removeRigidBody(w.rb);

    const isGlass = w.kind === 'glass';
    audio.play(isGlass ? 'smash_glass' : 'smash_wall');
    const palette = isGlass
      ? [0x38bdf8, 0xbae6fd, 0xffffff, 0x7dd3fc]
      : [0xf97316, 0xfacc15, 0xfb923c, 0xfef08a, 0x9a3412];
    this.spawnBrickShatter(w.x, w.h * 0.5, w.z, palette, isGlass ? 16 : 20, isGlass);
    this.hitStopTimer = Math.max(this.hitStopTimer, isGlass ? 0.032 : 0.058);
    this.shakeIntensity = Math.max(this.shakeIntensity, isGlass ? 0.25 : 0.48);
    const bonus = this.awardSmash(
      isGlass ? 150 : 250,
      isGlass ? t('smashGlass') : t('smashWall'),
      w.x,
      w.h * 0.75 + 0.5,
      w.z
    );
    this.spawnPopup(
      w.x,
      w.h * 0.75 + 0.5,
      w.z,
      isGlass ? t('popupCrash', { c: bonus.toLocaleString() }) : t('popupSmash', { c: bonus.toLocaleString() }),
      isGlass ? '#38bdf8' : '#fde047',
      1.25
    );
  }

  private destroyEnemy(en: EnemyEntity, deflected = false): void {
    if (!en.alive || !this.world) return;
    en.alive = false;
    this.arenaKills++;
    const ep = en.rb.translation();
    const ex = Number.isFinite(ep.x) ? ep.x : en.x0;
    const ez = Number.isFinite(ep.z) ? ep.z : en.z0;

    this.levelGroup.remove(en.mesh);
    this.colliderOwner.delete(en.colliderHandle);
    this.world.removeRigidBody(en.rb);

    audio.play('smash_heavy');
    this.spawnBrickShatter(ex, 1.1, ez, [0xef4444, 0xfacc15, 0x334155, 0xffffff], 18);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.062);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.52);
    const baseReward = deflected ? 550 : 400;
    const label = deflected
      ? t('smashDeflect')
      : en.kind === 'turret'
      ? t('smashTurret')
      : t('smashBot');
    const bonus = this.awardSmash(baseReward, label, ex, 2.1, ez);
    this.spawnPopup(
      ex,
      2.1,
      ez,
      deflected
        ? t('popupDeflect', { c: bonus.toLocaleString() })
        : en.kind === 'turret'
        ? t('popupKaboom', { c: bonus.toLocaleString() })
        : `${t('popupBonk')} +$${bonus.toLocaleString()}`,
      deflected ? '#22d3ee' : '#fb7185',
      1.3
    );
  }

  private disableLaserGenerator(las: LaserEntity): void {
    if (!las.active || !this.world) return;
    las.active = false;
    this.levelGroup.remove(las.beamGroup);
    this.levelGroup.remove(las.genMesh);
    this.colliderOwner.delete(las.genColliderHandle);
    this.world.removeRigidBody(las.genRb);

    audio.play('smash_heavy');
    this.spawnBrickShatter(las.genX, 0.9, las.genZ, [0xfacc15, 0xf97316, 0xff2a55, 0xffffff], 16);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.052);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
    const bonus = this.awardSmash(300, t('smashLaser'), las.genX, 2.0, las.genZ);
    this.spawnPopup(las.genX, 2.0, las.genZ, t('popupZapOff', { c: bonus.toLocaleString() }), '#facc15', 1.2);
  }

  private getComboMeta(count: number): { title: string; color: string } | null {
    if (count < 2) return null;
    if (count === 2) return { title: t('combo2x'), color: '#fde047' };
    if (count === 3) return { title: t('combo3x'), color: '#fb923c' };
    if (count === 4) return { title: t('combo4x'), color: '#f472b6' };
    return { title: t('comboTitan', { n: count }), color: '#22d3ee' };
  }

  private awardSmash(baseCash: number, label: string, wx?: number, wy?: number, wz?: number): number {
    this.destructionCount++;
    this.combo++;
    this.comboTimer = this.getComboWindowSec();
    this.maxComboReached = Math.max(this.maxComboReached, this.combo);

    const mult = Math.min(6, this.combo);
    let bonus = Math.round(baseCash * (1 + (mult - 1) * 0.55) * 0.5);
    if (this.hasPerk('comboMaster') && this.combo >= 2) {
      bonus = Math.round(bonus * 1.25);
    }
    if (this.hasPerk('cashBroker')) {
      bonus = Math.round(bonus * 1.25);
    }
    this.comboBonusEarned += bonus;
    this.runCash += bonus;

    const meta = this.getComboMeta(this.combo);
    if (meta) {
      // Crisp brief slow-mo + hit-stop pop & screen shake for chain smashes!
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.045);
      this.slowMoTimer = Math.max(this.slowMoTimer, 0.16);
      this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(0.85, 0.34 + this.combo * 0.08));
      audio.play('combo', 0.05);
      if (wx !== undefined && wy !== undefined && wz !== undefined) {
        this.spawnPopup(
          wx,
          wy + 0.9,
          wz,
          `${meta.title} +$${bonus.toLocaleString()}`,
          meta.color,
          Math.min(1.8, 1.3 + (this.combo - 2) * 0.12)
        );
      }
      // The floating popup above already shows this; no centre banner (it covered the action).
    } else if (wx !== undefined && wy !== undefined && wz !== undefined) {
      this.spawnPopup(wx, wy + 0.7, wz, `+$${bonus.toLocaleString()}`, '#fde047', 0.95);
    }
    void label;
    return bonus;
  }

  private showBanner(text: string): void {
    this.bannerText = text;
    this.bannerTimer = 1.7;
  }

  private damageDrone(amount: number, msg: string): void {
    if (this.invulnTimer > 0 || this.screen !== 'playing') return;
    if (this.powerupTimers.shield > 0) {
      this.invulnTimer = 0.25;
      audio.play('clang');
      if (this.droneRb) {
        const dp = this.droneRb.translation();
        this.spawnPulseRing(dp.x, dp.y - 0.3, dp.z, 0x22d3ee, 0.3);
        this.spawnPopup(dp.x, dp.y + 1.1, dp.z, t('popupShielded'), '#22d3ee', 1.05);
      }
      return;
    }
    this.armor = Math.max(0, this.armor - amount);
    this.invulnTimer = 0.45;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
    audio.play('laser_hit');
    void msg; // Hits are shown by the armor panel flashing (HudOverlay), not a centre banner.
    if (this.droneRb) {
      const dp = this.droneRb.translation();
      this.spawnPopup(dp.x, dp.y + 1.1, dp.z, t('popupOuch', { n: amount }), '#fb7185', 1.1);
    }
    if (this.armor <= 0) {
      this.lastFailKind = 'armor';
      this.finishRun(false, t('reasonArmor'));
    }
  }

  private clampBodyToArena(
    rb: RAPIER.RigidBody,
    margin: number,
    minY: number,
    maxY: number,
    fallbackX: number,
    fallbackY: number,
    fallbackZ: number,
    maxSpeed: number
  ): { x: number; y: number; z: number; vx: number; vy: number; vz: number } {
    const halfW = Math.max(2, this.currentLevel.arenaWidth * 0.5 - margin);
    const halfD = Math.max(2, this.currentLevel.arenaDepth * 0.5 - margin);
    let p = rb.translation();
    let v = rb.linvel();

    if (
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      !Number.isFinite(p.z) ||
      !Number.isFinite(v.x) ||
      !Number.isFinite(v.y) ||
      !Number.isFinite(v.z)
    ) {
      const rx = THREE.MathUtils.clamp(fallbackX, -halfW, halfW);
      const ry = THREE.MathUtils.clamp(fallbackY, minY, maxY);
      const rz = THREE.MathUtils.clamp(fallbackZ, -halfD, halfD);
      rb.setTranslation({ x: rx, y: ry, z: rz }, true);
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      return { x: rx, y: ry, z: rz, vx: 0, vy: 0, vz: 0 };
    }

    let cx = THREE.MathUtils.clamp(p.x, -halfW, halfW);
    let cy = THREE.MathUtils.clamp(p.y, minY, maxY);
    let cz = THREE.MathUtils.clamp(p.z, -halfD, halfD);
    let vx = v.x;
    let vy = v.y;
    let vz = v.z;

    const clampedPos = cx !== p.x || cy !== p.y || cz !== p.z;
    if (clampedPos) {
      if (cx !== p.x) vx = 0;
      if (cy !== p.y) vy = 0;
      if (cz !== p.z) vz = 0;
      rb.setTranslation({ x: cx, y: cy, z: cz }, true);
    }

    const spd = Math.hypot(vx, vz);
    let clampedVel = clampedPos;
    if (spd > maxSpeed && spd > 0.001) {
      const s = maxSpeed / spd;
      vx *= s;
      vz *= s;
      clampedVel = true;
    }
    if (Math.abs(vy) > maxSpeed) {
      vy = THREE.MathUtils.clamp(vy, -maxSpeed, maxSpeed);
      clampedVel = true;
    }
    if (clampedVel) {
      rb.setLinvel({ x: vx, y: vy, z: vz }, true);
    }

    return { x: cx, y: cy, z: cz, vx, vy, vz };
  }

  private syncWorldAfterStep(dt: number): void {
    if (!this.droneRb) return;
    const sp = this.currentLevel.spawn;
    const drone = this.clampBodyToArena(this.droneRb, 0.78, 0.85, 5.2, sp.x, 1.85, sp.z, 36);

    // Sync drone visual & tilt
    this.droneVisual.position.set(drone.x, drone.y, drone.z);
    const tiltX = THREE.MathUtils.clamp(drone.vz * 0.032, -0.35, 0.35);
    const tiltZ = THREE.MathUtils.clamp(-drone.vx * 0.032, -0.35, 0.35);
    this.droneVisual.rotation.set(tiltX, 0, tiltZ);
    this.droneVisual.visible = this.invulnTimer <= 0 || Math.floor(this.simTime * 20) % 2 === 0;

    if (this.powerupTimers.shield > 0) {
      this.droneShieldMesh.visible = true;
      this.droneShieldMesh.position.set(drone.x, drone.y, drone.z);
      this.droneShieldMesh.rotation.y += dt * 1.8;
      this.droneShieldMesh.rotation.x += dt * 0.9;
      const pulse = 1 + Math.sin(this.simTime * 10) * 0.05;
      this.droneShieldMesh.scale.setScalar(pulse);
    } else {
      this.droneShieldMesh.visible = false;
    }

    this.droneShadowRing.position.set(drone.x, 0.05, drone.z);
    this.magnetRangeRing.position.set(drone.x, 0.04, drone.z);
    this.aimReticle.position.set(this.cursorWorld.x, 0.06, this.cursorWorld.z);

    // Highlight nearest latchable candidate when not tethered
    if (!this.tetheredLoot) {
      const stats = this.getEffectiveStats();
      const cand = this.findBestLootCandidate(stats.latchRange);
      if (cand) {
        const cp = cand.rb.translation();
        this.targetHighlightRing.visible = true;
        this.targetHighlightRing.position.set(cp.x, 0.08, cp.z);
        const s = cand.radius * 1.35 + Math.sin(this.simTime * 10) * 0.08;
        this.targetHighlightRing.scale.set(s, s, 1);
      } else {
        this.targetHighlightRing.visible = false;
      }
    } else {
      this.targetHighlightRing.visible = false;
    }

    // Check active laser grid intersections with drone & tether (laser beams extend up to 3.5m)
    for (const las of this.laserList) {
      if (this.screen !== 'playing') break;
      if (!las.active || las.empTimer > 0) continue;
      if (drone.y < 3.5 && this.pointToSegmentDist(drone.x, drone.z, las.x1, las.z1, las.x2, las.z2) < 0.72) {
        if (this.tetheredLoot) {
          this.tetheredLoot = null;
          this.tetherBeam.visible = false;
          this.flingGuide.visible = false;
          audio.setMagneticHum(false);
        }
        const lx = las.x2 - las.x1;
        const lz = las.z2 - las.z1;
        const nLen = Math.hypot(lx, lz) || 1;
        // Push drone slightly away from laser beam
        const nx = -lz / nLen;
        const nz = lx / nLen;
        const sideSign = (drone.x - las.x1) * nx + (drone.z - las.z1) * nz >= 0 ? 1 : -1;
        this.droneRb.setLinvel({ x: nx * sideSign * 12, y: 0, z: nz * sideSign * 12 }, true);
        this.damageDrone(24, t('bannerLaserGridHit'));
      } else if (this.tetheredLoot && !this.tetheredLoot.extracted) {
        const lp = this.tetheredLoot.rb.translation();
        if (this.segmentsIntersect(drone.x, drone.z, lp.x, lp.z, las.x1, las.z1, las.x2, las.z2)) {
          this.tetheredLoot = null;
          this.tetherBeam.visible = false;
          this.flingGuide.visible = false;
          audio.setMagneticHum(false);
          audio.play('laser_hit');
          this.showBanner(t('bannerLaserSevered'));
        }
      }
    }

    // Sync loot meshes & check Extraction Portal (with Portal Vortex perk support)
    const px = this.currentLevel.portal.x;
    const pz = this.currentLevel.portal.z;
    const vortexActive = this.hasPerk('portalVortex');
    if (this.portalVortexRing) {
      this.portalVortexRing.visible = vortexActive;
    }
    const extractRadius = vortexActive ? 3.65 : 2.55;

    for (const l of this.lootList) {
      if (l.extracted || this.screen !== 'playing') continue;
      const lootState = this.clampBodyToArena(
        l.rb,
        l.radius + 0.1,
        0.15,
        6.5,
        l.spawnX,
        1.5,
        l.spawnZ,
        38
      );
      const lr = l.rb.rotation();
      l.lastSpeed = Math.hypot(lootState.vx, lootState.vz);
      l.mesh.position.set(lootState.x, lootState.y, lootState.z);
      if (Number.isFinite(lr.x) && Number.isFinite(lr.y) && Number.isFinite(lr.z) && Number.isFinite(lr.w)) {
        l.mesh.quaternion.set(lr.x, lr.y, lr.z, lr.w);
      }

      // Check Extraction Portal (disabled in Fight Arena)
      if (!this.currentLevel.isArena) {
        const distPortal = Math.hypot(lootState.x - px, lootState.z - pz);
        if (distPortal < extractRadius) {
          this.extractLoot(l);
        } else if (vortexActive && distPortal < 7.2 && l !== this.tetheredLoot) {
          const lv = l.rb.linvel();
          const pull = (1 - distPortal / 7.2) * 14.0 * dt;
          const nPx = (px - lootState.x) / Math.max(0.01, distPortal);
          const nPz = (pz - lootState.z) / Math.max(0.01, distPortal);
          l.rb.setLinvel({ x: lv.x + nPx * pull, y: lv.y, z: lv.z + nPz * pull }, true);
        }
      }
    }

    // Clamp alive patrolling enemies inside arena bounds
    for (const en of this.enemyList) {
      if (!en.alive || en.kind !== 'drone') continue;
      this.clampBodyToArena(en.rb, 0.78, 0.85, 4.5, en.x0, 1.65, en.z0, 26);
    }
  }

  private extractLoot(l: LootEntity): void {
    if (l.extracted || !this.world) return;
    l.extracted = true;
    const lp = l.rb.translation();
    this.levelGroup.remove(l.mesh);
    this.world.removeRigidBody(l.rb);
    this.colliderOwner.delete(l.colliderHandle);

    if (this.tetheredLoot === l) {
      this.tetheredLoot = null;
      this.tetherBeam.visible = false;
      this.flingGuide.visible = false;
      audio.setMagneticHum(false);
    }

    const payout = Math.round(l.value * this.payoutScale * (this.hasPerk('cashBroker') ? 1.25 : 1));
    this.lootCashEarned += payout;
    this.runCash += payout;
    this.spawnBrickShatter(lp.x, 1.2, lp.z, [0x22c55e, 0x4ade80, 0xfacc15, 0xffffff], 16);
    this.spawnPopup(lp.x, 2.3, lp.z, `+$${payout.toLocaleString()}!`, '#4ade80', 1.35);

    if (l.isTarget) {
      this.targetsExtracted++;
      audio.play('extract');
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.3);

      if (this.currentLevel.endless) {
        this.wave++;
        const timeGain = Math.max(7, 11 - Math.floor((this.wave - 2) / 2));
        this.timeRemaining += timeGain;
        this.armor = Math.min(this.maxArmor, this.armor + 10);
        this.showBanner(t('bannerWaveCleared', { t: timeGain, c: payout.toLocaleString() }));
        this.spawnEndlessWave();
      } else if (this.targetsExtracted >= this.targetsTotal) {
        this.finishRun(true, t('reasonWin'));
      } else {
        this.showBanner(t('bannerExtracted', { label: tItemLabel(l.label).toUpperCase(), a: this.targetsExtracted, b: this.targetsTotal }));
      }
    } else {
      audio.play('cash');
      this.showBanner(t('bannerBonusLoot', { c: payout.toLocaleString() }));
    }
  }

  private spawnEndlessWave(): void {
    const types: Array<{ type: LootPlacement['type']; label: string; weight: number }> = [
      { type: 'safe', label: `Wave ${this.wave} Safe`, weight: 18 + this.wave },
      { type: 'statue', label: `Wave ${this.wave} Statue`, weight: 16 + this.wave },
      { type: 'armored_vehicle', label: `Wave ${this.wave} Van`, weight: 19 + this.wave },
      { type: 'cargo_crate', label: `Wave ${this.wave} Crate`, weight: 20 + this.wave },
    ];
    const pick = types[(this.wave - 1) % types.length];
    const spawnSpots = [
      { x: 14.5, z: -9.5 },
      { x: 14.5, z: 9.0 },
      { x: 10.5, z: 0.0 },
      { x: 2.0, z: -9.5 },
    ];
    const spot = spawnSpots[this.wave % spawnSpots.length];
    this.spawnLoot({
      type: pick.type,
      x: spot.x,
      z: spot.z,
      isTarget: true,
      value: survivalSafeCash(this.wave),
      weight: Math.min(26, pick.weight),
      weightClass: 'heavy',
      label: pick.label,
    });
    // Spawn a fresh bonus gold stack
    this.spawnLoot({
      type: 'gold_stack',
      x: 2.0,
      z: (this.wave % 2 === 0 ? 8 : -8),
      value: 800 + this.wave * 150,
      weight: 7.5,
      weightClass: 'medium',
      label: 'Gold Stack',
    });
    // Spawn extra defenses up to 6 active threats
    const aliveCount = this.enemyList.filter((e) => e.alive).length;
    if (aliveCount < 6) {
      this.spawnEnemy({
        kind: this.wave % 2 === 0 ? 'turret' : 'drone',
        x: this.wave % 2 === 0 ? 11.5 : 6.0,
        z: this.wave % 2 === 0 ? (this.wave % 4 === 0 ? -5.5 : 5.5) : -6.0,
        patrolX: 1.0,
        patrolZ: 6.0,
      });
    }
  }

  private finishRun(won: boolean, reason: string): void {
    if (this.screen === 'gameover') return;
    this.screen = 'gameover';
    this.keys.clear();
    this.mouseLeftDown = false;
    this.pulseQueued = false;
    audio.setMagneticHum(false);
    this.tetherBeam.visible = false;
    this.flingGuide.visible = false;
    this.targetHighlightRing.visible = false;
    this.droneShieldMesh.visible = false;
    this.droneVisual.visible = true;

    if (this.currentLevel.isArena) {
      if (this.wave > 1) {
        won = true;
        reason = t('reasonArenaWin', { n: this.wave - 1 });
      } else {
        reason = t('reasonArenaFail', { n: this.wave });
      }
    } else if (this.currentLevel.endless && this.wave > 1) {
      won = true;
      reason = t('reasonEndless', { n: this.wave - 1 });
    }

    const timeBonus =
      won && !this.currentLevel.endless && !this.currentLevel.isArena
        ? Math.round(this.timeRemaining * 15)
        : 0;
    const totalEarned = this.lootCashEarned + this.comboBonusEarned + timeBonus;

    audio.play(won ? 'win' : 'fail');

    this.onRunEnd({
      won,
      reason,
      levelId: this.currentLevel.id,
      levelTitle: tLevelTitle(this.currentLevel.id, this.currentLevel.title),
      endless: Boolean(this.currentLevel.endless),
      arena: Boolean(this.currentLevel.isArena),
      waveReached: this.wave,
      lootValue: this.lootCashEarned,
      comboBonus: this.comboBonusEarned,
      timeBonus,
      totalEarned,
      targetsExtracted: this.targetsExtracted,
      targetsTotal: this.targetsTotal,
      destructionCount: this.destructionCount,
      maxCombo: this.maxComboReached,
    });
  }

  private spawnPopup(wx: number, wy: number, wz: number, text: string, color: string, baseScale = 1.0): void {
    let adjY = wy;
    for (const existing of this.worldPopups) {
      if (
        existing.age < 0.45 &&
        Math.hypot(existing.wx - wx, existing.wz - wz) < 2.4 &&
        Math.abs(existing.wy - adjY) < 1.1
      ) {
        adjY = existing.wy + 1.15;
      }
    }
    this.worldPopups.push({
      id: this.nextPopupId++,
      wx: wx + (Math.random() - 0.5) * 0.45,
      wy: adjY,
      wz: wz + (Math.random() - 0.5) * 0.35,
      vy: 2.8,
      text,
      color,
      age: 0,
      maxAge: 1.05,
      baseScale,
    });
    if (this.worldPopups.length > 14) {
      this.worldPopups.shift();
    }
  }

  private spawnDebrisBurst(x: number, y: number, z: number, colorHex: number, count: number): void {
    this.spawnBrickShatter(x, y, z, [colorHex], count);
  }

  private spawnBrickShatter(
    x: number,
    y: number,
    z: number,
    palette: number[],
    count: number,
    translucent = false
  ): void {
    const mats = palette.map(
      (hex) =>
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness: translucent ? 0.14 : 0.28,
          metalness: 0.08,
          transparent: translucent,
          opacity: translucent ? 0.72 : 1.0,
        })
    );
    for (let i = 0; i < count; i++) {
      const geo = this.brickDebrisGeos[i % this.brickDebrisGeos.length];
      const mat = mats[i % mats.length];
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x + (Math.random() - 0.5) * 0.85, y, z + (Math.random() - 0.5) * 0.85);
      const s = 0.65 + Math.random() * 0.75;
      m.scale.setScalar(s);
      m.castShadow = !translucent;
      this.scene.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = 3.5 + Math.random() * 9.5;
      this.debris.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 4.5 + Math.random() * 7.5, Math.sin(ang) * spd),
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
        life: 0.72 + Math.random() * 0.42,
        maxLife: 1.14,
        baseScale: s,
      });
    }
  }

  private spawnSkinTrailParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    boosting: boolean
  ): void {
    if (this.skinParticles.length > 48) return;
    const vis = getSkinVisualConfig(this.save.equippedSkin);
    const useAlt = Math.random() < 0.42;
    const color = useAlt ? vis.trailSecondary : vis.trailColor;
    const size = boosting ? 0.14 : 0.10;
    const mesh = new THREE.Mesh(
      this.brickDebrisGeos[0],
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: boosting ? 0.92 : 0.72 })
    );
    mesh.position.set(
      x + (Math.random() - 0.5) * 0.65,
      y + (Math.random() - 0.5) * 0.25,
      z + (Math.random() - 0.5) * 0.65
    );
    const baseScale = size * 3.8;
    mesh.scale.setScalar(baseScale);
    this.scene.add(mesh);
    this.skinParticles.push({
      mesh,
      vel: new THREE.Vector3(
        -vx * 0.18 + (Math.random() - 0.5) * 1.4,
        0.6 + Math.random() * 1.1,
        -vz * 0.18 + (Math.random() - 0.5) * 1.4
      ),
      rotVel: new THREE.Vector3(3.5, 4.2, 2.8),
      life: boosting ? 0.42 : 0.36,
      maxLife: boosting ? 0.42 : 0.36,
      baseScale,
    });
  }

  private spawnPulseRing(x: number, y: number, z: number, colorHex: number, maxAge: number): void {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 0.95, 44),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y, z);
    this.scene.add(ring);
    this.pulseRings.push({ mesh: ring, age: 0, maxAge });
  }

  private updateVfx(dt: number): void {
    for (let i = this.skinParticles.length - 1; i >= 0; i--) {
      const sp = this.skinParticles[i];
      sp.life -= dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.rotation.x += sp.rotVel.x * dt;
      sp.mesh.rotation.y += sp.rotVel.y * dt;
      const ratio = Math.max(0, sp.life / sp.maxLife);
      sp.mesh.scale.setScalar(Math.max(0.01, sp.baseScale * ratio));
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = ratio * 0.85;
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
        this.skinParticles.splice(i, 1);
      }
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      d.vel.y -= 24 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      if (d.mesh.position.y < 0.16) {
        d.mesh.position.y = 0.16;
        d.vel.y *= -0.46;
        d.vel.x *= 0.72;
        d.vel.z *= 0.72;
      }
      d.mesh.rotation.x += d.rotVel.x * dt;
      d.mesh.rotation.y += d.rotVel.y * dt;
      const sc = Math.max(0.01, d.baseScale * Math.min(1, d.life * 2.2));
      d.mesh.scale.setScalar(sc);
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.debris.splice(i, 1);
      }
    }

    for (let i = this.pulseRings.length - 1; i >= 0; i--) {
      const r = this.pulseRings[i];
      r.age += dt;
      const t = r.age / r.maxAge;
      const s = 1 + t * 8.5;
      r.mesh.scale.set(s, s, 1);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
      if (r.age >= r.maxAge) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.pulseRings.splice(i, 1);
      }
    }

    for (let i = this.worldPopups.length - 1; i >= 0; i--) {
      const p = this.worldPopups[i];
      p.age += dt;
      p.wy += p.vy * dt;
      p.vy *= Math.exp(-2.8 * dt);
      if (p.age >= p.maxAge) {
        this.worldPopups.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number): void {
    const maxFocusX = this.currentLevel.arenaWidth * 0.5 + 6;
    const maxFocusZ = this.currentLevel.arenaDepth * 0.5 + 6;
    if (this.screen !== 'title' && this.droneRb) {
      const dp = this.droneRb.translation();
      if (Number.isFinite(dp.x) && Number.isFinite(dp.z)) {
        const lookAheadX = THREE.MathUtils.clamp((this.cursorWorld.x - dp.x) * 0.12, -2.5, 2.5);
        const lookAheadZ = THREE.MathUtils.clamp((this.cursorWorld.z - dp.z) * 0.12, -2.0, 2.0);
        const targetFocus = new THREE.Vector3(
          THREE.MathUtils.clamp(dp.x + lookAheadX, -maxFocusX, maxFocusX),
          0.5,
          THREE.MathUtils.clamp(dp.z + lookAheadZ, -maxFocusZ, maxFocusZ)
        );
        this.camFocus.lerp(targetFocus, 1 - Math.exp(-8 * dt));
      }
    }

    if (!Number.isFinite(this.camFocus.x) || !Number.isFinite(this.camFocus.z)) {
      this.camFocus.set(this.currentLevel.spawn.x, 0.5, this.currentLevel.spawn.z);
    }

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.9);
    const sx = (Math.random() - 0.5) * this.shakeIntensity * 1.4;
    const sy = (Math.random() - 0.5) * this.shakeIntensity * 1.4;

    const aspect = this.camera.aspect || 1;
    // Adapt camera distance cleanly across portrait phones, tablets, and ultra-wide landscape phones
    let distScale = 1.0;
    if (aspect < 0.85) {
      distScale = THREE.MathUtils.clamp(0.88 / Math.max(0.38, aspect), 1.05, 1.56);
    } else if (aspect < 1.35) {
      distScale = THREE.MathUtils.lerp(1.12, 1.04, (aspect - 0.85) / 0.50);
    } else if (aspect > 1.9) {
      distScale = THREE.MathUtils.clamp(1.0 + (aspect - 1.9) * 0.16, 1.0, 1.12);
    }

    this.camera.position.set(
      this.camFocus.x + sx,
      (this.screen === 'title' ? 14.5 : 16.5) * distScale + sy,
      this.camFocus.z + (this.screen === 'title' ? 21.5 : 19.5) * distScale
    );
    this.camera.lookAt(this.camFocus.x, this.screen === 'title' ? 1.5 : 1.0, this.camFocus.z);

    // Move directional shadow frustum with focus
    this.dirLight.position.set(this.camFocus.x + 14, 28, this.camFocus.z + 16);
    this.dirLight.target.position.copy(this.camFocus);
  }

  private projectScreen(wx: number, wy: number, wz: number): { x: number; y: number; onScreen: boolean } {
    const v = new THREE.Vector3(wx, wy, wz);
    v.project(this.camera);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) {
      return { x: w * 0.5, y: h * 0.5, onScreen: true };
    }
    const behind = v.z >= 1;
    const ndcX = behind ? -v.x : v.x;
    const ndcY = behind ? -v.y : v.y;
    const x = (ndcX * 0.5 + 0.5) * w;
    const y = (-ndcY * 0.5 + 0.5) * h;
    const onScreen = !behind && x >= 10 && x <= w - 10 && y >= 10 && y <= h - 10;
    return { x, y, onScreen };
  }

  getHudSnapshot(): HudSnapshot {
    let targetScreenPos: { x: number; y: number; onScreen: boolean } | null = null;
    let targetLabel = t('targetLoot');
    const isArena = Boolean(this.currentLevel.isArena);
    const enemiesAliveList = this.enemyList.filter((e) => e.alive);
    const enemiesAlive = enemiesAliveList.length + (this.boss && !this.boss.defeated ? 1 : 0);

    if (isArena) {
      if (this.boss && !this.boss.defeated) {
        const bp = this.boss.rb.translation();
        targetScreenPos = this.projectScreen(bp.x, 2.5, bp.z);
        targetLabel = t('bossMech');
      } else if (enemiesAliveList.length > 0 && this.droneRb) {
        const dp = this.droneRb.translation();
        let closest = enemiesAliveList[0];
        let bestD = Infinity;
        for (const en of enemiesAliveList) {
          const ep = en.rb.translation();
          const d = Math.hypot(ep.x - dp.x, ep.z - dp.z);
          if (d < bestD) {
            bestD = d;
            closest = en;
          }
        }
        const ep = closest.rb.translation();
        targetScreenPos = this.projectScreen(ep.x, 1.8, ep.z);
        targetLabel = t('enemiesLabel');
      }
    } else {
      const target = this.lootList.find((l) => l.isTarget && !l.extracted);
      if (target) {
        const lp = target.rb.translation();
        targetScreenPos = this.projectScreen(lp.x, lp.y + 1.2, lp.z);
      } else if (this.boss && !this.boss.defeated) {
        const bp = this.boss.rb.translation();
        targetScreenPos = this.projectScreen(bp.x, 2.5, bp.z);
        targetLabel = t('bossMech');
      }
    }

    const portalScreenPos = isArena
      ? null
      : this.projectScreen(
          this.currentLevel.portal.x,
          0.8,
          this.currentLevel.portal.z
        );

    const activePowerups: ActivePowerupSnap[] = [];
    for (const key of ['magnet', 'shield', 'turbo'] as const) {
      const rem = this.powerupTimers[key];
      if (rem > 0) {
        activePowerups.push({
          type: key,
          label: tPowerup(key).short,
          remainingSec: rem,
          maxSec: POWERUP_DURATIONS[key],
        });
      }
    }

    const popups: WorldPopupSnap[] = [];
    for (const p of this.worldPopups) {
      const pos = this.projectScreen(p.wx, p.wy, p.wz);
      if (!pos.onScreen) continue;
      const tNorm = p.age / p.maxAge;
      const popIn = tNorm < 0.16 ? 0.55 + (tNorm / 0.16) * 0.65 : Math.max(0.88, 1.2 - (tNorm - 0.16) * 0.35);
      const opacity = tNorm > 0.65 ? Math.max(0, 1 - (tNorm - 0.65) / 0.35) : 1;
      popups.push({
        id: p.id,
        x: pos.x,
        y: pos.y,
        text: p.text,
        color: p.color,
        scale: p.baseScale * popIn,
        opacity,
      });
    }

    const comboMeta = this.getComboMeta(this.combo);
    const curStats = getPlayerStats(this.save);

    return {
      screen: this.screen,
      levelId: this.currentLevel.id,
      levelTitle: tLevelTitle(this.currentLevel.id, this.currentLevel.title),
      endless: Boolean(this.currentLevel.endless),
      arena: isArena,
      wave: this.wave,
      enemiesAlive,
      armor: this.armor,
      maxArmor: this.maxArmor,
      timeRemaining: this.timeRemaining,
      runCash: this.runCash,
      combo: this.combo,
      comboTitle: comboMeta ? comboMeta.title : null,
      comboTimer: this.comboTimer,
      comboTimerMax: this.getComboWindowSec(),
      targetsExtracted: this.targetsExtracted,
      targetsTotal: this.targetsTotal,
      tetheredLabel: this.tetheredLoot ? this.tetheredLoot.label : null,
      tetheredWeight: this.tetheredLoot ? this.tetheredLoot.weightClass : null,
      pulseCooldownRatio: Math.max(0, this.pulseCooldown / Math.max(0.1, curStats.pulseCooldownSec)),
      pulseCooldownSec: Math.max(0, this.pulseCooldown),
      boostRatio: this.boostEnergy,
      bannerText: this.bannerText,
      boss: this.boss
        ? {
            name: this.boss.cfg.name,
            armorPlates: this.boss.armorPlatesLeft,
            maxArmorPlates: this.boss.maxArmorPlates,
            coreHp: this.boss.coreHp,
            maxCoreHp: this.boss.maxCoreHp,
            defeated: this.boss.defeated,
          }
        : null,
      guide: this.buildActiveGuideSnap(),
      powerups: activePowerups,
      targetLabel,
      targetScreenPos,
      portalScreenPos,
      popups,
    };
  }

  public dismissGuide(): void {
    if (this.onboardingStep > 0) {
      this.onboardingStep = 0;
      this.seenTips.add('onboarding_done');
    }
    this.activeTip = null;
    this.activeTipTimer = 0;
  }

  private showTip(key: string, title: string, body: string, accent: GuideSnap['accent'], duration = 4.8): void {
    if (this.seenTips.has(key)) return;
    this.seenTips.add(key);
    this.activeTip = {
      kind: 'tip',
      step: 0,
      title,
      body,
      accent,
    };
    this.activeTipTimer = duration;
  }

  private updateGuides(dt: number): void {
    this.levelElapsed += dt;
    if (this.activeTipTimer > 0) {
      this.activeTipTimer -= dt;
      if (this.activeTipTimer <= 0) {
        this.activeTip = null;
      }
    }

    if (!this.droneRb) return;
    const dp = this.droneRb.translation();

    // Level 1 step-by-step onboarding progression
    if (this.onboardingStep > 0) {
      this.onboardingTimer += dt;
      const movedDist = Math.hypot(dp.x - this.currentLevel.spawn.x, dp.z - this.currentLevel.spawn.z);
      if (this.onboardingStep === 1 && (movedDist > 2.2 || this.onboardingTimer > 5.0 || this.hasTetheredOnce)) {
        this.onboardingStep = 2;
        this.onboardingTimer = 0;
      } else if (this.onboardingStep === 2 && (this.hasTetheredOnce || this.onboardingTimer > 8.5)) {
        this.onboardingStep = 3;
        this.onboardingTimer = 0;
      } else if (this.onboardingStep === 3 && (this.hasFlungOnce || this.onboardingTimer > 8.5)) {
        this.onboardingStep = 4;
        this.onboardingTimer = 0;
      } else if (this.onboardingStep === 4 && (this.hasPulsedOnce || this.onboardingTimer > 6.5)) {
        this.onboardingStep = 0;
        this.seenTips.add('onboarding_done');
      }
      return;
    }

    if (this.activeTip) return;

    // Contextual callout: Boss Mech weak points & core phase
    if (this.boss && !this.boss.defeated) {
      if (this.boss.armorPlatesLeft === 0 && !this.seenTips.has('boss_core')) {
        this.showTip(
          'boss_core',
          t('tipBossCoreTitle'),
          t('tipBossCoreBody'),
          'cyan',
          5.0
        );
        return;
      }
      if (!this.seenTips.has('boss_armor') && this.levelElapsed > 1.0) {
        this.showTip(
          'boss_armor',
          t('tipBossArmorTitle'),
          t('tipBossArmorBody'),
          'gold',
          5.6
        );
        return;
      }
    }

    // Contextual callout: Tactical Powerups
    if (!this.seenTips.has('powerup') && this.powerupList.length > 0) {
      for (const pu of this.powerupList) {
        if (pu.collected) continue;
        if (Math.hypot(pu.x - dp.x, pu.z - dp.z) < 9.5) {
          this.showTip(
            'powerup',
            t('tipPowerupTitle'),
            t('tipPowerupBody'),
            'cyan',
            4.6
          );
          return;
        }
      }
    }

    // Contextual callout: Explosive Barrels
    if (!this.seenTips.has('barrel')) {
      for (const l of this.lootList) {
        if (!l.isExplosive || l.exploded || l.extracted) continue;
        const lp = l.rb.translation();
        if (this.tetheredLoot === l || Math.hypot(lp.x - dp.x, lp.z - dp.z) < 8.5) {
          this.showTip(
            'barrel',
            t('tipBarrelTitle'),
            t('tipBarrelBody'),
            'orange',
            4.8
          );
          return;
        }
      }
    }

    // Contextual callout: Magnetic Conveyor Belts
    if (!this.seenTips.has('conveyor') && this.conveyorList.length > 0) {
      for (const conv of this.conveyorList) {
        const dist = Math.hypot(dp.x - conv.x, dp.z - conv.z);
        if (dist < Math.max(conv.w, conv.d) * 0.55 + 3.2) {
          this.showTip(
            'conveyor',
            t('tipConveyorTitle'),
            t('tipConveyorBody'),
            'blue',
            4.6
          );
          return;
        }
      }
    }
  }

  private buildActiveGuideSnap(): GuideSnap | null {
    if (this.onboardingStep === 1) {
      return {
        kind: 'onboarding',
        step: 1,
        title: t('guideFlyTitle'),
        body: t('guideFlyBody'),
        accent: 'blue',
      };
    }
    if (this.onboardingStep === 2) {
      return {
        kind: 'onboarding',
        step: 2,
        title: t('guideTetherTitle'),
        body: t('guideTetherBody'),
        accent: 'cyan',
      };
    }
    if (this.onboardingStep === 3) {
      return {
        kind: 'onboarding',
        step: 3,
        title: t('guideFlingTitle'),
        body: t('guideFlingBody'),
        accent: 'gold',
      };
    }
    if (this.onboardingStep === 4) {
      return {
        kind: 'onboarding',
        step: 4,
        title: t('guidePulseTitle'),
        body: t('guidePulseBody'),
        accent: 'orange',
      };
    }
    return this.activeTip;
  }

  getDebugState() {
    const dp = this.droneRb ? this.droneRb.translation() : { x: 0, y: 0, z: 0 };
    const px = Number.isFinite(dp.x) ? Math.round(dp.x * 100) / 100 : 0;
    const py = Number.isFinite(dp.y) ? Math.round(dp.y * 100) / 100 : 0;
    const pz = Number.isFinite(dp.z) ? Math.round(dp.z * 100) / 100 : 0;
    const bp = this.boss && !this.boss.defeated ? this.boss.rb.translation() : null;
    const activePowerups = (['magnet', 'shield', 'turbo'] as const).filter(
      (k) => this.powerupTimers[k] > 0
    );
    return {
      screen: (this.screen === 'paused' ? 'playing' : this.screen) as 'title' | 'playing' | 'gameover',
      score: this.runCash,
      lives: Math.ceil(this.armor),
      levelId: this.currentLevel.id,
      timeRemaining: Math.round(this.timeRemaining * 10) / 10,
      targetsExtracted: this.targetsExtracted,
      targetsTotal: this.targetsTotal,
      combo: this.combo,
      maxCombo: this.maxComboReached,
      explosiveBarrelsLeft: this.lootList.filter((l) => l.isExplosive && !l.exploded && !l.extracted).length,
      conveyorsCount: this.conveyorList.length,
      arena: Boolean(this.currentLevel.isArena),
      wave: this.wave,
      enemiesAlive:
        this.enemyList.filter((e) => e.alive).length + (this.boss && !this.boss.defeated ? 1 : 0),
      powerupsOnField: this.powerupList.filter((p) => !p.collected).length,
      activePowerups,
      boss: this.boss
        ? {
            armorPlates: this.boss.armorPlatesLeft,
            coreHp: this.boss.coreHp,
            defeated: this.boss.defeated,
            x: bp ? Math.round(bp.x * 100) / 100 : this.boss.cfg.x,
            z: bp ? Math.round(bp.z * 100) / 100 : this.boss.cfg.z,
          }
        : null,
      player: {
        x: px,
        y: py,
        z: pz,
        armor: Math.round(this.armor),
        maxArmor: this.maxArmor,
        tethered: Boolean(this.tetheredLoot),
        tetheredLabel: this.tetheredLoot ? this.tetheredLoot.label : null,
      },
    };
  }

  /** Which "continue" reward ads the just-finished run may offer. */
  getContinueOptions(): { canRevive: boolean; canAddTime: boolean; failKind: 'armor' | 'time' | null } {
    const ended = this.screen === 'gameover';
    const kind = ended ? this.lastFailKind : null;
    return {
      failKind: kind,
      canRevive: kind === 'armor' && this.revivesUsed === 0,
      canAddTime: kind === 'time' && this.timeExtensionsUsed === 0 && !this.currentLevel.isArena,
    };
  }

  /** Resumes a failed run after a reward ad: revive with half armor, or add extra time. */
  continueRun(kind: 'revive' | 'time'): boolean {
    const opts = this.getContinueOptions();
    if (kind === 'revive' && !opts.canRevive) return false;
    if (kind === 'time' && !opts.canAddTime) return false;
    if (kind === 'revive') {
      this.revivesUsed++;
      this.armor = Math.max(1, Math.round(this.maxArmor * (this.currentLevel.isArena ? 1 : REVIVE_ARMOR_RATIO)));
      this.invulnTimer = 2.5;
      this.powerupTimers.shield = Math.max(this.powerupTimers.shield, 4);
      this.showBanner(t('bannerRevived'));
    } else {
      this.timeExtensionsUsed++;
      this.timeRemaining = EXTRA_TIME_SEC;
      this.showBanner(t('bannerTimeAdded', { n: EXTRA_TIME_SEC }));
    }
    this.lastFailKind = null;
    // A failed run banks nothing in the world itself; main.ts reverses what it banked.
    this.screen = 'playing';
    audio.play('combo');
    return true;
  }

  /** Reward ad "Power Pack": Overcharge Magnet + Energy Shield + Turbo, and a cracked boss plate. */
  grantPowerPack(): void {
    this.powerupTimers.magnet = Math.max(this.powerupTimers.magnet, POWER_PACK_SEC);
    this.powerupTimers.shield = Math.max(this.powerupTimers.shield, POWER_PACK_SEC);
    this.powerupTimers.turbo = Math.max(this.powerupTimers.turbo, POWER_PACK_SEC);
    this.boostEnergy = 1;
    this.boostLockout = false;
    if (this.boss && !this.boss.defeated) {
      const bp = this.boss.rb.translation();
      this.damageBoss(1, bp.x, bp.z, true);
    }
    this.showBanner(t('bannerPowerPack'));
    audio.play('combo');
  }

  getCurrentLevelId(): string {
    return this.currentLevel.id;
  }

  teleportPlayer(x: number, z: number): void {
    if (!this.droneRb) return;
    const halfW = Math.max(2, this.currentLevel.arenaWidth * 0.5 - 0.8);
    const halfD = Math.max(2, this.currentLevel.arenaDepth * 0.5 - 0.8);
    const cx = THREE.MathUtils.clamp(x, -halfW, halfW);
    const cz = THREE.MathUtils.clamp(z, -halfD, halfD);
    this.droneRb.setTranslation({ x: cx, y: 1.85, z: cz }, true);
    this.droneRb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }

  private pointToSegmentDist(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): number {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 0.0001) return Math.hypot(px - x1, pz - z1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
    return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
  }

  private segmentsIntersect(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    cx: number,
    cz: number,
    dx: number,
    dz: number
  ): boolean {
    const ccw = (p1x: number, p1z: number, p2x: number, p2z: number, p3x: number, p3z: number) =>
      (p3z - p1z) * (p2x - p1x) > (p2z - p1z) * (p3x - p1x);
    return (
      ccw(ax, az, cx, cz, dx, dz) !== ccw(bx, bz, cx, cz, dx, dz) &&
      ccw(ax, az, bx, bz, cx, cz) !== ccw(ax, az, bx, bz, dx, dz)
    );
  }
}
