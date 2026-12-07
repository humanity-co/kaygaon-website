import * as THREE from 'three';
import {
  asphaltTexture,
  baleTexture,
  boxTexture,
  concreteTexture,
  grassTexture,
  kraftTexture,
  reelEndTexture,
  roofTexture,
} from './textures';

/**
 * One shared palette. Keeping materials few and shared is what makes the
 * diorama read as a single crafted object rather than a pile of assets.
 */
export const PALETTE = {
  night: '#14100C',
  kraft: '#B08A5B',
  kraftLight: '#D9BF96',
  cream: '#F3EDE2',
  red: '#B23A2B',
  sodium: '#FFB25E',
};

const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);

export type Materials = ReturnType<typeof createMaterials>;
let _m: Materials | null = null;
export const materials = (): Materials => {
  if (!_m) _m = createMaterials();
  return _m;
};

function createMaterials() {
  const kraftMap = kraftTexture();
  const baleMap = baleTexture();
  const ground = concreteTexture('#3b342d', 3);
  ground.repeat.set(10, 5);
  const floor = concreteTexture('#4a4239', 9);
  floor.repeat.set(6, 2);
  const roof = roofTexture('#d4c9b6');
  roof.repeat.set(1, 6);
  roof.rotation = Math.PI / 2;
  const asphalt = asphaltTexture();
  asphalt.repeat.set(24, 1);
  const grass = grassTexture();
  grass.repeat.set(12, 6);
  const reelEnd = reelEndTexture();
  reelEnd.wrapS = reelEnd.wrapT = THREE.ClampToEdgeWrapping;

  return {
    kraft: std({ color: '#ffffff', map: kraftMap, roughness: 0.86, metalness: 0 }),
    kraftPlain: std({ color: PALETTE.kraft, roughness: 0.8 }),
    kraftLight: std({ color: PALETTE.kraftLight, roughness: 0.75 }),
    reelSide: std({ color: '#c79c64', map: kraftMap, roughness: 0.62 }),
    reelEnd: std({ color: '#ffffff', map: reelEnd, roughness: 0.7 }),
    bale: std({ color: '#ffffff', map: baleMap, roughness: 0.92 }),
    box: std({ color: '#ffffff', map: boxTexture(), roughness: 0.82 }),
    cream: std({ color: PALETTE.cream, roughness: 0.55 }),
    creamWall: std({ color: '#e7dccb', roughness: 0.82 }),
    warmWall: std({ color: '#c9b79c', roughness: 0.85 }),
    red: std({ color: PALETTE.red, roughness: 0.45, metalness: 0.05 }),
    redMetal: std({ color: '#a8352a', roughness: 0.35, metalness: 0.35 }),
    steel: std({ color: '#b9b3aa', roughness: 0.3, metalness: 0.85 }),
    chrome: std({ color: '#e8e2d8', roughness: 0.14, metalness: 1 }),
    darkSteel: std({ color: '#3a3631', roughness: 0.45, metalness: 0.6 }),
    machine: std({ color: '#5a5f5c', roughness: 0.42, metalness: 0.4 }),
    machineCream: std({ color: '#ddd3c1', roughness: 0.4, metalness: 0.15 }),
    rubber: std({ color: '#1a1714', roughness: 0.75 }),
    ground: std({ color: '#ffffff', map: ground, roughness: 0.95 }),
    floor: std({ color: '#ffffff', map: floor, roughness: 0.55, metalness: 0.05 }),
    asphalt: std({ color: '#ffffff', map: asphalt, roughness: 0.9 }),
    soil: std({ color: '#2a2219', roughness: 1 }),
    plateEdge: std({ color: '#1f1913', roughness: 0.65 }),
    grass: std({ color: '#ffffff', map: grass, roughness: 1 }),
    foliage: std({ color: '#3b4428', roughness: 0.9, flatShading: false }),
    foliageDark: std({ color: '#2b331d', roughness: 0.9 }),
    bark: std({ color: '#3a2a1c', roughness: 1 }),
    roof: std({ color: '#ffffff', map: roof, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }),
    roofDark: std({ color: '#6d665d', roughness: 0.55, metalness: 0.4, side: THREE.DoubleSide }),
    yellow: std({ color: '#d9a441', roughness: 0.4, metalness: 0.1 }),
    glassWarm: std({ color: '#2a1a0c', emissive: new THREE.Color(PALETTE.sodium), emissiveIntensity: 1.6, roughness: 0.3 }),
    glassDim: std({ color: '#1d1610', emissive: new THREE.Color('#ff9b45'), emissiveIntensity: 0.55, roughness: 0.3 }),
    lamp: std({ color: '#fff2dc', emissive: new THREE.Color('#ffc278'), emissiveIntensity: 4, roughness: 0.3 }),
    laser: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a3c').multiplyScalar(3), toneMapped: false }),
    water: std({ color: '#3a4440', roughness: 0.08, metalness: 0.2 }),
  };
}
