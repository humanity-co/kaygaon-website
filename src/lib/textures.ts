import * as THREE from 'three';
import { rng } from './math';

/**
 * Procedural canvas textures. Everything is generated at load so the site
 * ships with zero image assets and stays crisp at any DPR.
 */
type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

let maxAniso = 4;
export const setMaxAnisotropy = (n: number) => (maxAniso = n);

export function canvasTexture(w: number, h: number, draw: Draw, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, n: number, colors: string[], r: () => number, size = 1.4) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[(r() * colors.length) | 0];
    ctx.globalAlpha = 0.15 + r() * 0.35;
    const s = r() * size + 0.3;
    ctx.fillRect(r() * w, r() * h, s, s);
  }
  ctx.globalAlpha = 1;
}

function fibres(ctx: CanvasRenderingContext2D, w: number, h: number, n: number, colors: string[], r: () => number, len = 26) {
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    ctx.strokeStyle = colors[(r() * colors.length) | 0];
    ctx.globalAlpha = 0.08 + r() * 0.22;
    ctx.lineWidth = 0.4 + r() * 0.9;
    const x = r() * w;
    const y = r() * h;
    const a = r() * Math.PI * 2;
    const l = len * (0.3 + r());
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Kraft paper: warm base, fibres and speckle. */
export const kraftTexture = (base = '#B08A5B') =>
  canvasTexture(512, 512, (ctx, w, h) => {
    const r = rng(7);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 9000, ['#7d5c37', '#d9bf96', '#8f6b42', '#c9a679'], r);
    fibres(ctx, w, h, 1400, ['#e0c79f', '#6e5030', '#c7a274'], r);
  });

/** Compressed waste-paper bale face: layered mixed paper + steel straps. */
export const baleTexture = () =>
  canvasTexture(512, 512, (ctx, w, h) => {
    const r = rng(21);
    const cols = ['#a9875c', '#c4b49b', '#8c7a63', '#d8cfc0', '#9e7b4e', '#b9a58a', '#776652', '#e6dccb', '#a2938a', '#b08a5b'];
    let y = 0;
    while (y < h) {
      const bh = 3 + r() * 10;
      ctx.fillStyle = cols[(r() * cols.length) | 0];
      ctx.fillRect(0, y, w, bh + 1);
      // crumpled edges
      for (let x = 0; x < w; x += 6) {
        ctx.fillStyle = cols[(r() * cols.length) | 0];
        ctx.globalAlpha = 0.5;
        ctx.fillRect(x, y + bh - r() * 3, 6 + r() * 8, 2 + r() * 2);
      }
      ctx.globalAlpha = 1;
      y += bh;
    }
    // occasional printed scraps
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = ['#b23a2b', '#3d5a80', '#2f2a24', '#d9a441'][(r() * 4) | 0];
      ctx.globalAlpha = 0.25 + r() * 0.4;
      ctx.fillRect(r() * w, r() * h, 4 + r() * 22, 1 + r() * 3);
    }
    ctx.globalAlpha = 1;
    speckle(ctx, w, h, 5000, ['#3b3026', '#f3ede2'], r, 1.6);
    // straps
    for (const sx of [0.22, 0.5, 0.78]) {
      const g = ctx.createLinearGradient(sx * w - 5, 0, sx * w + 5, 0);
      g.addColorStop(0, '#2a2622');
      g.addColorStop(0.5, '#6b655d');
      g.addColorStop(1, '#2a2622');
      ctx.fillStyle = g;
      ctx.fillRect(sx * w - 5, 0, 10, h);
    }
  });

/** Concrete / epoxy ground. */
export const concreteTexture = (base = '#3a332c', seed = 3) =>
  canvasTexture(512, 512, (ctx, w, h) => {
    const r = rng(seed);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      const g = ctx.createRadialGradient(r() * w, r() * h, 0, r() * w, r() * h, 40 + r() * 120);
      g.addColorStop(0, 'rgba(255,240,220,0.035)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    speckle(ctx, w, h, 14000, ['#2b251f', '#4d443a', '#5a5046'], r, 1.2);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo((i * w) / 4, 0);
      ctx.lineTo((i * w) / 4, h);
      ctx.moveTo(0, (i * h) / 4);
      ctx.lineTo(w, (i * h) / 4);
      ctx.stroke();
    }
  });

