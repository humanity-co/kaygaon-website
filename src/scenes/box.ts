import * as THREE from 'three';
import { mesh, rbox, rcylZ } from '../lib/geometry';
import { materials } from '../lib/materials';
import { easeInOut, easeOut, invLerp, smoothstep } from '../lib/math';
import { stageLocal } from '../config/stages';
import type { FrameContext, LabelDef, SceneModule } from './types';

/**
 * Stage 08 — The box. A strip of our kraft is fluted into a sine wave, liners
 * close on it (single-wall corrugated board, shown in cut-away), a box blank
 * folds itself up and the finished boxes stack onto a pallet.
 */
export const BOX_AREA = new THREE.Vector3(82, 0, 12);

const BOARD_L = 7;
const BOARD_W = 3.2;
const FLUTE_PITCH = 0.42;

function fluteGeometry(amp: number, seg = 360): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(BOARD_L, BOARD_W, seg, 1);
  g.rotateX(-Math.PI / 2);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    p.setY(i, Math.sin((x / FLUTE_PITCH) * Math.PI * 2) * amp);
  }
  g.computeVertexNormals();
  return g;
}

export class BoxScene implements SceneModule {
  readonly group = new THREE.Group();
  readonly labels: LabelDef[];
  private flute: THREE.Mesh;
  private fluteAmp = -1;
  private linerTop: THREE.Mesh;
  private linerBot: THREE.Mesh;
  private boardGroup = new THREE.Group();
  private walls: THREE.Group[] = [];
  private flaps: THREE.Group[] = [];
  private blank = new THREE.Group();
  private stack: THREE.Mesh[] = [];
  private feedRoll: THREE.Object3D;

