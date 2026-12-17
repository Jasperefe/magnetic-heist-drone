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
import { HudOverlay, type AdUiState, type RewardKind } from './ui/HudOverlay';
import { TouchControls } from './ui/touchControls';
import { ads } from './ads';
import { t } from './i18n/translations';
import {
  adCashReward,
  dailyBonusAmount,
  dayStamp,
  FAIL_KEEP_RATIO,
  FREE_UPGRADES_PER_DAY,
  SKIP_LEVEL_AFTER_FAILS,
} from './game/economy';
import type { UpgradeKey, SkinId } from './types';

const LANG_PLATFORM_KEY = 'magnetic_heist_lang';

declare global {
  interface Window {
    __mhdLoading?: { set: (v: number) => void; done: () => void; fail: (msg?: string) => void };
  }
}

// Loading screen progress (index.html): 0–30% while the code downloads, 30–92% for models/textures.
THREE.DefaultLoadingManager.onProgress = (_url, loaded, total) => {
  if (total > 0) window.__mhdLoading?.set(0.3 + 0.62 * (loaded / total));
};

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
  let touch: TouchControls | null = null;

  // ── Reward / ad session state ────────────────────────────────────────────
  let lastSummary: RunSummary | null = null;
  let doubleUsed = false;
  let keepUsed = false;
  let powerPackPending = false;
  let failStreak = { levelId: '', count: 0 };
  let lastCashAdAt = 0;
  const CASH_AD_COOLDOWN_MS = 120_000;

  const isCampaign = (s: RunSummary) => !s.arena && !s.endless;

  const handleRunEnd = (summary: RunSummary) => {
    // Failed campaign heists keep only part of the loot; a reward ad can recover the rest.
    const banked =
      !summary.won && isCampaign(summary) ? Math.round(summary.totalEarned * FAIL_KEEP_RATIO) : summary.totalEarned;
    meta.data.cash += banked;
    const cont = world.getContinueOptions();
    summary = { ...summary, bankedCash: banked, failKind: cont.failKind, canRevive: cont.canRevive, canAddTime: cont.canAddTime };
    if (isCampaign(summary)) {
      if (summary.won) failStreak = { levelId: '', count: 0 };
      else failStreak = failStreak.levelId === summary.levelId ? { levelId: summary.levelId, count: failStreak.count + 1 } : { levelId: summary.levelId, count: 1 };
    }
    doubleUsed = false;
    keepUsed = false;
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
    lastSummary = enrichedSummary;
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
    lastSummary = null;
    if (powerPackPending) {
      powerPackPending = false;
      world.grantPowerPack();
    }
    hud.showSummary(null, meta.data, 'playing');
    setTouchControls(true);
  };

  /** Shows an interstitial (if pacing allows) at a natural break, then continues. */
  const afterBreak = (fn: () => void) => {
    if (ads.busy) return;
    void ads.maybeInterstitial(meta.data.completedLevels.length).then(fn);
  };

  const nextLevelAfter = (levelId: string) => {
    const idx = HEIST_LEVELS.findIndex((l) => l.id === levelId);
    return idx >= 0 && idx + 1 < HEIST_LEVELS.length ? HEIST_LEVELS[idx + 1] : null;
  };

  const getAdState = (): AdUiState => {
    const today = dayStamp();
    const dailyDay = meta.dailyBonusDay(today);
    const s = lastSummary;
    const next = s ? nextLevelAfter(s.levelId) : null;
    return {
      enabled: ads.enabled,
      doubleUsed,
      keepUsed,
      powerPackPending,
      skipAvailable: Boolean(
        s && !s.won && isCampaign(s) && failStreak.levelId === s.levelId && failStreak.count >= SKIP_LEVEL_AFTER_FAILS &&
          next && !isLevelUnlocked(meta.data, next.id)
      ),
      dailyDay,
      dailyAmount: dailyBonusAmount(meta.data, dailyDay ?? 1),
      dailyNextDay: Math.min(7, meta.data.dailyStreak + 1),
      adCash: adCashReward(meta.data),
      cashAdReady: Date.now() - lastCashAdAt > CASH_AD_COOLDOWN_MS,
      freeUpgradesLeft: meta.freeUpgradesLeft(today, FREE_UPGRADES_PER_DAY),
    };
  };

  const showUpdatedSummary = (patch: Partial<RunSummary>) => {
    if (!lastSummary) return;
    lastSummary = { ...lastSummary, ...patch };
    hud.showSummary(lastSummary, meta.data, 'gameover');
  };

  const handleReward = async (kind: RewardKind, arg?: string) => {
    const ok = await ads.showRewarded();
    if (!ok) {
      hud.toast(t('adUnavailable'), false);
      hud.refreshModal(meta.data);
      return;
    }
    let msg = t('rewardGot');
    switch (kind) {
      case 'revive':
      case 'time': {
        // Undo what this failed run banked; the resumed run will pay out again when it ends.
        if (lastSummary) meta.data.cash = Math.max(0, meta.data.cash - (lastSummary.bankedCash ?? 0));
        if (world.continueRun(kind === 'revive' ? 'revive' : 'time')) {
          lastSummary = null;
          hud.showSummary(null, meta.data, 'playing');
          setTouchControls(true);
          void meta.saveNow();
          return;
        }
        break;
      }
      case 'double': {
        const b = lastSummary?.bankedCash ?? 0;
        meta.addCash(b);
        doubleUsed = true;
        showUpdatedSummary({ bankedCash: b * 2 });
        break;
      }
      case 'keepLoot': {
        const s = lastSummary;
        if (s) {
          meta.addCash(s.totalEarned - (s.bankedCash ?? 0));
          keepUsed = true;
          showUpdatedSummary({ bankedCash: s.totalEarned });
        }
        break;
      }
      case 'skip': {
        const next = lastSummary ? nextLevelAfter(lastSummary.levelId) : null;
        if (next && !meta.data.unlockedLevels.includes(next.id)) {
          meta.data.unlockedLevels.push(next.id);
          void meta.saveNow();
        }
        failStreak = { levelId: '', count: 0 };
        msg = t('levelSkipped');
        showUpdatedSummary({});
        break;
      }
      case 'powerPack':
        powerPackPending = true;
        msg = t('powerPackReady');
        hud.refreshModal(meta.data);
        break;
      case 'cash':
        meta.addCash(adCashReward(meta.data));
        lastCashAdAt = Date.now();
        hud.refreshModal(meta.data);
        break;
      case 'freeUpgrade':
        if (arg && meta.grantFreeUpgrade(arg as UpgradeKey, dayStamp(), FREE_UPGRADES_PER_DAY)) {
          world.updateSaveRef(meta.data);
        }
        hud.refreshModal(meta.data);
        break;
      case 'skinAd': {
        const res = arg ? meta.addSkinAdView(arg as SkinId) : false;
        if (res === 'unlocked') {
          world.updateSaveRef(meta.data);
          world.rebuildDroneSkin(arg as SkinId);
          msg = t('skinUnlockedAds');
        }
        hud.refreshModal(meta.data);
        break;
      }
      case 'dailyDouble': {
        const today = dayStamp();
        const day = meta.dailyBonusDay(today);
        if (day !== null) meta.claimDaily(today, dailyBonusAmount(meta.data, day) * 2);
        hud.refreshModal(meta.data);
        break;
      }
    }
    audio.play('cash');
    hud.toast(msg);
  };

  hud = new HudOverlay(overlayEl, {
    onStartHeist: (levelId) => startHeist(levelId),
    onRetry: () => afterBreak(() => startHeist(world.getCurrentLevelId(), true)),
    onNextMission: () =>
      afterBreak(() => {
        const idx = HEIST_LEVELS.findIndex((l) => l.id === world.getCurrentLevelId());
        if (idx < 0) return;
        const next = HEIST_LEVELS[(idx + 1) % HEIST_LEVELS.length];
        if (isLevelUnlocked(meta.data, next.id)) {
          startHeist(next.id);
        }
      }),
    onReturnTitle: () =>
      afterBreak(() => {
        lastSummary = null;
        world.loadLevel(meta.data.selectedLevelId, 'title');
        hud.showSummary(null, meta.data, 'title');
        setTouchControls(false);
      }),
    onReward: (kind, arg) => void handleReward(kind, arg),
    onClaimDaily: () => {
      const today = dayStamp();
      const day = meta.dailyBonusDay(today);
      if (day === null) return;
      meta.claimDaily(today, dailyBonusAmount(meta.data, day));
      hud.toast(t('rewardGot'));
      hud.refreshModal(meta.data);
    },
    getAdState,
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
      touch?.relabel();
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

  // On-screen joystick/buttons where Pillowfort's touch gamepad isn't available (e.g. GameDistribution).
  touch = TouchControls.shouldUse() ? new TouchControls(document.getElementById('game-root') ?? document.body) : null;

  let pausedForAd = false;
  ads.init({
    onAdStart: () => {
      pausedForAd = world.screen === 'playing';
      if (pausedForAd) world.setPaused(true);
      audio.setAdMute(true);
    },
    onAdEnd: () => {
      audio.setAdMute(false);
      if (pausedForAd && world.screen === 'paused') world.setPaused(false);
      pausedForAd = false;
    },
  });

  setTouchControls(false);
  world.step(1 / 60, true);
  hud.update(world.getHudSnapshot(), meta.data);

  const timer = new THREE.Timer();
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    timer.update(now);
    const dt = Math.min(0.05, timer.getDelta());
    world.step(dt, true);
    const snap = world.getHudSnapshot();
    hud.update(snap, meta.data);
    touch?.setVisible(world.screen === 'playing' && !hud.isModalOpen());
    touch?.setStatus(snap.boostRatio, snap.pulseCooldownSec, snap.pulseCooldownRatio);
  };
  requestAnimationFrame(loop);
  // Hide the loading screen once the first frame (title screen) has been drawn.
  requestAnimationFrame(() => requestAnimationFrame(() => window.__mhdLoading?.done()));
}

bootstrap().catch((err) => {
  console.error(err);
  window.__mhdLoading?.fail();
});
