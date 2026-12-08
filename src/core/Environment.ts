import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { skyShader } from '../shaders/sky';
import type { Quality } from './quality';

/**
 * Dusk lighting rig: soft image-based fill from a warm-tinted RoomEnvironment,
 * a low amber key that casts soft shadows (its frustum follows the camera's
 * focus so shadows stay crisp across the whole diorama), and a cool rim.
 */
export class Environment {
  readonly key: THREE.DirectionalLight;
  readonly rim: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private keyOffset = new THREE.Vector3(-52, 34, 26);

  constructor(readonly scene: THREE.Scene, renderer: THREE.WebGLRenderer, quality: Quality) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.04).texture;
    scene.environmentIntensity = 0.22;
    pmrem.dispose();

    scene.background = new THREE.Color('#14100C');
    scene.fog = new THREE.Fog('#17110c', 110, 360);

    this.hemi = new THREE.HemisphereLight('#ffcf9a', '#1a120c', 0.32);
    scene.add(this.hemi);

    this.key = new THREE.DirectionalLight('#ffb36b', 3.1);
    this.key.castShadow = quality.shadows;
    const s = this.key.shadow;
    s.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    s.camera.near = 1;
    s.camera.far = 160;
    const ext = 46;
    s.camera.left = -ext;
    s.camera.right = ext;
    s.camera.top = ext;
    s.camera.bottom = -ext;
    s.bias = -0.0004;
    s.normalBias = 0.04;
    s.radius = 4;
    scene.add(this.key, this.key.target);

    this.rim = new THREE.DirectionalLight('#9fb4d6', 0.55);
    this.rim.position.set(60, 30, -70);
    scene.add(this.rim);

    const geo = new THREE.SphereGeometry(900, 48, 24);
    const mat = new THREE.ShaderMaterial({
      ...skyShader,
      uniforms: THREE.UniformsUtils.clone(skyShader.uniforms as never),
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    mat.uniforms.uTop.value = new THREE.Color('#0d0a07');
    mat.uniforms.uMid.value = new THREE.Color('#22160e');
    mat.uniforms.uHorizon.value = new THREE.Color('#5e3319');
    this.sky = new THREE.Mesh(geo, mat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    scene.add(this.sky);
  }

  /** keep the shadow frustum centred on what the camera is looking at */
  update(focus: THREE.Vector3, camPos: THREE.Vector3, time: number, night: number) {
    // Stable shadows: move the light in whole shadow-map texels, measured in
    // light space, so the map never re-samples mid-scroll (that was the blink).
    const sh = this.key.shadow;
    const texel = (sh.camera.right - sh.camera.left) / sh.mapSize.x;
    const dir = this.keyOffset.clone().normalize();
    const up = Math.abs(dir.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const ax = new THREE.Vector3().crossVectors(up, dir).normalize();
    const ay = new THREE.Vector3().crossVectors(dir, ax).normalize();
    const f = focus.clone();
    f.y = 0;
    const lx = Math.round(f.dot(ax) / texel) * texel;
    const ly = Math.round(f.dot(ay) / texel) * texel;
    const lz = f.dot(dir);
    f.copy(ax).multiplyScalar(lx).addScaledVector(ay, ly).addScaledVector(dir, lz);
    this.key.target.position.copy(f);
    this.key.position.copy(f).add(this.keyOffset);
    this.key.target.updateMatrixWorld();
    this.sky.position.copy(camPos);
    const u = this.sky.material.uniforms;
    u.uTime.value = time;
    u.uNight.value = night;
  }
}
