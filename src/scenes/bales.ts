import * as THREE from 'three';
import { mesh, rbox, rcyl, rcylZ } from '../lib/geometry';
import { materials } from '../lib/materials';
import { clamp, easeInOut, invLerp, lerp, rng, smoothstep } from '../lib/math';
import { stageLocal } from '../config/stages';
import { makeForklift, type Forklift } from './vehicles';
import type { FrameContext, LabelDef, SceneModule } from './types';

export const PULPER = new THREE.Vector3(-14, 0, 0);
export const PULPER_R = 3.4;
export const PULPER_TOP = 5.6;

/**
 * Stage 03 — Bales. The bale yard, a forklift that lifts one bale onto the
 * inclined conveyor, and the conveyor that tips it into the hydrapulper.
 */
export class BalesScene implements SceneModule {
  readonly group = new THREE.Group();
  readonly labels: LabelDef[];
  private fork: Forklift;
  private bale: THREE.Mesh;
  private beltBales: THREE.Mesh[] = [];
  private cleats: THREE.InstancedMesh;
  private foot = new THREE.Vector3(-26.4, 1.55, 1.0);
  private top = new THREE.Vector3(PULPER.x - PULPER_R + 0.9, PULPER_TOP + 1.8, 0.4);
  private beltLen: number;
  private tmp = new THREE.Object3D();

  constructor() {
    const M = materials();
    const g = this.group;
    const r = rng(77);

    // ----- yard stacks -----
    const baleG = rbox(1.8, 1.05, 1.2, 0.14);
    const spots: THREE.Matrix4[] = [];
    const add = (x: number, y: number, z: number, ry: number) => {
      this.tmp.position.set(x, y, z);
      this.tmp.rotation.set(0, ry, 0);
      this.tmp.updateMatrix();
      spots.push(this.tmp.matrix.clone());
    };
    const block = (x0: number, z0: number, nx: number, nz: number, ny: number) => {
      for (let i = 0; i < nx; i++)
        for (let k = 0; k < nz; k++) {
          const h = ny - (r() < 0.25 ? 1 : 0);
          for (let j = 0; j < h; j++) add(x0 + i * 1.92 + (r() - 0.5) * 0.08, 0.6 + j * 1.07, z0 + k * 1.3, (r() - 0.5) * 0.06);
        }
    };
    block(-45, -11, 5, 5, 3);
    block(-45, -3.6, 4, 3, 2);
    block(-36.4, -11, 2, 3, 2);
    add(-39, 0.6, 2.8, 0.4);
    add(-40.5, 0.6, 0.4, -0.2);
    add(-38.5, 1.67, 2.6, 0.5);
    const inst = new THREE.InstancedMesh(baleG, M.bale, spots.length);
    const col = new THREE.Color();
    spots.forEach((m, i) => {
      inst.setMatrixAt(i, m);
      col.setHSL(0.08 + r() * 0.04, 0.12 + r() * 0.15, 0.72 + r() * 0.22);
      inst.setColorAt(i, col);
    });
    inst.castShadow = inst.receiveShadow = true;
    g.add(inst);

    // ----- conveyor -----
    const dir = this.top.clone().sub(this.foot);
    this.beltLen = dir.length();
    const ang = Math.atan2(dir.y, dir.x);
    const conv = new THREE.Group();
    conv.add(mesh(rbox(this.beltLen + 0.6, 0.16, 1.5, 0.06), M.rubber, this.beltLen / 2, 0, 0));
    for (const s of [-1, 1]) conv.add(mesh(rbox(this.beltLen + 0.8, 0.42, 0.12, 0.05), M.yellow, this.beltLen / 2, 0.05, s * 0.85));
    for (const x of [0, this.beltLen]) conv.add(mesh(rcylZ(0.24, 1.75, 0.05, 20), M.steel, x, -0.05, 0));
    this.cleats = new THREE.InstancedMesh(rbox(0.08, 0.1, 1.4, 0.03), M.darkSteel, 18);
    conv.add(this.cleats);
    conv.position.copy(this.foot);
    conv.position.y -= 0.6;
    conv.rotation.z = ang;
    g.add(conv);
    // legs
    for (let s = 0.08; s < 1; s += 0.22) {
      const p = this.foot.clone().lerp(this.top, s);
      const h = p.y - 0.7;
      for (const dz of [-0.75, 0.75]) g.add(mesh(rcyl(0.07, h, 0.02, 8), M.darkSteel, p.x, h / 2, p.z + dz));
    }
    // hopper lip over the pulper
    g.add(mesh(rbox(1.4, 0.8, 2.0, 0.1), M.yellow, this.top.x + 0.6, this.top.y - 0.75, this.top.z));

    // ----- forklift + the hero bale -----
    this.fork = makeForklift();
    g.add(this.fork.group);
    this.bale = mesh(baleG, M.bale, -33, 0.6, 3);
    g.add(this.bale);
    for (let i = 0; i < 3; i++) {
      const b = mesh(baleG, M.bale);
      b.scale.setScalar(0.85);
      g.add(b);
      this.beltBales.push(b);
    }

    this.labels = [
      {
        text: 'Waste paper bales',
        stage: 'bales',
        anchor: () => new THREE.Vector3(-37, 3.6, -8),
        offset: [120, -110],
        window: [0.05, 0.9],
      },
      {
        text: 'To the pulper',
        stage: 'bales',
        anchor: () => this.foot.clone().lerp(this.top, 0.7).add(new THREE.Vector3(0, 0.6, 0)),
        offset: [110, -110],
        window: [0.55, 0.98],
      },
    ];
  }

