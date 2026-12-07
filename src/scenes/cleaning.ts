import * as THREE from 'three';
import { mesh, rbox, rcyl, rcylZ } from '../lib/geometry';
import { materials } from '../lib/materials';
import { rng, smoothstep } from '../lib/math';
import { stageLocal } from '../config/stages';
import { PULPER, PULPER_R } from './bales';
import type { FrameContext, LabelDef, SceneModule } from './types';

/**
 * Stage 05 — Cleaning & screening. A bank of centrifugal cleaners plus one
 * glass "hero" cleaner where you can see the cyclone: good fibre spirals up and
 * out, grit and plastics spin down and drop into the reject trough.
 * Stock flows through steel pipework toward the paper machine headbox.
 */
export const HEADBOX = new THREE.Vector3(15.6, 2.3, 0);

const coneProfile = (r: number, body: number, cone: number) => {
  const pts = [
    new THREE.Vector2(0.001, body + cone + 0.15),
    new THREE.Vector2(r * 0.9, body + cone + 0.15),
    new THREE.Vector2(r, body + cone + 0.05),
    new THREE.Vector2(r, cone),
    new THREE.Vector2(r * 0.18, 0.12),
    new THREE.Vector2(r * 0.14, 0),
    new THREE.Vector2(0.001, 0),
  ];
  const g = new THREE.LatheGeometry(pts, 40);
  g.computeVertexNormals();
  return g;
};

export class CleaningScene implements SceneModule {
  readonly group = new THREE.Group();
  readonly labels: LabelDef[];
  private flowPaths: THREE.CatmullRomCurve3[] = [];
  private flow: THREE.InstancedMesh;
  private flowSeeds: Float32Array;
  private grit: THREE.InstancedMesh;
  private gritSeeds: Float32Array;
  private fibre: THREE.InstancedMesh;
  private fibreSeeds: Float32Array;
  private screenDrum: THREE.Object3D;
  private tmp = new THREE.Object3D();
  private hero = new THREE.Vector3(0.6, 1.4, 3.6);
  private bank: THREE.Vector3[] = [];

