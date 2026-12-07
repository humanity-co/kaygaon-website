import * as THREE from 'three';
import { LAND_B64, LAND_H, LAND_W } from '../data/landmask';
import { arcShader, globeBodyShader, globeDotsShader } from '../shaders/globe';
import { easeInOut, invLerp, smoothstep } from '../lib/math';
import { stageLocal } from '../config/stages';
import type { FrameContext, LabelDef, SceneModule } from './types';

/**
 * Stage 09 — The world. A dotted globe floats above the mill; arcs leave
 * Chhatrapati Sambhajinagar (Aurangabad) for Singapore, China, the USA and the
 * Middle East, while short arcs fan out across India for the dealer network.
 */
export const GLOBE_CENTER = new THREE.Vector3(28, 205, -40);
export const GLOBE_R = 34;

const HOME = { lat: 19.88, lon: 75.34 };
const EXPORTS = [
  { name: 'Singapore', lat: 1.35, lon: 103.82 },
  { name: 'China', lat: 31.23, lon: 121.47 },
  { name: 'USA', lat: 40.71, lon: -74.0 },
  { name: 'Middle East', lat: 25.2, lon: 55.27 },
];
// representative points to draw the domestic fan; not a list of dealer locations
const DOMESTIC = [
  [28.61, 77.21],
  [22.57, 88.36],
  [13.08, 80.27],
  [12.97, 77.59],
  [23.02, 72.57],
  [17.38, 78.48],
  [26.85, 80.95],
  [19.07, 72.88],
  [21.15, 79.09],
  [30.73, 76.78],
  [26.91, 75.79],
  [15.3, 74.12],
];

const toVec = (lat: number, lon: number, r: number) => {
  const la = THREE.MathUtils.degToRad(lat);
  const lo = THREE.MathUtils.degToRad(lon);
  return new THREE.Vector3(r * Math.cos(la) * Math.sin(lo), r * Math.sin(la), r * Math.cos(la) * Math.cos(lo));
};

function landAt(lat: number, lon: number, bits: Uint8Array) {
  const row = Math.min(LAND_H - 1, Math.max(0, Math.floor(((90 - lat) / 180) * LAND_H)));
  let col = Math.floor(((lon + 180) / 360) * LAND_W);
  col = ((col % LAND_W) + LAND_W) % LAND_W;
  const k = row * LAND_W + col;
  return (bits[k >> 3] >> (k & 7)) & 1;
}

export class WorldScene implements SceneModule {
  readonly group = new THREE.Group();
  readonly labels: LabelDef[];
  private globe = new THREE.Group();
  private dots: THREE.ShaderMaterial;
  private body: THREE.ShaderMaterial;
  private arcs: { mat: THREE.ShaderMaterial; delay: number; dur: number }[] = [];
  private markers: THREE.Mesh[] = [];
  private homeRing: THREE.Mesh;
  private ends: THREE.Vector3[] = [];
  private stars: THREE.ShaderMaterial;

