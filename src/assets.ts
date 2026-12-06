import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { SkinId } from './types';

export interface LoadedAssets {
  models: {
    dronePlayer: THREE.Group;
    droneSkull: THREE.Group;
    droneUfo: THREE.Group;
    securityDrone: THREE.Group;
    turret: THREE.Group;
    bankSafe: THREE.Group;
    goldStatue: THREE.Group;
    cargoCrate: THREE.Group;
    armoredVehicle: THREE.Group;
  };
}

let cachedAssets: LoadedAssets | null = null;

function prepModel(scene: THREE.Group, targetHeight?: number): THREE.Group {
  scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  if (targetHeight !== undefined) {
    const box = new THREE.Box3().setFromObject(scene);
    const h = box.max.y - box.min.y;
    if (h > 0.001) {
      const s = targetHeight / h;
      scene.scale.multiplyScalar(s);
    }
  }
  // Center XZ and ground Y = 0
  const box = new THREE.Box3().setFromObject(scene);
  const center = new THREE.Vector3();
  box.getCenter(center);
  scene.position.set(-center.x, -box.min.y, -center.z);
  const wrapper = new THREE.Group();
  wrapper.add(scene);
  return wrapper;
}

export async function loadAllAssets(): Promise<LoadedAssets> {
  if (cachedAssets) return cachedAssets;

  const gltfLoader = new GLTFLoader();

  const [
    dronePlayerGltf,
    droneSkullGltf,
    droneUfoGltf,
    securityDroneGltf,
    turretGltf,
    bankSafeGltf,
    goldStatueGltf,
    cargoCrateGltf,
    armoredVehicleGltf,
  ] = await Promise.all([
    gltfLoader.loadAsync('assets/models/drone_player.glb'),
    gltfLoader.loadAsync('assets/models/drone_skull.glb'),
    gltfLoader.loadAsync('assets/models/drone_ufo.glb'),
    gltfLoader.loadAsync('assets/models/security_drone.glb'),
    gltfLoader.loadAsync('assets/models/turret.glb'),
    gltfLoader.loadAsync('assets/models/bank_safe.glb'),
    gltfLoader.loadAsync('assets/models/gold_statue.glb'),
    gltfLoader.loadAsync('assets/models/cargo_crate.glb'),
    gltfLoader.loadAsync('assets/models/armored_vehicle.glb'),
  ]);

  cachedAssets = {
    models: {
      dronePlayer: prepModel(dronePlayerGltf.scene, 1.08),
      droneSkull: prepModel(droneSkullGltf.scene, 1.18),
      droneUfo: prepModel(droneUfoGltf.scene, 0.98),
      securityDrone: prepModel(securityDroneGltf.scene, 1.08),
      turret: prepModel(turretGltf.scene, 1.58),
      bankSafe: prepModel(bankSafeGltf.scene, 1.75),
      goldStatue: prepModel(goldStatueGltf.scene, 2.08),
      cargoCrate: prepModel(cargoCrateGltf.scene, 1.55),
      armoredVehicle: prepModel(armoredVehicleGltf.scene, 1.48),
    },
  };

  return cachedAssets;
}

export interface SkinVisualConfig {
  tetherColor: number;
  shadowColor: number;
  trailColor: number;
  trailSecondary: number;
  trailRate: number;
  ringColor: number;
}

const SKIN_VISUALS: Record<SkinId, SkinVisualConfig> = {
  yellow: {
    tetherColor: 0x38bdf8,
    shadowColor: 0x0284c7,
    trailColor: 0x38bdf8,
    trailSecondary: 0xfacc15,
    trailRate: 0.08,
    ringColor: 0x38bdf8,
  },
  cyberpunk: {
    tetherColor: 0xec4899,
    shadowColor: 0xdb2777,
    trailColor: 0xec4899,
    trailSecondary: 0x22d3ee,
    trailRate: 0.055,
    ringColor: 0xec4899,
  },
  crimson: {
    tetherColor: 0xf97316,
    shadowColor: 0xef4444,
    trailColor: 0xef4444,
    trailSecondary: 0xfacc15,
    trailRate: 0.05,
    ringColor: 0xf97316,
  },
  skull: {
    tetherColor: 0xfbbf24,
    shadowColor: 0xd97706,
    trailColor: 0xfbbf24,
    trailSecondary: 0xfef08a,
    trailRate: 0.055,
    ringColor: 0xfbbf24,
  },
  arctic: {
    tetherColor: 0x67e8f9,
    shadowColor: 0x06b6d4,
    trailColor: 0xe0f2fe,
    trailSecondary: 0x38bdf8,
    trailRate: 0.048,
    ringColor: 0x67e8f9,
  },
  ufo: {
    tetherColor: 0x34d399,
    shadowColor: 0x10b981,
    trailColor: 0x34d399,
    trailSecondary: 0xa7f3d0,
    trailRate: 0.052,
    ringColor: 0x34d399,
  },
  phantom: {
    tetherColor: 0xc084fc,
    shadowColor: 0x9333ea,
    trailColor: 0xa855f7,
    trailSecondary: 0xe879f9,
    trailRate: 0.044,
    ringColor: 0xc084fc,
  },
  quantum: {
    tetherColor: 0x2dd4bf,
    shadowColor: 0x10b981,
    trailColor: 0x2dd4bf,
    trailSecondary: 0xfde047,
    trailRate: 0.04,
    ringColor: 0xfde047,
  },
};

