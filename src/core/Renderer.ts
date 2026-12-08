import * as THREE from 'three';
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  SMAAEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
  BlendFunction,
} from 'postprocessing';
import type { Quality } from './quality';

/**
 * WebGL renderer + post stack (bloom → AgX → vignette → grain) with an
 * adaptive device-pixel-ratio governor that holds ~60fps.
 */
export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly composer: EffectComposer;
  readonly bloom: BloomEffect;
  private dpr: number;
  private frameAvg = 16.7;
  private settle = 0;
  private downs = 0;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly scene: THREE.Scene,
    readonly camera: THREE.PerspectiveCamera,
    readonly quality: Quality,
  ) {
    this.gl = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance',
    });
    this.gl.toneMapping = THREE.NoToneMapping;
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    this.gl.shadowMap.enabled = quality.shadows;
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.dpr = Math.min(devicePixelRatio, quality.maxDpr);
    this.gl.setPixelRatio(this.dpr);

    this.composer = new EffectComposer(this.gl, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: quality.msaa,
    });
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new BloomEffect({
      intensity: 0.85,
      luminanceThreshold: 0.82,
      luminanceSmoothing: 0.25,
      mipmapBlur: true,
      radius: 0.72,
    });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
    const vignette = new VignetteEffect({ offset: 0.28, darkness: 0.62 });
    const grain = new NoiseEffect({ premultiply: true, blendFunction: BlendFunction.SCREEN });
    grain.blendMode.opacity.value = 0.11;
    const effects = [this.bloom, tone, vignette, grain];
    if (!quality.msaa) effects.unshift(new SMAAEffect() as never);
    this.composer.addPass(new EffectPass(camera, ...(effects as never[])));
    this.resize();
  }

  resize() {
    const w = innerWidth;
    const h = innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.gl.setSize(w, h, false);
    this.composer.setSize(w, h, false);
  }

  /** Call once per frame with the real frame delta (seconds). */
  govern(dt: number) {
    // Resizing the drawing buffer clears it, which reads as a blink. So: step down
    // only on a sustained drop, step up rarely, and never flip back and forth.
    this.frameAvg = this.frameAvg * 0.97 + dt * 1000 * 0.03;
    if (++this.settle < 150) return;
    const max = Math.min(devicePixelRatio, this.quality.maxDpr);
    let next = this.dpr;
    if (this.frameAvg > 24 && this.dpr > 0.75) next = Math.max(0.75, this.dpr - 0.25);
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
