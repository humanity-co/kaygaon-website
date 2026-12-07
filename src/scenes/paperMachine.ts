import * as THREE from 'three';
import { mesh, rbox, rcyl, rcylZ, ribbon } from '../lib/geometry';
import { materials } from '../lib/materials';
import { rng, smoothstep } from '../lib/math';
import { stageLocal } from '../config/stages';
import { sheetShader } from '../shaders/sheet';
import { HEADBOX } from './cleaning';
import type { SteamEmitter } from '../fx/Steam';
import type { FrameContext, LabelDef, SceneModule } from './types';

/**
 * Stage 06 — PM-1. Headbox → forming wire → press → two-tier dryer section,
 * with one continuous web (a single ribbon mesh) running through it all and on
 * to the pope reel. Sheet speed is shared with the reel scene via SHEET_SPEED.
 */
export const SHEET_SPEED = 2.2; // world units per second
export const MACHINE_WIDTH = 5.0;
export const POPE = new THREE.Vector3(58.6, 3.3, 0);
export const POPE_CORE = 0.42;

const WIRE_X0 = 16.8;
const WIRE_X1 = 28.4;
const WIRE_Y = 2.2;
const DRY_TOP_Y = 4.7;
const DRY_BOT_Y = 2.3;
const DRY_R = 0.9;
const DRY_X0 = 36;
const DRY_STEP = 2.15;
const DRY_N = 9;

export class PaperMachineScene implements SceneModule {
  readonly group = new THREE.Group();
  readonly labels: LabelDef[];
  readonly steam: SteamEmitter[] = [];
  readonly sheet: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly sheetLength: number;
  private rolls: { obj: THREE.Object3D; r: number; dir: number }[] = [];
  private spray: THREE.InstancedMesh;
  private spraySeeds: Float32Array;
  private tmp = new THREE.Object3D();
  private offset = 0;

