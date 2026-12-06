import * as THREE from 'three';

let sharedStudBump: THREE.CanvasTexture | null = null;

/**
 * Generates a tileable height/bump texture representing a 4x4 grid of raised circular toy-brick studs.
 */
export function getStudBumpTexture(): THREE.CanvasTexture {
  if (sharedStudBump) return sharedStudBump;

  const size = 256;
  const cells = 4;
  const cellSize = size / cells;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base plate height (mid-low gray)
  ctx.fillStyle = '#555555';
  ctx.fillRect(0, 0, size, size);

  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const x = col * cellSize;
      const y = row * cellSize;
      const cx = x + cellSize * 0.5;
      const cy = y + cellSize * 0.5;
      const r = cellSize * 0.30;

      // Subtle tile groove
      ctx.strokeStyle = '#383838';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, cellSize - 2, cellSize - 2);

      // Raised stud bevel + flat bright top
      const grad = ctx.createRadialGradient(cx, cy, r * 0.65, cx, cy, r * 1.12);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.75, '#ebebeb');
      grad.addColorStop(0.95, '#888888');
      grad.addColorStop(1, '#555555');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  sharedStudBump = tex;
  return tex;
}

export interface StudTextureOptions {
  baseColor: string;
  altColor?: string;
  checker?: boolean;
  brickRows?: boolean;
  cracked?: boolean;
  hazardBorder?: boolean;
  cellsPerTile?: number;
}

function adjustHex(hex: string, delta: number): string {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, delta);
  return `#${c.getHexString()}`;
}

const studCanvasCache = new Map<string, HTMLCanvasElement>();

/**
 * Creates a crisp, colorful tileable plastic toy-brick stud texture for floors, walls, and props.
 */
