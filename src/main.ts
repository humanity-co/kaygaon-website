import '@fontsource/anton/400.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import 'lenis/dist/lenis.css';
import './styles/main.css';

import { App } from './core/App';
import { detectQuality } from './core/quality';
import { Preloader } from './ui/Preloader';
import { initContactForm, initSections } from './ui/Sections';

async function boot() {
  history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  const quality = detectQuality();
  document.documentElement.classList.toggle('reduced-motion', quality.reducedMotion);
  const pre = new Preloader(quality.reducedMotion ? 600 : 2400);

  // fonts first: canvas textures (signs, box stamp, readout) draw with them
  await Promise.race([
    Promise.all([
      document.fonts.load('400 64px Anton'),
      document.fonts.load('700 64px "JetBrains Mono"'),
      document.fonts.load('500 20px "JetBrains Mono"'),
    ]),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  pre.setProgress(0.08);

  const app = new App(quality);
  try {
    await app.build((v) => pre.setProgress(0.08 + v * 0.92));
  } catch (err) {
    console.error(err);
    document.body.classList.add('no-webgl');
  }
  initSections(quality.reducedMotion);
  initContactForm();

  document.querySelectorAll<HTMLAnchorElement>('[data-scroll]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const target = a.dataset.scroll!;
      app.scroll ? app.scroll.scrollTo(target === '#top' ? 0 : target) : document.querySelector(target)?.scrollIntoView();
    }),
  );

  app.start();
  await pre.finish();
}

boot();
