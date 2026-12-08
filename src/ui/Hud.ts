import * as THREE from 'three';
import { STAGES, stageIndexAt, stageLocal } from '../config/stages';
import { windowFade } from '../lib/math';
import type { LabelDef } from '../scenes/types';

/**
 * HUD: mono callouts with thin leader lines that track 3D anchors, plus the
 * stage counter and progress rail.
 */
interface LiveLabel {
  def: LabelDef;
  el: HTMLDivElement;
  text: HTMLSpanElement;
  val?: HTMLElement;
  line: SVGLineElement;
  dot: SVGCircleElement;
  ring: SVGCircleElement;
  lastVal?: string;
  w: number;
  h: number;
}

const NS = 'http://www.w3.org/2000/svg';

export class Hud {
  private labels: LiveLabel[] = [];
  private svg = document.getElementById('hud-lines') as unknown as SVGSVGElement;
  private host = document.getElementById('hud-labels')!;
  private idx = document.getElementById('hud-idx')!;
  private stageName = document.getElementById('hud-stage')!;
  private railFill = document.getElementById('hud-rail-fill')!;
  private ticks: HTMLElement[] = [];
  private scrollCue = document.getElementById('hud-scroll')!;
  private hud = document.querySelector('.hud') as HTMLElement;
  private v = new THREE.Vector3();
  private lastIdx = -1;

  constructor(defs: LabelDef[]) {
    document.getElementById('hud-total')!.textContent = String(STAGES.length).padStart(2, '0');
    const tickHost = document.getElementById('hud-rail-ticks')!;
    STAGES.forEach((s) => {
      const t = document.createElement('span');
      t.style.top = `${s.start * 100}%`;
      tickHost.appendChild(t);
      this.ticks.push(t);
    });
    for (const def of defs) {
      const el = document.createElement('div');
      el.className = 'hl';
      const text = document.createElement('span');
      text.textContent = def.text;
      el.appendChild(text);
      let val: HTMLElement | undefined;
      if (def.value) {
        val = document.createElement('b');
        el.appendChild(val);
      }
      el.style.opacity = '0';
      this.host.appendChild(el);
      const line = document.createElementNS(NS, 'line');
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('r', '2.5');
      dot.setAttribute('class', 'dot');
      const ring = document.createElementNS(NS, 'circle');
      ring.setAttribute('r', '7');
      ring.setAttribute('class', 'ring');
      this.svg.append(line, dot, ring);
      this.labels.push({ def, el, text, val, line, dot, ring, w: 0, h: 0 });
    }
  }

  /** call on resize so labels re-measure */
  invalidate() {
    for (const L of this.labels) L.w = 0;
  }

  update(p: number, camera: THREE.Camera, time: number, after: number) {
    const W = innerWidth;
    const H = innerHeight;
    const scale = Math.min(1, W / 1440);
    const i = stageIndexAt(p);
    if (i !== this.lastIdx) {
      this.lastIdx = i;
      this.idx.textContent = String(i + 1).padStart(2, '0');
      // hero already carries its kicker in the headline block; don't say it twice
      this.stageName.textContent = i === 0 ? '' : STAGES[i].kicker;
      this.ticks.forEach((t, k) => t.classList.toggle('on', k === i));
    }
    this.railFill.style.transform = `scaleY(${p})`;
    this.scrollCue.style.opacity = String(Math.max(0, 1 - p * 40));
    this.hud.classList.toggle('off', after > 0.15);

    for (const L of this.labels) {
      const lt = stageLocal(p, L.def.stage);
      const [a, b] = L.def.window ?? [0, 1];
      let o = windowFade(lt, a, b, 0.1) * (1 - Math.min(1, after * 6));
      if (o > 0.002) {
        this.v.copy(L.def.anchor()).project(camera);
        if (this.v.z > 1 || this.v.z < -1) o = 0;
        const x = (this.v.x * 0.5 + 0.5) * W;
        const y = (-this.v.y * 0.5 + 0.5) * H;
        if (x < -100 || x > W + 100 || y < -100 || y > H + 100) o = 0;
        const lx = x + L.def.offset[0] * scale;
        const ly = y + L.def.offset[1] * scale;
        const draw = Math.min(1, o * 1.6);
        const ex = x + (lx - x) * draw;
        const ey = y + (ly - y) * draw;
        L.line.setAttribute('x1', x.toFixed(1));
        L.line.setAttribute('y1', y.toFixed(1));
        L.line.setAttribute('x2', ex.toFixed(1));
        L.line.setAttribute('y2', ey.toFixed(1));
        L.dot.setAttribute('cx', x.toFixed(1));
        L.dot.setAttribute('cy', y.toFixed(1));
        L.ring.setAttribute('cx', x.toFixed(1));
        L.ring.setAttribute('cy', y.toFixed(1));
        L.ring.setAttribute('r', (5 + 3 * Math.sin(time * 3)).toFixed(1));
        if (L.val && L.def.value) {
          const s = L.def.value();
          if (s !== L.lastVal) {
            L.val.textContent = s;
            L.lastVal = s;
            L.w = 0;
          }
        }
        if (!L.w) {
          L.w = L.el.offsetWidth;
          L.h = L.el.offsetHeight;
        }
        const left = L.def.offset[0] < 0 ? lx - L.w : lx;
        L.el.style.transform = `translate3d(${left.toFixed(1)}px, ${(ly - L.h / 2).toFixed(1)}px, 0)`;
      }
      const os = o.toFixed(3);
      L.el.style.opacity = os;
      L.line.style.opacity = os;
      L.dot.style.opacity = os;
      L.ring.style.opacity = os;
    }
  }
}