  constructor(particleMul: number) {
    const M = materials();
    const g = this.group;
    const r = rng(3);

    // skid + frame
    g.add(mesh(rbox(13, 0.35, 7.5, 0.08), M.darkSteel, 1.5, 0.18, 0));
    for (const x of [-4.5, 7.5]) for (const z of [-3.2, 3.2]) g.add(mesh(rbox(0.2, 6.2, 0.2, 0.04), M.yellow, x, 3.1, z));
    g.add(mesh(rbox(12.2, 0.22, 0.22, 0.05), M.yellow, 1.5, 6.1, -3.2), mesh(rbox(12.2, 0.22, 0.22, 0.05), M.yellow, 1.5, 6.1, 3.2));

    // bank of cleaners
    const cg = coneProfile(0.36, 0.9, 2.3);
    for (let i = 0; i < 7; i++) {
      const x = -3.4 + i * 1.05;
      const p = new THREE.Vector3(x, 1.6, -1.6);
      this.bank.push(p);
      g.add(mesh(cg, M.machineCream, p.x, p.y, p.z));
      g.add(mesh(rcyl(0.12, 0.5, 0.03, 12), M.steel, p.x, p.y + 3.6, p.z));
    }
    g.add(mesh(rcylZ(0.34, 1, 0.06, 20).clone().rotateY(Math.PI / 2).scale(7.6, 1, 1), M.steel, -0.25, 5.35, -1.6)); // header
    // reject trough
    g.add(mesh(rbox(8.4, 0.5, 1.4, 0.15), M.rubber, -0.25, 0.9, -1.6));
    g.add(mesh(rbox(8.6, 0.12, 1.6, 0.05), M.darkSteel, -0.25, 0.62, -1.6));

    // glass hero cleaner (bigger, front)
    const glass = new THREE.MeshPhysicalMaterial({
      color: '#f3e6d0',
      roughness: 0.08,
      metalness: 0,
      transparent: true,
      opacity: 0.22,
      clearcoat: 1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hg = coneProfile(0.85, 1.4, 3.4);
    const heroMesh = mesh(hg, glass, this.hero.x, this.hero.y, this.hero.z, { cast: false, receive: false });
    heroMesh.renderOrder = 3;
    g.add(heroMesh);
    g.add(mesh(rcyl(0.9, 0.22, 0.08, 40), M.red, this.hero.x, this.hero.y + 4.85, this.hero.z));
    g.add(mesh(rcyl(0.88, 0.16, 0.06, 40), M.steel, this.hero.x, this.hero.y + 3.45, this.hero.z));
    g.add(mesh(rcyl(0.22, 1.2, 0.05, 16), M.steel, this.hero.x, this.hero.y + 5.5, this.hero.z));
    g.add(mesh(rcyl(0.2, 0.35, 0.05, 16), M.darkSteel, this.hero.x, this.hero.y - 0.1, this.hero.z));
    g.add(mesh(rbox(1.6, 0.5, 1.6, 0.15), M.rubber, this.hero.x, 0.55, this.hero.z));

    // pressure screen drum
    const scr = new THREE.Group();
    scr.add(mesh(rcylZ(1.15, 2.8, 0.18, 40).clone().rotateY(Math.PI / 2), M.machine, 0, 0, 0));
    for (let i = 0; i < 7; i++) scr.add(mesh(rcylZ(1.2, 0.08, 0.03, 40).clone().rotateY(Math.PI / 2), M.steel, -1.2 + i * 0.4, 0, 0));
    scr.position.set(5.0, 2.0, 2.2);
    this.screenDrum = scr;
    g.add(scr);
    g.add(mesh(rbox(2.2, 0.9, 1.6, 0.12), M.redMetal, 5.0, 0.8, 2.2));

    // pipework: pulper → cleaners → screen → headbox
    const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const p1 = new THREE.CatmullRomCurve3(
      [P(PULPER.x + PULPER_R + 0.6, 1.0, 1.2), P(-8.5, 1.0, 2.6), P(-5.6, 1.2, 3.6), P(-1.6, 4.6, 3.8), P(this.hero.x, this.hero.y + 5.9, this.hero.z)],
      false,
      'catmullrom',
      0.1,
    );
    const p2 = new THREE.CatmullRomCurve3(
      [P(this.hero.x, this.hero.y + 6.0, this.hero.z), P(2.4, 6.6, 3.0), P(4.2, 4.0, 2.2), P(5.0, 3.1, 2.2)],
      false,
      'catmullrom',
      0.1,
    );
    const p3 = new THREE.CatmullRomCurve3(
      [P(6.4, 2.0, 2.2), P(9.0, 2.0, 2.2), P(11.6, 2.4, 1.4), P(13.4, 2.4, 0.4), P(HEADBOX.x - 0.6, HEADBOX.y, 0)],
      false,
      'catmullrom',
      0.1,
    );
    this.flowPaths = [p1, p2, p3];
    for (const c of this.flowPaths) {
      g.add(mesh(new THREE.TubeGeometry(c, 120, 0.28, 18, false), M.steel));
    }
    for (const c of this.flowPaths)
      for (const u of [0.2, 0.5, 0.8]) {
        const fl = mesh(new THREE.TorusGeometry(0.33, 0.07, 8, 24), M.darkSteel);
        fl.position.copy(c.getPointAt(u));
        fl.lookAt(fl.position.clone().add(c.getTangentAt(u)));
        g.add(fl);
      }

    // pulp beads travelling *on* the pipes (we cannot see inside steel) as glowing tracer
    const nFlow = Math.round(90 * particleMul) + 20;
    this.flow = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.09, 10, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a3').multiplyScalar(2.2), toneMapped: false }),
      nFlow,
    );
    this.flowSeeds = new Float32Array(nFlow * 2);
    for (let i = 0; i < nFlow; i++) this.flowSeeds.set([r(), r()], i * 2);
    this.flow.frustumCulled = false;
    g.add(this.flow);

    // grit (dark, falling) and fibre (cream, rising) inside the glass cleaner
    const nG = Math.round(160 * particleMul) + 30;
    this.grit = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.05, 0), new THREE.MeshStandardMaterial({ color: '#2b2520', roughness: 0.6 }), nG);
    this.gritSeeds = new Float32Array(nG * 3);
    for (let i = 0; i < nG; i++) this.gritSeeds.set([r(), r(), r()], i * 3);
    this.grit.frustumCulled = false;
    g.add(this.grit);
    const nF = Math.round(220 * particleMul) + 30;
    this.fibre = new THREE.InstancedMesh(
      new THREE.CapsuleGeometry(0.018, 0.16, 2, 6),
      new THREE.MeshStandardMaterial({ color: '#f3e3c4', emissive: new THREE.Color('#ffcf8a'), emissiveIntensity: 0.6, roughness: 0.5 }),
      nF,
    );
    this.fibreSeeds = new Float32Array(nF * 3);
    for (let i = 0; i < nF; i++) this.fibreSeeds.set([r(), r(), r()], i * 3);
    this.fibre.frustumCulled = false;
    g.add(this.fibre);

