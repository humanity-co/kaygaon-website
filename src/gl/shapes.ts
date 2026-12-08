import { LAND_B64, LAND_H, LAND_W } from '../data/landmask';

/**
 * CPU-side target point sets. Every shape fills exactly N vec4s: xyz is a
 * position (or animation parameters, depending on the code), w is a CODE that
 * tells the vertex shader how to animate and colour that point.
 * Codes are mirrored in particles.ts — keep them in sync.
 */
export const C = {
  STATIC: 0,
  REEL_X: 1, // rotate about x (hero / outro reel)
  VORTEX: 2, // (angle0, y01, jitter) → swirling funnel
  TANK: 3, // static tank wall, slow spin about y
  STREAM: 4, // (x0, angle, radius01) → flow along x through screens
  DRUM: 5, // screen drum, spins about x
  REJECT: 6, // (x, phase, z) → falls out of the drum
  SHEET: 7, // (x0, z, jitter) → sheet flowing over dryer cylinders
  ROLLER: 8, // static roller points
  FEED: 9, // (x0, z, jitter) → sheet feeding onto the reel
  REEL_Z: 10, // winding reel, spins about z
  LAND: 11,
  OCEAN: 12,
  HOME: 13,
  BALE: 14,
  STRAP: 15,
  BOX: 16,
  FLUTE: 17,
} as const;

/** Shared with the shader: the machine sheet path and the screening pipe path. */
export const SHEET = { len: 6.4, half: 1.25, amp: 0.5, k: 2.6, start: -0.6 };
export const STREAM = { len: 7.0 };
export const FEED = { R: 1.15, cx: 0.9 };

