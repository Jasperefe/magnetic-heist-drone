// Ad layer for Magnetic Heist Drone.
//
// Providers:
//   • GameDistribution — when the GD HTML5 SDK is on the page (index.html of the GD build sets
//     window.GD_OPTIONS and forwards its events to window.__mhdAdEvent).
//   • Mock — add ?ads=mock (or ?ads=mock-fail) to the URL to test every ad flow without a network.
//   • None — Pillowfort / GitHub Pages: reward buttons are hidden and nothing is shown.
//
// GameDistribution rules followed here: ads only after a player tap and outside gameplay, game paused
// and muted while an ad plays, rewards granted only after SDK_REWARDED_WATCH_COMPLETE.

type Provider = 'gd' | 'mock' | 'none';

interface GdSdk {
  showAd: (type?: string) => Promise<unknown>;
  preloadAd?: (type: string) => Promise<unknown>;
}

declare global {
  interface Window {
    gdsdk?: GdSdk;
    GD_OPTIONS?: unknown;
    __mhdAdEvent?: (name: string) => void;
  }
}

export interface AdHooks {
  /** Pause gameplay and mute audio. */
  onAdStart: () => void;
  /** Resume and restore audio. */
  onAdEnd: () => void;
}

/** Minimum time between two interstitials, and between a reward ad and the next interstitial. */
const INTERSTITIAL_GAP_MS = 150_000;
/** New players see no interstitials until they have cleared this many heists. */
const INTERSTITIAL_FREE_LEVELS = 3;

class AdManager {
  private provider: Provider = 'none';
  private hooks: AdHooks | null = null;
  private pauseDepth = 0;
  private rewardFlag = false;
  private lastAdAt = 0;
  private sessionStart = Date.now();
  busy = false;

  init(hooks: AdHooks): void {
    this.hooks = hooks;
    const q = new URLSearchParams(location.search).get('ads');
    if (q === 'mock' || q === 'mock-fail') this.provider = 'mock';
    else if (window.GD_OPTIONS) this.provider = 'gd';
    // Events from the GameDistribution SDK (wired in the GD build's index.html).
    window.__mhdAdEvent = (name: string) => {
      if (name === 'SDK_GAME_PAUSE') this.pause();
      else if (name === 'SDK_GAME_START') this.resume();
      else if (name === 'SDK_REWARDED_WATCH_COMPLETE') this.rewardFlag = true;
      else if (name === 'SDK_READY') this.preloadRewarded();
    };
  }

  /** True when reward ads can be offered at all on this platform. */
  get enabled(): boolean {
    return this.provider !== 'none';
  }

  private pause(): void {
    if (this.pauseDepth++ === 0) this.hooks?.onAdStart();
  }

  private resume(): void {
    if (this.pauseDepth === 0) return;
    if (--this.pauseDepth === 0) this.hooks?.onAdEnd();
  }

  private sdk(): GdSdk | null {
    const s = window.gdsdk;
    return s && typeof s.showAd === 'function' ? s : null;
  }

  private preloadRewarded(): void {
    const s = this.sdk();
    if (s?.preloadAd) s.preloadAd('rewarded').catch(() => undefined);
  }

  /** Shows a reward ad. Resolves true only if the player watched it to the end. */
  async showRewarded(): Promise<boolean> {
    if (this.busy || this.provider === 'none') return false;
    this.busy = true;
    this.rewardFlag = false;
    this.pause();
    try {
      if (this.provider === 'mock') {
        const ok = await mockAd('REWARD AD', new URLSearchParams(location.search).get('ads') !== 'mock-fail');
        this.rewardFlag = ok;
      } else {
        const s = this.sdk();
        if (!s) return false;
        await s.showAd('rewarded');
        // The completion event can arrive just after the promise settles.
        const t0 = Date.now();
        while (!this.rewardFlag && Date.now() - t0 < 1200) await sleep(100);
      }
      if (this.rewardFlag) this.lastAdAt = Date.now();
      return this.rewardFlag;
    } catch {
      return false;
    } finally {
      this.resume();
      this.busy = false;
      this.preloadRewarded();
    }
  }

  /**
   * Shows an interstitial at a natural break (after a heist, on Next / Retry / Menu) if pacing allows.
   * Always resolves; the caller continues afterwards whether or not an ad ran.
   */
  async maybeInterstitial(levelsCompleted: number): Promise<void> {
    if (this.busy || this.provider === 'none') return;
    if (levelsCompleted < INTERSTITIAL_FREE_LEVELS) return;
    const now = Date.now();
    const since = this.lastAdAt ? now - this.lastAdAt : now - this.sessionStart;
    if (since < INTERSTITIAL_GAP_MS) return;
    this.busy = true;
    this.pause();
    try {
      if (this.provider === 'mock') await mockAd('INTERSTITIAL', true);
      else await this.sdk()?.showAd();
      this.lastAdAt = Date.now();
    } catch {
      /* no fill — carry on */
    } finally {
      this.resume();
      this.busy = false;
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Test-only fake ad overlay (?ads=mock). */
function mockAd(label: string, success: boolean): Promise<boolean> {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'mock-ad';
    el.innerHTML = `<div>${label}</div><small>test ad · 1.5s</small>`;
    document.body.appendChild(el);
    setTimeout(() => {
      el.remove();
      resolve(success);
    }, 1500);
  });
}

export const ads = new AdManager();
