import * as THREE from 'three';
import { mesh, rbox, rcyl, tank } from '../lib/geometry';
import { materials } from '../lib/materials';
import { rng, smoothstep } from '../lib/math';
import { stageLocal } from '../config/stages';
import { vortexShader } from '../shaders/vortex';
import { PULPER, PULPER_R, PULPER_TOP } from './bales';
import type { FrameContext, LabelDef, SceneModule } from './types';

/**
 * Stage 04 — Hydrapulper. Open-top tank; inside, a shader-driven vortex funnel
 * and a few hundred instanced paper shreds orbiting and sinking toward the rotor.
 */
const PLINTH = 1.2;
const DEPTH = 2.8; // funnel depth below the slurry surface

export class PulperScene implements SceneModule {
  readonly group = new THREE.Group();
  readonly labels: LabelDef[];
  private vortex: THREE.ShaderMaterial;
  private chips: THREE.InstancedMesh;
  private seeds: Float32Array;
  private tmp = new THREE.Object3D();
  private surfaceY = PULPER_TOP - 0.55;
  private n: number;
  private fadeIn = 0;

  constructor(particleMul: number) {
    const M = materials();
    const g = this.group;
    const c = PULPER;

    g.add(mesh(rcyl(PULPER_R + 0.9, PLINTH, 0.12, 48), M.warmWall, c.x, PLINTH / 2, c.z));
    const shellMat = M.machineCream.clone();
    shellMat.side = THREE.DoubleSide;
    // single-sided shadow pass: DoubleSide + shadows = crawling acne inside the tank
    shellMat.shadowSide = THREE.FrontSide;
    const shell = mesh(tank(PULPER_R, PULPER_TOP - PLINTH, 0.22), shellMat, c.x, PLINTH, c.z);
    g.add(shell);
    // stiffening bands + red rim
    const bandG = new THREE.CylinderGeometry(PULPER_R + 0.07, PULPER_R + 0.07, 0.22, 64, 1, true);
    for (const y of [PLINTH + 1.2, PLINTH + 2.6]) g.add(mesh(bandG, M.machine, c.x, y, c.z));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(PULPER_R - 0.08, 0.13, 12, 80), M.red);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(c.x, PULPER_TOP, c.z);
    g.add(rim);
    // walkway + railing
    const walk = new THREE.Mesh(new THREE.RingGeometry(PULPER_R + 0.1, PULPER_R + 1.3, 64, 1, Math.PI * 0.15, Math.PI * 1.1), M.darkSteel);
    walk.rotation.x = -Math.PI / 2;
    walk.position.set(c.x, PULPER_TOP - 0.25, c.z);
    g.add(walk);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(PULPER_R + 1.25, 0.04, 6, 80, Math.PI * 1.1), M.yellow);
    rail.rotation.set(Math.PI / 2, 0, Math.PI * 0.15);
    rail.position.set(c.x, PULPER_TOP + 0.8, c.z);
    g.add(rail);
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.15 + (i / 10) * Math.PI * 1.1;
      g.add(mesh(rcyl(0.035, 1.05, 0.01, 6), M.yellow, c.x + Math.cos(a) * (PULPER_R + 1.25), PULPER_TOP + 0.27, c.z - Math.sin(a) * (PULPER_R + 1.25)));
    }
    // drive motor + gearbox at the base
    g.add(mesh(rbox(2.2, 1.4, 1.6, 0.25), M.redMetal, c.x + 1.2, 0.7, c.z + PULPER_R + 1.6));
    g.add(mesh(rcyl(0.55, 1.6, 0.12, 24), M.machine, c.x - 0.6, 0.9, c.z + PULPER_R + 1.6));
    // outlet pipe stub
    g.add(mesh(rcyl(0.35, 2.4, 0.08, 20), M.steel, c.x + PULPER_R + 0.6, 1.0, c.z + 1.2));

    // ----- vortex funnel -----
    const prof: THREE.Vector2[] = [];
    const R = PULPER_R - 0.2;
    for (let i = 0; i <= 40; i++) {
      const s = i / 40;
      const r = 0.02 + s * (R + 0.12); // rim tucks just inside the wall
      // ripple dies out toward the rim so the edge meets the wall in one clean line
      const y = -DEPTH * Math.pow(1 - s, 2.2) + 0.08 * Math.sin(s * 20) * (1 - smoothstep(0.75, 0.95, s));
      prof.push(new THREE.Vector2(r, y));
    }
    const funnelG = new THREE.LatheGeometry(prof, 96);
    // lathe uv: x = angle, y = profile → already centre(0) .. rim(1)
    this.vortex = new THREE.ShaderMaterial({
      ...vortexShader,
      uniforms: THREE.UniformsUtils.clone(vortexShader.uniforms as never),
      side: THREE.DoubleSide,
    });
    this.vortex.uniforms.uPulp.value = new THREE.Color('#8f7a60');
    this.vortex.uniforms.uFoam.value = new THREE.Color('#efe6d6');
    this.vortex.uniforms.uDeep.value = new THREE.Color('#2a1f15');
    const funnel = new THREE.Mesh(funnelG, this.vortex);
    funnel.castShadow = false;
    funnel.receiveShadow = false;
    funnel.position.set(c.x, this.surfaceY, c.z);
    g.add(funnel);

    // ----- shredded paper chips -----
    this.n = Math.round(520 * particleMul);
    const chipG = new THREE.PlaneGeometry(0.13, 0.085, 2, 1);
    chipG.translate(0, 0, 0);
    const chipMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, side: THREE.DoubleSide });
    this.chips = new THREE.InstancedMesh(chipG, chipMat, this.n);
    this.seeds = new Float32Array(this.n * 4);
    const r = rng(5);
    const col = new THREE.Color();
    const palette = ['#d9bf96', '#b08a5b', '#f3ede2', '#c7b8a2', '#9c8c79', '#e6dccb', '#b23a2b'];
    for (let i = 0; i < this.n; i++) {
      this.seeds.set([r(), r(), r(), r()], i * 4);
      col.set(palette[r() < 0.03 ? 6 : (r() * 6) | 0]);
      this.chips.setColorAt(i, col);
    }
    this.chips.castShadow = false;
    this.chips.frustumCulled = false;
    g.add(this.chips);

    this.labels = [
      {
        text: 'Hydrapulper',
        stage: 'pulper',
        anchor: () => new THREE.Vector3(c.x + PULPER_R, PULPER_TOP, c.z),
        offset: [140, -60],
        window: [0.0, 0.45],
      },
      {
        text: 'Fibre + water',
        stage: 'pulper',
        anchor: () => new THREE.Vector3(c.x + 1.2, this.surfaceY - 0.6, c.z + 0.4),
        offset: [180, 40],
        window: [0.55, 0.98],
      },
    ];
  }

  private funnelY(r: number) {
    const s = Math.min(1, r / (PULPER_R - 0.2));
    return -DEPTH * Math.pow(1 - s, 2.2);
  }

  update(ctx: FrameContext) {
    const t = stageLocal(ctx.p, 'pulper');
    // only spend time on chips while the pulper is on screen-ish
    const near = ctx.p > 0.22 && ctx.p < 0.5;
    this.chips.visible = near;
    this.fadeIn = smoothstep(0.24, 0.3, ctx.p) * (1 - smoothstep(0.46, 0.5, ctx.p));
    const speed = 0.7 + smoothstep(0.2, 0.8, t) * 0.8;
    this.vortex.uniforms.uTime.value = ctx.time;
    this.vortex.uniforms.uSpeed.value = speed;
    if (!near) return;
    const c = PULPER;
    const time = ctx.time;
    const R = PULPER_R - 0.35;
    for (let i = 0; i < this.n; i++) {
      const s0 = this.seeds[i * 4];
      const s1 = this.seeds[i * 4 + 1];
      const s2 = this.seeds[i * 4 + 2];
      const s3 = this.seeds[i * 4 + 3];
      // each chip spirals inward over its life, then respawns at the rim
      const life = (time * (0.05 + s1 * 0.05) + s0) % 1;
      const rad = R * (1 - life * 0.92) + 0.05;
      const w = (0.6 + 2.6 * (1 - rad / R)) * speed;
      const ang = s2 * Math.PI * 2 + time * w + life * 6;
      const y = this.surfaceY + this.funnelY(rad) + 0.06 + s3 * 0.18;
      this.tmp.position.set(c.x + Math.cos(ang) * rad, y, c.z + Math.sin(ang) * rad);
      this.tmp.rotation.set(s0 * 6 + time * (1 + s1 * 2), -ang, s3 * 6 + time * 1.3);
      // fade in at the rim and out at the eye: no popping on respawn
      const sc = (0.6 + s3 * 1.1) * smoothstep(0.0, 0.08, life) * (1 - smoothstep(0.85, 1.0, life)) * this.fadeIn;
      this.tmp.scale.setScalar(sc);
      this.tmp.updateMatrix();
      this.chips.setMatrixAt(i, this.tmp.matrix);
    }
    this.chips.instanceMatrix.needsUpdate = true;
  }
}
