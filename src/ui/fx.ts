import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(SplitText);

/** Preloader: a real-progress-fed percentage counter, then a curtain lift. */
export class Preloader {
  private el = document.getElementById('preloader')!;
  private num = document.getElementById('pl-num')!;
  private bar = document.getElementById('pl-bar')!;
  private shown = 0;
  private target = 0;
  private raf = 0;
  private t0 = performance.now();
  private last = performance.now();

  constructor(private minMs: number) {
    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.5, (now - this.last) / 1000);
      this.last = now;
      const cap = Math.min(this.target, Math.min(1, (now - this.t0) / this.minMs));
      this.shown += (cap - this.shown) * (1 - Math.exp(-dt * 7));
      if (cap - this.shown < 0.002) this.shown = cap;
      const v = Math.round(this.shown * 100);
      this.num.textContent = String(v).padStart(3, '0');
      this.bar.style.transform = `scaleX(${this.shown.toFixed(4)})`;
      this.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  setProgress(v: number) {
    this.target = Math.max(this.target, Math.min(1, v));
  }

  async finish() {
    this.setProgress(1);
    await new Promise<void>((res) => {
      const wait = () => (this.shown >= 0.999 ? res() : requestAnimationFrame(wait));
      wait();
    });
    cancelAnimationFrame(this.raf);
    this.num.textContent = '100';
    await new Promise<void>((res) => {
      gsap
        .timeline({ onComplete: res })
        .to('.pl-inner', { yPercent: -30, opacity: 0, duration: 0.7, ease: 'power3.in' })
        .to(this.el, { clipPath: 'inset(0 0 100% 0)', duration: 1.0, ease: 'expo.inOut' }, '-=0.25');
    });
    this.el.classList.add('done');
    document.body.classList.remove('is-loading');
  }
}

export function heroIntro(reduced: boolean) {
  const title = document.querySelector<HTMLElement>('.hero-title');
  if (!title) return;
  const split = SplitText.create(title, { type: 'lines,words', mask: 'lines', linesClass: 'ln' });
  const tl = gsap.timeline({ delay: 0.05 });
  if (reduced) {
    tl.from('.hero-fade', { opacity: 0, duration: 0.6, stagger: 0.05 });
    return;
  }
  tl.from(split.words, { yPercent: 115, duration: 1.4, ease: 'expo.out', stagger: 0.06 })
    .from('.hero-fade', { opacity: 0, y: 16, duration: 1.0, ease: 'power3.out', stagger: 0.08 }, 0.35)
    .from('.nav > *', { opacity: 0, y: -12, duration: 0.8, ease: 'power3.out', stagger: 0.06 }, 0.2);
}

/** Section headings split into lines; cards and rows rise in; counters count. */
export function initReveals(reduced: boolean) {
  const splits = Array.from(document.querySelectorAll<HTMLElement>('[data-split]'));
  const map = new Map<Element, () => void>();
  for (const el of splits) {
    const s = SplitText.create(el, { type: 'lines', mask: 'lines', linesClass: 'ln' });
    if (reduced) continue;
    gsap.set(s.lines, { yPercent: 110 });
    map.set(el, () => gsap.to(s.lines, { yPercent: 0, duration: 1.2, ease: 'expo.out', stagger: 0.09 }));
  }
  for (const el of document.querySelectorAll<HTMLElement>('.reveal')) {
    if (reduced) continue;
    gsap.set(el, { opacity: 0, y: 34 });
    map.set(el, () => gsap.to(el, { opacity: 1, y: 0, duration: 1.0, ease: 'power3.out', delay: Number(el.dataset.delay || 0) }));
  }
  for (const el of document.querySelectorAll<HTMLElement>('[data-count]')) {
    const end = Number(el.dataset.count);
    const fmt = (v: number) => Math.round(v).toLocaleString('en-IN');
    if (reduced) {
      el.textContent = fmt(end);
      continue;
    }
    el.textContent = fmt(0);
    const o = { v: 0 };
    const prev = map.get(el);
    map.set(el, () => {
      prev?.();
      gsap.to(o, { v: end, duration: 2.0, ease: 'power3.out', onUpdate: () => (el.textContent = fmt(o.v)) });
    });
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        map.get(e.target)?.();
        io.unobserve(e.target);
      }
    },
    { rootMargin: '0px 0px -12% 0px' },
  );
  map.forEach((_, el) => io.observe(el));
}

/** Small dot + trailing ring; grows over interactive things. */
export function initCursor() {
  if (matchMedia('(pointer: coarse)').matches) return;
  const dot = document.getElementById('cursor-dot')!;
  const ring = document.getElementById('cursor-ring')!;
  // reveal only once a real pointer moves, so it never parks at the top-left corner
  let shown = false;
  const dx = gsap.quickTo(dot, 'x', { duration: 0.08, ease: 'power2.out' });
  const dy = gsap.quickTo(dot, 'y', { duration: 0.08, ease: 'power2.out' });
  const rx = gsap.quickTo(ring, 'x', { duration: 0.45, ease: 'power3.out' });
  const ry = gsap.quickTo(ring, 'y', { duration: 0.45, ease: 'power3.out' });
  addEventListener('pointermove', (e) => {
    if (!shown) {
      shown = true;
      gsap.set([dot, ring], { x: e.clientX, y: e.clientY });
      document.body.classList.add('has-cursor');
    }
    dx(e.clientX);
    dy(e.clientY);
    rx(e.clientX);
    ry(e.clientY);
  });
  document.addEventListener('pointerover', (e) => {
    const t = (e.target as HTMLElement).closest('a,button,input,select,textarea,label');
    document.body.classList.toggle('cursor-hover', !!t);
  });
  document.addEventListener('pointerleave', () => document.body.classList.add('cursor-out'));
  document.addEventListener('pointerenter', () => document.body.classList.remove('cursor-out'));
}

/** Buttons lean toward the pointer. */
export function initMagnetic() {
  if (matchMedia('(pointer: coarse)').matches) return;
  for (const el of document.querySelectorAll<HTMLElement>('.magnetic')) {
    const strength = Number(el.dataset.strength || 0.3);
    const xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'power3.out' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * strength);
      yTo((e.clientY - (r.top + r.height / 2)) * strength);
    });
    el.addEventListener('pointerleave', () => {
      gsap.to(el, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.45)' });
    });
  }
}

const SUBJECT = 'Kraft paper enquiry';

/** The enquiry form opens the buyer's mail app with the details filled in. */
export function initEnquiry() {
  const form = document.getElementById('enquiry') as HTMLFormElement | null;
  if (!form) return;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = new FormData(form);
    const get = (k: string) => String(d.get(k) || '').trim();
    if (!get('name')) {
      form.querySelector<HTMLInputElement>('[name=name]')?.focus();
      return;
    }
    const fields: [string, string][] = [['Name', 'name'], ['Company', 'company'], ['City', 'city'], ['BF', 'bf'], ['GSM', 'gsm'], ['Reel width', 'width'], ['Monthly quantity (MT)', 'mt']];
    const lines = fields.filter(([, k]) => get(k)).map(([l, k]) => `${l}: ${get(k)}`);
    if (get('message')) lines.push('', get('message'));
    const subject = `${SUBJECT}${get('company') ? ' — ' + get('company') : ''}`;
    location.href = `mailto:sales@kaygaonpm.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
  });
}