type Rand = () => number;
function mulberry(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Writer {
  i = 0;
  constructor(readonly a: Float32Array, readonly n: number) {}
  put(x: number, y: number, z: number, w: number) {
    if (this.i >= this.n) return;
    const o = this.i * 4;
    this.a[o] = x;
    this.a[o + 1] = y;
    this.a[o + 2] = z;
    this.a[o + 3] = w;
    this.i++;
  }
  left() {
    return this.n - this.i;
  }
}

const TAU = Math.PI * 2;

/** Jumbo reel along x: wound outer surface, spiral end faces, core. */
function reel(w: Writer, r: Rand, n: number, len: number, R: number, code: number) {
  const core = R * 0.17;
  const nSurf = Math.floor(n * 0.5);
  const nFace = Math.floor(n * 0.4);
  for (let k = 0; k < nSurf; k++) {
    const a = r() * TAU;
    const rr = R + (r() - 0.5) * 0.012;
    w.put((r() - 0.5) * len, Math.cos(a) * rr, Math.sin(a) * rr, code);
  }
  // spiral of wound layers on both faces (tight Archimedean spiral)
  const turns = 46;
  for (let k = 0; k < nFace; k++) {
    const u = r();
    const th = u * turns * TAU;
    const rr = core + (R - core) * u + (r() - 0.5) * 0.006;
    const side = r() < 0.5 ? -1 : 1;
    w.put(side * len * 0.5 + (r() - 0.5) * 0.01, Math.cos(th) * rr, Math.sin(th) * rr, code);
  }
  const rest = n - nSurf - nFace;
  for (let k = 0; k < rest; k++) {
    const a = r() * TAU;
    const L = len * 1.08;
    w.put((r() - 0.5) * L, Math.cos(a) * core * 0.8, Math.sin(a) * core * 0.8, code);
  }
}

function boxSurface(w: Writer, r: Rand, n: number, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, code: number, jitter = 0.02) {
  const ax = sy * sz, ay = sx * sz, az = sx * sy;
  const tot = ax + ay + az;
  for (let k = 0; k < n; k++) {
    const f = r() * tot;
    const s = r() < 0.5 ? -0.5 : 0.5;
    let x = (r() - 0.5) * sx, y = (r() - 0.5) * sy, z = (r() - 0.5) * sz;
    if (f < ax) x = s * sx;
    else if (f < ax + ay) y = s * sy;
    else z = s * sz;
    const j = (r() - 0.5) * jitter;
    w.put(cx + x + j, cy + y + j, cz + z + j, code);
  }
}

function decodeLand() {
  const bin = atob(LAND_B64);
  const bits = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bits[i] = bin.charCodeAt(i);
  return (lat: number, lon: number) => {
    const row = Math.min(LAND_H - 1, Math.max(0, Math.floor(((90 - lat) / 180) * LAND_H)));
    let col = Math.floor(((lon + 180) / 360) * LAND_W);
    col = ((col % LAND_W) + LAND_W) % LAND_W;
    const k = row * LAND_W + col;
    return (bits[k >> 3] >> (k & 7)) & 1;
  };
}

export const GLOBE_R = 2.0;
export function latLon(lat: number, lon: number, r = GLOBE_R): [number, number, number] {
  const la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180;
  return [r * Math.cos(la) * Math.sin(lo), r * Math.sin(la), r * Math.cos(la) * Math.cos(lo)];
}
/** Kaygaon village, approx. (Census village record ≈ 19.64° N, 75.03° E). */
export const HOME = { lat: 19.65, lon: 75.04 };

export type ShapeGen = (a: Float32Array, n: number) => void;

export const SHAPES: ShapeGen[] = [
  // 0 · hero jumbo reel
  (a, n) => {
    const w = new Writer(a, n);
    reel(w, mulberry(1), n, 4.4, 1.45, C.REEL_X);
  },
  // 1 · waste-paper bales, stacked
  (a, n) => {
    const w = new Writer(a, n), r = mulberry(2);
    const bales: [number, number, number][] = [];
    const bx = 1.15, by = 0.82, bz = 0.95;
    for (let ix = 0; ix < 3; ix++) for (let iz = 0; iz < 2; iz++) bales.push([(ix - 1) * (bx + 0.07), -by * 0.5 - 0.02, (iz - 0.5) * (bz + 0.07)]);
    for (let ix = 0; ix < 2; ix++) bales.push([(ix - 0.5) * (bx + 0.07), by * 0.5 + 0.02, 0.05]);
    bales.push([0.15, by * 1.5 + 0.06, 0.0]);
    const per = Math.floor((n * 0.9) / bales.length);
    for (const [x, y, z] of bales) {
      // compressed paper: mostly on the faces, some just inside, shredded edges
      boxSurface(w, r, Math.floor(per * 0.8), x, y, z, bx, by, bz, C.BALE, 0.05);
      for (let k = 0; k < per * 0.2; k++) w.put(x + (r() - 0.5) * bx * 0.92, y + (r() - 0.5) * by * 0.92, z + (r() - 0.5) * bz * 0.92, C.BALE);
    }
    // wire straps around each bale
    const sp = Math.floor(w.left() / bales.length);
    for (const [x, y, z] of bales) {
      for (let k = 0; k < sp; k++) {
        const strap = (k % 3) - 1;
        const t = r() * 4;
        const sx = x + strap * bx * 0.3;
        let yy = 0, zz = 0;
        if (t < 1) { yy = by / 2; zz = (t - 0.5) * bz; }
        else if (t < 2) { yy = -by / 2; zz = (t - 1.5) * bz; }
        else if (t < 3) { zz = bz / 2; yy = (t - 2.5) * by; }
        else { zz = -bz / 2; yy = (t - 3.5) * by; }
        w.put(sx, y + yy * 1.02, z + zz * 1.02, C.STRAP);
      }
    }
    while (w.left()) w.put((r() - 0.5) * 4, -0.84, (r() - 0.5) * 2.5, C.BALE); // floor scraps
  },
  // 2 · hydrapulper vortex inside a tank
  (a, n) => {
    const w = new Writer(a, n), r = mulberry(3);
    const nv = Math.floor(n * 0.78);
    for (let k = 0; k < nv; k++) w.put(r() * TAU, r(), r(), C.VORTEX);
    const nt = Math.floor(n * 0.16);
    for (let k = 0; k < nt; k++) {
      const a2 = r() * TAU, y = (r() - 0.5) * 2.6;
      const ring = r() < 0.25; // rim + base rings emphasised
      const yy = ring ? (r() < 0.5 ? 1.3 : -1.3) : y;
      w.put(Math.cos(a2) * 1.85, yy, Math.sin(a2) * 1.85, C.TANK);
    }
    // rotor at the bottom
    while (w.left()) {
      const a2 = r() * TAU, rr = Math.sqrt(r()) * 0.5;
      w.put(Math.cos(a2) * rr, -1.32 + (r() - 0.5) * 0.04, Math.sin(a2) * rr, C.TANK);
    }
  },
  // 3 · cleaning & screening: stream through two rotating screen drums
  (a, n) => {
    const w = new Writer(a, n), r = mulberry(4);
    const ns = Math.floor(n * 0.62);
    for (let k = 0; k < ns; k++) w.put(r() * STREAM.len, r() * TAU, Math.sqrt(r()), C.STREAM);
    const nd = Math.floor(n * 0.3);
    for (let k = 0; k < nd; k++) {
      const drum = k % 2 ? 1.25 : -1.25;
      const a2 = r() * TAU;
      const R = 0.78;
      // wire-mesh look: points snapped onto rings and longitudinal bars
      const grid = r() < 0.5;
      const x = grid ? Math.round((r() - 0.5) * 12) / 12 * 1.2 : (r() - 0.5) * 1.2;
      const aa = grid ? a2 : Math.round((a2 / TAU) * 28) / 28 * TAU;
      w.put(drum + x, Math.cos(aa) * R, Math.sin(aa) * R, C.DRUM);
    }
    while (w.left()) w.put(k2(r) ? 1.25 : -1.25, r(), (r() - 0.5) * 0.9, C.REJECT);
    function k2(rr: Rand) { return rr() < 0.5; }
  },
  // 4 · paper machine: sheet over dryer cylinders
  (a, n) => {
    const w = new Writer(a, n), r = mulberry(5);
    const ns = Math.floor(n * 0.6);
    for (let k = 0; k < ns; k++) w.put(r() * SHEET.len, (r() - 0.5) * 2 * SHEET.half, r(), C.SHEET);
    // dryer cylinders sitting under the crests / over the troughs of the sheet path
    const rollers: [number, number, number][] = [];
    const step = Math.PI / SHEET.k;
    for (let i = 0; i < 4; i++) {
      const x = SHEET.start + (Math.PI / 2 + i * Math.PI) / SHEET.k;
      if (x > SHEET.len / 2) break;
      const up = i % 2 === 0;
      const rr = 0.36;
      rollers.push([x, up ? SHEET.amp - rr - 0.03 : -SHEET.amp + rr + 0.03, rr]);
    }
    rollers.push([-2.4, -0.38, 0.12], [-1.6, -0.38, 0.12], [-0.95, -0.36, 0.14]); // wire/table rolls
    void step;
    const nr = Math.floor(w.left() * 0.85 / rollers.length);
    for (const [x, y, R] of rollers) {
      for (let k = 0; k < nr; k++) {
        const a2 = r() * TAU;
        const end = r() < 0.12;
        const rr = end ? R * Math.sqrt(r()) : R;
        const z = end ? (r() < 0.5 ? -1 : 1) * SHEET.half * 1.08 : (r() - 0.5) * 2 * SHEET.half * 1.08;
        w.put(x + Math.cos(a2) * rr, y + Math.sin(a2) * rr, z, C.ROLLER);
      }
    }
    // headbox at the wet end
    while (w.left()) {
      const t = r();
      w.put(-3.25 + (r() - 0.5) * 0.35, -0.2 + t * 0.55, (r() - 0.5) * 2 * SHEET.half * 1.1, C.ROLLER);
    }
  },
  // 5 · reel winding: sheet feeds onto a growing jumbo reel (axis z)
  (a, n) => {
    const w = new Writer(a, n), r = mulberry(6);
    const nf = Math.floor(n * 0.32);
    for (let k = 0; k < nf; k++) w.put(r(), (r() - 0.5) * 2 * 1.3, r(), C.FEED);
    const R = FEED.R, len = 2.6, core = 0.2;
    const nr = w.left();
    for (let k = 0; k < nr; k++) {
      const f = r();
      let x: number, y: number, z: number;
      if (f < 0.55) {
        const a2 = r() * TAU;
        x = Math.cos(a2) * R; y = Math.sin(a2) * R; z = (r() - 0.5) * len;
      } else if (f < 0.95) {
        const u = r(), th = u * 40 * TAU, rr = core + (R - core) * u;
        x = Math.cos(th) * rr; y = Math.sin(th) * rr; z = (r() < 0.5 ? -0.5 : 0.5) * len;
      } else {
        const a2 = r() * TAU;
        x = Math.cos(a2) * core * 0.7; y = Math.sin(a2) * core * 0.7; z = (r() - 0.5) * len * 1.35;
      }
      w.put(x + FEED.cx, y, z, C.REEL_Z);
    }
  },
  // 6 · corrugated box, flaps open, with a flute cross-section strip
  (a, n) => {
    const w = new Writer(a, n), r = mulberry(7);
    const sx = 2.3, sy = 1.6, sz = 1.6;
    const nb = Math.floor(n * 0.62);
    // 5 faces (no top)
    const faces = [sx * sy, sx * sy, sz * sy, sz * sy, sx * sz];
    const tot = faces.reduce((p, c) => p + c, 0);
    for (let k = 0; k < nb; k++) {
      let f = r() * tot, face = 0;
      while (f > faces[face]) f -= faces[face++];
      const u = r() - 0.5, v = r() - 0.5;
      const edge = r() < 0.18; // emphasise edges
      const uu = edge ? Math.sign(u) * 0.5 : u, vv = edge ? v : v;
      let p: [number, number, number];
      if (face === 0) p = [uu * sx, vv * sy, sz / 2];
      else if (face === 1) p = [uu * sx, vv * sy, -sz / 2];
      else if (face === 2) p = [sx / 2, vv * sy, uu * sz];
      else if (face === 3) p = [-sx / 2, vv * sy, uu * sz];
      else p = [uu * sx, -sy / 2, vv * sz];
      w.put(p[0], p[1], p[2], edge ? C.STRAP : C.BOX);
    }
    // four flaps hinged at the top edges, opened outward ~120°
    const nfl = Math.floor(n * 0.22);
    const open = (115 * Math.PI) / 180;
    for (let k = 0; k < nfl; k++) {
      const flap = k % 4, u = r() - 0.5, t = r();
      const top = sy / 2;
      let x = 0, y = 0, z = 0;
      if (flap < 2) {
        const s = flap === 0 ? 1 : -1, L = sz / 2;
        x = u * sx;
        y = top + Math.cos(Math.PI - open) * t * L * 0 + Math.sin(open) * t * L;
        z = s * (sz / 2 + -Math.cos(open) * t * L);
      } else {
        const s = flap === 2 ? 1 : -1, L = sz / 2;
        z = u * sz * 0.98;
        y = top + Math.sin(open) * t * L;
        x = s * (sx / 2 + -Math.cos(open) * t * L);
      }
      w.put(x, y, z, C.BOX);
    }
    // corrugated board cross-section: liner / flute / liner
    while (w.left()) {
      const t = r(), layer = r();
      const x = -1.9 + t * 3.8;
      const z = sz / 2 + 0.9;
      let y: number;
      if (layer < 0.3) y = -0.8 + 0.12;
      else if (layer < 0.6) y = -0.8 - 0.12;
      else y = -0.8 + Math.sin(t * 3.8 * 9) * 0.11;
      w.put(x, y, z + (r() - 0.5) * 0.25, C.FLUTE);
    }
  },
  // 7 · dotted export globe
  (a, n) => {
    const w = new Writer(a, n), r = mulberry(8);
    const land = decodeLand();
    const nh = Math.floor(n * 0.012);
    const no = Math.floor(n * 0.12);
    const nl = n - nh - no;
    const M = Math.floor(nl / 0.27);
    const golden = Math.PI * (3 - Math.sqrt(5));
    const pts: number[] = [];
    for (let i = 0; i < M; i++) {
      const y = 1 - (i / (M - 1)) * 2;
      const rr = Math.sqrt(1 - y * y), th = golden * i;
      const x = Math.cos(th) * rr, z = Math.sin(th) * rr;
      const lat = (Math.asin(y) * 180) / Math.PI, lon = (Math.atan2(x, z) * 180) / Math.PI;
      if (land(lat, lon)) pts.push(x, y, z);
    }
    const cnt = pts.length / 3;
    for (let k = 0; k < nl; k++) {
      const j = Math.floor((k / nl) * cnt) % cnt;
      const s = GLOBE_R * (1 + (r() - 0.5) * 0.004);
      w.put(pts[j * 3] * s, pts[j * 3 + 1] * s, pts[j * 3 + 2] * s, C.LAND);
    }
    for (let k = 0; k < no; k++) {
      const u = r() * 2 - 1, th = r() * TAU, rr = Math.sqrt(1 - u * u);
      const s = GLOBE_R * 0.995;
      w.put(Math.cos(th) * rr * s, u * s, Math.sin(th) * rr * s, C.OCEAN);
    }
    const h = latLon(HOME.lat, HOME.lon, GLOBE_R * 1.01);
    for (let k = 0; k < nh; k++) {
      const s = 0.07 * Math.sqrt(r()), th = r() * TAU;
      w.put(h[0] + Math.cos(th) * s, h[1] + Math.sin(th) * s, h[2] + (r() - 0.5) * s, C.HOME);
    }
  },
];

/** Builds all target arrays, yielding between shapes so the preloader can tick. */
export async function buildShapes(n: number, onProgress: (v: number) => void) {
  const out: Float32Array[] = [];
  for (let s = 0; s < SHAPES.length; s++) {
    const a = new Float32Array(n * 4);
    SHAPES[s](a, n);
    out.push(a);
    onProgress((s + 1) / SHAPES.length);
    await new Promise((r) => setTimeout(r, 0));
  }
  return out;
}