  constructor(quality: { mobile: boolean }) {
    const bin = atob(LAND_B64);
    const bits = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bits[i] = bin.charCodeAt(i);

    // fibonacci sphere sampled against the land mask
    const N = quality.mobile ? 26000 : 52000;
    const pos: number[] = [];
    const rnd: number[] = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const rr = Math.sqrt(1 - y * y);
      const th = golden * i;
      const x = Math.cos(th) * rr;
      const z = Math.sin(th) * rr;
      const lat = THREE.MathUtils.radToDeg(Math.asin(y));
      const lon = THREE.MathUtils.radToDeg(Math.atan2(x, z));
      if (!landAt(lat, lon, bits)) continue;
      pos.push(x * GLOBE_R, y * GLOBE_R, z * GLOBE_R);
      rnd.push(Math.random());
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    dg.setAttribute('aRand', new THREE.Float32BufferAttribute(rnd, 1));
    this.dots = new THREE.ShaderMaterial({
      ...globeDotsShader,
      uniforms: THREE.UniformsUtils.clone(globeDotsShader.uniforms as never),
      transparent: true,
      depthWrite: false,
    });
    this.dots.uniforms.uColor.value = new THREE.Color('#e9d6b4');
    this.dots.uniforms.uSize.value = quality.mobile ? 0.5 : 0.42;
    this.globe.add(new THREE.Points(dg, this.dots));

    this.body = new THREE.ShaderMaterial({
      ...globeBodyShader,
      uniforms: THREE.UniformsUtils.clone(globeBodyShader.uniforms as never),
      transparent: true,
    });
    this.body.uniforms.uRim.value = new THREE.Color('#6e3c1c');
    this.body.uniforms.uBody.value = new THREE.Color('#120d09');
    this.globe.add(new THREE.Mesh(new THREE.SphereGeometry(GLOBE_R * 0.995, 96, 64), this.body));

    // arcs
    const home = toVec(HOME.lat, HOME.lon, GLOBE_R);
    const makeArc = (lat: number, lon: number, height: number, color: string, delay: number, radius: number) => {
      const end = toVec(lat, lon, GLOBE_R);
      const a = home.clone().normalize();
      const b = end.clone().normalize();
      const pts: THREE.Vector3[] = [];
      const ang = a.angleTo(b);
      for (let i = 0; i <= 64; i++) {
        const t = i / 64;
        const v = new THREE.Vector3().copy(a).multiplyScalar(Math.sin((1 - t) * ang)).add(b.clone().multiplyScalar(Math.sin(t * ang))).divideScalar(Math.sin(ang));
        v.multiplyScalar(GLOBE_R * (1 + Math.sin(Math.PI * t) * height));
        pts.push(v);
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const mat = new THREE.ShaderMaterial({
        ...arcShader,
        uniforms: THREE.UniformsUtils.clone(arcShader.uniforms as never),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      mat.uniforms.uColor.value = new THREE.Color(color);
      mat.uniforms.uHead.value = new THREE.Color('#fff1d6');
      this.globe.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 96, radius, 6, false), mat));
      this.arcs.push({ mat, delay, dur: 0.35 });
      return end;
    };
    EXPORTS.forEach((e, i) => {
      const end = makeArc(e.lat, e.lon, e.name === 'USA' ? 0.55 : 0.22 + i * 0.03, '#d94a35', 0.1 + i * 0.08, 0.16);
      this.ends.push(end);
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a52').multiplyScalar(1.6), toneMapped: false }));
      m.position.copy(end);
      this.globe.add(m);
      this.markers.push(m);
    });
    DOMESTIC.forEach(([lat, lon], i) => makeArc(lat, lon, 0.025, '#e7b77a', 0.02 + i * 0.02, 0.05));

    const hm = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(2), toneMapped: false }));
    hm.position.copy(home);
    this.globe.add(hm);
    this.homeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.1, 48),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff6a4a').multiplyScalar(2), transparent: true, toneMapped: false, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.homeRing.position.copy(home.clone().multiplyScalar(1.005));
    this.homeRing.lookAt(home.clone().multiplyScalar(2));
    this.globe.add(this.homeRing);

    this.globe.position.copy(GLOBE_CENTER);
    this.group.add(this.globe);

    // star field: round soft points far behind the globe
    const sN = quality.mobile ? 900 : 1800;
    const sp: number[] = [];
    const sr: number[] = [];
    for (let i = 0; i < sN; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 - 0.25, Math.random() - 0.5).normalize().multiplyScalar(420 + Math.random() * 120);
      sp.push(GLOBE_CENTER.x + v.x, GLOBE_CENTER.y + v.y, GLOBE_CENTER.z + v.z);
      sr.push(Math.random());
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    sg.setAttribute('aRand', new THREE.Float32BufferAttribute(sr, 1));
    this.stars = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float aRand; varying float vR;
        void main(){ vR = aRand; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = 1.0 + aRand * 2.2; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `
        uniform float uOpacity; uniform float uTime; varying float vR;
        void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); float tw = 0.6 + 0.4 * sin(uTime * (0.5 + vR) + vR * 50.0);
          gl_FragColor = vec4(vec3(1.0, 0.93, 0.84), a * uOpacity * tw * (0.35 + vR * 0.65)); }`,
      transparent: true,
      depthWrite: false,
    });
    this.group.add(new THREE.Points(sg, this.stars));

    const world = (v: THREE.Vector3) => () => this.globe.localToWorld(v.clone());
    this.labels = [
      { text: 'Kaygaon · Chhatrapati Sambhajinagar', stage: 'world', anchor: world(home), offset: [-200, 120], window: [0.25, 1.01] },
      ...EXPORTS.map((e, i) => ({
        text: e.name,
        stage: 'world' as const,
        anchor: world(this.ends[i]),
        offset: [[110, 50], [120, -70], [-120, -110], [-150, -40]][i] as [number, number],
        window: [0.45 + i * 0.05, 1.01] as [number, number],
      })),
    ];
  }

  update(ctx: FrameContext) {
    const t = stageLocal(ctx.p, 'world');
    const vis = ctx.p > 0.8;
    this.group.visible = vis;
    if (!vis) return;
    const appear = smoothstep(0.0, 0.35, t);
    this.dots.uniforms.uOpacity.value = appear;
    this.body.uniforms.uOpacity.value = appear;
    this.dots.uniforms.uTime.value = ctx.time;
    this.stars.uniforms.uOpacity.value = smoothstep(0.86, 0.95, ctx.p);
    this.stars.uniforms.uTime.value = ctx.time;
    // spin from India-facing toward the west as arcs reach out
    const yaw = THREE.MathUtils.degToRad(-80 + 16 * easeInOut(invLerp(0.2, 1, t))) + Math.sin(ctx.time * 0.1) * 0.02;
    this.globe.rotation.set(THREE.MathUtils.degToRad(18), yaw, 0, 'XYZ');
    this.globe.scale.setScalar(0.85 + 0.15 * easeInOut(appear));
    const drawT = invLerp(0.25, 0.9, t);
    for (const a of this.arcs) {
      a.mat.uniforms.uProgress.value = easeInOut(invLerp(a.delay, a.delay + a.dur, drawT)) * 1.001;
      a.mat.uniforms.uTime.value = ctx.time;
      a.mat.uniforms.uOpacity.value = appear;
    }
    const pulse = (ctx.time * 0.8) % 1;
    this.homeRing.scale.setScalar(1 + pulse * 2.2);
    (this.homeRing.material as THREE.MeshBasicMaterial).opacity = (1 - pulse) * appear;
    this.markers.forEach((m, i) => m.scale.setScalar(smoothstep(0.5 + i * 0.05, 0.6 + i * 0.05, t) * (1 + 0.15 * Math.sin(ctx.time * 3 + i))));
  }
}
