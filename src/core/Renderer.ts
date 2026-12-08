import * as THREE from 'three';
import {
  BlendFunction,
  BloomEffect,
  ChromaticAberrationEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import type { Quality } from './quality';

/**
 * WebGL renderer + post stack: bloom → AgX, then a whisper of chromatic
 * aberration, vignette and film grain. An adaptive DPR governor holds ~60fps;
 * it steps down only on a sustained drop and never flip-flops (a buffer
 * resize clears the canvas, which reads as a blink).
 */
export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly composer: EffectComposer;
  readonly bloom: BloomEffect;
  private dpr: number;
  private frameAvg = 16.7;
  private settle = 0;
  private downs = 0;

  constructor(canvas: HTMLCanvasElement, scene: THREE.Scene, readonly camera: THREE.PerspectiveCamera, readonly quality: Quality) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: true, powerPreference: 'high-performance', alpha: false });
    this.gl.setClearColor(0x0a0908, 1);
    this.gl.toneMapping = THREE.NoToneMapping;
    this.gl.shadowMap.enabled = false;
    this.dpr = Math.min(devicePixelRatio, quality.maxDpr);
    this.gl.setPixelRatio(this.dpr);

    this.composer = new EffectComposer(this.gl, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new BloomEffect({ intensity: 0.9, luminanceThreshold: 0.35, luminanceSmoothing: 0.4, mipmapBlur: true, radius: 0.7 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    this.composer.addPass(new EffectPass(camera, this.bloom, tone));
    const ca = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0.0007, 0.0004), radialModulation: true, modulationOffset: 0.35 });
    const vignette = new VignetteEffect({ offset: 0.3, darkness: 0.7 });
    const grain = new NoiseEffect({ premultiply: true, blendFunction: BlendFunction.SCREEN });
    grain.blendMode.opacity.value = 0.09;
    this.composer.addPass(new EffectPass(camera, ca, vignette, grain));
    this.resize();
  }

  get pixelRatio() {
    return this.dpr;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.gl.setSize(w, h, false);
    this.composer.setSize(w, h, false);
  }

  govern(dt: number) {
    this.frameAvg = this.frameAvg * 0.97 + dt * 1000 * 0.03;
    if (++this.settle < 150) return;
    const max = Math.min(devicePixelRatio, this.quality.maxDpr);
    let next = this.dpr;
    if (this.frameAvg > 22 && this.dpr > 0.75) next = Math.max(0.75, this.dpr - 0.25);
    else if (this.frameAvg < 11 && this.dpr < max && this.settle > 600 && this.downs < 2) next = Math.min(max, this.dpr + 0.25);
    if (next !== this.dpr) {
      if (next < this.dpr) this.downs++;
      this.dpr = next;
      this.gl.setPixelRatio(next);
      this.composer.setSize(innerWidth, innerHeight, false);
      this.settle = 0;
    }
  }

  render(dt: number) {
    this.composer.render(dt);
  }
}
