import * as THREE from 'three';
import { mesh, rbox, rcylZ, ribbon } from '../lib/geometry';
import { materials } from '../lib/materials';
import { easeInOut, invLerp, lerp, smoothstep } from '../lib/math';
import { stageLocal } from '../config/stages';
import { MACHINE_WIDTH, POPE, POPE_CORE, SHEET_SPEED } from './paperMachine';
import type { FrameContext, LabelDef, SceneModule } from './types';

/**
 * Stage 07 — Pope reel & rewinder. The web winds onto a jumbo reel that
 * visibly grows; a second jumbo unwinds through the slitter, whose red blades
 * cut it into buyer-width reels.
 */
const JUMBO = new THREE.Vector3(62.4, 2.0, 0);
const SLIT = new THREE.Vector3(65.4, 1.15, 0);
const WIDTHS = [1.45, 1.05, 1.3, 0.95];

interface Roll {
  group: THREE.Group;
  paper: THREE.Mesh;
  caps: THREE.Mesh[];
}

function makeRoll(len: number, core = 0.2): Roll {
  const M = materials();
  const group = new THREE.Group();
  const paper = mesh(rcylZ(1, len, 0.05, 64), M.reelSide);
  group.add(paper);
  const caps: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.CircleGeometry(0.985, 64), M.reelEnd);
    c.position.z = (s * len) / 2 + s * 0.003;
    c.rotation.y = s > 0 ? 0 : Math.PI;
    group.add(c);
    caps.push(c);
  }
  group.add(mesh(rcylZ(core, len + 0.8, 0.04, 20), M.steel));
  return { group, paper, caps };
}

export class ReelScene implements SceneModule {
  readonly group = new THREE.Group();
  readonly labels: LabelDef[];
  private pope: Roll;
  private jumbo: Roll;
  private slits: Roll[] = [];
  private blades: THREE.Mesh[] = [];
  private web: THREE.Mesh;
  radius = POPE_CORE;

  constructor() {
    const M = materials();
    const g = this.group;
    const W = MACHINE_WIDTH;

    // pope reel stand: red arms, the one hit of accent colour in the hall
    for (const s of [-1, 1]) {
      g.add(mesh(rbox(3.6, 0.5, 0.45, 0.14), M.machineCream, POPE.x, 0.6, s * (W / 2 + 0.7)));
      const arm = mesh(rbox(0.5, 3.4, 0.4, 0.14), M.red, POPE.x - 0.9, 2.1, s * (W / 2 + 0.7));
      arm.rotation.z = -0.3;
      g.add(arm);
      g.add(mesh(rbox(0.6, 3.2, 0.45, 0.14), M.machineCream, POPE.x + 1.2, 1.7, s * (W / 2 + 0.7)));
    }
    this.pope = makeRoll(W - 0.4, 0.32);
    this.pope.group.position.copy(POPE);
    g.add(this.pope.group);

    // rewinder: frame, unwinding jumbo, slitter, winding drums
    g.add(mesh(rbox(6.2, 0.4, W + 1.6, 0.12), M.darkSteel, 64, 0.3, 0));
    for (const s of [-1, 1]) {
      g.add(mesh(rbox(1.0, 3.2, 0.4, 0.12), M.machineCream, JUMBO.x, 1.6, s * (W / 2 + 0.6)));
      g.add(mesh(rbox(0.8, 2.6, 0.4, 0.12), M.machineCream, SLIT.x, 1.3, s * (W / 2 + 0.6)));
    }
    g.add(mesh(rbox(0.3, 0.3, W + 1.3, 0.08), M.machineCream, 63.9, 2.75, 0));
    this.jumbo = makeRoll(W - 0.4, 0.32);
    this.jumbo.group.position.copy(JUMBO);
    g.add(this.jumbo.group);
    this.web = new THREE.Mesh(
      ribbon([new THREE.Vector2(JUMBO.x + 0.8, JUMBO.y - 1.2), new THREE.Vector2(63.9, 2.55), new THREE.Vector2(64.8, 2.0), new THREE.Vector2(SLIT.x - 0.2, SLIT.y + 0.5)], W - 0.4, 60),
      M.kraft,
    );
    g.add(this.web);
    // slitter blades at the reel boundaries
    let z = -(W - 0.4) / 2;
    WIDTHS.forEach((w, i) => {
      const r = makeRoll(w - 0.06, 0.16);
      r.group.position.set(SLIT.x, SLIT.y, z + w / 2);
      g.add(r.group);
      this.slits.push(r);
      z += w;
      if (i < WIDTHS.length - 1) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.02, 32), M.laser);
        b.rotation.x = Math.PI / 2;
        b.position.set(64.6, 2.25, z);
        g.add(b);
        this.blades.push(b);
      }
    });
    g.add(mesh(rcylZ(0.42, W + 0.6, 0.06, 28), M.chrome, SLIT.x - 0.9, 0.75, 0)); // drum
    g.add(mesh(rcylZ(0.42, W + 0.6, 0.06, 28), M.chrome, SLIT.x + 0.9, 0.75, 0));

    this.labels = [
      {
        text: 'Pope reel · jumbo',
        stage: 'reel',
        anchor: () => POPE.clone().add(new THREE.Vector3(0, this.radius + 0.1, 0)),
        offset: [-180, -110],
        window: [0.0, 0.5],
      },
      {
        text: 'Rewinder · slit to buyer widths',
        stage: 'reel',
        anchor: () => new THREE.Vector3(64.6, 2.6, 0.5),
        offset: [120, -120],
        window: [0.45, 0.98],
      },
    ];
  }

  private setRadius(r: Roll, rad: number) {
    r.paper.scale.set(rad, rad, 1);
    for (const c of r.caps) c.scale.set(rad, rad, 1);
  }

  update(ctx: FrameContext) {
    const tm = stageLocal(ctx.p, 'machine');
    const t = stageLocal(ctx.p, 'reel');
    const visible = ctx.p > 0.4 && ctx.p < 0.85;
    if (!visible) return;
    // pope grows from the machine stage through the first half of the reel stage
    const grow = 0.18 * smoothstep(0.6, 1, tm) + 0.82 * easeInOut(invLerp(0.0, 0.5, t));
    this.radius = lerp(POPE_CORE + 0.12, 1.75, grow);
    this.setRadius(this.pope, this.radius);
    const spin = (ctx.time * SHEET_SPEED) / this.radius;
    this.pope.group.rotation.z = -spin;
    // rewinder
    const rw = smoothstep(0.42, 0.95, t);
    const jr = lerp(1.65, 1.05, rw);
    this.setRadius(this.jumbo, jr);
    this.jumbo.group.rotation.z = (ctx.time * 1.4) / jr;
    this.web.visible = t > 0.4;
    for (const s of this.slits) {
      const sr = lerp(0.2, 0.92, rw);
      this.setRadius(s, sr);
      s.group.rotation.z = -(ctx.time * 1.4) / sr;
    }
    // finished reels drift apart slightly so the cut reads
    let z = -(MACHINE_WIDTH - 0.4) / 2;
    const sep = smoothstep(0.85, 1, t) * 0.22;
    this.slits.forEach((s, i) => {
      s.group.position.z = z + WIDTHS[i] / 2 + (i - 1.5) * sep;
      z += WIDTHS[i];
    });
    const glow = 0.6 + 0.4 * Math.sin(ctx.time * 8);
    for (const b of this.blades) {
      b.visible = t > 0.4;
      b.rotation.y = ctx.time * 10;
      b.scale.setScalar(0.9 + glow * 0.1);
    }
  }
}
