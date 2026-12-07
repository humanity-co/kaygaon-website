import * as THREE from 'three';
import { mesh, rbox, rcyl } from '../lib/geometry';
import { materials } from '../lib/materials';
import { canvasTexture } from '../lib/textures';
import { clamp, easeInOut, invLerp, smoothstep } from '../lib/math';
import { stageLocal } from '../config/stages';
import { LAYOUT } from './site';
import { makeTruck, type Truck } from './vehicles';
import type { FrameContext, LabelDef, SceneModule } from './types';

/**
 * Stage 02 — The Gate. A truck of waste-paper bales turns off NH 753F,
 * rolls onto the weighbridge and stops; the LED readout counts the load in.
 * (The figure on the readout is illustrative, not a plant statistic.)
 */
const DEMO_WEIGHT = 24860;

export class GateScene implements SceneModule {
  readonly group = new THREE.Group();
  readonly labels: LabelDef[];
  readonly truck: Truck;
  private path: THREE.CatmullRomCurve3;
  private pathLen: number;
  private display: THREE.CanvasTexture;
  private displayCtx: CanvasRenderingContext2D;
  private shownWeight = -1;
  weight = 0;
  readonly bridgePos = new THREE.Vector3(LAYOUT.gateX, 0, 8);

  constructor() {
    const M = materials();
    const g = this.group;
    const b = this.bridgePos;

    // weighbridge deck + frame + ramps
    g.add(mesh(rbox(4.6, 0.32, 13.4, 0.08), M.yellow, b.x, 0.1, b.z, { cast: false }));
    g.add(mesh(rbox(4.0, 0.36, 12.6, 0.06), M.steel, b.x, 0.14, b.z, { cast: false }));
    for (let i = 0; i < 12; i++) g.add(mesh(rbox(3.9, 0.04, 0.05, 0.02), M.darkSteel, b.x, 0.33, b.z - 6 + i * 1.08, { cast: false }));
    for (const s of [-1, 1]) {
      const ramp = mesh(rbox(4.0, 0.14, 1.6, 0.05), M.darkSteel, b.x, 0.1, b.z + s * 7.4, { cast: false });
      ramp.rotation.x = s * 0.12;
      g.add(ramp);
    }
    // bollards
    for (const s of [-1, 1])
      for (const dz of [-6, 6]) {
        g.add(mesh(rcyl(0.18, 1.1, 0.08, 16), M.yellow, b.x + s * 2.8, 0.55, b.z + dz));
        g.add(mesh(rcyl(0.19, 0.18, 0.05, 16), M.rubber, b.x + s * 2.8, 0.75, b.z + dz));
      }

    // weigh cabin
    const cab = new THREE.Group();
    cab.add(mesh(rbox(3.4, 2.9, 3.6, 0.22), M.creamWall, 0, 1.45, 0));
    cab.add(mesh(rbox(3.9, 0.28, 4.1, 0.1), M.red, 0, 3.0, 0));
    cab.add(mesh(rbox(0.06, 1.0, 2.4, 0.04), M.glassWarm, -1.72, 1.7, 0, { cast: false }));
    cab.position.set(b.x + 5.6, 0, b.z - 1);
    g.add(cab);

    // LED readout on a pole, facing the road
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 160;
    this.displayCtx = c.getContext('2d')!;
    this.display = canvasTexture(512, 160, () => {});
    this.display.image = c;
    const dispMat = new THREE.MeshStandardMaterial({
      color: '#000000',
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: this.display,
      emissiveIntensity: 2.2,
      roughness: 0.4,
    });
    const board = new THREE.Group();
    board.add(mesh(rcyl(0.1, 4.2, 0.03, 10), M.darkSteel, 0, 2.1, -0.1));
    board.add(mesh(rbox(3.3, 1.15, 0.22, 0.08), M.darkSteel, 0, 4.3, 0));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(3.05, 0.95), dispMat);
    face.position.set(0, 4.3, 0.12);
    board.add(face);
    board.position.set(b.x + 4.2, 0, b.z + 3.6);
    board.rotation.y = -0.35;
    g.add(board);
    this.drawWeight(0);

