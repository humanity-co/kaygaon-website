import * as THREE from 'three';
import { FEED, SHEET, STREAM } from './shapes';

/**
 * One GPU point system that is every chapter of the story. Each point carries
 * eight target vec4s (one per shape); the vertex shader animates the current
 * and next shape procedurally, places each with its own model matrix, and
 * morphs between them with a per-point stagger and a curl-ish scatter.
 */
const NOISE = /* glsl */ `
vec3 drift(vec3 p, float t){
  return vec3(
    sin(p.y*1.7 + t*0.6 + sin(p.z*1.3 + t*0.4)),
    sin(p.z*1.9 + t*0.5 + sin(p.x*1.1 - t*0.3)),
    sin(p.x*1.5 - t*0.55 + sin(p.y*1.2 + t*0.35)));
}
vec3 rotX(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(p.x, c*p.y - s*p.z, s*p.y + c*p.z); }
vec3 rotY(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
vec3 rotZ(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x - s*p.y, s*p.x + c*p.y, p.z); }
`;

const vertex = /* glsl */ `
attribute vec4 aS0; attribute vec4 aS1; attribute vec4 aS2; attribute vec4 aS3;
attribute vec4 aS4; attribute vec4 aS5; attribute vec4 aS6; attribute vec4 aS7;
attribute vec4 aRand;
uniform float uTime, uMix, uSize, uFocus, uDim, uAspect, uMouseAmt, uSwirl;
uniform vec3 uFlow;
uniform int uA, uB;
uniform mat4 uMatA, uMatB;
uniform vec2 uMouse;
varying vec3 vCol; varying float vA;
const float SH_START = ${SHEET.start.toFixed(2)};
${NOISE}

vec4 pick(int s){
  if (s==0) return aS0; if (s==1) return aS1; if (s==2) return aS2; if (s==3) return aS3;
  if (s==4) return aS4; if (s==5) return aS5; if (s==6) return aS6; return aS7;
}

const vec3 KRAFT = vec3(0.62, 0.40, 0.22);
const vec3 PAPER = vec3(0.92, 0.84, 0.70);
const vec3 SLURRY = vec3(0.50, 0.37, 0.25);
const vec3 STEEL = vec3(0.40, 0.45, 0.54);
const vec3 BLUE = vec3(0.30, 0.52, 1.00);
const vec3 ORANGE = vec3(1.00, 0.32, 0.10);

// animate one shape: local position, pseudo-normal, base colour, alpha, size
void shape(vec4 t, float T, out vec3 p, out vec3 n, out vec3 col, out float a, out float sz){
  float code = floor(t.w + 0.5);
  p = t.xyz; n = normalize(t.xyz + 1e-4); col = KRAFT; a = 1.0; sz = 1.0;
  float r1 = aRand.z, r2 = aRand.w;
  if (code < 0.5) {
  } else if (code < 1.5) {            // REEL_X
    p = rotX(t.xyz, T*0.08);
    n = abs(t.x) > 2.15 ? vec3(sign(t.x),0.0,0.0) : normalize(vec3(0.0, p.y, p.z));
    col = mix(KRAFT, PAPER*0.8, r1*0.45);
  } else if (code < 2.5) {            // VORTEX
    float ph = fract(t.y + T*0.06);
    float rad = mix(0.1, 1.72, pow(1.0 - ph, 1.5)) * (0.72 + 0.28*t.z);
    float w = 0.35 + 0.9/(rad + 0.3);
    float ang = t.x + T*w + ph*5.0;
    float y = 1.22 - ph*2.45 + sin(ang*3.0 + T)*0.03;
    p = vec3(cos(ang)*rad, y, sin(ang)*rad);
    n = normalize(vec3(cos(ang), 0.6, sin(ang)));
    col = mix(SLURRY, PAPER*0.75, r1*0.6);
    a = smoothstep(0.0, 0.08, ph) * smoothstep(1.0, 0.85, ph);
  } else if (code < 3.5) {            // TANK
    p = rotY(t.xyz, T*0.04);
    n = normalize(vec3(p.x, 0.0, p.z));
    col = STEEL*0.8; a = 0.55;
  } else if (code < 4.5) {            // STREAM
    float L = ${STREAM.len.toFixed(2)};
    float x = mod(t.x + T*0.8, L) - L*0.5;
    float bump = exp(-pow((abs(x) - 1.25)/0.55, 2.0));
    float cy = 0.32*sin(x*1.35) * (1.0 - bump);
    float rad = (0.14 + 0.5*bump) * t.z;
    float ang = t.y + x*2.2 - T*0.6;
    p = vec3(x, cy + cos(ang)*rad, sin(ang)*rad);
    n = normalize(vec3(0.0, cos(ang), sin(ang)));
    col = mix(SLURRY, PAPER, 0.35 + 0.4*r1);
    a = smoothstep(L*0.5, L*0.5 - 0.6, abs(x));
  } else if (code < 5.5) {            // DRUM
    p = rotX(t.xyz, T*0.35);
    n = normalize(vec3(0.0, p.y, p.z));
    col = STEEL; a = 0.8;
  } else if (code < 6.5) {            // REJECT
    float ph = fract(t.y + T*0.3);
    p = vec3(t.x + t.z*0.6, -0.8 - ph*1.5, t.z*0.4);
    n = vec3(0.0, 0.0, 1.0);
    col = vec3(0.55, 0.62, 0.72); a = smoothstep(0.0,0.1,ph)*smoothstep(1.0,0.6,ph); sz = 1.3;
  } else if (code < 7.5) {            // SHEET
    float L = ${SHEET.len.toFixed(2)};
    float x = mod(t.x + T*0.5, L) - L*0.5;
    float wave = ${SHEET.amp.toFixed(2)}*sin((x - SH_START)*${SHEET.k.toFixed(2)});
    float k = smoothstep(SH_START - 0.2, SH_START + 0.35, x);
    float y = mix(-0.22, wave, k) + (t.z - 0.5)*0.012;
    p = vec3(x, y, t.y);
    n = normalize(vec3(-0.3*k*cos((x - SH_START)*${SHEET.k.toFixed(2)}), 1.0, 0.0));
    // wet stock on the wire, drying to paper along the machine
    col = mix(SLURRY*1.1, PAPER, smoothstep(-2.6, 1.5, x));
    a = smoothstep(L*0.5, L*0.5 - 0.4, abs(x)) * 0.9; sz = 0.85;
  } else if (code < 8.5) {            // ROLLER
    col = STEEL*0.9; a = 0.6;
  } else if (code < 9.5) {            // FEED
    float u = fract(t.x + T*0.1);
    float x = mix(-3.6, ${FEED.cx.toFixed(2)}, u);
    float y = ${FEED.R.toFixed(2)} + 0.004 - 0.18*sin(u*3.14159)*(1.0-u);
    p = vec3(x, y + (t.z-0.5)*0.01, t.y);
    n = vec3(0.0, 1.0, 0.2);
    col = PAPER*0.9; a = smoothstep(0.0, 0.1, u)*smoothstep(1.0, 0.96, u); sz = 0.85;
  } else if (code < 10.5) {           // REEL_Z
    vec3 q = t.xyz - vec3(${FEED.cx.toFixed(2)}, 0.0, 0.0);
    q = rotZ(q, -T*0.45);
    p = q + vec3(${FEED.cx.toFixed(2)}, 0.0, 0.0);
    n = abs(t.z) > 1.25 ? vec3(0.0,0.0,sign(t.z)) : normalize(vec3(q.xy, 0.0));
    col = mix(KRAFT, PAPER*0.8, r1*0.4);
  } else if (code < 11.5) {           // LAND
    col = mix(vec3(0.50, 0.58, 0.72), PAPER*0.7, r1*0.3); sz = 0.95;
    a = 0.75 + 0.25*sin(T*1.4 + r2*40.0);
  } else if (code < 12.5) {           // OCEAN
    col = vec3(0.16, 0.22, 0.34); a = 0.35; sz = 0.7;
  } else if (code < 13.5) {           // HOME
    col = ORANGE*1.8; sz = 1.8; a = 0.8 + 0.2*sin(T*3.0);
  } else if (code < 14.5) {           // BALE — mixed recovered paper
    col = r2 < 0.35 ? KRAFT : r2 < 0.6 ? vec3(0.50,0.49,0.47) : r2 < 0.85 ? vec3(0.82,0.77,0.66) : vec3(0.38,0.45,0.58);
    n = normalize(t.xyz - vec3(0.0, 0.0, 0.0));
  } else if (code < 15.5) {           // STRAP / edge
    col = PAPER*1.15; sz = 0.9;
  } else if (code < 16.5) {           // BOX
    col = KRAFT*1.05;
  } else {                            // FLUTE
    col = vec3(0.95, 0.60, 0.30); sz = 0.9;
  }
}

void main(){
  float T = uTime;
  // morph choreography: material pours from one form into the next. Points
  // leave in order along a flow axis (a stream, not an explosion), travel a
  // swirling arc around the pivot between both forms, and re-gather.
  vec3 cA = uMatA[3].xyz, cB = uMatB[3].xyz;
  vec3 pA, nA, colA, pB, nB, colB; float aA, aB, sA, sB;
  shape(pick(uA), T, pA, nA, colA, aA, sA);
  vec4 wA = uMatA * vec4(pA, 1.0);
  float order = clamp(dot(wA.xyz - cA, uFlow) / 3.2 * 0.5 + 0.5, 0.0, 1.0);
  float delay = mix(aRand.x, order, 0.72);
  float m = clamp((uMix - delay*0.5) / 0.5, 0.0, 1.0);
  m = m*m*(3.0 - 2.0*m);

  vec3 nwA = normalize(mat3(uMatA) * nA);
  vec3 wp = wA.xyz; vec3 nw = nwA; vec3 col = colA; float alpha = aA; float sz = sA;
  float globe = (uA == 7) ? 1.0 - m : 0.0;
  float fly = 0.0;
  if (uB != uA) {
    shape(pick(uB), T, pB, nB, colB, aB, sB);
    vec4 wB = uMatB * vec4(pB, 1.0);
    vec3 nwB = normalize(mat3(uMatB) * nB);
    float e = m*m*(3.0 - 2.0*m);
    wp = mix(wA.xyz, wB.xyz, e);
    nw = normalize(mix(nwA, nwB, m) + 1e-4);
    col = mix(colA, colB, m); alpha = mix(aA, aB, m); sz = mix(sA, sB, m);
    if (uB == 7) globe = m;
    fly = sin(m*3.14159);
    // swirl around the pivot, a little lift, a whisper of turbulence
    vec3 pivot = mix(cA, cB, e);
    vec3 r = wp - pivot;
    r *= 1.0 - fly*0.42*(0.6 + 0.4*aRand.w);   // gather through a tight, glowing core
    float ang = fly * (1.1 + aRand.y*0.9) * uSwirl;
    wp = pivot + rotY(rotX(r, fly*0.25*(aRand.z - 0.5)), ang);
    wp.y += fly * (aRand.z - 0.5) * 0.5;
    wp += drift(wp*0.6 + aRand.xyz*2.0, T*0.5) * fly * 0.22;
    sz *= 1.0 - 0.35*fly;
  }
  // always alive: gentle drift
  wp += drift(wp*0.8 + aRand.xyz*4.0, T*0.35) * 0.028;

  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vec3 nv = normalize(mat3(viewMatrix) * nw);

  // globe points on the far side fade out (no occluding body needed)
  if (globe > 0.0) {
    float facing = dot(nv, normalize(-mv.xyz));
    alpha *= mix(1.0, smoothstep(-0.12, 0.35, facing), globe);
  }

  // light: soft key + blue rim on the left, warm rim on the right
  float rim = pow(1.0 - abs(nv.z), 2.0);
  float key = max(dot(nv, normalize(vec3(-0.35, 0.6, 0.72))), 0.0);
  vec3 lit = col * (0.42 + 0.58*key);
  lit += rim * (BLUE * max(-nv.x, 0.0) * 0.85 + ORANGE * max(nv.x, 0.0) * 0.35);
  // fibres in flight run hot: brighter, a touch of ember
  lit = lit * (1.0 + 0.45*fly) + ORANGE * 0.12 * fly * aRand.w;
  vCol = lit;

  // soft depth of field: out-of-focus points grow and fade
  float depth = -mv.z;
  float coc = abs(depth - uFocus);
  float size = uSize * sz * (0.55 + aRand.y*0.9) * (10.0 / depth) * (1.0 + coc*0.32);
  vA = alpha * uDim * 0.55 / (1.0 + coc*coc*0.5);

  gl_Position = projectionMatrix * mv;
  // cursor: fibres part around the pointer
  vec2 ndc = gl_Position.xy / gl_Position.w;
  vec2 d = (ndc - uMouse) * vec2(uAspect, 1.0);
  float l = length(d);
  float push = smoothstep(0.28, 0.0, l) * uMouseAmt;
  gl_Position.xy += (d / (l + 1e-3)) * push * 0.06 * gl_Position.w / vec2(uAspect, 1.0);

  gl_PointSize = min(size, 48.0);
}`;

