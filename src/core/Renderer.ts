import * as THREE from 'three';
import {
  BlendFunction,
  BloomEffect,
  ChromaticAberrationEffect,
  EffectComposer,
  Effect,
  EffectPass,
  NoiseEffect,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import type { Quality } from './quality';

/**
 * Backdrop: the page's black, painted in linear space so it lands exactly on
 * the HTML --bg (#0a0908) and the DOM sections blend into the canvas with no
 * seam. (Clearing the HalfFloat buffer to #0a0908 lifted it to ~#282521.)
 * Painted after the vignette so the edges never fall below the page tone;
 * a faint warm pool sits behind the subject for depth.
 */
const backdropFS = /* glsl */ `
uniform vec2 uCenter; uniform float uPool; uniform float uAspect;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
  vec2 d = (uv - uCenter) * vec2(uAspect, 1.0);
  float pool = exp(-dot(d, d) * 4.5) * uPool;
  vec3 base = vec3(0.0030, 0.0027, 0.0024);          // #0a0908 in linear
  vec3 warm = vec3(0.0040, 0.0030, 0.0020) * pool;   // ~#14110e at its peak
  outputColor = vec4(inputColor.rgb + base + warm, inputColor.a);
}`;
export class BackdropEffect extends Effect {
  constructor() {
    super('BackdropEffect', backdropFS, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ['uCenter', new THREE.Uniform(new THREE.Vector2(0.68, 0.5))],
        ['uPool', new THREE.Uniform(1)],
        ['uAspect', new THREE.Uniform(1.6)],
      ]),
    });
  }
}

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
  readonly backdrop = new BackdropEffect();
  private dpr: number;
  private frameAvg = 16.7;
  private settle = 0;
  private downs = 0;

  constructor(canvas: HTMLCanvasElement, scene: THREE.Scene, readonly camera: THREE.PerspectiveCamera, readonly quality: Quality) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: true, powerPreference: 'high-performance', alpha: false });
    this.gl.setClearColor(0x000000, 1); // true black; BackdropEffect paints the page tone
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
    this.composer.addPass(new EffectPass(camera, ca, vignette, this.backdrop, grain));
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
    this.backdrop.uniforms.get('uAspect')!.value = w / h;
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
