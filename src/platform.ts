const memoryFallback = new Map<string, string>();

function safeLocalGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

function safeLocalSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    memoryFallback.set(key, value);
  }
}

export async function storageGet<T>(key: string, fallback: T): Promise<T> {
  const pf = window.pillowfort?.storage;
  if (pf) {
    try {
      const val = await Promise.race([
        pf.get<T | null>(key, null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
      ]);
      if (val !== null && val !== undefined) {
        return val;
      }
    } catch {
      // fall through to localStorage
    }
  }
  const raw = safeLocalGet(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function storageSet<T>(key: string, value: T): Promise<void> {
  try {
    safeLocalSet(key, JSON.stringify(value));
  } catch {
    // ignore serialization or quota errors
  }
  const pf = window.pillowfort?.storage;
  if (pf) {
    try {
      await pf.set(key, value);
    } catch {
      // ignore host bridge errors
    }
  }
}

export function registerAutoSave(getSnapshot: () => Record<string, unknown>): () => void {
  const pf = window.pillowfort?.storage;
  let unsubPf: (() => void) | null = null;
  if (pf?.onAutoSave) {
    unsubPf = pf.onAutoSave(() => getSnapshot(), { intervalMs: 10000 });
  }
  const handler = () => {
    const snap = getSnapshot();
    for (const [k, v] of Object.entries(snap)) {
      safeLocalSet(k, JSON.stringify(v));
    }
  };
  window.addEventListener('pagehide', handler);
  return () => {
    unsubPf?.();
    window.removeEventListener('pagehide', handler);
  };
}

export function setTouchControls(playing: boolean): void {
  if (!playing) {
    window.pillowfort?.gamepad?.setControls(null);
    return;
  }
  window.pillowfort?.gamepad?.setControls({
    dpad: 'wasd',
    a: { label: 'MAGNET', key: 'KeyJ' },
    b: { label: 'PULSE', key: 'KeyK' },
    y: { label: 'BOOST', key: 'Space' },
  });
}

export interface HardwareGamepadInput {
  moveX: number;
  moveZ: number;
  aimX: number;
  aimZ: number;
  hasAim: boolean;
  magnetHeld: boolean;
  pulsePressed: boolean;
  boostHeld: boolean;
}

let prevPulseBtn = false;

export function pollHardwareGamepad(): HardwareGamepadInput | null {
  if (!navigator.getGamepads) return null;
  const pads = navigator.getGamepads();
  let pad: Gamepad | null = null;
  if (pads) {
    for (let i = 0; i < pads.length; i++) {
      if (pads[i]?.connected) {
        pad = pads[i];
        break;
      }
    }
  }
  if (!pad) return null;

  const dead = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
  const moveX = dead(pad.axes[0] ?? 0);
  const moveZ = dead(pad.axes[1] ?? 0);
  const aimX = dead(pad.axes[2] ?? 0);
  const aimZ = dead(pad.axes[3] ?? 0);
  const hasAim = Math.hypot(aimX, aimZ) > 0.2;

  const magnetHeld = Boolean(pad.buttons[7]?.pressed || pad.buttons[0]?.pressed); // RT or A
  const pulseRaw = Boolean(pad.buttons[6]?.pressed || pad.buttons[1]?.pressed); // LT or B
  const pulsePressed = pulseRaw && !prevPulseBtn;
  prevPulseBtn = pulseRaw;
  const boostHeld = Boolean(pad.buttons[4]?.pressed || pad.buttons[3]?.pressed); // LB or Y

  return { moveX, moveZ, aimX, aimZ, hasAim, magnetHeld, pulsePressed, boostHeld };
}
