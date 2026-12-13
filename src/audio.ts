import { Howl, Howler } from 'howler';

type SfxName =
  | 'latch'
  | 'fling'
  | 'pulse'
  | 'smash_glass'
  | 'smash_wall'
  | 'smash_heavy'
  | 'clang'
  | 'laser_hit'
  | 'turret_fire'
  | 'extract'
  | 'cash'
  | 'ui_click'
  | 'win'
  | 'fail'
  | 'explode'
  | 'combo'
  | 'boss_warn'
  | 'boss_slam';

const SFX_FILES: SfxName[] = [
  'latch',
  'fling',
  'pulse',
  'smash_glass',
  'smash_wall',
  'smash_heavy',
  'clang',
  'laser_hit',
  'turret_fire',
  'extract',
  'cash',
  'ui_click',
  'win',
  'fail',
  'explode',
  'combo',
  'boss_warn',
  'boss_slam',
];

class AudioManager {
  private bgm: Howl | null = null;
  private sfx = new Map<SfxName, Howl>();
  private unlocked = false;
  private muted = false;
  private humOsc: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private humActive = false;

  init(initialMuted: boolean): void {
    this.muted = initialMuted;
    Howler.mute(initialMuted);

    this.bgm = new Howl({
      src: ['assets/audio/heist_bgm.mp3'],
      loop: true,
      volume: 0.34,
      preload: true,
    });

    for (const name of SFX_FILES) {
      this.sfx.set(
        name,
        new Howl({
          src: [`assets/audio/${name}.wav`],
          volume: name === 'ui_click' ? 0.45 : 0.68,
          preload: true,
        })
      );
    }
  }

  unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    const ctx = Howler.ctx;
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (this.bgm && !this.bgm.playing() && !this.muted) {
      this.bgm.play();
    }
    this.setupMagneticHum();
  }

  private setupMagneticHum(): void {
    const ctx = Howler.ctx;
    if (!ctx || this.humOsc) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 92;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      gain.gain.value = 0.0;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      this.humOsc = osc;
      this.humGain = gain;
    } catch {
      // ignore WebAudio restrictions
    }
  }

  setMagneticHum(active: boolean, intensity = 1.0): void {
    if (!this.humGain || !this.humOsc || !Howler.ctx) return;
    const now = Howler.ctx.currentTime;
    if (!active || this.muted || !this.unlocked) {
      if (this.humActive) {
        this.humGain.gain.setTargetAtTime(0, now, 0.04);
        this.humActive = false;
      }
      return;
    }
    this.humActive = true;
    this.humOsc.frequency.setTargetAtTime(84 + intensity * 46, now, 0.06);
    this.humGain.gain.setTargetAtTime(0.055, now, 0.05);
  }

  play(name: SfxName, rateJitter = 0.08): void {
    if (this.muted) return;
    try {
      this.unlock();
      const sound = this.sfx.get(name);
      if (!sound) return;
      const id = sound.play();
      if (rateJitter > 0) {
        sound.rate(1 + (Math.random() * 2 - 1) * rateJitter, id);
      }
    } catch {
      // ignore audio playback errors
    }
  }

  playPowerup(kind: 'magnet' | 'shield' | 'turbo' | 'emp' | 'repair'): void {
    if (this.muted) return;
    try {
      this.unlock();
      const ctx = Howler.ctx;
      if (!ctx) {
        this.play('cash', 0.04);
        return;
      }
      const notes =
        kind === 'emp'
          ? [320, 480, 720, 240]
          : kind === 'repair'
          ? [440, 554, 659, 880]
          : kind === 'shield'
          ? [392, 494, 587, 784]
          : kind === 'turbo'
          ? [523, 659, 784, 1046]
          : [349, 440, 587, 784];
      const now = ctx.currentTime;
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = kind === 'emp' ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.055);
        g.gain.setValueAtTime(0.0001, now + i * 0.055);
        g.gain.exponentialRampToValueAtTime(0.08, now + i * 0.055 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + 0.16);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.18);
      });
    } catch {
      // ignore WebAudio restrictions
    }
  }

  /** Silences everything while an ad plays, then restores the player's own mute setting. */
  setAdMute(on: boolean): void {
    Howler.mute(on || this.muted);
    if (on) this.setMagneticHum(false);
    const ctx = Howler.ctx;
    if (ctx) {
      if (on && ctx.state === 'running') void ctx.suspend();
      else if (!on && ctx.state === 'suspended' && this.unlocked) void ctx.resume();
    }
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
    Howler.mute(mute);
    if (mute) {
      this.setMagneticHum(false);
    } else if (this.unlocked && this.bgm && !this.bgm.playing()) {
      this.bgm.play();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }
}

export const audio = new AudioManager();
