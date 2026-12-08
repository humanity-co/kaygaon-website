import * as THREE from 'three';
import { barrelRoof, mesh, rbox, rcyl, tank } from '../lib/geometry';
import { materials } from '../lib/materials';
import { rng, smoothstep } from '../lib/math';
import { signTexture } from '../lib/textures';
import type { SteamEmitter } from '../fx/Steam';
import type { FrameContext, LabelDef, SceneModule } from './types';
import { stageLocal } from '../config/stages';

/**
 * The diorama itself: the board, the highway, the walls and every building.
 * Layout (world units ≈ metres, toy scale), production flows along +X:
 *   gate/weighbridge x≈-50 → bale yard -35 → pulper -14 → cleaning 0
 *   → PM-1 hall 13..67 (PM-2 hall behind it) → godowns + converting 70..105
 */
export const LAYOUT = {
  plate: { x0: -78, x1: 108, z0: -48, z1: 36 },
  highwayZ: 28,
  wallZ: 22,
  gateX: -50,
  hall1: { x0: 13, x1: 67, z0: -9, z1: 9, h: 10 },
  hall2: { x0: 13, x1: 67, z0: -35, z1: -15, h: 10 },
  chimney: new THREE.Vector3(3, 0, -24),
};

export class Site implements SceneModule {
  readonly group = new THREE.Group();
  readonly roof1 = new THREE.Group();
  readonly steam: SteamEmitter[] = [];
  readonly labels: LabelDef[];
  private hallLights: THREE.PointLight[] = [];

