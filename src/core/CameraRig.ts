import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../lib/math';

export interface CameraKey {
  p: number;
  pos: [number, number, number];
  look: [number, number, number];
  fov?: number;
}

/**
 * Camera on two CatmullRom splines (position + look target). Keys are placed
 * at journey progress values; between keys we ease so the camera "settles"
 * at each stage and glides in between. Final pose is damped for buttery motion,
 * then a restrained cursor parallax is layered on.
 */
export class CameraRig {
  private posCurve: THREE.CatmullRomCurve3;
  private lookCurve: THREE.CatmullRomCurve3;
  private fovs: number[];
  private ps: number[];
  readonly look = new THREE.Vector3();
  private targetPos = new THREE.Vector3();
  private targetLook = new THREE.Vector3();
  private pointer = new THREE.Vector2();
  private pointerSmooth = new THREE.Vector2();
  private first = true;
  /** skip damping for one frame (deep links, screenshots) */
  snap() {
    this.first = true;
  }
  parallax = 1;
  orbit = 0; // hero idle orbit amount 0..1
  private fovNow = 40;

  constructor(readonly camera: THREE.PerspectiveCamera, keys: CameraKey[]) {
    this.ps = keys.map((k) => k.p);
    this.fovs = keys.map((k) => k.fov ?? 40);
    this.posCurve = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k.pos)), false, 'centripetal');
    this.lookCurve = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k.look)), false, 'centripetal');
    addEventListener('pointermove', (e) => {
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    });
  }

  /** progress → normalised curve parameter (exact hit at each key) */
  private u(p: number): { u: number; fov: number } {
    const ps = this.ps;
    const n = ps.length;
    if (p <= ps[0]) return { u: 0, fov: this.fovs[0] };
    if (p >= ps[n - 1]) return { u: 1, fov: this.fovs[n - 1] };
    let i = 0;
    while (i < n - 2 && p > ps[i + 1]) i++;
    const local = clamp((p - ps[i]) / (ps[i + 1] - ps[i]));
    // gentle ease: dwell near keys, glide between
    const e = smoothstep(0, 1, local) * 0.65 + local * 0.35;
    return { u: (i + e) / (n - 1), fov: this.fovs[i] + (this.fovs[i + 1] - this.fovs[i]) * e };
  }

  update(p: number, dt: number, time: number) {
    const { u, fov } = this.u(p);
    this.posCurve.getPoint(u, this.targetPos);
    this.lookCurve.getPoint(u, this.targetLook);

    // hero: slow orbit of the whole diorama around its look point
    if (this.orbit > 0.001) {
      const off = this.targetPos.clone().sub(this.targetLook);
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(time * 0.06) * 0.32 * this.orbit);
      this.targetPos.copy(this.targetLook).add(off);
    }

    const cam = this.camera;
    if (this.first) {
      cam.position.copy(this.targetPos);
      this.look.copy(this.targetLook);
      this.fovNow = cam.aspect < 1.25 ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * Math.pow(1.25 / cam.aspect, 0.65))) : fov;
      this.first = false;
    }
    const k = 7.5;
    cam.position.set(
      damp(cam.position.x, this.targetPos.x, k, dt),
      damp(cam.position.y, this.targetPos.y, k, dt),
      damp(cam.position.z, this.targetPos.z, k, dt),
    );
    this.look.set(
      damp(this.look.x, this.targetLook.x, k, dt),
      damp(this.look.y, this.targetLook.y, k, dt),
      damp(this.look.z, this.targetLook.z, k, dt),
    );
    cam.lookAt(this.look);

    // cursor parallax, applied in view space so it is always "restrained"
    this.pointerSmooth.x = damp(this.pointerSmooth.x, this.pointer.x, 3, dt);
    this.pointerSmooth.y = damp(this.pointerSmooth.y, this.pointer.y, 3, dt);
    const dist = cam.position.distanceTo(this.look);
    const amt = this.parallax * Math.min(1.2, dist * 0.012);
    cam.translateX(this.pointerSmooth.x * amt);
    cam.translateY(-this.pointerSmooth.y * amt * 0.6);
    cam.lookAt(this.look);

    // portrait screens: widen the vertical FOV so the diorama still fits across
    const aspect = cam.aspect;
    let f = fov;
    if (aspect < 1.25) {
      const t = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * Math.pow(1.25 / aspect, 0.65);
      f = THREE.MathUtils.radToDeg(2 * Math.atan(t));
    }
    this.fovNow = damp(this.fovNow, f, k, dt);
    if (Math.abs(cam.fov - this.fovNow) > 0.01) {
      cam.fov = this.fovNow;
      cam.updateProjectionMatrix();
    }
  }
}
