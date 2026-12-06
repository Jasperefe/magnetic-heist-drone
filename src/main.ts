import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { loadAllAssets } from './assets';
import { audio } from './audio';
import { HeistWorld } from './game/HeistWorld';
import { isLevelUnlocked, MetaStore, unlockNextLevel } from './game/meta';
import { applyStoredLanguageIfValid, getLanguage } from './i18n/translations';
import { HEIST_LEVELS, getLevelById } from './levels/heistLevels';
import { setTouchControls, storageGet, storageSet } from './platform';
import type { RunSummary } from './types';
import { HudOverlay } from './ui/HudOverlay';

const LANG_PLATFORM_KEY = 'magnetic_heist_lang';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const overlayEl = document.getElementById('hud-overlay');
  if (!canvas || !overlayEl) return;

  const meta = new MetaStore();
  const [, assets, , , storedLang] = await Promise.all([
    RAPIER.init(),
    loadAllAssets(),
    meta.load(),
    document.fonts.ready,
    storageGet<string | null>(LANG_PLATFORM_KEY, null),
  ]);
  applyStoredLanguageIfValid(storedLang);
  audio.init(meta.data.muted);

  let world: HeistWorld;
  let hud: HudOverlay;

  const handleRunEnd = (summary: RunSummary) => {
    meta.data.cash += summary.totalEarned;
    let newlyUnlockedLevelTitle: string | null = null;

    if (summary.arena) {
      meta.data.arenaBestScore = Math.max(meta.data.arenaBestScore, summary.totalEarned);
      meta.data.arenaBestWave = Math.max(meta.data.arenaBestWave, summary.waveReached);
    } else if (summary.endless) {
      meta.data.survivalBestScore = Math.max(meta.data.survivalBestScore, summary.totalEarned);
      meta.data.survivalBestWave = Math.max(meta.data.survivalBestWave, summary.waveReached);
    }

    if (summary.won && !summary.arena) {
      if (!summary.endless) {
        const prev = meta.data.bestLevelCash[summary.levelId] ?? 0;
        meta.data.bestLevelCash[summary.levelId] = Math.max(prev, summary.totalEarned);
      }
      const unlockedId = unlockNextLevel(meta.data, summary.levelId);
      if (unlockedId) {
        newlyUnlockedLevelTitle = getLevelById(unlockedId).title;
      }
    }

    const enrichedSummary: RunSummary = { ...summary, newlyUnlockedLevelTitle };
    void meta.saveNow();
    setTouchControls(false);
    hud.showSummary(enrichedSummary, meta.data);
  };

  const togglePause = () => {
    if (hud.isModalOpen()) {
      hud.closeModal(meta.data);
      return;
    }
    if (world.screen === 'playing') {
      world.setPaused(true);
      setTouchControls(false);
    } else if (world.screen === 'paused') {
      (document.activeElement as HTMLElement | null)?.blur?.();
      world.setPaused(false);
      setTouchControls(true);
    }
  };

  world = new HeistWorld(canvas, assets, meta.data, handleRunEnd, togglePause);

  const startHeist = (levelId: string, forceDebug = false) => {
    const resolvedId =
      forceDebug || isLevelUnlocked(meta.data, levelId) ? levelId : meta.data.selectedLevelId;
    audio.unlock();
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (isLevelUnlocked(meta.data, resolvedId) && HEIST_LEVELS.some((l) => l.id === resolvedId)) {
      meta.data.selectedLevelId = resolvedId;
      void meta.saveNow();
    }
    world.updateSaveRef(meta.data);
    world.loadLevel(resolvedId, 'playing');
    hud.showSummary(null, meta.data, 'playing');
    setTouchControls(true);
  };

  hud = new HudOverlay(overlayEl, {
    onStartHeist: (levelId) => startHeist(levelId),
    onRetry: () => startHeist(world.getCurrentLevelId(), true),
    onNextMission: () => {
      const idx = HEIST_LEVELS.findIndex((l) => l.id === world.getCurrentLevelId());
      if (idx < 0) return;
      const next = HEIST_LEVELS[(idx + 1) % HEIST_LEVELS.length];
      if (isLevelUnlocked(meta.data, next.id)) {
        startHeist(next.id);
      }
    },
    onReturnTitle: () => {
      world.loadLevel(meta.data.selectedLevelId, 'title');
      hud.showSummary(null, meta.data, 'title');
      setTouchControls(false);
    },
    onTogglePause: togglePause,
    onToggleMute: () => {
      meta.data.muted = !meta.data.muted;
      audio.setMuted(meta.data.muted);
      void meta.saveNow();
      hud.refreshModal(meta.data);
    },
    onBuyUpgrade: (key) => {
      if (meta.buyUpgrade(key)) {
        audio.play('cash');
        world.updateSaveRef(meta.data);
        hud.refreshModal(meta.data);
      }
    },
    onTogglePerk: (perkId) => {
      const res = meta.buyOrTogglePerk(perkId);
      if (res) {
        audio.play(res === 'bought' ? 'cash' : 'ui_click');
        world.updateSaveRef(meta.data);
        hud.refreshModal(meta.data);
      }
    },
    onSelectSkin: (skinId) => {
      if (meta.selectOrBuySkin(skinId)) {
        world.updateSaveRef(meta.data);
        world.rebuildDroneSkin(skinId);
        hud.refreshModal(meta.data);
      }
    },
    onSelectLevel: () => {
      hud.refreshModal(meta.data);
    },
    onDismissGuide: () => {
      world.dismissGuide();
    },
    onLanguageChange: () => {
      void storageSet(LANG_PLATFORM_KEY, getLanguage());
      world.clearBanner();
    },
  });

  // Expose window.game for automated testing and deterministic sim()
  window.game = {
    get state() {
      return world.getDebugState();
    },
    sim(seconds: number) {
      const steps = Math.max(1, Math.round(seconds * 60));
      for (let i = 0; i < steps; i++) {
        world.step(1 / 60, i === steps - 1);
      }
      hud.update(world.getHudSnapshot(), meta.data);
    },
    pause() {
      if (world.screen === 'playing') {
        world.setPaused(true);
        setTouchControls(false);
      }
    },
    resume() {
      if (world.screen === 'paused') {
        world.setPaused(false);
        setTouchControls(true);
      }
    },
    startLevel(levelId?: string) {
      startHeist(levelId ?? meta.data.selectedLevelId, true);
    },
    teleportPlayer(x: number, z: number) {
      world.teleportPlayer(x, z);
    },
  };

  setTouchControls(false);
  world.step(1 / 60, true);
  hud.update(world.getHudSnapshot(), meta.data);

  const timer = new THREE.Timer();
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    timer.update(now);
    const dt = Math.min(0.05, timer.getDelta());
    world.step(dt, true);
    hud.update(world.getHudSnapshot(), meta.data);
  };
  requestAnimationFrame(loop);
}

void bootstrap();
