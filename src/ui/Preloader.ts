import { gsap } from 'gsap';
import { rng } from '../lib/math';

/**
 * Fibre-strand preloader: a few dozen hairline fibres drift across the screen
 * and gather into the KAYGAON wordmark as the counter climbs to 100%.
 * `setProgress` is fed by real loading work; the counter eases toward it.
 */
export class Preloader {
  private el = document.getElementById('preloader')!;
  private num = document.getElementById('pl-num')!;
  private bar = document.getElementById('pl-bar')!;
  private clip = document.getElementById('pl-clip-rect')!;
  private strands: SVGPathElement[] = [];
  private shown = { v: 0 };
  private target = 0;
  private raf = 0;
  private start = performance.now();

  constructor(private minDuration = 2200) {
    const g = this.el.querySelector('.pl-strands')!;
    const r = rng(42);
    const NS = 'http://www.w3.org/2000/svg';
    const colors = ['#D9BF96', '#B08A5B', '#F3EDE2', '#8f6b42'];
    for (let i = 0; i < 46; i++) {
      const p = document.createElementNS(NS, 'path');
      const y0 = 40 + r() * 320;
      const ty = 120 + r() * 150; // converge into the letter band
      const tx = 120 + r() * 960;
      const c1 = 200 + r() * 300;
      const d = `M ${-80 - r() * 200} ${y0} C ${c1} ${y0 + (r() - 0.5) * 160}, ${tx - 160} ${ty + (r() - 0.5) * 200}, ${tx} ${ty}`;
      p.setAttribute('d', d);
      p.setAttribute('stroke', colors[(r() * colors.length) | 0]);
      p.setAttribute('stroke-width', (0.5 + r() * 1.2).toFixed(2));
      p.setAttribute('opacity', (0.35 + r() * 0.5).toFixed(2));
      g.appendChild(p);
      this.strands.push(p);
    }
    for (const p of this.strands) {
      const len = p.getTotalLength();
      p.style.strokeDasharray = `${len}`;
      p.style.strokeDashoffset = `${len}`;
      p.dataset.len = String(len);
    }
    this.loop();
  }

  setProgress(v: number) {
    this.target = Math.max(this.target, Math.min(1, v));
  }

  private loop = () => {
    const elapsed = performance.now() - this.start;
    const timeCap = Math.min(1, elapsed / this.minDuration);
    const goal = Math.min(this.target, timeCap);
    this.shown.v += (goal - this.shown.v) * 0.08;
    if (goal >= 1 && this.shown.v > 0.995) this.shown.v = 1;
    const v = this.shown.v;
    this.num.textContent = String(Math.round(v * 100)).padStart(3, '0');
    this.bar.style.width = `${v * 100}%`;
    this.clip.setAttribute('width', String(1200 * Math.max(0, (v - 0.35) / 0.65)));
    this.strands.forEach((p, i) => {
      const len = Number(p.dataset.len);
      const local = Math.min(1, Math.max(0, v * 1.4 - (i / this.strands.length) * 0.4));
      p.style.strokeDashoffset = String(len * (1 - local));
    });
    if (v < 1) this.raf = requestAnimationFrame(this.loop);
  };

  /** resolves once the counter has reached 100% and the curtain has lifted */
  async finish(): Promise<void> {
    this.setProgress(1);
    await new Promise<void>((res) => {
      const check = () => (this.shown.v >= 1 ? res() : requestAnimationFrame(check));
      check();
    });
    cancelAnimationFrame(this.raf);
    const tl = gsap.timeline();
    tl.to(this.strands, { opacity: 0, duration: 0.6, stagger: 0.004, ease: 'power2.out' }, 0);
    tl.to('.pl-word', { letterSpacing: '0.12em', duration: 1.1, ease: 'expo.inOut' }, 0);
    tl.to('.pl-meta, .pl-bar', { opacity: 0, duration: 0.5 }, 0);
    await tl.then();
    this.el.classList.add('done');
    document.body.classList.remove('is-loading');
  }
}