  constructor(particleMul: number) {
    const M = materials();
    const g = this.group;
    const W = MACHINE_WIDTH;

    // ---- the web path (x,y) ----
    const pts: THREE.Vector2[] = [];
    pts.push(new THREE.Vector2(HEADBOX.x + 0.75, WIRE_Y + 0.12));
    for (let x = WIRE_X0 + 0.2; x <= WIRE_X1; x += 1.6) pts.push(new THREE.Vector2(x, WIRE_Y + 0.08));
    pts.push(new THREE.Vector2(WIRE_X1 + 0.6, WIRE_Y + 0.22));
    // press nips
    for (const px of [30.8, 33.6]) {
      pts.push(new THREE.Vector2(px - 0.7, WIRE_Y + 0.12));
      pts.push(new THREE.Vector2(px, WIRE_Y + 0.06));
      pts.push(new THREE.Vector2(px + 0.7, WIRE_Y + 0.12));
    }
    // serpentine through the dryers: over top, under bottom
    for (let i = 0; i < DRY_N; i++) {
      const xt = DRY_X0 + i * DRY_STEP;
      const xb = xt + DRY_STEP / 2;
      pts.push(new THREE.Vector2(xt - 0.62, DRY_TOP_Y + 0.68));
      pts.push(new THREE.Vector2(xt, DRY_TOP_Y + DRY_R + 0.04));
      pts.push(new THREE.Vector2(xt + 0.62, DRY_TOP_Y + 0.68));
      pts.push(new THREE.Vector2(xb - 0.62, DRY_BOT_Y - 0.68));
      pts.push(new THREE.Vector2(xb, DRY_BOT_Y - DRY_R - 0.04));
      pts.push(new THREE.Vector2(xb + 0.62, DRY_BOT_Y - 0.68));
    }
    const lastX = DRY_X0 + (DRY_N - 1) * DRY_STEP + DRY_STEP / 2;
    pts.push(new THREE.Vector2(lastX + 1.4, 2.6));
    // calender stack
    pts.push(new THREE.Vector2(55.2, 3.1));
    pts.push(new THREE.Vector2(56.4, POPE.y + 0.9));
    pts.push(new THREE.Vector2(POPE.x - 0.2, POPE.y + POPE_CORE + 0.1));
    const geo = ribbon(pts, W - 0.4, 1400);
    this.sheetLength = geo.userData.length as number;
    const mat = new THREE.ShaderMaterial({
      ...sheetShader,
      uniforms: THREE.UniformsUtils.clone(sheetShader.uniforms as never),
      side: THREE.DoubleSide,
    });
    mat.uniforms.uWet.value = new THREE.Color('#8a8f87');
    mat.uniforms.uDry.value = new THREE.Color('#c39a66');
    mat.uniforms.uFormStart.value = 1.5;
    mat.uniforms.uFormEnd.value = WIRE_X1 - HEADBOX.x + 3;
    mat.uniforms.uLightDir.value = new THREE.Vector3(-0.3, 1, 0.5);
    this.sheet = new THREE.Mesh(geo, mat);
    this.sheet.castShadow = false;
    this.sheet.receiveShadow = false;
    g.add(this.sheet);

    // ---- headbox ----
    const hb = new THREE.Group();
    hb.add(mesh(rbox(1.6, 1.7, W + 0.8, 0.22), M.machineCream, 0, 0.55, 0));
    hb.add(mesh(rbox(1.62, 0.28, W + 0.82, 0.1), M.red, 0, 1.05, 0));
    hb.add(mesh(rbox(0.9, 0.3, W + 0.4, 0.1), M.steel, 0.9, -0.05, 0)); // slice lip
    hb.add(mesh(rcyl(0.45, 1.6, 0.1, 24), M.steel, -0.3, 2.0, 0)); // inlet
    hb.position.copy(HEADBOX);
    g.add(hb);

    // ---- forming section ----
    g.add(mesh(rbox(WIRE_X1 - WIRE_X0, 0.08, W + 0.2, 0.03), new THREE.MeshStandardMaterial({ color: '#2f4a4a', roughness: 0.35, metalness: 0.3 }), (WIRE_X0 + WIRE_X1) / 2, WIRE_Y - 0.03, 0, { cast: false }));
    for (const x of [WIRE_X0, WIRE_X1]) this.addRoll(x, WIRE_Y - 0.4, 0.4, W + 0.5, M.steel, 1);
    for (let x = WIRE_X0 + 0.9; x < WIRE_X1 - 0.5; x += 0.85) g.add(mesh(rbox(0.22, 0.2, W + 0.1, 0.05), M.darkSteel, x, WIRE_Y - 0.2, 0));
    for (let x = WIRE_X0 + 1; x < WIRE_X1; x += 2.8) this.addRoll(x, WIRE_Y - 1.0, 0.22, W + 0.3, M.steel, -1);
    // suction boxes (red accents)
    for (let x = WIRE_X1 - 4; x < WIRE_X1 - 0.5; x += 1.0) g.add(mesh(rbox(0.45, 0.32, W + 0.25, 0.08), M.redMetal, x, WIRE_Y - 0.28, 0));

    // ---- press section ----
    for (const px of [30.8, 33.6]) {
      this.addRoll(px, WIRE_Y - 0.72, 0.68, W + 0.6, M.rubber, 1);
      this.addRoll(px, WIRE_Y + 0.82, 0.74, W + 0.6, M.machine, -1);
      for (const s of [-1, 1]) {
        g.add(mesh(rbox(1.9, 3.8, 0.4, 0.14), M.machineCream, px, 1.9, s * (W / 2 + 0.75)));
        g.add(mesh(rcylZ(0.36, 0.5, 0.06, 18), M.red, px, WIRE_Y + 0.82, s * (W / 2 + 1.05)));
      }
    }

    // ---- dryer section ----
    const dryerG = rcylZ(DRY_R, W + 0.4, 0.12, 48);
    for (let i = 0; i < DRY_N; i++) {
      const xt = DRY_X0 + i * DRY_STEP;
      const xb = xt + DRY_STEP / 2;
      for (const [x, y, dir] of [
        [xt, DRY_TOP_Y, -1],
        [xb, DRY_BOT_Y, 1],
      ] as const) {
        const d = new THREE.Group();
        d.add(mesh(dryerG, M.chrome));
        d.add(mesh(rcylZ(DRY_R * 0.6, W + 0.9, 0.08, 24), M.darkSteel)); // heads
        d.add(mesh(rbox(DRY_R * 1.1, 0.06, W + 0.95, 0.02), M.red)); // a stripe on the head so rotation reads
        d.position.set(x, y, 0);
        g.add(d);
        this.rolls.push({ obj: d, r: DRY_R, dir });
      }
    }
    // dryer frames + hood
    const dx0 = DRY_X0 - 1.4;
    const dx1 = lastX + 1.2;
    for (const s of [-1, 1]) {
      g.add(mesh(rbox(dx1 - dx0, 0.5, 0.35, 0.1), M.machineCream, (dx0 + dx1) / 2, 0.4, s * (W / 2 + 0.75)));
      g.add(mesh(rbox(dx1 - dx0, 0.35, 0.35, 0.1), M.machineCream, (dx0 + dx1) / 2, DRY_TOP_Y + 0.2, -(W / 2 + 0.75)));
      if (s < 0) for (let x = dx0 + 0.6; x < dx1; x += DRY_STEP * 2) g.add(mesh(rbox(0.35, DRY_TOP_Y + 0.4, 0.35, 0.08), M.machineCream, x, (DRY_TOP_Y + 0.4) / 2, s * (W / 2 + 0.75)));
    }
    // steam hood behind (back side only, so the camera sees in)
    g.add(mesh(rbox(dx1 - dx0 + 0.6, 4.4, 0.25, 0.1), M.creamWall, (dx0 + dx1) / 2, 4.2, -(W / 2 + 1.6)));
    for (let x = dx0 + 1; x < dx1; x += 3.2) {
      this.steam.push({ origin: new THREE.Vector3(x, DRY_TOP_Y + 1.2, (Math.sin(x) * W) / 4), count: 9, size: 0.75, speed: 0.16, spread: 0.5, wind: new THREE.Vector3(0.25, 0.25, -0.2) });
    }
    // calender stack
    for (let i = 0; i < 3; i++) this.addRoll(55.0, 2.0 + i * 0.66, 0.32, W + 0.4, M.chrome, i % 2 ? 1 : -1);
    for (const s of [-1, 1]) g.add(mesh(rbox(0.8, 3.6, 0.35, 0.12), M.machineCream, 55.0, 1.8, s * (W / 2 + 0.6)));
    // operating floor walkway on the tending side
    g.add(mesh(rbox(WIRE_X1 - HEADBOX.x + 30, 0.12, 1.0, 0.04), M.darkSteel, (HEADBOX.x + 57) / 2, 0.22, W / 2 + 1.8));

    // ---- headbox jet: droplets onto the wire ----
    const n = Math.round(160 * particleMul) + 20;
    this.spray = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.05, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#c9d0c9', roughness: 0.1, metalness: 0.1, emissive: new THREE.Color('#7f8d8a'), emissiveIntensity: 0.4 }),
      n,
    );
    this.spraySeeds = new Float32Array(n * 3);
    const r = rng(8);
    for (let i = 0; i < n; i++) this.spraySeeds.set([r(), r(), r()], i * 3);
    this.spray.frustumCulled = false;
    g.add(this.spray);