const fragment = /* glsl */ `
varying vec3 vCol; varying float vA;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c) * 4.0;
  if (d > 1.0) discard;
  float a = (1.0 - d); a *= a;
  gl_FragColor = vec4(vCol, vA * a);
}`;

export class Particles {
  readonly points: THREE.Points;
  readonly mat: THREE.ShaderMaterial;
  readonly uniforms = {
    uTime: { value: 0 },
    uMix: { value: 0 },
    uA: { value: 0 },
    uB: { value: 0 },
    uMatA: { value: new THREE.Matrix4() },
    uMatB: { value: new THREE.Matrix4() },
    uSize: { value: 2 },
    uFocus: { value: 10 },
    uDim: { value: 1 },
    uAspect: { value: 1 },
    uMouse: { value: new THREE.Vector2(9, 9) },
    uMouseAmt: { value: 1 },
    uFlow: { value: new THREE.Vector3(1, 0, 0) },
    uSwirl: { value: 1 },
  };

  constructor(targets: Float32Array[], n: number) {
    const g = new THREE.BufferGeometry();
    const ib0 = new THREE.InterleavedBuffer(targets[0], 4);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib0, 3, 0));
    g.setAttribute('aS0', new THREE.InterleavedBufferAttribute(ib0, 4, 0));
    for (let s = 1; s < 8; s++) g.setAttribute('aS' + s, new THREE.BufferAttribute(targets[s], 4));
    const rnd = new Float32Array(n * 4);
    for (let i = 0; i < rnd.length; i++) rnd[i] = Math.random();
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 4));
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
  }
}