  constructor() {
    const M = materials();
    const g = this.group;
    const A = BOX_AREA;

    // converting table + corrugator rolls
    g.add(mesh(rbox(20, 0.25, 6.5, 0.1), M.machineCream, A.x, 1.05, A.z));
    for (const x of [-9, 9]) for (const z of [-2.8, 2.8]) g.add(mesh(rbox(0.3, 1.0, 0.3, 0.06), M.darkSteel, A.x + x, 0.5, A.z + z));
    g.add(mesh(rbox(20.2, 0.12, 6.7, 0.05), M.red, A.x, 0.88, A.z));
    // the corrugating rolls (meshing flutes) at the start of the board
    for (const y of [0.4, 1.25]) {
      const roll = mesh(rcylZ(0.38, BOARD_W + 0.6, 0.06, 36), M.chrome, A.x - 8.6, 1.6 + y, A.z);
      g.add(roll);
      if (y > 1) this.feedRoll = roll;
    }
    this.feedRoll ??= new THREE.Object3D();
    for (const s of [-1, 1]) g.add(mesh(rbox(1.4, 2.8, 0.3, 0.1), M.machine, A.x - 8.6, 2.2, A.z + s * (BOARD_W / 2 + 0.5)));

    // corrugated board (flute + liners), cut-away facing the camera
    this.flute = new THREE.Mesh(fluteGeometry(0.001), M.kraftLight.clone());
    (this.flute.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    this.flute.castShadow = true;
    this.boardGroup.add(this.flute);
    this.linerTop = mesh(rbox(BOARD_L, 0.04, BOARD_W, 0.015), M.kraft, 0, 0.2, 0);
    this.linerBot = mesh(rbox(BOARD_L, 0.04, BOARD_W, 0.015), M.kraft, 0, -0.2, 0);
    this.boardGroup.add(this.linerTop, this.linerBot);
    this.boardGroup.position.set(A.x - 4.4, 1.55, A.z);
    g.add(this.boardGroup);

    // box blank that folds into a regular slotted carton
    const bw = 2.2;
    const bd = 1.7;
    const bh = 1.5;
    const th = 0.06;
    const panel = (w: number, h: number) => mesh(rbox(w, h, th, 0.02), M.box);
    const base = mesh(rbox(bw, th, bd, 0.02), M.box, 0, th / 2, 0);
    this.blank.add(base);
    // hinge groups: front(+z), back(-z), left(-x), right(+x)
    const hinge = (pos: THREE.Vector3, rotAxis: 'x' | 'z', w: number, sign: number) => {
      const hg = new THREE.Group();
      hg.position.copy(pos);
      const p = panel(w, bh);
      p.position.set(0, bh / 2, 0);
      if (rotAxis === 'z') p.rotation.y = Math.PI / 2;
      hg.add(p);
      // top flap on each wall
      const fg = new THREE.Group();
      fg.position.y = bh;
      const f = panel(w, rotAxis === 'x' ? bd / 2 : bw / 2);
      f.position.y = (rotAxis === 'x' ? bd / 2 : bw / 2) / 2;
      if (rotAxis === 'z') f.rotation.y = Math.PI / 2;
      fg.add(f);
      hg.add(fg);
      hg.userData = { axis: rotAxis, sign };
      fg.userData = { axis: rotAxis, sign };
      this.walls.push(hg);
      this.flaps.push(fg);
      this.blank.add(hg);
    };
    hinge(new THREE.Vector3(0, 0, bd / 2), 'x', bw, 1);
    hinge(new THREE.Vector3(0, 0, -bd / 2), 'x', bw, -1);
    hinge(new THREE.Vector3(-bw / 2, 0, 0), 'z', bd, 1);
    hinge(new THREE.Vector3(bw / 2, 0, 0), 'z', bd, -1);
    this.blank.position.set(A.x + 3.2, 1.18, A.z);
    g.add(this.blank);

    // pallet + stack of finished boxes
    const pallet = new THREE.Group();
    for (const z of [-1.1, 0, 1.1]) pallet.add(mesh(rbox(4.8, 0.3, 0.5, 0.05), M.kraftPlain, 0, 0.15, z));
    for (const x of [-2.2, 0, 2.2]) pallet.add(mesh(rbox(0.5, 0.12, 3.0, 0.04), M.kraftPlain, x, 0.36, 0));
    pallet.position.set(A.x + 12.5, 0, A.z);
    g.add(pallet);
    const boxG = rbox(bw, bh, bd, 0.05);
    for (let y = 0; y < 3; y++)
      for (let x = 0; x < 2; x++)
        for (let z = 0; z < 2; z++) {
          const b = mesh(boxG, M.box, A.x + 11.3 + x * 2.3, 0.42 + bh / 2 + y * (bh + 0.02), A.z - 0.9 + z * 1.8);
          b.userData.rest = b.position.y;
          this.stack.push(b);
          g.add(b);
        }

    this.labels = [
      {
        text: 'Liner · Flute · Liner',
        stage: 'box',
        anchor: () => this.boardGroup.localToWorld(new THREE.Vector3(-BOARD_L / 2 + 0.6, 0.2, BOARD_W / 2)),
        offset: [-170, -110],
        window: [0.08, 0.5],
      },
      {
        text: 'Corrugated box',
        stage: 'box',
        anchor: () => this.blank.localToWorld(new THREE.Vector3(0, 1.8, 0)),
        offset: [120, -120],
        window: [0.45, 0.98],
      },
    ];
  }

  update(ctx: FrameContext) {
    const visible = ctx.p > 0.6 && ctx.p < 0.95;
    if (!visible) return;
    const t = stageLocal(ctx.p, 'box');
    // 1. flute forms
    const amp = 0.17 * easeInOut(invLerp(0.02, 0.3, t));
    const q = Math.round(amp * 200) / 200;
    if (q !== this.fluteAmp) {
      this.fluteAmp = q;
      this.flute.geometry.dispose();
      this.flute.geometry = fluteGeometry(Math.max(0.001, q));
    }
    // 2. liners close in
    const close = easeOut(invLerp(0.22, 0.42, t));
    this.linerTop.position.y = 0.2 + (1 - close) * 1.4;
    this.linerBot.position.y = -0.2 - (1 - close) * 0.0;
    this.linerTop.visible = close > 0.001;
    (this.linerTop.material as THREE.MeshStandardMaterial).opacity = 1;
    this.feedRoll.rotation.z = ctx.time * 2;
    // 3. the blank folds into a box
    const fold = easeInOut(invLerp(0.42, 0.66, t));
    const flap = easeInOut(invLerp(0.62, 0.78, t));
    this.walls.forEach((w, i) => {
      const { axis, sign } = w.userData as { axis: 'x' | 'z'; sign: number };
      const open = (1 - fold) * (Math.PI / 2);
      if (axis === 'x') w.rotation.x = open * sign;
      else w.rotation.z = open * sign;
      const fg = this.flaps[i];
      const fa = -flap * (Math.PI / 2) * 0.98;
      if (axis === 'x') fg.rotation.x = fa * sign;
      else fg.rotation.z = fa * sign;
    });
    // 4. boxes stack onto the pallet one by one
    const st = invLerp(0.72, 0.98, t);
    this.stack.forEach((b, i) => {
      const k = smoothstep(i / this.stack.length, (i + 1.6) / this.stack.length, st);
      b.visible = k > 0.001;
      b.position.y = (b.userData.rest as number) + (1 - easeOut(k)) * 3.5;
      b.scale.setScalar(0.85 + 0.15 * k);
    });
  }
}
