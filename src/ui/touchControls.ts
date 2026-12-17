// On-screen touch controls for platforms without Pillowfort's built-in touch gamepad
// (e.g. GameDistribution). They drive the same keys the keyboard uses:
// joystick → W/A/S/D, MAGNET → J (hold), PULSE → K (tap), BOOST → Space (hold).

import { t } from '../i18n/translations';

const DIR_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD'] as const;

function key(type: 'keydown' | 'keyup', code: string): void {
  window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
}

export class TouchControls {
  private root: HTMLDivElement;
  private knob: HTMLDivElement;
  private base: HTMLDivElement;
  private held = new Set<string>();
  private stickId: number | null = null;
  private center = { x: 0, y: 0 };
  // Starts true so the constructor's setVisible(false) really hides the controls.
  private visible = true;

  static shouldUse(): boolean {
    if (window.pillowfort?.gamepad) return false;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    return Boolean(coarse || 'ontouchstart' in window || navigator.maxTouchPoints > 0);
  }

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'touch-controls';
    this.root.innerHTML = `
      <div class="tc-stick"><div class="tc-knob"></div></div>
      <div class="tc-buttons">
        <button class="tc-btn tc-boost" data-code="Space" data-mode="hold"><span class="tc-lbl"></span></button>
        <button class="tc-btn tc-pulse" data-code="KeyK" data-mode="tap"><span class="tc-lbl"></span><span class="tc-cd"></span></button>
        <button class="tc-btn tc-magnet" data-code="KeyJ" data-mode="hold"></button>
      </div>`;
    parent.appendChild(this.root);
    document.body.classList.add('touch-ui');
    this.base = this.root.querySelector('.tc-stick') as HTMLDivElement;
    this.knob = this.root.querySelector('.tc-knob') as HTMLDivElement;
    this.relabel();

    const stop = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    this.base.addEventListener('pointerdown', (e) => {
      stop(e);
      this.stickId = e.pointerId;
      this.base.setPointerCapture(e.pointerId);
      const r = this.base.getBoundingClientRect();
      this.center = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      this.moveStick(e.clientX, e.clientY);
    });
    this.base.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return;
      stop(e);
      this.moveStick(e.clientX, e.clientY);
    });
    const endStick = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = null;
      this.knob.style.transform = 'translate(-50%, -50%)';
      this.setDirs([]);
    };
    this.base.addEventListener('pointerup', endStick);
    this.base.addEventListener('pointercancel', endStick);

    this.root.querySelectorAll<HTMLButtonElement>('.tc-btn').forEach((btn) => {
      const code = btn.dataset.code as string;
      const tap = btn.dataset.mode === 'tap';
      btn.addEventListener('pointerdown', (e) => {
        stop(e);
        btn.setPointerCapture(e.pointerId);
        btn.classList.add('down');
        key('keydown', code);
        if (tap) setTimeout(() => key('keyup', code), 60);
      });
      const up = (e: PointerEvent) => {
        stop(e);
        btn.classList.remove('down');
        if (!tap) key('keyup', code);
      };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('contextmenu', stop);
    });
    this.setVisible(false);
  }

  relabel(): void {
    const set = (sel: string, txt: string) => {
      const el = this.root.querySelector(sel);
      if (el) el.textContent = txt;
    };
    set('.tc-magnet', t('tcMagnet'));
    set('.tc-pulse .tc-lbl', t('tcPulse'));
    set('.tc-boost .tc-lbl', t('tcBoost'));
  }

  /** Shows boost energy as a ring on BOOST and the pulse cooldown on PULSE (replaces the desktop hint bar). */
  setStatus(boostRatio: number, pulseCooldownSec: number, pulseCooldownRatio: number): void {
    if (!this.visible) return;
    const boost = this.root.querySelector<HTMLElement>('.tc-boost');
    const pulse = this.root.querySelector<HTMLElement>('.tc-pulse');
    const cd = this.root.querySelector<HTMLElement>('.tc-pulse .tc-cd');
    const b = Math.max(0, Math.min(1, boostRatio));
    if (boost) {
      boost.style.setProperty('--fill', `${Math.round(b * 360)}deg`);
      boost.classList.toggle('low', b < 0.28);
    }
    const cooling = pulseCooldownRatio > 0.01;
    pulse?.classList.toggle('cooling', cooling);
    if (cd) cd.textContent = cooling ? pulseCooldownSec.toFixed(1) : '';
  }

  setVisible(on: boolean): void {
    if (on === this.visible) return;
    this.visible = on;
    this.root.style.display = on ? '' : 'none';
    if (!on) {
      this.setDirs([]);
      for (const code of ['KeyJ', 'Space']) key('keyup', code);
      this.root.querySelectorAll('.tc-btn.down').forEach((b) => b.classList.remove('down'));
    }
  }

  private moveStick(x: number, y: number): void {
    const max = this.base.clientWidth * 0.38;
    let dx = x - this.center.x;
    let dy = y - this.center.y;
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    const dead = max * 0.28;
    const dirs: string[] = [];
    if (len > dead) {
      const ang = Math.atan2(dy, dx);
      // 8-way: a direction is on when the stick is within 67.5° of it.
      const near = (a: number) => Math.abs(Math.atan2(Math.sin(ang - a), Math.cos(ang - a))) < (67.5 * Math.PI) / 180;
      if (near(-Math.PI / 2)) dirs.push('KeyW');
      if (near(Math.PI / 2)) dirs.push('KeyS');
      if (near(Math.PI)) dirs.push('KeyA');
      if (near(0)) dirs.push('KeyD');
    }
    this.setDirs(dirs);
  }

  private setDirs(dirs: string[]): void {
    for (const k of DIR_KEYS) {
      const want = dirs.includes(k);
      if (want && !this.held.has(k)) {
        this.held.add(k);
        key('keydown', k);
      } else if (!want && this.held.has(k)) {
        this.held.delete(k);
        key('keyup', k);
      }
    }
  }
}