export function getSkinVisualConfig(skin: SkinId): SkinVisualConfig {
  return SKIN_VISUALS[skin] ?? SKIN_VISUALS.yellow;
}

export interface BuiltDroneMesh {
  root: THREE.Group;
  rotors: THREE.Object3D[];
  accents: THREE.Object3D[];
}

export function buildDroneMesh(assets: LoadedAssets, skin: SkinId): BuiltDroneMesh {
  let source: THREE.Group;
  if (skin === 'skull' || skin === 'phantom') source = assets.models.droneSkull;
  else if (skin === 'ufo' || skin === 'quantum') source = assets.models.droneUfo;
  else source = assets.models.dronePlayer;

  const clone = source.clone(true);
  const rotors: THREE.Object3D[] = [];
  const accents: THREE.Object3D[] = [];

  clone.traverse((obj) => {
    if (obj.name.startsWith('Rotor_')) {
      rotors.push(obj);
    }
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (!mesh.material) return;

      const orig = mesh.material as THREE.MeshStandardMaterial;
      const mat = orig.clone();

      if (skin === 'yellow') {
        if (orig.name === 'RotorDisc') {
          mat.color.setHex(0x38bdf8);
          mat.emissive.setHex(0x0ea5e9);
          mat.emissiveIntensity = 0.55;
          mat.transparent = true;
          mat.opacity = 0.85;
        } else if (orig.name === 'Hull') {
          mat.color.setHex(0xfacc15);
          mat.roughness = 0.24;
          mat.metalness = 0.08;
        }
      } else if (skin === 'cyberpunk') {
        if (orig.name === 'Hull') {
          mat.color.setHex(0x6d28d9);
          mat.metalness = 0.15;
          mat.roughness = 0.22;
          mat.emissive.setHex(0x4c1d95);
          mat.emissiveIntensity = 0.20;
        } else if (orig.name === 'CyanGlow' || orig.name === 'RotorDisc') {
          mat.color.setHex(0xf43f5e);
          mat.emissive.setHex(0xec4899);
          mat.emissiveIntensity = 0.85;
        } else if (orig.name === 'MagnetCoil') {
          mat.color.setHex(0x22d3ee);
          mat.emissive.setHex(0x06b6d4);
          mat.emissiveIntensity = 0.75;
        }
      } else if (skin === 'crimson') {
        if (orig.name === 'Hull') {
          mat.color.setHex(0xef4444);
          mat.metalness = 0.18;
          mat.roughness = 0.22;
          mat.emissive.setHex(0x991b1b);
          mat.emissiveIntensity = 0.18;
        } else if (orig.name === 'RotorDisc' || orig.name === 'CyanGlow') {
          mat.color.setHex(0xfb923c);
          mat.emissive.setHex(0xf97316);
          mat.emissiveIntensity = 0.95;
          mat.transparent = true;
          mat.opacity = 0.88;
        } else if (orig.name === 'MagnetCoil') {
          mat.color.setHex(0xfacc15);
          mat.emissive.setHex(0xeab308);
          mat.emissiveIntensity = 0.8;
        }
      } else if (skin === 'arctic') {
        if (orig.name === 'Hull') {
          mat.color.setHex(0xe0f2fe);
          mat.metalness = 0.10;
          mat.roughness = 0.20;
          mat.emissive.setHex(0x0284c7);
          mat.emissiveIntensity = 0.14;
        } else if (orig.name === 'RotorDisc' || orig.name === 'CyanGlow') {
          mat.color.setHex(0x67e8f9);
          mat.emissive.setHex(0x22d3ee);
          mat.emissiveIntensity = 0.95;
          mat.transparent = true;
          mat.opacity = 0.86;
        } else if (orig.name === 'MagnetCoil') {
          mat.color.setHex(0x38bdf8);
          mat.emissive.setHex(0x0ea5e9);
          mat.emissiveIntensity = 0.85;
        }
      } else if (skin === 'phantom') {
        if (orig.name.toLowerCase().includes('eye') || orig.name.toLowerCase().includes('glow') || orig.name.toLowerCase().includes('optic')) {
          mat.color.setHex(0xe879f9);
          mat.emissive.setHex(0xc026d3);
          mat.emissiveIntensity = 1.15;
        } else {
          mat.color.setHex(0x312e81);
          mat.metalness = 0.22;
          mat.roughness = 0.22;
          mat.emissive.setHex(0x4c1d95);
          mat.emissiveIntensity = 0.26;
        }
      } else if (skin === 'quantum') {
        if (orig.name.toLowerCase().includes('glow') || orig.name.toLowerCase().includes('dome') || orig.name.toLowerCase().includes('beam')) {
          mat.color.setHex(0x5eead4);
          mat.emissive.setHex(0x10b981);
          mat.emissiveIntensity = 1.05;
        } else {
          mat.color.setHex(0xfacc15);
          mat.metalness = 0.35;
          mat.roughness = 0.18;
          mat.emissive.setHex(0x047857);
          mat.emissiveIntensity = 0.16;
        }
      }
      mesh.material = mat;
    }
  });

  // Ensure drone is centered around local (0, 0, 0) vertically for smooth hovering
  const box = new THREE.Box3().setFromObject(clone);
  const center = new THREE.Vector3();
  box.getCenter(center);
  clone.position.y -= center.y;

  const root = new THREE.Group();
  root.add(clone);

  // Add crisp low-poly / blocky orbital flair rings for special skins
  if (skin === 'crimson') {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.04, 4, 8),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = Math.PI * 0.46;
    ring.userData.spinSpeed = 2.8;
    root.add(ring);
    accents.push(ring);
  } else if (skin === 'arctic') {
    const iceHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.96, 0.036, 4, 6),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.88 })
    );
    iceHalo.rotation.x = Math.PI / 2;
    iceHalo.userData.spinSpeed = 1.9;
    root.add(iceHalo);
    accents.push(iceHalo);
  } else if (skin === 'phantom') {
    const ringA = new THREE.Mesh(
      new THREE.TorusGeometry(0.98, 0.036, 4, 8),
      new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.85 })
    );
    ringA.rotation.set(Math.PI * 0.36, 0.25, 0);
    ringA.userData.spinSpeed = 2.6;
    const ringB = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.03, 4, 8),
      new THREE.MeshBasicMaterial({ color: 0xe879f9, transparent: true, opacity: 0.72 })
    );
    ringB.rotation.set(-Math.PI * 0.36, -0.25, 0);
    ringB.userData.spinSpeed = -3.2;
    root.add(ringA, ringB);
    accents.push(ringA, ringB);
  } else if (skin === 'quantum') {
    const gyroA = new THREE.Mesh(
      new THREE.TorusGeometry(1.06, 0.038, 4, 8),
      new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.88 })
    );
    gyroA.rotation.set(Math.PI * 0.38, 0.3, 0);
    gyroA.userData.spinSpeed = 3.4;
    const gyroB = new THREE.Mesh(
      new THREE.TorusGeometry(1.16, 0.032, 4, 8),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.8 })
    );
    gyroB.rotation.set(-Math.PI * 0.34, -0.4, 0);
    gyroB.userData.spinSpeed = -2.4;
    root.add(gyroA, gyroB);
    accents.push(gyroA, gyroB);
  } else if (skin === 'cyberpunk') {
    const neonRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.03, 4, 8),
      new THREE.MeshBasicMaterial({ color: 0xec4899, transparent: true, opacity: 0.72 })
    );
    neonRing.rotation.x = Math.PI / 2;
    neonRing.userData.spinSpeed = 2.1;
    root.add(neonRing);
    accents.push(neonRing);
  }

  return { root, rotors, accents };
}
