import { NOISE } from './noise.glsl';

/**
 * The paper web. uv.x is metres along the machine, so uFormStart/uFormEnd
 * describe where wet stock (grey, watery, glossy) becomes formed kraft sheet.
 * The fibre pattern flows with uOffset so the sheet visibly travels.
 */
export const sheetShader = {
  uniforms: {
    uOffset: { value: 0 },
    uFormStart: { value: 0 },
    uFormEnd: { value: 6 },
    uWet: { value: null as unknown },
    uDry: { value: null as unknown },
    uReveal: { value: 1e4 },
    uLightDir: { value: null as unknown },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv; varying vec3 vN; varying vec3 vW;
    void main(){
      vUv = uv;
      vN = normalize(mat3(modelMatrix) * normal);
      vec4 w = modelMatrix * vec4(position, 1.0);
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uOffset; uniform float uFormStart; uniform float uFormEnd; uniform vec3 uWet; uniform vec3 uDry; uniform float uReveal; uniform vec3 uLightDir;
    varying vec2 vUv; varying vec3 vN; varying vec3 vW;
    ${NOISE}
    void main(){
      if (vUv.x > uReveal) discard;
      vec2 q = vec2(vUv.x - uOffset, vUv.y * 4.0);
      float fib = fbm(q * vec2(5.0, 9.0));
      float streak = vnoise(vec2(q.x * 1.5, q.y * 40.0));
      float form = smoothstep(uFormStart, uFormEnd, vUv.x);
      vec3 wet = uWet * (0.8 + 0.4 * fib) + vec3(0.9) * smoothstep(0.7, 0.95, streak) * 0.25 * (1.0 - form);
      vec3 dry = uDry * (0.86 + 0.24 * fib) * (0.95 + 0.05 * streak);
      vec3 col = mix(wet, dry, form);
      // deckle edges slightly darker
      float edge = smoothstep(0.0, 0.04, vUv.y) * smoothstep(1.0, 0.96, vUv.y);
      col *= mix(0.75, 1.0, edge);
      vec3 N = normalize(vN);
      if (!gl_FrontFacing) N = -N;
      vec3 L = normalize(uLightDir);
      float diff = 0.45 + 0.55 * max(dot(N, L), 0.0);
      vec3 V = normalize(cameraPosition - vW);
      float spec = pow(max(dot(reflect(-L, N), V), 0.0), 40.0) * (1.0 - form) * 0.8;
      col = col * diff + spec;
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
