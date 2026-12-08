import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(SplitText);

const NAMES = ['Kaygaon Paper Mills', 'Recovered paper', 'Pulping', 'Cleaning & screening', 'Paper machine', 'Reeling', 'Corrugation', 'Export'];

interface Ch {
  el: HTMLElement;
  lines: HTMLElement[];
  rest: HTMLElement[];
  shown: boolean;
  o: number;
}

const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Drives the sticky chapter copy, the HUD counter and the progress rail from the story position. */
export class Chapters {
  private chs: Ch[] = [];
  private idx = document.getElementById('hud-idx');
  private name = document.getElementById('hud-name');
  private fill = document.getElementById('hud-fill');
  private hud = document.querySelector<HTMLElement>('.hud');
  private ticks = Array.from(document.querySelectorAll<HTMLElement>('#hud-ticks i'));
  private lastIdx = -1;
  private hudOn = false;
  private lastFill = -1;
  private hero = document.querySelector<HTMLElement>('.hero-inner');
  private heroO = -1;

  constructor() {
    document.querySelectorAll<HTMLElement>('[data-stage] .ch').forEach((el) => {
      const title = el.querySelector<HTMLElement>('.ch-title');
      const split = title ? SplitText.create(title, { type: 'lines', mask: 'lines', linesClass: 'ln' }) : null;
      const lines = (split?.lines ?? []) as HTMLElement[];
      const rest = Array.from(el.querySelectorAll<HTMLElement>('.ch-fade'));
      gsap.set(lines, { yPercent: 110 });
      gsap.set(rest, { opacity: 0, y: 18 });
      el.style.opacity = '0';
      this.chs.push({ el, lines, rest, shown: false, o: -1 });
    });
  }

  update(sections: { top: number; h: number }[], y: number, vh: number, s: number, forced: number | null) {
    // hero copy fades as the reel starts to come apart
    const hp = sections[0] ? (y - sections[0].top) / Math.max(1, sections[0].h - vh) : 0;
    const ho = forced !== null ? (forced < 0.3 ? 1 : 0) : 1 - sm(0.3, 0.62, hp);
    if (this.hero && Math.abs(ho - this.heroO) > 0.002) {
      this.heroO = ho;
      this.hero.style.opacity = ho.toFixed(3);
      this.hero.style.transform = `translate3d(0, ${((1 - ho) * -60).toFixed(1)}px, 0)`;
      this.hero.style.visibility = ho < 0.01 ? 'hidden' : 'visible';
    }

    for (let i = 0; i < this.chs.length; i++) {
      const sec = sections[i + 1];
      const ch = this.chs[i];
      if (!sec) continue;
      let o: number;
      if (forced !== null) o = Math.abs(forced - (i + 1)) < 0.25 ? 1 : 0;
      else {
        const p = (y - sec.top) / Math.max(1, sec.h - vh);
        o = sm(-0.02, 0.1, p) * (1 - sm(0.6, 0.72, p));
      }
      if (Math.abs(o - ch.o) > 0.002) {
        ch.o = o;
        ch.el.style.opacity = o.toFixed(3);
        ch.el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      }
      if (o > 0.15 && !ch.shown) {
        ch.shown = true;
        gsap.to(ch.lines, { yPercent: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, overwrite: true });
        gsap.to(ch.rest, { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.07, delay: 0.15, overwrite: true });
      } else if (o < 0.01 && ch.shown) {
        ch.shown = false;
        gsap.set(ch.lines, { yPercent: 110, overwrite: true });
        gsap.set(ch.rest, { opacity: 0, y: 18, overwrite: true });
      }
    }

    const on = s > 0.55 && s < 7.6;
    if (on !== this.hudOn && this.hud) {
      this.hudOn = on;
      this.hud.classList.toggle('on', on);
    }
    const k = Math.max(1, Math.min(7, Math.round(s)));
    if (k !== this.lastIdx) {
      this.lastIdx = k;
      if (this.idx) this.idx.textContent = String(k).padStart(2, '0');
      if (this.name) this.name.textContent = NAMES[k];
      this.ticks.forEach((t, j) => t.classList.toggle('on', j < k));
    }
    const f = Math.max(0, Math.min(1, (s - 0.5) / 7));
    if (Math.abs(f - this.lastFill) > 0.001 && this.fill) {
      this.lastFill = f;
      this.fill.style.transform = `scaleY(${f.toFixed(4)})`;
    }
  }
}
