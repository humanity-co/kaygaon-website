import * as THREE from 'three';
import { steamShader } from '../shaders/steam';
import { rng } from '../lib/math';

export interface SteamEmitter {
  origin: THREE.Vector3;
  count: number;
  size?: number; // puff scale
  speed?: number; // cycles per second
  spread?: number;
  wind?: THREE.Vector3;
}

/** One draw call for all steam in the mill: instanced soft billboards. */
export class Steam {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;

  constructor(emitters: SteamEmitter[], multiplier = 1) {
    const r = rng(99);
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    g.setAttribute('uv', base.getAttribute('uv'));
    const seeds: number[] = [];
    const origins: number[] = [];
    const winds: number[] = [];
    for (const e of emitters) {
      const n = Math.max(3, Math.round(e.count * multiplier));
      const w = e.wind ?? new THREE.Vector3(0.4, 0, 0.15);
      for (let i = 0; i < n; i++) {
        seeds.push(i / n + r() * 0.05, (e.speed ?? 0.12) * (0.8 + r() * 0.4), (e.size ?? 1) * (0.7 + r() * 0.6), e.spread ?? 0.6);
        origins.push(e.origin.x + (r() - 0.5) * 0.4, e.origin.y, e.origin.z + (r() - 0.5) * 0.4);
        winds.push(w.x, w.y, w.z);
      }
    }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
    g.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(new Float32Array(origins), 3));
    g.setAttribute('aWind', new THREE.InstancedBufferAttribute(new Float32Array(winds), 3));
    g.instanceCount = seeds.length / 4;
    this.material = new THREE.ShaderMaterial({
      ...steamShader,
      uniforms: THREE.UniformsUtils.clone(steamShader.uniforms as never),
      transparent: true,
      depthWrite: false,
    });
    this.material.uniforms.uColor.value = new THREE.Color('#f1e6d6');
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  update(time: number) {
    this.material.uniforms.uTime.value = time;
  }
}