export const asphaltTexture = () =>
  canvasTexture(512, 128, (ctx, w, h) => {
    const r = rng(11);
    ctx.fillStyle = '#211d19';
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 9000, ['#15120f', '#3a342e', '#2d2823'], r, 1.5);
    ctx.fillStyle = 'rgba(243,237,226,0.75)';
    ctx.fillRect(0, 6, w, 3);
    ctx.fillRect(0, h - 9, w, 3);
    for (let x = 0; x < w; x += 64) ctx.fillRect(x + 8, h / 2 - 2, 34, 4);
  });

/** Corrugated sheet roof: stripes in colour + matching roughness. */
export const roofTexture = (base = '#cfc4b2') =>
  canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) {
      const g = ctx.createLinearGradient(x, 0, x + 16, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.18)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0.18)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 16, h);
    }
    const r = rng(5);
    speckle(ctx, w, h, 1500, ['#8b7f6e', '#a89a86'], r);
  });

/** Reel end-face: concentric wraps around a cardboard core. */
export const reelEndTexture = () =>
  canvasTexture(512, 512, (ctx, w, h) => {
    const r = rng(17);
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#b8935f';
    ctx.fillRect(0, 0, w, h);
    for (let rad = w / 2; rad > 40; rad -= 1.2) {
      ctx.strokeStyle = r() > 0.5 ? 'rgba(90,62,32,0.18)' : 'rgba(240,215,170,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#6b4e2e';
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#17120d';
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fill();
  });

/** Box face: kraft with a red stamp wordmark. */
export const boxTexture = () =>
  canvasTexture(512, 512, (ctx, w, h) => {
    const r = rng(31);
    ctx.fillStyle = '#b48e5e';
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 7000, ['#7d5c37', '#d9bf96'], r);
    fibres(ctx, w, h, 600, ['#e0c79f', '#6e5030'], r);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.06);
    ctx.strokeStyle = 'rgba(178,58,43,0.85)';
    ctx.lineWidth = 6;
    ctx.strokeRect(-150, -48, 300, 96);
    ctx.fillStyle = 'rgba(178,58,43,0.88)';
    ctx.font = '700 64px Anton, Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KAYGAON', 0, 4);
    ctx.restore();
    ctx.fillStyle = 'rgba(40,30,20,0.55)';
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('↑↑  THIS SIDE UP  ↑↑', w / 2, h - 60);
  });

/** Painted signage on a dark panel. */
export const signTexture = (lines: string[], opts: { w?: number; h?: number; bg?: string; fg?: string; font?: string; accent?: boolean } = {}) =>
  canvasTexture(opts.w ?? 1024, opts.h ?? 256, (ctx, w, h) => {
    ctx.fillStyle = opts.bg ?? '#1b1612';
    ctx.fillRect(0, 0, w, h);
    if (opts.accent) {
      ctx.fillStyle = '#B23A2B';
      ctx.fillRect(0, 0, 18, h);
    }
    ctx.fillStyle = opts.fg ?? '#F3EDE2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lh = h / (lines.length + 0.6);
    lines.forEach((l, i) => {
      ctx.font = i === 0 ? (opts.font ?? `400 ${Math.round(lh * 0.78)}px Anton, Impact, sans-serif`) : `500 ${Math.round(lh * 0.34)}px "JetBrains Mono", monospace`;
      ctx.fillText(l, w / 2, lh * (i + 0.8));
    });
  });

/** Foliage tint noise for trees / grass. */
export const grassTexture = () =>
  canvasTexture(256, 256, (ctx, w, h) => {
    const r = rng(41);
    ctx.fillStyle = '#2f3322';
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 9000, ['#3d4229', '#252819', '#4a4a2c', '#3a3020'], r, 2.2);
  });
