import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Geometry helpers for the "premium toy model" look: every edge is softened
 * so highlights roll off instead of cutting hard. Geometries are cached.
 */
const cache = new Map<string, THREE.BufferGeometry>();
const cached = <T extends THREE.BufferGeometry>(key: string, make: () => T): T => {
  let g = cache.get(key) as T | undefined;
  if (!g) {
    g = make();
    cache.set(key, g);
  }
  return g;
};

export const rbox = (w: number, h: number, d: number, r = 0.08, seg = 3) =>
  cached(`rb${w}|${h}|${d}|${r}|${seg}`, () => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) * 0.999));

/** Cylinder along Y with rounded rims (lathe profile). */
export const rcyl = (radius: number, height: number, bevel = 0.06, radial = 40, rTop = radius) =>
  cached(`rc${radius}|${height}|${bevel}|${radial}|${rTop}`, () => {
    const b = Math.min(bevel, radius * 0.5, height * 0.5);
    const pts: THREE.Vector2[] = [];
    const h2 = height / 2;
    pts.push(new THREE.Vector2(0, -h2));
    pts.push(new THREE.Vector2(radius - b, -h2));
    for (let i = 1; i <= 5; i++) {
      const a = -Math.PI / 2 + (i / 5) * (Math.PI / 2);
      pts.push(new THREE.Vector2(radius - b + Math.cos(a) * b, -h2 + b + Math.sin(a) * b));
    }
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * (Math.PI / 2);
      pts.push(new THREE.Vector2(rTop - b + Math.cos(a) * b, h2 - b + Math.sin(a) * b));
    }
    pts.push(new THREE.Vector2(0, h2));
    const g = new THREE.LatheGeometry(pts, radial);
    g.computeVertexNormals();
    return g;
  });

/** Same as rcyl but lying along Z (rolls, cylinders, reels). */
export const rcylZ = (radius: number, length: number, bevel = 0.06, radial = 40) =>
  cached(`rz${radius}|${length}|${bevel}|${radial}`, () => {
    const g = rcyl(radius, length, bevel, radial).clone();
    g.rotateX(Math.PI / 2);
    return g;
  });

/** Open-top tank: thick walled lathe (pulper, ETP clarifiers). */
export const tank = (radius: number, height: number, wall = 0.18, radial = 64) =>
  cached(`tk${radius}|${height}|${wall}`, () => {
    const r = radius;
    const pts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(r - 0.1, 0),
      new THREE.Vector2(r, 0.1),
      new THREE.Vector2(r, height - 0.06),
      new THREE.Vector2(r - 0.04, height),
      new THREE.Vector2(r - wall + 0.04, height),
      new THREE.Vector2(r - wall, height - 0.06),
      new THREE.Vector2(r - wall, wall),
      new THREE.Vector2(0.001, wall),
    ];
    const g = new THREE.LatheGeometry(pts, radial);
    g.computeVertexNormals();
    return g;
  });

/** Barrel-vault roof extruded along X. */
export const barrelRoof = (length: number, span: number, rise: number, thick = 0.25) =>
  cached(`br${length}|${span}|${rise}|${thick}`, () => {
    const shape = new THREE.Shape();
    const N = 28;
    const half = span / 2;
    const R = (half * half + rise * rise) / (2 * rise);
    const c = rise - R;
    const a0 = Math.asin(half / R);
    for (let i = 0; i <= N; i++) {
      const a = -a0 + (i / N) * 2 * a0;
      const x = Math.sin(a) * R;
      const y = c + Math.cos(a) * R;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    for (let i = N; i >= 0; i--) {
      const a = -a0 + (i / N) * 2 * a0;
      shape.lineTo(Math.sin(a) * (R + thick), c + Math.cos(a) * (R + thick));
    }
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: length,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 3,
      curveSegments: 4,
    });
    g.translate(0, 0, -length / 2);
    g.rotateY(Math.PI / 2);
    g.computeVertexNormals();
    return g;
  });

/** Ribbon geometry following a 2D path in XY, extruded across Z (paper sheet). */
export function ribbon(points: THREE.Vector2[], width: number, samples = 400): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve(points);
  const pts = curve.getSpacedPoints(samples);
  const len = curve.getLength();
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const u = (i / (pts.length - 1)) * len;
    pos.push(pts[i].x, pts[i].y, -width / 2, pts[i].x, pts[i].y, width / 2);
    uv.push(u, 0, u, 1);
    if (i < pts.length - 1) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.length = len;
  return g;
}

/** Utility: mesh with shadows enabled */
export function mesh(
  g: THREE.BufferGeometry,
  m: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  opts: { cast?: boolean; receive?: boolean } = {},
): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = opts.cast ?? true;
  o.receiveShadow = opts.receive ?? true;
  return o;
}