/** Soft volumetric haze / steam: a few dozen large noisy sprites drifting upward. */
export class Haze {
  readonly points: THREE.Points;
  readonly uniforms = { uTime: { value: 0 }, uAmt: { value: 0 }, uSize: { value: 1 } };
  constructor(count: number) {
    const pos = new Float32Array(count * 3);
    const rnd = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 9;
      pos[i * 3 + 1] = Math.random();
      pos[i * 3 + 2] = (Math.random() - 0.5) * 4 - 0.5;
      rnd[i * 2] = Math.random();
      rnd[i * 2 + 1] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aR', new THREE.BufferAttribute(rnd, 2));
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec2 aR; uniform float uTime, uSize; varying float vA; varying float vR;
        void main(){
          float ph = fract(position.y + uTime*0.025*(0.6 + aR.x));
          vec3 p = vec3(position.x + sin(uTime*0.1 + aR.y*6.0)*0.4, -1.8 + ph*4.2, position.z);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vA = smoothstep(0.0, 0.25, ph) * smoothstep(1.0, 0.55, ph);
          vR = aR.y;
          gl_PointSize = uSize * (180.0 + aR.x*260.0) * (10.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uAmt, uTime; varying float vA; varying float vR;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c) * 2.0;
          if (d > 1.0) discard;
          float n = vn(c*4.0 + vR*17.0 + uTime*0.05) * 0.65 + vn(c*9.0 - vR*9.0) * 0.35;
          float a = pow(1.0 - d, 2.0) * n * vA * uAmt * 0.032;
          gl_FragColor = vec4(vec3(0.62, 0.57, 0.52), a);
        }`,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
  }
}

/** Far dust for depth and parallax. */
export function makeDust(count: number) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 30;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 18;
    pos[i * 3 + 2] = -4 - Math.random() * 14;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const uniforms = { uTime: { value: 0 }, uSize: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime, uSize; varying float vA;
      void main(){
        vec3 p = position + vec3(sin(uTime*0.05 + position.y)*0.3, mod(uTime*0.04 + position.x*0.1, 1.0)*0.6, 0.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA = 0.35 + 0.3*sin(uTime*0.7 + position.x*3.0);
        gl_PointSize = uSize * 1.6 * (10.0 / -mv.z) + 0.6;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){ vec2 c = gl_PointCoord - 0.5; float d = dot(c,c)*4.0; if (d>1.0) discard;
        gl_FragColor = vec4(vec3(0.75, 0.68, 0.58), vA * (1.0 - d) * 0.5); }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  return { points: p, uniforms };
}