    this.labels = [
      {
        text: 'Centrifugal cleaners',
        stage: 'cleaning',
        anchor: () => new THREE.Vector3(-1, 5.4, -1.6),
        offset: [-200, -80],
        window: [0.05, 0.9],
      },
      {
        text: 'Grit & plastics out',
        stage: 'cleaning',
        anchor: () => new THREE.Vector3(this.hero.x, this.hero.y + 0.3, this.hero.z),
        offset: [-210, 90],
        window: [0.2, 0.95],
      },
      {
        text: 'Pressure screen',
        stage: 'cleaning',
        anchor: () => new THREE.Vector3(5.0, 3.2, 2.2),
        offset: [150, -70],
        window: [0.3, 0.95],
      },
    ];
  }

  update(ctx: FrameContext) {
    const near = ctx.p > 0.3 && ctx.p < 0.58;
    this.grit.visible = this.fibre.visible = near;
    const time = ctx.time;
    this.screenDrum.rotation.x = time * 0.6;
    // flow tracers: always on (they are cheap) so the line feels alive in the hero
    const nFlow = this.flow.count;
    const lens = [0.45, 0.2, 0.35];
    for (let i = 0; i < nFlow; i++) {
      const s = this.flowSeeds[i * 2];
      const which = s < lens[0] ? 0 : s < lens[0] + lens[1] ? 1 : 2;
      const c = this.flowPaths[which];
      const u = (time * 0.12 + this.flowSeeds[i * 2 + 1]) % 1;
      c.getPointAt(u, this.tmp.position);
      this.tmp.position.y += 0.3;
      this.tmp.scale.setScalar(0.6 + 0.4 * Math.sin(u * 30 + i));
      this.tmp.rotation.set(0, 0, 0);
      this.tmp.updateMatrix();
      this.flow.setMatrixAt(i, this.tmp.matrix);
    }
    this.flow.instanceMatrix.needsUpdate = true;
    if (!near) return;

    const t = stageLocal(ctx.p, 'cleaning');
    const intensity = 0.4 + 0.6 * smoothstep(0, 0.4, t);
    const H = this.hero;
    // grit: spiral down the cone, exit the tip, fall into the trough
    for (let i = 0; i < this.grit.count; i++) {
      const a = this.gritSeeds[i * 3];
      const b = this.gritSeeds[i * 3 + 1];
      const life = (time * (0.16 + b * 0.1) + a) % 1;
      let x: number;
      let y: number;
      let z: number;
      if (life < 0.7) {
        const l = life / 0.7;
        const yy = 4.6 - l * 4.4; // from body down to tip (local)
        const rad = yy > 3.4 ? 0.7 : Math.max(0.08, (yy / 3.4) * 0.7);
        const ang = a * 20 + time * (3 + 4 * l) ;
        x = H.x + Math.cos(ang) * rad * 0.9;
        z = H.z + Math.sin(ang) * rad * 0.9;
        y = H.y + yy;
      } else {
        const l = (life - 0.7) / 0.3;
        x = H.x + (b - 0.5) * 0.2;
        z = H.z + (a - 0.5) * 0.2;
        y = H.y - 0.2 - l * l * 0.6;
      }
      this.tmp.position.set(x, y, z);
      this.tmp.rotation.set(a * 9, b * 9, 0);
      this.tmp.scale.setScalar(intensity * (0.6 + b));
      this.tmp.updateMatrix();
      this.grit.setMatrixAt(i, this.tmp.matrix);
    }
    this.grit.instanceMatrix.needsUpdate = true;
    // fibre: inner vortex rising up the core
    for (let i = 0; i < this.fibre.count; i++) {
      const a = this.fibreSeeds[i * 3];
      const b = this.fibreSeeds[i * 3 + 1];
      const c = this.fibreSeeds[i * 3 + 2];
      const life = (time * (0.12 + b * 0.08) + a) % 1;
      const yy = 0.6 + life * 4.2;
      const rad = 0.08 + c * 0.22;
      const ang = -a * 30 - time * (5 + c * 3);
      this.tmp.position.set(H.x + Math.cos(ang) * rad, H.y + yy, H.z + Math.sin(ang) * rad);
      this.tmp.rotation.set(ang, a * 5, Math.PI / 2 + b);
      this.tmp.scale.setScalar(intensity * (life < 0.92 ? 1 : (1 - life) * 12));
      this.tmp.updateMatrix();
      this.fibre.setMatrixAt(i, this.tmp.matrix);
    }
    this.fibre.instanceMatrix.needsUpdate = true;
  }
}
