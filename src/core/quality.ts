/**
 * Device tiering, decided once at boot. The renderer's DPR governor then
 * fine-tunes per frame. No shadow maps anywhere in v3.
 */
export interface Quality {
  tier: 'high' | 'mid' | 'low';
  mobile: boolean;
  reducedMotion: boolean;
  maxDpr: number;
  points: number;
  haze: number;
  dust: number;
}

export function detectQuality(): Quality {
  const mobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 640;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const auto: Quality['tier'] = mobile ? (cores >= 6 && mem >= 4 ? 'mid' : 'low') : cores >= 6 ? 'high' : 'mid';
  const forced = new URLSearchParams(location.search).get('q') as Quality['tier'] | null;
  const t = forced ?? auto;
  return {
    tier: t,
    mobile,
    reducedMotion,
    maxDpr: t === 'high' ? 1.75 : t === 'mid' ? 1.5 : 1.25,
    points: t === 'high' ? 80000 : t === 'mid' ? 48000 : 26000,
    haze: t === 'high' ? 56 : t === 'mid' ? 40 : 24,
    dust: t === 'low' ? 500 : 1400,
  };
}
