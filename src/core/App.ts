import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CAMERA_KEYS } from '../config/camera';
import { stageLocal } from '../config/stages';
import { CameraRig } from './CameraRig';
import { Environment } from './Environment';
import { Renderer } from './Renderer';
import { ScrollController } from './ScrollController';
import type { Quality } from './quality';
import { Steam } from '../fx/Steam';
import { setMaxAnisotropy } from '../lib/textures';
import { materials } from '../lib/materials';
import { smoothstep } from '../lib/math';
import { Site } from '../scenes/site';
import { GateScene } from '../scenes/gate';
import { BalesScene } from '../scenes/bales';
import { PulperScene } from '../scenes/pulper';
import { CleaningScene } from '../scenes/cleaning';
import { PaperMachineScene } from '../scenes/paperMachine';
import { ReelScene } from '../scenes/reel';
import { BoxScene } from '../scenes/box';
import { WorldScene } from '../scenes/world';
import type { FrameContext, SceneModule } from '../scenes/types';
import { Hud } from '../ui/Hud';
import { StagePanels } from '../ui/StagePanels';

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/**
 * Orchestrates the journey: builds the diorama stage by stage (reporting
 * progress to the preloader), then runs one render loop on GSAP's ticker.
 */
export class App {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 2000);
  renderer!: Renderer;
  env!: Environment;
  rig!: CameraRig;
  scroll!: ScrollController;
  hud!: Hud;
  panels!: StagePanels;
  steam!: Steam;
  private modules: SceneModule[] = [];
  private stageEl = document.getElementById('stage')!;
  private time = 0;
  private running = false;

  constructor(readonly quality: Quality) {}

  async build(onProgress: (v: number) => void) {
    const q = this.quality;
    const canvas = document.getElementById('webgl') as HTMLCanvasElement;
    this.renderer = new Renderer(canvas, this.scene, this.camera, q);
    setMaxAnisotropy(Math.min(8, this.renderer.gl.capabilities.getMaxAnisotropy()));
    this.env = new Environment(this.scene, this.renderer.gl, q);
    onProgress(0.1);
    await nextFrame();
    materials();
    onProgress(0.18);

    const pm = q.particles;
    const factories: (() => SceneModule)[] = [
      () => new Site(q),
      () => new GateScene(),
      () => new BalesScene(),
      () => new PulperScene(pm),
      () => new CleaningScene(pm),
      () => new PaperMachineScene(pm),
      () => new ReelScene(),
      () => new BoxScene(),
      () => new WorldScene(q),
    ];
    for (let i = 0; i < factories.length; i++) {
      const m = factories[i]();
      this.modules.push(m);
      this.scene.add(m.group);
      onProgress(0.18 + (0.55 * (i + 1)) / factories.length);
      await nextFrame();
    }
    const emitters = this.modules.flatMap((m) => m.steam ?? []);
    this.steam = new Steam(emitters, pm);
    this.scene.add(this.steam.mesh);

    this.rig = new CameraRig(this.camera, CAMERA_KEYS);
    this.rig.parallax = q.reducedMotion ? 0 : 1;
    this.scroll = new ScrollController(document.getElementById('journey')!, q.reducedMotion);
    this.hud = new Hud(this.modules.flatMap((m) => m.labels ?? []));
    this.panels = new StagePanels(document.getElementById('stage-panels')!);

    // warm up: compile every program now so nothing hitches mid-scroll
    this.frame(1 / 60);
    await nextFrame();
    onProgress(0.82);
    await this.renderer.gl.compileAsync(this.scene, this.camera).catch(() => this.renderer.gl.compile(this.scene, this.camera));
    onProgress(0.95);
    this.frame(1 / 60);
    await nextFrame();
    onProgress(1);

    addEventListener('resize', () => {
      this.renderer.resize();
      this.hud.invalidate();
      ScrollTrigger.refresh();
    });
    (window as unknown as { __kg: unknown }).__kg = {
      app: this,
      goto: (p: number) => {
        const j = document.getElementById('journey')!;
        const y = j.offsetTop + p * (j.offsetHeight - innerHeight);
        this.scroll.lenis ? this.scroll.lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y);
        ScrollTrigger.update();
        this.scroll.smooth = this.scroll.progress;
        this.rig.snap();
      },
    };
  }

  start() {
    if (this.running) return;
    this.running = true;
    gsap.ticker.add((_t, deltaMs) => this.frame(Math.min(0.05, deltaMs / 1000)));
  }

  private frame(dt: number) {
    const q = this.quality;
    this.time += q.reducedMotion ? dt * 0.4 : dt;
    this.scroll.tick(dt);
    const p = this.scroll.smooth;
    const after = this.scroll.after;

    // stage fades away as the HTML sections take over
    const fade = 1 - smoothstep(0.35, 0.95, after);
    this.stageEl.style.opacity = fade.toFixed(3);
    this.panels.update(p, after);
    this.hud.update(p, this.camera, this.time, after);
    if (fade <= 0.001) return;

    this.rig.orbit = q.reducedMotion ? 0 : 1 - smoothstep(0.0, 0.07, p);
    this.rig.update(p, dt, this.time);
    const night = smoothstep(0.86, 0.94, p);
    this.env.update(this.rig.look, this.camera.position, this.time, night);
    // fog lifts as we climb so the globe reads clean
    const fog = this.scene.fog as THREE.Fog;
    fog.far = 330 + night * 600;
    fog.near = 90 + night * 300;
    this.env.key.intensity = 3.1 * (1 - night * 0.6);

    const ctx: FrameContext = { p, time: this.time, dt, quality: q, camera: this.camera };
    for (const m of this.modules) m.update(ctx);
    this.steam.update(this.time);
    this.renderer.bloom.intensity = 0.85 + 0.5 * stageLocal(p, 'world');
    // govern first so a buffer resize is painted over in the same frame
    this.renderer.govern(dt);
    this.renderer.render(dt);
  }
}