export function createStudAlbedoTexture(opts: StudTextureOptions): THREE.CanvasTexture {
  const key = JSON.stringify(opts);
  let canvas = studCanvasCache.get(key);

  if (!canvas) {
    const size = 256;
    const cells = opts.cellsPerTile ?? 4;
    const cellSize = size / cells;
    canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const base = opts.baseColor;
    const alt = opts.altColor ?? base;

    for (let row = 0; row < cells; row++) {
      for (let col = 0; col < cells; col++) {
        const x = col * cellSize;
        const y = row * cellSize;
        const useAlt = opts.checker ? (row + col) % 2 === 1 : opts.brickRows ? row % 2 === 1 : false;
        const fillCol = useAlt ? alt : base;

        ctx.fillStyle = fillCol;
        ctx.fillRect(x, y, cellSize, cellSize);

        // Subtle inner plastic bevel along cell edges
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, cellSize - 2, cellSize - 2);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + 2, y + cellSize - 2);
        ctx.lineTo(x + 2, y + 2);
        ctx.lineTo(x + cellSize - 2, y + 2);
        ctx.stroke();

        // Classic circular raised toy-brick stud
        const cx = x + cellSize * 0.5;
        const cy = y + cellSize * 0.5;
        const r = cellSize * 0.29;

        // Cast drop shadow on baseplate
        ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
        ctx.beginPath();
        ctx.arc(cx + 3, cy + 3.5, r * 1.04, 0, Math.PI * 2);
        ctx.fill();

        // Stud rim shadow
        ctx.fillStyle = adjustHex(fillCol, -0.1);
        ctx.beginPath();
        ctx.arc(cx, cy, r * 1.02, 0, Math.PI * 2);
        ctx.fill();

        // Stud top lit surface
        ctx.fillStyle = adjustHex(fillCol, 0.05);
        ctx.beginPath();
        ctx.arc(cx - 0.8, cy - 0.8, r * 0.88, 0, Math.PI * 2);
        ctx.fill();

        // Glossy top-left crescent highlight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = Math.max(1.5, cellSize * 0.045);
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.8, Math.PI * 0.9, Math.PI * 1.65);
        ctx.stroke();
      }
    }

    if (opts.hazardBorder) {
      ctx.fillStyle = '#1e293b';
      const stripeW = 24;
      for (let sx = -size; sx < size * 2; sx += stripeW * 2) {
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + stripeW, 0);
        ctx.lineTo(sx + stripeW - 18, 18);
        ctx.lineTo(sx - 18, 18);
        ctx.closePath();
        ctx.fill();
      }
    }

    if (opts.cracked) {
      const drawCrack = (pts: Array<[number, number]>, width: number, stroke: string) => {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        pts.forEach(([px, py], i) => {
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      };

      const crack1: Array<[number, number]> = [
        [18, 12],
        [68, 56],
        [54, 102],
        [122, 146],
        [108, 198],
        [172, 242],
      ];
      const crack2: Array<[number, number]> = [
        [230, 26],
        [178, 84],
        [196, 126],
        [122, 146],
      ];
      const crack3: Array<[number, number]> = [
        [54, 102],
        [18, 152],
        [40, 206],
      ];

      drawCrack(crack1, 10, '#1e1b18');
      drawCrack(crack2, 9, '#1e1b18');
      drawCrack(crack3, 8, '#1e1b18');
      drawCrack(crack1, 4, '#fbbf24');
      drawCrack(crack2, 3.5, '#fbbf24');
    }

    studCanvasCache.set(key, canvas);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Scales box UVs proportionally to physical dimensions so circular studs never stretch.
 */
export function scaleBoxUVs(geo: THREE.BufferGeometry, w: number, h: number, d: number, tileWorldSize = 2.4): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  if (pos && norm && uv) {
    for (let i = 0; i < pos.count; i++) {
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      if (ny >= nx && ny >= Math.abs(norm.getZ(i))) {
        uv.setXY(i, (px + w * 0.5) / tileWorldSize, (pz + d * 0.5) / tileWorldSize);
      } else if (nx >= Math.abs(norm.getZ(i))) {
        uv.setXY(i, (pz + d * 0.5) / tileWorldSize, (py + h * 0.5) / tileWorldSize);
      } else {
        uv.setXY(i, (px + w * 0.5) / tileWorldSize, (py + h * 0.5) / tileWorldSize);
      }
    }
    uv.needsUpdate = true;
  }
  return geo;
}

/**
 * Creates a crisp BoxGeometry whose UVs are scaled by physical face dimensions so circular studs
 * never stretch on long/thin walls or wide blocks.
 */
export function createBrickBoxGeometry(w: number, h: number, d: number, tileWorldSize = 2.4): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const faceScales: Array<[number, number]> = [
    [d / tileWorldSize, h / tileWorldSize], // +X
    [d / tileWorldSize, h / tileWorldSize], // -X
    [w / tileWorldSize, d / tileWorldSize], // +Y (top)
    [w / tileWorldSize, d / tileWorldSize], // -Y (bottom)
    [w / tileWorldSize, h / tileWorldSize], // +Z
    [w / tileWorldSize, h / tileWorldSize], // -Z
  ];
  for (let face = 0; face < 6; face++) {
    const [su, sv] = faceScales[face];
    const base = face * 4;
    for (let v = 0; v < 4; v++) {
      const idx = base + v;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Bright, cheerful sunny sky dome with vertical gradient.
 */
export function createSkyDome(): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#0284c7'); // deep cheerful sky zenith
  grad.addColorStop(0.32, '#29b6f6'); // vibrant toy sky blue
  grad.addColorStop(0.50, '#5cd6ff'); // bright sky mid
  grad.addColorStop(0.62, '#9ee8ff'); // soft horizon blue
  grad.addColorStop(1.0, '#7dd3fc'); // lower horizon
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(160, 24, 16), mat);
}

export interface BlockyCloud {
  group: THREE.Group;
  angle: number;
  radius: number;
  y: number;
  speed: number;
}

/**
 * Ring of cheerful blocky white clouds floating around the sky horizon outside the arena.
 */
export function createBlockyClouds(): { root: THREE.Group; clouds: BlockyCloud[] } {
  const root = new THREE.Group();
  const clouds: BlockyCloud[] = [];
  const topMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const underMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, fog: false });

  const cloudCount = 18;
  for (let i = 0; i < cloudCount; i++) {
    const group = new THREE.Group();
    const scale = 0.85 + (i % 4) * 0.25;

    // 3-4 chunky overlapping blocks per cloud
    const main = new THREE.Mesh(new THREE.BoxGeometry(5.6 * scale, 1.5 * scale, 3.0 * scale), topMat);
    const puffA = new THREE.Mesh(new THREE.BoxGeometry(3.0 * scale, 1.3 * scale, 2.3 * scale), topMat);
    puffA.position.set(-1.4 * scale, 0.9 * scale, 0.1 * scale);
    const puffB = new THREE.Mesh(new THREE.BoxGeometry(2.6 * scale, 1.1 * scale, 2.1 * scale), topMat);
    puffB.position.set(1.5 * scale, 0.7 * scale, -0.15 * scale);
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.0 * scale, 0.5 * scale, 2.6 * scale), underMat);
    base.position.set(0, -0.82 * scale, 0);

    group.add(main, puffA, puffB, base);

    const angle = (i / cloudCount) * Math.PI * 2 + (i % 2) * 0.1;
    const radius = 38 + (i % 3) * 5;
    const y = 3.6 + (i % 4) * 1.3;
    const speed = 0.012 + (i % 3) * 0.006;

    group.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    group.rotation.y = -angle + Math.PI / 2;
    root.add(group);
    clouds.push({ group, angle, radius, y, speed });
  }

  return { root, clouds };
}