    this.labels = [
      {
        text: 'Headbox',
        stage: 'machine',
        anchor: () => HEADBOX.clone().add(new THREE.Vector3(0, 1.6, 0)),
        offset: [-150, -80],
        window: [0.0, 0.3],
      },
      {
        text: 'Forming wire',
        stage: 'machine',
        anchor: () => new THREE.Vector3(23, WIRE_Y + 0.1, 1.2),
        offset: [90, 110],
        window: [0.08, 0.4],
      },
      {
        text: 'Press rolls',
        stage: 'machine',
        anchor: () => new THREE.Vector3(32.2, WIRE_Y + 1.6, 0),
        offset: [-60, -130],
        window: [0.3, 0.6],
      },
      {
        text: 'Dryer cylinders',
        stage: 'machine',
        anchor: () => new THREE.Vector3(46, DRY_TOP_Y + DRY_R + 0.2, 0),
        offset: [110, -120],
        window: [0.55, 0.98],
      },
      {
        text: 'PM-1 · PM-2 · 244 cm & 335 cm deckle',
        stage: 'machine',
        anchor: () => new THREE.Vector3(50, 1.0, W / 2),
        offset: [-260, 120],
        window: [0.62, 0.98],
      },
    ];
  }

  private addRoll(x: number, y: number, r: number, len: number, m: THREE.Material, dir: number) {
    const o = mesh(rcylZ(r, len, Math.min(0.08, r * 0.3), 32), m, x, y, 0);
    this.group.add(o);
    this.rolls.push({ obj: o, r, dir });
  }

  update(ctx: FrameContext) {
    const t = stageLocal(ctx.p, 'machine');
    const visible = ctx.p > 0.36 && ctx.p < 0.82;
    const speed = ctx.quality.reducedMotion ? SHEET_SPEED * 0.3 : SHEET_SPEED;
    this.offset += ctx.dt * speed;
    const u = this.sheet.material.uniforms;
    u.uOffset.value = this.offset;
    // the web "forms" progressively as we fly along the machine
    const reveal = smoothstep(0.02, 0.92, t);
    u.uReveal.value = 8 + reveal * (this.sheetLength - 8) + (ctx.p > 0.635 ? 1e4 : 0);
    if (!visible) return;
    for (const r of this.rolls) r.obj.rotation.z = (-this.offset / r.r) * r.dir;
    // spray
    for (let i = 0; i < this.spray.count; i++) {
      const a = this.spraySeeds[i * 3];
      const b = this.spraySeeds[i * 3 + 1];
      const c = this.spraySeeds[i * 3 + 2];
      const life = (ctx.time * 1.4 + a) % 1;
      const x = HEADBOX.x + 0.95 + life * 1.5;
      const y = HEADBOX.y - 0.15 - life * life * 0.3 + Math.sin(life * 3.14) * 0.06;
      const z = (b - 0.5) * (MACHINE_WIDTH - 0.6);
      this.tmp.position.set(x, y, z);
      this.tmp.scale.setScalar((0.6 + c * 0.8) * (1 - life));
      this.tmp.updateMatrix();
      this.spray.setMatrixAt(i, this.tmp.matrix);
    }
    this.spray.instanceMatrix.needsUpdate = true;
  }
}