  private beltPoint(s: number, out = new THREE.Vector3()) {
    return out.copy(this.foot).lerp(this.top, s);
  }

  update(ctx: FrameContext) {
    const t = stageLocal(ctx.p, 'bales');
    const time = ctx.time;
    const F = this.fork;

    // forklift choreography
    type K = { t: number; x: number; z: number; yaw: number; lift: number };
    const keys: K[] = [
      { t: 0.0, x: -28.0, z: 3, yaw: Math.PI, lift: 0.05 },
      { t: 0.18, x: -31.1, z: 3, yaw: Math.PI, lift: 0.05 },
      { t: 0.3, x: -31.1, z: 3, yaw: Math.PI, lift: 0.55 },
      { t: 0.44, x: -29.4, z: 5.6, yaw: Math.PI * 1.5, lift: 0.6 },
      { t: 0.56, x: -28.3, z: this.foot.z, yaw: Math.PI * 2, lift: 0.7 },
      { t: 0.66, x: -28.3, z: this.foot.z, yaw: Math.PI * 2, lift: 1.05 },
      { t: 0.8, x: -30.5, z: 3.8, yaw: Math.PI * 2, lift: 0.1 },
    ];
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1].t) i++;
    const a = keys[i];
    const b = keys[i + 1];
    const e = easeInOut(invLerp(a.t, b.t, t));
    F.group.position.set(lerp(a.x, b.x, e), 0, lerp(a.z, b.z, e));
    F.group.rotation.y = lerp(a.yaw, b.yaw, e);
    F.carriage.position.y = lerp(a.lift, b.lift, e);
    const moving = Math.abs(b.x - a.x) + Math.abs(b.z - a.z);
    for (const w of F.wheels) w.rotation.z = -t * 40 * (moving > 0 ? 1 : 0.2);

    // the hero bale
    const B = this.bale;
    if (t < 0.2) {
      B.position.set(-33, 0.6, 3);
      B.rotation.set(0, 0, 0);
      B.visible = true;
    } else if (t < 0.66) {
      F.group.updateMatrixWorld(true);
      F.carriage.localToWorld(B.position.set(1.95, 0.62, 0));
      B.rotation.set(0, F.group.rotation.y, 0);
      B.visible = true;
    } else {
      const s = invLerp(0.66, 0.96, t);
      if (s < 1) {
        this.beltPoint(s, B.position);
        B.position.y += 0.62;
        B.rotation.set(0, 0, Math.atan2(this.top.y - this.foot.y, this.top.x - this.foot.x));
        B.visible = true;
      } else {
        B.visible = false;
      }
      const drop = invLerp(0.95, 1, t);
      if (drop > 0 && drop < 1) {
        B.visible = true;
        B.position.set(this.top.x + 1.4 + drop * 1.2, this.top.y - drop * drop * 3.2, this.top.z);
        B.rotation.z = -drop * 1.2;
      }
    }

    // ambient belt traffic + cleats
    const speed = 0.06;
    const ang = Math.atan2(this.top.y - this.foot.y, this.top.x - this.foot.x);
    // while the camera hovers over the pulper, keep belt traffic down the belt,
    // well out of the lens, so nothing huge swings through the close-up
    const hover = smoothstep(0.3, 0.325, ctx.p) * (1 - smoothstep(0.43, 0.46, ctx.p));
    const cutoff = 0.92 - 0.42 * hover;
    this.beltBales.forEach((bb, k) => {
      const s = (time * speed + k / 3) % 1;
      const vis = s < cutoff && (t < 0.6 || t > 0.99 || Math.abs(s - invLerp(0.66, 0.96, t)) > 0.2);
      bb.visible = vis;
      this.beltPoint(s, bb.position);
      bb.position.y += 0.55;
      bb.rotation.set(0, 0, ang);
    });
    for (let c = 0; c < 18; c++) {
      const s = ((time * speed * this.beltLen) / this.beltLen + c / 18) % 1;
      this.tmp.position.set(s * this.beltLen, 0.1, 0);
      this.tmp.rotation.set(0, 0, 0);
      this.tmp.updateMatrix();
      this.cleats.setMatrixAt(c, this.tmp.matrix);
    }
    this.cleats.instanceMatrix.needsUpdate = true;
    void clamp;
  }
}
