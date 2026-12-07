import { NOISE } from './noise.glsl';

/** Dusk dome: warm sodium horizon fading into near-black brown, with a whisper of cloud. */
export const skyShader = {
  uniforms: {
    uTop: { value: null as unknown },
    uMid: { value: null as unknown },
    uHorizon: { value: null as unknown },
    uNight: { value: 0 },
    uTime: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec3 vDir;
    void main(){
      vDir = normalize(position);
      vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      gl_Position = p.xyww;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform float uNight; uniform float uTime;
    varying vec3 vDir;
    ${NOISE}
    void main(){
      float h = vDir.y;
      vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.18, h));
      col = mix(col, uTop, smoothstep(0.12, 0.65, h));
      // sun glow low in the west (-x)
      float sun = pow(max(dot(normalize(vDir), normalize(vec3(-0.9, 0.05, -0.35))), 0.0), 6.0);
      col += vec3(1.0, 0.55, 0.22) * sun * 0.35 * (1.0 - uNight);
      // thin cloud bands
      vec2 uv = vDir.xz / max(0.15, vDir.y + 0.25);
      float c = fbm(uv * 1.4 + vec2(uTime * 0.004, 0.0));
      col = mix(col, col * 1.18 + vec3(0.03, 0.015, 0.0), smoothstep(0.55, 0.85, c) * smoothstep(0.02, 0.3, h) * (1.0 - smoothstep(0.4, 0.8, h)) * 0.6);
      // stars once we go to night (globe)
      vec2 sp = floor(vDir.xy * 420.0 + vDir.z * 300.0);
      float st = step(0.9965, hash12(sp)) * smoothstep(0.05, 0.4, h);
      col += vec3(1.0, 0.93, 0.82) * st * uNight * 0.9;
      col = mix(col, uTop * 0.55, uNight * 0.7);
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
};
