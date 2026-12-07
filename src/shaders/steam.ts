import { NOISE } from './noise.glsl';

/**
 * Soft billboard steam. Instanced quads; each instance carries a seed and the
 * emitter it belongs to, everything else (rise, drift, growth, fade) happens here.
 */
export const steamShader = {
  uniforms: {
    uTime: { value: 0 },
    uColor: { value: null as unknown },
    uOpacity: { value: 1 },
  },
  vertexShader: /* glsl */ `
    attribute vec4 aSeed;       // x: phase, y: speed, z: size, w: spread
    attribute vec3 aOrigin;
    attribute vec3 aWind;       // drift direction * strength
    uniform float uTime;
    varying vec2 vUv; varying float vLife; varying float vSeed;
    void main(){
      float life = fract(uTime * aSeed.y + aSeed.x);
      vLife = life; vSeed = aSeed.x;
      vec3 p = aOrigin;
      p.y += life * 6.0 * aSeed.z;
      p += aWind * life * life * 6.0;
      p.x += sin(life * 6.0 + aSeed.x * 40.0) * aSeed.w * life;
      p.z += cos(life * 5.0 + aSeed.x * 23.0) * aSeed.w * life;
      float size = aSeed.z * (0.6 + life * 2.6);
      vec4 mv = viewMatrix * vec4(p, 1.0);
      mv.xy += position.xy * size;
      vUv = uv;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor; uniform float uOpacity; uniform float uTime;
    varying vec2 vUv; varying float vLife; varying float vSeed;
    ${NOISE}
    void main(){
      vec2 c = vUv - 0.5;
      float d = length(c);
      float n = fbm(vUv * 3.0 + vSeed * 9.0 + uTime * 0.05);
      float a = smoothstep(0.5, 0.05, d + (n - 0.5) * 0.35);
      a *= smoothstep(0.0, 0.12, vLife) * (1.0 - smoothstep(0.45, 1.0, vLife));
      gl_FragColor = vec4(uColor * (0.85 + 0.3 * n), a * 0.32 * uOpacity);
      #include <colorspace_fragment>
    }`,
};
