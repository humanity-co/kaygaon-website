import { STAGES } from '../config/stages';
import { clamp, easeOut, smoothstep } from '../lib/math';

/**
 * Copy panels for each journey stage. Driven every frame from journey progress
 * (not by separate triggers) so copy and camera can never drift apart.
 */
interface Panel {
  el: HTMLElement;
  lines: HTMLElement[];
  start: number;
  end: number;
  rest: HTMLElement[];
}

export class StagePanels {
  private panels: Panel[] = [];

  constructor(host: HTMLElement) {
    for (const s of STAGES) {
      const el = document.createElement('div');
      el.className = `sp ${s.layout ?? 'left'}`;
      el.dataset.stage = s.id;
      const idx = STAGES.indexOf(s) + 1;
      const kicker = `<p class="kicker mono"><span>${String(idx).padStart(2, '0')}</span>${s.kicker}</p>`;
      const words = s.title.split(' ');
      // split into lines of ~2-3 words for the masked line reveal
      const perLine = s.layout === 'hero' ? 3 : s.layout === 'center' ? 4 : 2;
      const lines: string[] = [];
      for (let i = 0; i < words.length; i += perLine) lines.push(words.slice(i, i + perLine).join(' '));
      const h2 = `<h2>${lines.map((l) => `<span class="line-mask"><span>${l}</span></span>`).join('')}</h2>`;
      const body = s.body ? `<p class="body">${s.body}</p>` : '';
      const stats = s.stats
        ? `<div class="stats">${s.stats.map((st) => `<div class="stat"><b>${st.value}</b><span>${st.unit}</span></div>`).join('')}</div>`
        : '';
      el.innerHTML = kicker + h2 + body + stats;
      host.appendChild(el);
      this.panels.push({
        el,
        lines: Array.from(el.querySelectorAll<HTMLElement>('.line-mask > span')),
        rest: Array.from(el.querySelectorAll<HTMLElement>('.kicker, .body, .stat')),
        start: s.start,
        end: s.end,
      });
    }
  }

  update(p: number, after: number) {
    for (const P of this.panels) {
      const len = P.end - P.start;
      const local = (p - P.start) / len;
      const isFirst = P.start === 0;
      const isLast = P.end >= 1;
      // in: 0.06..0.26, out: 0.78..0.96 of the stage
      const inT = isFirst ? 1 : smoothstep(0.04, 0.26, local);
      const outT = isLast ? smoothstep(0.96, 1.0, local) + after * 3 : smoothstep(0.76, 0.94, local);
      const o = clamp(inT - outT);
      if (o <= 0.001) {
        if (P.el.style.visibility !== 'hidden') P.el.style.visibility = 'hidden';
        continue;
      }
      P.el.style.visibility = 'visible';
      P.el.style.opacity = o.toFixed(3);
      const enter = easeOut(inT);
      const leave = clamp(outT);
      P.lines.forEach((l, i) => {
        const k = clamp(enter * 1.25 - i * 0.12);
        const y = (1 - easeOut(k)) * 105 - leave * 40;
        l.style.transform = `translate3d(0, ${y.toFixed(2)}%, 0)`;
      });
      P.rest.forEach((r, i) => {
        const k = clamp(enter * 1.2 - 0.2 - i * 0.06);
        r.style.transform = `translate3d(0, ${((1 - easeOut(k)) * 24 - leave * 12).toFixed(2)}px, 0)`;
        r.style.opacity = String(clamp(k * 1.4));
      });
    }
  }
}