  constructor(quality: { tier: string }) {
    const M = materials();
    const g = this.group;
    const P = LAYOUT.plate;
    const W = P.x1 - P.x0;
    const D = P.z1 - P.z0;
    const cx = (P.x0 + P.x1) / 2;
    const cz = (P.z0 + P.z1) / 2;

    // ---------- the board ----------
    g.add(mesh(rbox(W + 1.2, 3.2, D + 1.2, 0.6), M.plateEdge, cx, -1.75, cz, { cast: false }));
    g.add(mesh(rbox(W, 0.6, D, 0.25), M.grass, cx, -0.3, cz, { cast: false }));
    // yard pad
    g.add(mesh(rbox(170, 0.16, 62, 0.06), M.ground, 17, 0.0, -11, { cast: false }));
    // internal road ring (darker concrete)
    g.add(mesh(rbox(160, 0.18, 5, 0.05), M.asphalt, 20, 0.02, 15.5, { cast: false }));
    g.add(mesh(rbox(9, 0.18, 22, 0.05), M.floor, LAYOUT.gateX, 0.03, 11, { cast: false }));

    // ---------- NH 753F ----------
    const hw = mesh(rbox(W - 0.6, 0.2, 6.2, 0.05), M.asphalt, cx, 0.02, LAYOUT.highwayZ, { cast: false });
    g.add(hw);
    // verge kerbs
    for (const z of [LAYOUT.highwayZ - 3.35, LAYOUT.highwayZ + 3.35])
      g.add(mesh(rbox(W - 0.6, 0.28, 0.35, 0.08), M.warmWall, cx, 0.1, z, { cast: false }));
    const nhSign = new THREE.Group();
    nhSign.add(mesh(rcyl(0.09, 4.2, 0.03, 12), M.darkSteel, -1.1, 2.1, 0), mesh(rcyl(0.09, 4.2, 0.03, 12), M.darkSteel, 1.1, 2.1, 0));
    const signMat = new THREE.MeshStandardMaterial({
      map: signTexture(['NH 753F', 'KAYGAON · GANGAPUR'], { w: 768, h: 320, accent: true }),
      roughness: 0.5,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.12,
    });
    signMat.emissiveMap = signMat.map;
    nhSign.add(mesh(rbox(3.4, 1.45, 0.14, 0.05), M.darkSteel, 0, 4.0, -0.02));
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.3), signMat);
    sp.position.set(0, 4.0, 0.06);
    nhSign.add(sp);
    nhSign.position.set(-66, 0, LAYOUT.highwayZ + 4.6);
    g.add(nhSign);

    // ---------- boundary wall + gate ----------
    const wallH = 1.6;
    const wall = (x0: number, x1: number) => {
      const len = x1 - x0;
      g.add(mesh(rbox(len, wallH, 0.4, 0.08), M.creamWall, (x0 + x1) / 2, wallH / 2, LAYOUT.wallZ));
      g.add(mesh(rbox(len + 0.1, 0.16, 0.55, 0.05), M.kraftPlain, (x0 + x1) / 2, wallH + 0.05, LAYOUT.wallZ));
    };
    wall(P.x0 + 1, LAYOUT.gateX - 5.6);
    wall(LAYOUT.gateX + 5.6, P.x1 - 1);
    const gate = new THREE.Group();
    for (const s of [-1, 1]) {
      gate.add(mesh(rbox(1.3, 5.6, 1.3, 0.12), M.creamWall, s * 5.6, 2.8, 0));
      gate.add(mesh(rbox(1.45, 0.3, 1.45, 0.08), M.red, s * 5.6, 5.7, 0));
    }
    gate.add(mesh(rbox(12.6, 1.1, 0.6, 0.12), M.darkSteel, 0, 6.3, 0));
    const gateSign = new THREE.MeshStandardMaterial({
      map: signTexture(['KAYGAON PAPER MILLS', 'PVT. LTD. · SINCE 1992'], { w: 1400, h: 160, bg: '#201913' }),
      roughness: 0.6,
      emissive: new THREE.Color('#ffe2b8'),
      emissiveIntensity: 0.35,
    });
    gateSign.emissiveMap = gateSign.map;
    const gs = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 0.95), gateSign);
    gs.position.set(0, 6.3, 0.31);
    gate.add(gs);
    // sliding gate leaves (open)
    for (let i = 0; i < 9; i++) gate.add(mesh(rbox(0.09, 1.7, 0.09, 0.03), M.darkSteel, 7 + i * 0.6, 0.95, -0.3));
    gate.add(mesh(rbox(5.2, 0.1, 0.1, 0.03), M.darkSteel, 9.4, 1.75, -0.3), mesh(rbox(5.2, 0.1, 0.1, 0.03), M.darkSteel, 9.4, 0.2, -0.3));
    // guard cabin
    gate.add(mesh(rbox(2.6, 2.6, 2.6, 0.18), M.creamWall, -8.4, 1.3, -2.6));
    gate.add(mesh(rbox(3.0, 0.25, 3.0, 0.1), M.red, -8.4, 2.72, -2.6));
    gate.add(mesh(rbox(1.6, 0.8, 0.06, 0.04), M.glassWarm, -8.4, 1.6, -1.27, { cast: false }));
    gate.position.set(LAYOUT.gateX, 0, LAYOUT.wallZ);
    g.add(gate);

    // ---------- PM-1 hall (open front, liftable roof) ----------
    const h1 = LAYOUT.hall1;
    const L1 = h1.x1 - h1.x0;
    const c1 = (h1.x0 + h1.x1) / 2;
    g.add(mesh(rbox(L1, 0.2, h1.z1 - h1.z0, 0.06), M.floor, c1, 0.06, 0, { cast: false }));
    g.add(mesh(rbox(L1, h1.h, 0.5, 0.1), M.warmWall, c1, h1.h / 2, h1.z0));
    g.add(mesh(rbox(L1 - 4, 0.9, 0.1, 0.05), M.glassWarm, c1, h1.h - 1.6, h1.z0 + 0.3, { cast: false }));
    // dado band
    g.add(mesh(rbox(L1, 1.4, 0.56, 0.06), M.kraftPlain, c1, 0.7, h1.z0));
    for (const x of [h1.x0, h1.x1]) g.add(mesh(rbox(0.5, h1.h, h1.z1 - h1.z0, 0.1), M.warmWall, x, h1.h / 2, 0));
    // the open front (columns, trusses, crane rails) is part of the "lid": it lifts
    // away with the roof when the camera goes inside, like a model kit
    const lid = (o: THREE.Object3D) => {
      o.position.x -= c1;
      o.position.y -= h1.h;
      this.roof1.add(o);
    };
    for (let x = h1.x0 + 0.3; x <= h1.x1 - 0.2; x += 6.75) {
      lid(mesh(rbox(0.45, h1.h, 0.45, 0.06), M.darkSteel, x, h1.h / 2, h1.z1));
      lid(mesh(rbox(0.3, 0.3, h1.z1 - h1.z0, 0.05), M.darkSteel, x, h1.h - 0.3, 0));
    }
    lid(mesh(rbox(L1, 0.6, 0.5, 0.08), M.darkSteel, c1, h1.h - 0.3, h1.z1));
    for (const z of [h1.z0 + 1, h1.z1 - 1]) lid(mesh(rbox(L1 - 1, 0.35, 0.35, 0.05), M.yellow, c1, h1.h - 1.4, z));
    const pm1 = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 0.95),
      new THREE.MeshStandardMaterial({ map: signTexture(['PM-1'], { w: 512, h: 110, bg: '#1b1612' }), roughness: 0.6 }),
    );
    pm1.position.set(h1.x0 + 4, h1.h - 0.3, h1.z1 + 0.27);
    lid(pm1);
    this.roof1.add(mesh(barrelRoof(L1 + 1.4, h1.z1 - h1.z0 + 1.6, 2.8, 0.22), M.roof, 0, 0, 0));
    for (let x = -L1 / 2 + 6; x < L1 / 2 - 3; x += 8) this.roof1.add(mesh(rbox(1.6, 1.1, 1.6, 0.2), M.roofDark, x, 2.95, -2));
    this.roof1.position.set(c1, h1.h, 0);
    g.add(this.roof1);
    for (let x = h1.x0 + 8; x < h1.x1; x += 15) {
      const l = new THREE.PointLight('#ffb25e', quality.tier === 'low' ? 0 : 90, 26, 2);
      l.position.set(x, h1.h - 1.2, 1.5);
      g.add(l);
      this.hallLights.push(l);
      g.add(mesh(rbox(1.4, 0.18, 0.6, 0.06), M.lamp, x, h1.h - 0.9, 1.5, { cast: false }));
    }

    // ---------- PM-2 hall (closed) ----------
    const h2 = LAYOUT.hall2;
    const c2 = (h2.x0 + h2.x1) / 2;
    const z2 = (h2.z0 + h2.z1) / 2;
    const span2 = h2.z1 - h2.z0;
    g.add(mesh(rbox(L1, h2.h, span2, 0.15), M.creamWall, c2, h2.h / 2, z2));
    g.add(mesh(rbox(L1 + 0.05, 1.4, span2 + 0.05, 0.06), M.kraftPlain, c2, 0.7, z2));
    g.add(mesh(barrelRoof(L1 + 1.4, span2 + 1.6, 3.0, 0.22), M.roof, c2, h2.h, z2));
    for (let x = h2.x0 + 3; x < h2.x1 - 2; x += 4.2) g.add(mesh(rbox(2.6, 1.3, 0.1, 0.05), M.glassDim, x + 1.3, h2.h - 2.4, h2.z1 + 0.02, { cast: false }));
    for (let x = h2.x0 + 6; x < h2.x1; x += 9) {
      g.add(mesh(rbox(1.6, 1.1, 1.6, 0.2), M.roofDark, x, h2.h + 3.3, z2));
      this.steam.push({ origin: new THREE.Vector3(x, h2.h + 4, z2), count: 14, size: 1.9, speed: 0.06, spread: 0.9 });
    }
    const pm2 = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 0.95),
      new THREE.MeshStandardMaterial({ map: signTexture(['PM-2'], { w: 512, h: 110, bg: '#1b1612' }), roughness: 0.6 }),
    );
    pm2.position.set(h2.x0 + 4, h2.h - 0.9, h2.z1 + 0.04);
    g.add(pm2);

    // ---------- chimney + boiler / captive power ----------
    const ch = LAYOUT.chimney;
    g.add(mesh(rcyl(2.6, 1.2, 0.2, 40), M.warmWall, ch.x, 0.6, ch.z));
    g.add(mesh(rcyl(1.7, 34, 0.12, 40, 1.05), M.cream, ch.x, 17.6, ch.z));
    g.add(mesh(rcyl(1.2, 1.6, 0.1, 40, 1.1), M.red, ch.x, 32.4, ch.z));
    g.add(mesh(rcyl(1.24, 0.5, 0.1, 40), M.darkSteel, ch.x, 34.6, ch.z));
    for (const y of [12, 22]) {
      const r = 1.7 - (y / 34) * 0.65;
      g.add(mesh(rcyl(r + 0.4, 0.18, 0.06, 40), M.darkSteel, ch.x, y, ch.z));
    }
    const aw = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), M.laser);
    aw.position.set(ch.x, 35.1, ch.z);
    g.add(aw);
    this.steam.push({ origin: new THREE.Vector3(ch.x, 35, ch.z), count: 46, size: 2.6, speed: 0.05, spread: 1.2, wind: new THREE.Vector3(1.3, 0.1, 0.5) });
    // boiler house
    g.add(mesh(rbox(13, 9, 11, 0.2), M.warmWall, -9, 4.5, -26));
    g.add(mesh(rbox(13.4, 0.5, 11.4, 0.12), M.darkSteel, -9, 9.1, -26));
    for (let i = 0; i < 3; i++) g.add(mesh(rbox(2.6, 1.6, 0.1, 0.05), M.glassDim, -13 + i * 4, 6, -20.45, { cast: false }));
    g.add(mesh(rbox(0.8, 0.8, 9, 0.2), M.machine, -1.5, 7.5, -26)); // flue duct to chimney
    // turbine/power block
    g.add(mesh(rbox(7, 5, 7, 0.2), M.creamWall, -22, 2.5, -22));
    g.add(mesh(rbox(7.3, 0.4, 7.3, 0.1), M.red, -22, 5.1, -22));
    for (let i = 0; i < 3; i++) g.add(mesh(rcyl(0.35, 2.4, 0.08, 16), M.steel, -24 + i * 2, 6.3, -24));

    // ---------- ETP: effluent recycled (zero liquid discharge) ----------
    for (const [x, z, r] of [
      [-44, -30, 5],
      [-31, -33, 4],
    ] as const) {
      g.add(mesh(tank(r, 1.5, 0.3), M.creamWall, x, 0, z));
      const w = new THREE.Mesh(new THREE.CircleGeometry(r - 0.3, 48), M.water);
      w.rotation.x = -Math.PI / 2;
      w.position.set(x, 1.2, z);
      g.add(w);
      g.add(mesh(rbox(r * 2, 0.25, 0.5, 0.08), M.darkSteel, x, 1.7, z));
      g.add(mesh(rcyl(0.5, 1.2, 0.1, 16), M.machine, x, 2.2, z));
    }

    // ---------- godowns ----------
    const godown = (x: number, z: number, len: number, span: number, h: number) => {
      g.add(mesh(rbox(len, h, span, 0.15), M.warmWall, x, h / 2, z));
      g.add(mesh(rbox(len + 0.05, 1.2, span + 0.05, 0.06), M.kraftPlain, x, 0.6, z));
      g.add(mesh(barrelRoof(len + 1.2, span + 1.4, span * 0.17, 0.2), M.roof, x, h, z));
      for (let i = 0; i < 4; i++) {
        const sx = x - len / 2 + len * ((i + 0.5) / 4);
        g.add(mesh(rbox(3.4, 4.2, 0.12, 0.05), M.roofDark, sx, 2.1, z + span / 2 + 0.05));
        g.add(mesh(rbox(0.9, 0.3, 0.12, 0.05), M.lamp, sx, 4.7, z + span / 2 + 0.12, { cast: false }));
      }
    };
    godown(88, -28, 30, 14, 7);
    godown(88, -6, 30, 11, 6);
    // stacked finished reels between the godowns
    const reelGeo = rcyl(1.0, 1.6, 0.08, 32);
    const reelInst = new THREE.InstancedMesh(reelGeo, M.reelSide, 30);
    const tmp = new THREE.Object3D();
    let k = 0;
    for (let i = 0; i < 10; i++)
      for (let j = 0; j < 3; j++) {
        tmp.position.set(75 + i * 2.3, 0.8 + 0, -16.8 + j * 2.1);
        tmp.rotation.set(0, i * 0.7, 0);
        tmp.scale.setScalar(1);
        tmp.updateMatrix();
        reelInst.setMatrixAt(k++, tmp.matrix);
      }
    reelInst.castShadow = reelInst.receiveShadow = true;
    g.add(reelInst);
    const capInst = new THREE.InstancedMesh(new THREE.CircleGeometry(0.97, 32), M.reelEnd, 30);
    k = 0;
    for (let i = 0; i < 10; i++)
      for (let j = 0; j < 3; j++) {
        tmp.position.set(75 + i * 2.3, 1.61, -16.8 + j * 2.1);
        tmp.rotation.set(-Math.PI / 2, 0, i * 0.7);
        tmp.updateMatrix();
        capInst.setMatrixAt(k++, tmp.matrix);
      }
    g.add(capInst);

    // ---------- street lamps ----------
    const lampXs = [-38, -22, -6, 10, 26, 42, 58, 74, 90, 102];
    lampXs.forEach((x, i) => {
      g.add(mesh(rcyl(0.1, 6.4, 0.04, 10), M.darkSteel, x, 3.2, 18.6));
      g.add(mesh(rbox(1.4, 0.12, 0.14, 0.04), M.darkSteel, x - 0.6, 6.4, 18.6));
      g.add(mesh(rbox(0.7, 0.16, 0.36, 0.06), M.lamp, x - 1.1, 6.3, 18.6, { cast: false }));
      if (quality.tier !== 'low' && i % 3 === 0) {
        const l = new THREE.PointLight('#ffa548', 60, 22, 2);
        l.position.set(x - 1.1, 6, 18.4);
        g.add(l);
      }
    });

    // ---------- trees ----------
    this.addTrees();

    this.labels = [
      {
        text: 'PM-1 · PM-2',
        stage: 'hero',
        anchor: () => new THREE.Vector3(40, 13, -24),
        offset: [40, -70],
        window: [0.0, 0.85],
      },
      {
        text: 'Captive power · Chimney',
        stage: 'hero',
        anchor: () => new THREE.Vector3(ch.x, 34, ch.z),
        offset: [-180, -30],
        window: [0.0, 0.85],
      },
      {
        text: 'NH 753F',
        stage: 'hero',
        anchor: () => new THREE.Vector3(-60, 0.4, LAYOUT.highwayZ),
        offset: [-60, 70],
        window: [0.0, 0.85],
      },
    ];
  }

  private addTrees() {
    const M = materials();
    const r = rng(1234);
    const spots: THREE.Vector3[] = [];
    const P = LAYOUT.plate;
    // belt south of the highway
    for (let x = P.x0 + 3; x < P.x1 - 2; x += 3.2 + r() * 2.5) spots.push(new THREE.Vector3(x, 0, 33.2 + r() * 1.6));
    // belt along the north edge
    for (let x = P.x0 + 3; x < P.x1 - 2; x += 3 + r() * 3) spots.push(new THREE.Vector3(x, 0, P.z0 + 2 + r() * 3));
    // west + east ends
    for (let z = P.z0 + 6; z < 20; z += 3 + r() * 3) {
      spots.push(new THREE.Vector3(P.x0 + 2.5 + r() * 2.5, 0, z));
      spots.push(new THREE.Vector3(P.x1 - 2.5 - r() * 2, 0, z));
    }
    // a grove between the wall and the road at the west
    for (let i = 0; i < 6; i++) spots.push(new THREE.Vector3(-74 + r() * 12, 0, 6 + r() * 12));

    const n = spots.length;
    const foliageGeo = new THREE.IcosahedronGeometry(1, 3);
    const trunkGeo = rcyl(0.14, 1.6, 0.04, 8);
    const fol = new THREE.InstancedMesh(foliageGeo, M.foliage, n * 2);
    const trunks = new THREE.InstancedMesh(trunkGeo, M.bark, n);
    const tmp = new THREE.Object3D();
    const col = new THREE.Color();
    spots.forEach((s, i) => {
      const sc = 0.8 + r() * 0.9;
      tmp.position.set(s.x, 0.8 * sc, s.z);
      tmp.rotation.set(0, 0, 0);
      tmp.scale.set(sc, sc, sc);
      tmp.updateMatrix();
      trunks.setMatrixAt(i, tmp.matrix);
      for (let j = 0; j < 2; j++) {
        const fs = sc * (j === 0 ? 1.45 : 1.0) * (0.85 + r() * 0.3);
        tmp.position.set(s.x + (r() - 0.5) * 0.6 * j, sc * (2.2 + j * 1.35), s.z + (r() - 0.5) * 0.6 * j);
        tmp.scale.set(fs, fs * (0.9 + r() * 0.25), fs);
        tmp.rotation.set(r(), r(), r());
        tmp.updateMatrix();
        fol.setMatrixAt(i * 2 + j, tmp.matrix);
        col.setHSL(0.17 + r() * 0.07, 0.25 + r() * 0.15, 0.17 + r() * 0.1);
        fol.setColorAt(i * 2 + j, col);
      }
    });
    fol.castShadow = trunks.castShadow = true;
    fol.receiveShadow = true;
    this.group.add(fol, trunks);
  }

  update(ctx: FrameContext) {
    // the PM-1 roof lifts off like a model kit while we are inside the line
    const inHall = smoothstep(0.42, 0.5, ctx.p) * (1 - smoothstep(0.73, 0.79, ctx.p));
    const lift = inHall;
    this.roof1.position.y = LAYOUT.hall1.h + lift * 16;
    this.roof1.rotation.z = lift * 0.05;
    this.roof1.visible = lift < 0.995;
    const flick = 1 + Math.sin(ctx.time * 9.0) * 0.01;
    for (const l of this.hallLights) l.intensity = l.intensity > 0 ? 90 * flick : 0;
    void stageLocal;
  }
}
