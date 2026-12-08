import '@fontsource/anton/latin-400.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import 'lenis/dist/lenis.css';
import './styles/main.css';

import { App } from './core/App';
import { detectQuality } from './core/quality';
import { Preloader, heroIntro, initCursor, initEnquiry, initMagnetic, initReveals } from './ui/fx';

declare global {
  interface Window {
    __kg?: { app: App; jump: (stage: number, p: number) => void; goto: (v: number | null) => void };
  }
}

async function boot() {
  history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  const q = detectQuality();
  document.documentElement.classList.toggle('reduced-motion', q.reducedMotion);
  document.documentElement.classList.toggle('is-mobile', q.mobile);
  const fast = new URLSearchParams(location.search).has('fast');
  const pre = new Preloader(fast ? 200 : q.reducedMotion ? 600 : 2200);

  await Promise.race([
    Promise.all([document.fonts.load('400 64px Anton'), document.fonts.load('400 16px "JetBrains Mono"'), document.fonts.load('400 16px Inter')]),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  pre.setProgress(0.1);

  let app: App | null = null;
  try {
    app = new App(q);
    await app.build((v) => pre.setProgress(0.1 + v * 0.9));
  } catch (err) {
    console.error(err);
    document.body.classList.add('no-webgl');
    app = null;
  }

  initReveals(q.reducedMotion);
  initEnquiry();
  initCursor();
  initMagnetic();

  document.querySelectorAll<HTMLAnchorElement>('[data-scroll]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const t = a.dataset.scroll!;
      if (app) app.scrollTo(t === '#top' ? 0 : t);
      else document.querySelector(t)?.scrollIntoView();
    }),
  );

  if (app) {
    app.start();
    const a = app;
    window.__kg = {
      app: a,
      goto: (v) => a.goto(v),
      jump: (stage, p) => {
        const secs = Array.from(document.querySelectorAll<HTMLElement>('[data-stage]'));
        const el = stage < secs.length ? secs[stage] : document.querySelector<HTMLElement>(['#numbers', '#sustain', '#company', '#contact', '.footer'][stage - secs.length]);
        if (!el) return;
        const top = el.getBoundingClientRect().top + (a.lenis ? a.lenis.scroll : scrollY);
        const y = top + Math.max(0, el.offsetHeight - innerHeight) * p;
        if (a.lenis) a.lenis.scrollTo(y, { immediate: true, force: true });
        else scrollTo(0, y);
      },
    };
  }
  await pre.finish();
  heroIntro(q.reducedMotion);
}

boot();
