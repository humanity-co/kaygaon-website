import * as THREE from 'three';
import { mesh, rbox, rcyl, rcylZ } from '../lib/geometry';
import { materials } from '../lib/materials';

/** Shared toy-vehicle parts. Vehicles face +X. */
let glass: THREE.MeshPhysicalMaterial | null = null;
export const glassMat = () =>
  (glass ??= new THREE.MeshPhysicalMaterial({ color: '#1c1a18', roughness: 0.08, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }));

export function wheel(radius = 0.55, width = 0.42): THREE.Group {
  const M = materials();
  const w = new THREE.Group();
  w.add(mesh(rcylZ(radius, width, 0.16, 28), M.rubber));
  const hub = mesh(rcylZ(radius * 0.52, width + 0.04, 0.05, 20), M.steel);
  w.add(hub);
  const nut = mesh(rcylZ(radius * 0.16, width + 0.1, 0.03, 12), M.darkSteel);
  w.add(nut);
  return w;
}

export interface Truck {
  group: THREE.Group;
  wheels: THREE.Group[];
  load: THREE.Group;
}

export function makeTruck(): Truck {
  const M = materials();
  const g = new THREE.Group();
  const wheels: THREE.Group[] = [];
  // chassis
  g.add(mesh(rbox(8.4, 0.45, 1.7, 0.1), M.darkSteel, 0, 0.95, 0));
  // cab
  const cab = new THREE.Group();
  cab.add(mesh(rbox(2.3, 2.35, 2.5, 0.38), M.red, 0, 0, 0));
  cab.add(mesh(rbox(2.32, 0.34, 2.52, 0.12), M.cream, 0, -0.55, 0));
  cab.add(mesh(rbox(0.12, 0.95, 2.1, 0.08), glassMat(), 1.12, 0.45, 0, { cast: false }));
  for (const s of [-1, 1]) cab.add(mesh(rbox(1.2, 0.8, 0.06, 0.06), glassMat(), 0.2, 0.5, s * 1.25, { cast: false }));
  cab.add(mesh(rbox(1.9, 0.18, 2.2, 0.08), M.darkSteel, -0.1, 1.25, 0)); // visor/roof rack
  for (const s of [-1, 1]) cab.add(mesh(rbox(0.1, 0.22, 0.42, 0.05), M.lamp, 1.17, -0.75, s * 0.85, { cast: false }));
  cab.add(mesh(rbox(0.25, 0.4, 2.3, 0.1), M.darkSteel, 1.25, -1.05, 0)); // bumper
  cab.position.set(3.2, 2.2, 0);
  g.add(cab);
  // bed
  g.add(mesh(rbox(6.0, 0.28, 2.5, 0.08), M.kraftPlain, -1.0, 1.32, 0));
  for (const s of [-1, 1]) g.add(mesh(rbox(6.0, 0.7, 0.1, 0.04), M.kraftPlain, -1.0, 1.8, s * 1.22));
  g.add(mesh(rbox(0.12, 0.9, 2.5, 0.04), M.kraftPlain, -3.95, 1.9, 0));
  g.add(mesh(rbox(0.16, 2.2, 2.4, 0.06), M.darkSteel, 2.0, 2.4, 0)); // headboard
  // load of bales
  const load = new THREE.Group();
  const baleG = rbox(1.85, 1.05, 1.15, 0.14);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 2; j++)
      for (let k = 0; k < 2; k++) {
        const b = mesh(baleG, M.bale, -3.0 + i * 1.95, 2.0 + k * 1.07, -0.6 + j * 1.2);
        b.rotation.y = (((i * 7 + j * 3 + k) % 5) - 2) * 0.015;
        load.add(b);
      }
  g.add(load);
  // rope over load
  for (const x of [-3.0, -1.05, 0.9]) g.add(mesh(rbox(0.06, 0.06, 2.6, 0.02), M.cream, x, 3.1, 0, { cast: false }));
  // wheels
  for (const x of [3.3, -1.6, -2.85])
    for (const s of [-1, 1]) {
      const w = wheel(0.56, 0.44);
      w.position.set(x, 0.56, s * 1.06);
      g.add(w);
      wheels.push(w);
    }
  // mudguards
  for (const x of [3.3, -2.2]) for (const s of [-1, 1]) g.add(mesh(rbox(x > 0 ? 1.3 : 2.6, 0.12, 0.5, 0.05), M.darkSteel, x, 1.25, s * 1.06));
  return { group: g, wheels, load };
}

export interface Forklift {
  group: THREE.Group;
  carriage: THREE.Group;
  wheels: THREE.Group[];
}

export function makeForklift(): Forklift {
  const M = materials();
  const g = new THREE.Group();
  const wheels: THREE.Group[] = [];
  g.add(mesh(rbox(2.4, 1.0, 1.5, 0.22), M.yellow, -0.2, 0.95, 0));
  g.add(mesh(rbox(0.9, 0.9, 1.45, 0.25), M.darkSteel, -1.25, 1.0, 0)); // counterweight
  g.add(mesh(rbox(0.9, 0.12, 1.1, 0.05), M.darkSteel, -0.3, 1.5, 0)); // seat base
  g.add(mesh(rbox(0.5, 0.6, 0.7, 0.15), M.rubber, -0.5, 1.85, 0));
  // overhead guard
  for (const [x, z] of [
    [0.4, 0.62],
    [0.4, -0.62],
    [-0.95, 0.62],
    [-0.95, -0.62],
  ])
    g.add(mesh(rcyl(0.05, 1.7, 0.02, 8), M.darkSteel, x, 2.3, z));
  g.add(mesh(rbox(1.6, 0.1, 1.4, 0.04), M.darkSteel, -0.28, 3.15, 0));
  g.add(mesh(rbox(0.35, 0.2, 0.2, 0.06), M.lamp, 0.45, 3.0, 0.5, { cast: false }));
  // mast
  for (const s of [-1, 1]) g.add(mesh(rbox(0.14, 3.4, 0.14, 0.04), M.darkSteel, 1.05, 1.9, s * 0.45));
  g.add(mesh(rbox(0.12, 0.12, 1.0, 0.04), M.darkSteel, 1.05, 3.55, 0));
  const carriage = new THREE.Group();
  carriage.add(mesh(rbox(0.12, 0.9, 1.1, 0.04), M.darkSteel, 1.2, 0.45, 0));
  for (const s of [-1, 1]) carriage.add(mesh(rbox(1.4, 0.07, 0.16, 0.025), M.steel, 1.9, 0.05, s * 0.32));
  carriage.position.y = 0.25;
  g.add(carriage);
  for (const [x, r] of [
    [0.7, 0.4],
    [-1.1, 0.34],
  ])
    for (const s of [-1, 1]) {
      const w = wheel(r, 0.32);
      w.position.set(x, r, s * 0.75);
      g.add(w);
      wheels.push(w);
    }
  return { group: g, carriage, wheels };
}
