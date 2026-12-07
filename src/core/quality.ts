/**
 * Device tiering. Decided once at boot, then the renderer's adaptive DPR
 * fine-tunes per frame. Scenes read `quality` to scale particle counts.
 */
export interface Quality {
  tier: 'high' | 'mid' | 'low';
  mobile: boolean;
  reducedMotion: boolean;
  maxDpr: number;
  shadows: boolean;
  shadowMapSize: number;
  particles: number; // multiplier
  msaa: number;
}

export function detectQuality(): Quality {
  const mobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 640;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const tier: Quality['tier'] = mobile ? (cores >= 6 && mem >= 4 ? 'mid' : 'low') : cores >= 6 ? 'high' : 'mid';
  const params = new URLSearchParams(location.search);
  const forced = params.get('q') as Quality['tier'] | null;
  const t = forced ?? tier;
  return {
    tier: t,
    mobile,
    reducedMotion,
    maxDpr: t === 'high' ? 2 : t === 'mid' ? 1.5 : 1,
    shadows: t !== 'low',
    shadowMapSize: t === 'high' ? 2048 : 1024,
    particles: t === 'high' ? 1 : t === 'mid' ? 0.6 : 0.3,
    msaa: t === 'high' ? 4 : 0,
  };
}
