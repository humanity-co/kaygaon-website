import * as THREE from 'three';
import { GLOBE_R, HOME, latLon } from './shapes';

export const DESTS = [
  { name: 'Singapore', lat: 1.35, lon: 103.82, h: 0.28 },
  { name: 'China', lat: 31.23, lon: 121.47, h: 0.36 },
  { name: 'Middle East', lat: 25.2, lon: 55.27, h: 0.22 },
  { name: 'USA', lat: 40.71, lon: -74.0, h: 1.05 },
];

const arcVS = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const arcFS = /* glsl */ `
uniform float uProg, uTime, uAmt; varying vec2 vUv;
void main(){
  float x = vUv.x;
  if (x > uProg) discard;
  float tip = smoothstep(0.07, 0.0, uProg - x);
  float run = smoothstep(0.06, 0.0, abs(x - fract(uTime*0.22)));
  vec3 c = vec3(1.0, 0.34, 0.12) * (0.55 + tip*2.2 + run*1.4);
  gl_FragColor = vec4(c, (0.35 + 0.65*smoothstep(0.0, 0.15, x)) * uAmt);
}`;

/** Freight arcs from Kaygaon, a fresnel halo, and anchors for HTML labels. */
export class GlobeFX {
  readonly group = new THREE.Group();
  readonly anchors: THREE.Vector3[] = [];
  private arcs: { u: { uProg: { value: number }; uTime: { value: number }; uAmt: { value: number } }; delay: number }[] = [];
  private halo: THREE.ShaderMaterial;
  private prog = 0;

  constructor() {
    this.group.matrixAutoUpdate = false;
    const home = new THREE.Vector3(...latLon(HOME.lat, HOME.lon));
    this.anchors.push(home.clone().multiplyScalar(1.02));
    DESTS.forEach((d, i) => {
      const end = new THREE.Vector3(...latLon(d.lat, d.lon));
      this.anchors.push(end.clone().multiplyScalar(1.02));
      const a = home.clone().normalize(), b = end.clone().normalize();
      const ang = a.angleTo(b);
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 64; k++) {
        const t = k / 64;
        const v = a.clone().multiplyScalar(Math.sin((1 - t) * ang)).add(b.clone().multiplyScalar(Math.sin(t * ang))).divideScalar(Math.sin(ang));
        pts.push(v.multiplyScalar(GLOBE_R * (1 + Math.sin(Math.PI * t) * d.h)));
      }
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.006, 5, false);
      const u = { uProg: { value: 0 }, uTime: { value: 0 }, uAmt: { value: 0 } };
      const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: arcVS, fragmentShader: arcFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      this.group.add(new THREE.Mesh(geo, m));
      this.arcs.push({ u, delay: i * 0.22 });
    });
    this.halo = new THREE.ShaderMaterial({
      uniforms: { uAmt: { value: 0 } },
      vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: /* glsl */ `uniform float uAmt; varying vec3 vN; varying vec3 vV;
        void main(){ float f = pow(1.0 - max(dot(vN, vV), 0.0), 3.5);
          vec3 c = mix(vec3(0.25,0.45,1.0), vec3(1.0,0.4,0.15), smoothstep(-0.6, 0.8, vN.x));
          gl_FragColor = vec4(c * f * 0.55, f * uAmt); }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    const halo = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_R * 1.04, 64, 48), this.halo);
    this.group.add(halo);
  }

  update(matrix: THREE.Matrix4, weight: number, dt: number, time: number) {
    this.group.visible = weight > 0.01;
    if (!this.group.visible) {
      this.prog = 0;
      return;
    }
    this.group.matrix.copy(matrix);
    this.group.matrixWorldNeedsUpdate = true;
    if (weight > 0.6) this.prog = Math.min(this.prog + dt * 0.35, 2);
    this.halo.uniforms.uAmt.value = weight * weight * weight; // halo lands after the dots
    for (const a of this.arcs) {
      a.u.uProg.value = THREE.MathUtils.clamp((this.prog - a.delay) / 0.9, 0, 1);
      a.u.uTime.value = time + a.delay * 3;
      a.u.uAmt.value = weight;
    }
  }
}
