import * as THREE from 'three';
import Lenis from 'lenis';
import type { Quality } from './quality';
import { Renderer } from './Renderer';
import { buildShapes } from '../gl/shapes';
import { Haze, Particles, makeDust } from '../gl/particles';
import { GlobeFX } from '../gl/globe';
import { Chapters } from '../ui/chapters';

interface Stage {
  shape: number;
  rot: [number, number, number];
  scale: number;
  spin: number; // extra yaw across the chapter's scroll
  haze: number;
  dim: number;
  y?: number;
  /** leaving this stage: the side that pours out last (world dir) and how hard it swirls */
  flow: [number, number, number];
  swirl: number;
}

const D = THREE.MathUtils.degToRad;
/** Stage 0 = hero reel, 1–7 = chapters, 8 = outro reel behind the closing sections. */
const STAGES: Stage[] = [
  { shape: 0, rot: [0.22, -0.62, 0.06], scale: 1.0, spin: 0.5, haze: 0.35, dim: 1, flow: [1,0,0], swirl: 0.9 },
  { shape: 1, rot: [0.36, -0.62, 0], scale: 1.0, spin: 0.55, haze: 0.2, dim: 1, flow: [0,1,0], swirl: 1.6 },
  { shape: 2, rot: [0.62, 0, 0], scale: 1.0, spin: 0, haze: 1, dim: 1, flow: [1,0,0], swirl: 0.6 },
  { shape: 3, rot: [0.3, -0.5, 0.04], scale: 0.74, spin: 0.35, haze: 0.45, dim: 1, flow: [1,0,0], swirl: 0.35 },
  { shape: 4, rot: [0.42, -0.82, 0], scale: 0.74, spin: 0.35, haze: 0.9, dim: 1, flow: [1,0,0], swirl: 0.9 },
  { shape: 5, rot: [0.18, -0.48, 0], scale: 0.92, spin: 0.3, haze: 0.4, dim: 1, flow: [0,1,0], swirl: 0.7 },
  { shape: 6, rot: [0.42, -0.72, 0], scale: 0.92, spin: 0.6, haze: 0.1, dim: 1, flow: [0,-1,0], swirl: 1.4 },
  { shape: 7, rot: [D(16), -D(84), 0], scale: 1.0, spin: 0.3, haze: 0, dim: 1, flow: [0,1,0], swirl: 0.8 },
  { shape: 0, rot: [0.2, -1.0, 0.12], scale: 0.62, spin: 0.6, haze: 0.15, dim: 0.42, y: -0.4, flow: [1,0,0], swirl: 0.8 },
];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class App {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 100);
  renderer!: Renderer;
  lenis: Lenis | null = null;
  particles!: Particles;
  private haze!: Haze;
  private dust!: ReturnType<typeof makeDust>;
  private globe = new GlobeFX();
  private chapters = new Chapters();
  private sections: { el: HTMLElement; top: number; h: number }[] = [];
  private vh = innerHeight;
  private mouse = new THREE.Vector2(0, 0);
  private mouseS = new THREE.Vector2(0, 0);
  private mouseNdc = new THREE.Vector2(9, 9);
  private time = 0;
  private last = performance.now();
  private s = 0;
  private forced: number | null = null;
  private tmpM = new THREE.Matrix4();
  private tmpQ = new THREE.Quaternion();
  private tmpE = new THREE.Euler();
  private tmpP = new THREE.Vector3();
  private tmpS = new THREE.Vector3();
  private tmpV = new THREE.Vector3();
  private labels: HTMLElement[] = [];
  private running = false;
  private mouseActive = false;

  constructor(readonly q: Quality) {}

  async build(onProgress: (v: number) => void) {
    const canvas = document.getElementById('webgl') as HTMLCanvasElement;
    this.camera.position.set(0, 0, 10);
    this.renderer = new Renderer(canvas, this.scene, this.camera, this.q);
    const n = this.q.points;
    const targets = await buildShapes(n, (v) => onProgress(v * 0.85));
    this.particles = new Particles(targets, n);
    this.haze = new Haze(this.q.haze);
    this.dust = makeDust(this.q.dust);
    this.scene.add(this.dust.points, this.haze.points, this.particles.points, this.globe.group);
    // compile up front so the first scroll never hitches
    this.renderer.gl.compile(this.scene, this.camera);
    onProgress(0.95);
    this.labels = Array.from(document.querySelectorAll<HTMLElement>('#globe-labels .gl'));
    this.measure();
    addEventListener('resize', () => {
      this.vh = innerHeight;
      this.renderer.resize();
      this.measure();
    });
    if (!this.q.mobile && !this.q.reducedMotion) {
      addEventListener('pointermove', (e) => {
        this.mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
        if (!this.mouseActive) this.mouseNdc.copy(this.mouse);
        this.mouseActive = true;
      });
      document.addEventListener('pointerleave', () => {
        this.mouse.set(0, 0);
        this.mouseActive = false;
      });
    }
    onProgress(1);
  }

  measure() {
    const y = this.scrollY();
    this.sections = Array.from(document.querySelectorAll<HTMLElement>('[data-stage]')).map((el) => {
      const r = el.getBoundingClientRect();
      return { el, top: r.top + y, h: r.height };
    });
  }

  private scrollY() {
    return this.lenis ? this.lenis.scroll : scrollY;
  }

  start() {
    if (!this.q.reducedMotion) {
      this.lenis = new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.9, touchMultiplier: 1.4 });
    }
    this.running = true;
    const loop = (now: number) => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      this.lenis?.raf(now);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
      this.renderer.govern(dt);
    };
    requestAnimationFrame(loop);
  }

  scrollTo(target: number | string) {
    if (this.lenis) this.lenis.scrollTo(target as never, { duration: 1.6 });
    else if (typeof target === 'number') scrollTo(0, target);
    else document.querySelector(target)?.scrollIntoView();
  }

  /** Debug: pin the story to a stage value 0–8 (used by screenshot tooling). */
  goto(v: number | null) {
    this.forced = v;
  }

  private stageMatrix(st: Stage, local: number, out: THREE.Matrix4) {
    const aspect = innerWidth / innerHeight;
    const hh = Math.tan(D(17.5)) * 10;
    const hw = hh * aspect;
    const portrait = aspect < 0.85;
    const x = portrait ? 0 : hw * 0.36;
    const hero = st === STAGES[0];
    const y = portrait ? hh * (hero ? 0.46 : 0.36) : st.y ?? 0;
    const k = portrait ? Math.min(0.62, (hw * 2) / 5.6) : Math.min(1, (hw * 0.62) / 3.0);
    const t = this.time;
    const sway = this.q.reducedMotion ? 0 : Math.sin(t * 0.12) * 0.08;
    this.tmpE.set(st.rot[0] + this.mouseS.y * -0.06, st.rot[1] + (local - 0.5) * st.spin + sway + this.mouseS.x * 0.12, st.rot[2]);
    this.tmpQ.setFromEuler(this.tmpE);
    this.tmpP.set(x, y, 0);
    const sc = st.scale * k * (portrait && hero ? 0.82 : 1);
    this.tmpS.set(sc, sc, sc);
    out.compose(this.tmpP, this.tmpQ, this.tmpS);
  }

  private frame(dt: number) {
    const rm = this.q.reducedMotion;
    this.time += dt * (rm ? 0.3 : 1);
    this.mouseS.lerp(this.mouse, 1 - Math.exp(-dt * 3));

    // ---- scroll → story position ----
    const y = this.scrollY();
    let idx = 0, p = 0;
    for (let i = 0; i < this.sections.length; i++) if (this.sections[i].top <= y + 1) idx = i;
    const sec = this.sections[idx];
    if (sec) p = Math.min(1, Math.max(0, (y - sec.top) / Math.max(1, sec.h - this.vh)));
    let s = idx + smooth(0.6, 1, p);
    if (sec && y > sec.top + sec.h - this.vh) s = Math.min(8, idx + 1);
    if (this.forced !== null) s = this.forced;
    this.s = s;
    this.chapters.update(this.sections, y, this.vh, s, this.forced);

    const A = Math.min(8, Math.floor(s));
    const B = Math.min(8, A + 1);
    const mix = s - A;
    const sa = STAGES[A], sb = STAGES[B];
    const localA = this.forced !== null ? 0.5 : idx === A ? p : 1;
    const localB = 0;
    const u = this.particles.uniforms;
    u.uTime.value = this.time;
    this.stageMatrix(sa, Math.min(localA, 1), u.uMatA.value);
    this.stageMatrix(sb, localB, u.uMatB.value);
    u.uA.value = sa.shape;
    u.uB.value = mix > 0.0005 ? sb.shape : sa.shape;
    u.uMix.value = mix > 0.0005 ? mix : 0;
    u.uDim.value = THREE.MathUtils.lerp(sa.dim, sb.dim, mix);
    u.uFlow.value.set(...sa.flow).normalize();
    u.uSwirl.value = rm ? 0.3 : sa.swirl;
    const dpr = this.renderer.pixelRatio;
    const base = this.q.mobile ? 2.6 : 2.2;
    u.uSize.value = base * dpr * Math.max(0.7, Math.min(1.3, innerHeight / 900)) * (this.q.points < 40000 ? 1.25 : 1);
    u.uAspect.value = innerWidth / innerHeight;
    u.uFocus.value = 10.2;
    if (this.mouseActive) this.mouseNdc.lerp(this.mouse, 1 - Math.exp(-dt * 8));
    else this.mouseNdc.set(9, 9);
    u.uMouse.value.copy(this.mouseNdc);
    u.uMouseAmt.value = rm ? 0 : 1;

    const hazeAmt = THREE.MathUtils.lerp(sa.haze, sb.haze, mix);
    this.haze.points.visible = hazeAmt > 0.01;
    this.haze.uniforms.uAmt.value = hazeAmt;
    this.haze.uniforms.uTime.value = this.time;
    this.haze.uniforms.uSize.value = dpr * Math.min(1.3, innerHeight / 900);
    this.haze.points.position.set(u.uMatA.value.elements[12], 0, 0);
    this.dust.uniforms.uTime.value = this.time;
    this.dust.uniforms.uSize.value = dpr;

    // ---- globe extras ----
    const gw = (sa.shape === 7 && A === 7 ? 1 - mix : 0) + (sb.shape === 7 && B === 7 ? mix : 0);
    this.globe.update(A === 7 ? u.uMatA.value : u.uMatB.value, gw, dt, this.time);
    this.updateLabels(gw);

    // ---- camera parallax ----
    this.camera.position.set(this.mouseS.x * 0.35, this.mouseS.y * 0.22, 10);
    this.camera.lookAt(0, 0, 0);

    // backdrop pool follows the subject on screen
    const e = u.uMatA.value.elements;
    this.tmpV.set(e[12], e[13], e[14]).project(this.camera);
    const bu = this.renderer.backdrop.uniforms;
    (bu.get('uCenter')!.value as THREE.Vector2).set(this.tmpV.x * 0.5 + 0.5, this.tmpV.y * 0.5 + 0.5);
    bu.get('uPool')!.value = u.uDim.value;

    this.renderer.render(dt);
  }

  private updateLabels(w: number) {
    const show = w > 0.6;
    const m = this.globe.group.matrix;
    for (let i = 0; i < this.labels.length; i++) {
      const el = this.labels[i];
      if (!show) {
        if (el.style.opacity !== '0') el.style.opacity = '0';
        continue;
      }
      const a = this.globe.anchors[i];
      this.tmpV.copy(a).applyMatrix4(m);
      // facing: normal vs. view direction
      const nrm = this.tmpP.copy(a).normalize().transformDirection(m);
      const toCam = this.tmpS.copy(this.camera.position).sub(this.tmpV).normalize();
      const facing = nrm.dot(toCam);
      this.tmpV.project(this.camera);
      const x = (this.tmpV.x * 0.5 + 0.5) * innerWidth;
      const yy = (-this.tmpV.y * 0.5 + 0.5) * innerHeight;
      const o = smooth(0.05, 0.35, facing) * smooth(0.6, 0.95, w);
      el.style.opacity = o.toFixed(3);
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${yy.toFixed(1)}px, 0)`;
    }
  }
}
