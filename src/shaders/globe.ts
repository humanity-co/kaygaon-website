/** Dotted land points on the globe: round, rim-faded, gently twinkling. */
export const globeDotsShader = {
  uniforms: {
    uTime: { value: 0 },
    uSize: { value: 1 },
    uColor: { value: null as unknown },
    uOpacity: { value: 1 },
  },
  vertexShader: /* glsl */ `
    attribute float aRand;
    uniform float uSize; uniform float uTime;
    varying float vFacing; varying float vRand;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vec3 n = normalize(mat3(modelViewMatrix) * normalize(position));
      vFacing = dot(n, normalize(-mv.xyz));
      vRand = aRand;
      gl_PointSize = uSize * (300.0 / -mv.z) * (0.75 + 0.5 * aRand);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor; uniform float uOpacity; uniform float uTime;
    varying float vFacing; varying float vRand;
    void main(){
      vec2 c = gl_PointCoord - 0.5;
      float d = length(c);
      if (d > 0.5) discard;
      float a = smoothstep(0.5, 0.3, d);
      float face = smoothstep(-0.05, 0.45, vFacing);
      float tw = 0.75 + 0.25 * sin(uTime * 1.5 + vRand * 40.0);
      gl_FragColor = vec4(uColor * tw, a * face * uOpacity);
      #include <colorspace_fragment>
    }`,
};

/** Atmosphere/body: dark sphere with a warm fresnel rim. */
export const globeBodyShader = {
  uniforms: { uRim: { value: null as unknown }, uBody: { value: null as unknown }, uOpacity: { value: 1 } },
  vertexShader: /* glsl */ `
    varying vec3 vN; varying vec3 vV;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal);
      vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uRim; uniform vec3 uBody; uniform float uOpacity;
    varying vec3 vN; varying vec3 vV;
    void main(){
      float f = pow(1.0 - max(dot(vN, vV), 0.0), 3.0);
      vec3 col = uBody + uRim * f * 1.4;
      gl_FragColor = vec4(col, uOpacity * (0.92 + f * 0.08));
      #include <colorspace_fragment>
    }`,
};

/** Flight arc: drawn progressively, with a bright travelling head. uv.x runs 0..1 along the arc. */
export const arcShader = {
  uniforms: { uProgress: { value: 0 }, uTime: { value: 0 }, uColor: { value: null as unknown }, uHead: { value: null as unknown }, uOpacity: { value: 1 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform float uProgress; uniform float uTime; uniform vec3 uColor; uniform vec3 uHead; uniform float uOpacity;
    varying vec2 vUv;
    void main(){
      float x = vUv.x;
      if (x > uProgress) discard;
      float pulse = fract(uTime * 0.25 + 0.0);
      float head = smoothstep(0.08, 0.0, abs(x - mod(pulse * 1.3, 1.3))) * step(uProgress, 1.001);
      float tip = smoothstep(0.06, 0.0, uProgress - x) * step(x, uProgress);
      vec3 col = uColor + uHead * (head * 0.8 + tip * 1.5);
      float a = (0.55 + 0.45 * smoothstep(0.0, 0.2, x)) * uOpacity;
      gl_FragColor = vec4(col, a);
      #include <colorspace_fragment>
    }`,
};