    // truck
    this.truck = makeTruck();
    g.add(this.truck.group);
    const hz = LAYOUT.highwayZ + 1.4;
    this.path = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-82, 0, hz),
        new THREE.Vector3(-70, 0, hz),
        new THREE.Vector3(-58, 0, hz - 0.4),
        new THREE.Vector3(-52.5, 0, hz - 3.5),
        new THREE.Vector3(b.x, 0, LAYOUT.wallZ - 1),
        new THREE.Vector3(b.x, 0, b.z + 2),
        new THREE.Vector3(b.x, 0, b.z + 1.6),
      ],
      false,
      'centripetal',
    );
    this.pathLen = this.path.getLength();
    this.placeTruck(0);

    this.labels = [
      {
        text: 'Recovered paper · Imported OCC',
        stage: 'gate',
        anchor: () => this.truck.load.localToWorld(new THREE.Vector3(-1, 3.2, 0)),
        offset: [-210, -120],
        window: [0.1, 0.92],
      },
      {
        text: 'Weighbridge',
        stage: 'gate',
        anchor: () => new THREE.Vector3(b.x + 4.2, 4.9, b.z + 3.6),
        offset: [120, -90],
        window: [0.45, 0.95],
        value: () => `${this.weight.toLocaleString('en-IN')} KG`,
      },
      {
        text: 'Gate · NH 753F',
        stage: 'gate',
        anchor: () => new THREE.Vector3(LAYOUT.gateX + 5.6, 5.8, LAYOUT.wallZ),
        offset: [150, -40],
        window: [0.05, 0.5],
      },
    ];
  }

  private drawWeight(w: number) {
    const ctx = this.displayCtx;
    const W = 512;
    const H = 160;
    ctx.fillStyle = '#060403';
    ctx.fillRect(0, 0, W, H);
    ctx.font = '700 92px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,120,40,0.08)';
    ctx.fillText('88888', W - 120, H / 2 + 4);
    ctx.fillStyle = '#ff8a3c';
    ctx.shadowColor = '#ff6a1a';
    ctx.shadowBlur = 18;
    ctx.fillText(String(Math.round(w)).padStart(5, '0'), W - 120, H / 2 + 4);
    ctx.shadowBlur = 0;
    ctx.font = '600 34px "JetBrains Mono", monospace';
    ctx.fillStyle = '#c96a2c';
    ctx.textAlign = 'left';
    ctx.fillText('KG', W - 100, H / 2 + 18);
    ctx.fillStyle = w > 0 && w >= DEMO_WEIGHT ? '#ff8a3c' : '#3a2010';
    ctx.beginPath();
    ctx.arc(W - 70, 36, 9, 0, Math.PI * 2);
    ctx.fill();
    this.display.needsUpdate = true;
  }

  private placeTruck(t: number) {
    const u = clamp(t, 0, 1);
    const p = this.path.getPointAt(u);
    const tan = this.path.getTangentAt(Math.min(0.999, u));
    const g = this.truck.group;
    g.position.copy(p);
    g.rotation.y = Math.atan2(-tan.z, tan.x);
    const dist = u * this.pathLen;
    for (const w of this.truck.wheels) w.rotation.z = -dist / 0.56;
  }

  update(ctx: FrameContext) {
    // truck approaches during the hero, drives in through the gate stage
    const hero = stageLocal(ctx.p, 'hero');
    const t = stageLocal(ctx.p, 'gate');
    const drive = 0.12 * smoothstep(0.3, 1, hero) + 0.88 * easeInOut(invLerp(0, 0.62, t));
    this.placeTruck(drive);
    // settle bounce as it stops
    const settle = invLerp(0.6, 0.75, t);
    this.truck.group.position.y = 0.32 * smoothstep(0.55, 0.62, t) + Math.sin(settle * Math.PI * 3) * (1 - settle) * 0.05;
    const w = Math.round(DEMO_WEIGHT * easeInOut(invLerp(0.64, 0.9, t)) / 10) * 10;
    this.weight = w;
    if (w !== this.shownWeight) {
      this.shownWeight = w;
      this.drawWeight(w);
    }
  }
}