/**
 * Generates a bright toy-brick studded conveyor belt texture with bold directional chevrons.
 */
export function createConveyorTexture(kind: 'push' | 'boost' | 'hazard' = 'push'): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bg = kind === 'hazard' ? '#7f1d1d' : kind === 'boost' ? '#1e3a8a' : '#334155';
  const rail = kind === 'hazard' ? '#f97316' : kind === 'boost' ? '#facc15' : '#38bdf8';
  const chevron = kind === 'hazard' ? '#fb7185' : kind === 'boost' ? '#fde047' : '#38bdf8';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Plastic brick track slats + small traction studs
  for (let y = 0; y < size; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.16)';
    ctx.fillRect(16, y + 2, size - 32, 4);
    for (const sx of [32, size - 32]) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(sx, y + 16, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Bright plastic side rails
  ctx.fillStyle = rail;
  ctx.fillRect(0, 0, 14, size);
  ctx.fillRect(size - 14, 0, 14, size);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.fillRect(14, 0, 3, size);
  ctx.fillRect(size - 17, 0, 3, size);

  // Crisp blocky directional chevrons pointing UP (toward -Z)
  for (let row = 0; row < 2; row++) {
    const cy = row * 128 + 64;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 22;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(48, cy + 26);
    ctx.lineTo(size * 0.5, cy - 26);
    ctx.lineTo(size - 48, cy + 26);
    ctx.stroke();

    ctx.strokeStyle = chevron;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(48, cy + 26);
    ctx.lineTo(size * 0.5, cy - 26);
    ctx.lineTo(size - 48, cy + 26);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

let cachedHazardBarrelTex: THREE.CanvasTexture | null = null;

/**
 * Generates a bright toy-brick crimson & yellow hazard-stripe texture for explosive blocks/drums.
 */
export function createHazardBarrelTexture(): THREE.CanvasTexture {
  if (cachedHazardBarrelTex) return cachedHazardBarrelTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ef4444';
  ctx.fillRect(0, 0, size, size);

  // Subtle plastic stud grid on red body
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const cx = col * 64 + 32;
      const cy = row * 64 + 32;
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.arc(cx + 2, cy + 2, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f87171';
      ctx.beginPath();
      ctx.arc(cx, cy, 15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Middle yellow/black caution stripe band
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 88, size, 80);

  ctx.fillStyle = '#0f172a';
  const step = 36;
  for (let x = -size; x < size * 2; x += step * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 88);
    ctx.lineTo(x + step, 88);
    ctx.lineTo(x + step - 46, 168);
    ctx.lineTo(x - 46, 168);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 84, size, 6);
  ctx.fillRect(0, 166, size, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  cachedHazardBarrelTex = tex;
  return tex;
}
