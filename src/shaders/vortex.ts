import { NOISE } from './noise.glsl';

/**
 * Hydrapulper vortex. Drawn on a funnel-shaped lathe; uv.x = angle, uv.y = radius.
 * Spiral advection of fbm gives the slurry; foam collects on the rim and in the arms.
 */
export const vortexShader = {
  uniforms: {
    uTime: { value: 0 },
    uSpeed: { value: 1 },
    uPulp: { value: null as unknown },
    uFoam: { value: null as unknown },
    uDeep: { value: null as unknown },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv; varying vec3 vN; varying vec3 vW;
    void main(){
      vUv = uv;
      vN = normalize(normalMatrix * normal);
      vec4 w = modelMatrix * vec4(position,1.0);
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime; uniform float uSpeed; uniform vec3 uPulp; uniform vec3 uFoam; uniform vec3 uDeep;
    varying vec2 vUv; varying vec3 vN; varying vec3 vW;
    ${NOISE}
    void main(){
      float r = vUv.y;            // 0 centre .. 1 rim
      float a = vUv.x * 6.28318;
      float t = uTime * uSpeed;
      // angular speed rises toward the centre
      float lr = log(r + 0.015);
      float swirl = a + t * (0.6 + 2.2 * (1.0 - r)) + lr * 2.4;
      // log-polar domain keeps detail all the way into the eye of the vortex
      vec2 p = vec2(swirl * 0.95, lr * 2.2 - t * 0.9);
      float n = fbm(vec2(cos(swirl), sin(swirl)) * (r * 2.5 + 0.6) * 1.6 + p * vec2(0.0, 1.0)) * 0.5 + fbm(p * vec2(1.6, 1.2)) * 0.5;
      // band-limit: fade fine detail where it gets smaller than a pixel
      float aa = 1.0 - smoothstep(0.6, 1.6, abs(fwidth(lr)) * 2.2 * 6.0);
      float arms = 0.5 + 0.5 * sin(swirl * 3.0 + n * 4.0);
      float foam = smoothstep(0.72, 0.98, mix(0.5, n * 0.75 + arms * 0.45, mix(0.4, 1.0, aa))) * smoothstep(0.0, 0.25, r);
      foam += smoothstep(0.86, 1.0, r) * 0.6 * (0.6 + 0.4 * n);
      vec3 col = mix(uDeep, uPulp, smoothstep(0.0, 0.3, r) * (0.7 + 0.45 * n));
      // fibre flecks
      // band-limit: kill detail where it gets finer than a pixel (eye of the vortex) to stop shimmer
      float fl = smoothstep(0.74, 0.82, vnoise(p * vec2(9.0, 14.0))) * 0.25 * aa;
      col += uFoam * fl * r;
      col = mix(col, uFoam, clamp(foam, 0.0, 1.0) * 0.55);
      // wall shadow: the slurry darkens toward the eye and under the rim lip
      col *= mix(0.45, 1.0, smoothstep(0.0, 0.7, r)) * mix(1.0, 0.7, smoothstep(0.9, 1.0, r));
      // fake spec: wet sheen
      vec3 V = normalize(cameraPosition - vW);
      float spec = pow(max(dot(reflect(-V, normalize(vN + vec3(n - 0.5) * 0.35)), vec3(0.0, 1.0, 0.0)), 0.0), 18.0);
      // soft, capped sheen: stays under the bloom threshold so it never sparkles
      col += vec3(1.0, 0.85, 0.6) * min(spec, 1.0) * 0.05 * aa;
      col *= mix(0.2, 1.0, smoothstep(0.0, 0.1, r));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
