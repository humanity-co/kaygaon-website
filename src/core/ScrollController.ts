import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { damp } from '../lib/math';

gsap.registerPlugin(ScrollTrigger);

/**
 * Lenis smooth scroll wired into GSAP's ticker + ScrollTrigger.
 * Exposes `progress` (raw journey progress) and `smooth` (damped again for the camera).
 */
export class ScrollController {
  readonly lenis: Lenis | null;
  progress = 0;
  smooth = 0;
  /** 0..1 how far past the journey (into the HTML sections) the page is */
  after = 0;

  constructor(journey: HTMLElement, reducedMotion: boolean) {
    this.lenis = reducedMotion
      ? null
      : new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, touchMultiplier: 1.4, smoothWheel: true });
    if (this.lenis) {
      this.lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add((t) => this.lenis!.raf(t * 1000));
      gsap.ticker.lagSmoothing(0);
    }
    ScrollTrigger.create({
      trigger: journey,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (st) => (this.progress = st.progress),
    });
    ScrollTrigger.create({
      trigger: journey,
      start: 'bottom bottom',
      end: () => `+=${innerHeight * 1.2}`,
      onUpdate: (st) => (this.after = st.progress),
    });
  }

  tick(dt: number) {
    this.smooth = damp(this.smooth, this.progress, 6, dt);
    if (Math.abs(this.smooth - this.progress) < 1e-5) this.smooth = this.progress;
  }

  scrollTo(target: string | number | HTMLElement) {
    if (this.lenis) this.lenis.scrollTo(target as never, { duration: 1.6 });
    else if (typeof target === 'number') scrollTo({ top: target });
    else (typeof target === 'string' ? document.querySelector(target) : target)?.scrollIntoView();
  }

  stop() {
    this.lenis?.stop();
  }
  start() {
    this.lenis?.start();
  }
}
