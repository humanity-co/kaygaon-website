import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { kraftTexture } from '../lib/textures';

/**
 * The normal-scroll sections after the journey: reveals, the pinned
 * horizontal timeline, grade cards (procedural kraft faces + tilt) and nav state.
 */
export function initSections(reducedMotion: boolean) {
  buildGrades();

  if (!reducedMotion) {
    gsap.utils.toArray<HTMLElement>('.reveal').forEach((el, i) => {
      gsap.to(el, {
        opacity: 1,
        y: 0,
        duration: 1.2,
        ease: 'expo.out',
        delay: (i % 3) * 0.08,
        scrollTrigger: { trigger: el, start: 'top 85%' },
      });
    });
    // section headings: masked rise
    gsap.utils.toArray<HTMLElement>('.section h2.display:not(.reveal)').forEach((el) => {
      gsap.from(el, { yPercent: 18, opacity: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 85%' } });
    });
    gsap.from('.grade', {
      y: 80,
      rotateX: -14,
      opacity: 0,
      duration: 1.3,
      ease: 'expo.out',
      stagger: 0.08,
      scrollTrigger: { trigger: '#grades', start: 'top 80%' },
    });
  }

  // horizontal timeline
  const track = document.querySelector<HTMLElement>('.story-track')!;
  const pin = document.querySelector<HTMLElement>('.story-pin')!;
  const mm = gsap.matchMedia();
  mm.add('(min-width: 821px)', () => {
    const dist = () => Math.max(0, track.scrollWidth - innerWidth + 80);
    const tw = gsap.to(track, {
      x: () => -dist(),
      ease: 'none',
      scrollTrigger: {
        trigger: pin,
        start: 'top top',
        end: () => `+=${dist() + innerHeight * 0.4}`,
        pin: true,
        scrub: 0.6,
        invalidateOnRefresh: true,
      },
    });
    gsap.utils.toArray<HTMLElement>('.tl-rule').forEach((r) => {
      gsap.fromTo(
        r,
        { scaleX: 0, transformOrigin: 'left' },
        { scaleX: 1, ease: 'none', scrollTrigger: { trigger: r, containerAnimation: tw, start: 'left 90%', end: 'left 50%', scrub: true } },
      );
    });
  });

  // nav background + active link
  const nav = document.querySelector('.nav')!;
  ScrollTrigger.create({ start: 80, end: 'max', onToggle: (s) => nav.classList.toggle('scrolled', s.isActive) });
  const links = document.querySelectorAll<HTMLAnchorElement>('.nav-links a');
  const mark = (id: string) => links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === id));
  for (const id of ['#journey', '#mill', '#products', '#contact']) {
    const el = document.querySelector(id);
    if (!el) continue;
    ScrollTrigger.create({ trigger: el, start: 'top 50%', end: 'bottom 50%', onToggle: (s) => s.isActive && mark(id === '#mill' ? '#mill' : id) });
  }
}

function buildGrades() {
  const host = document.getElementById('grades')!;
  const grades = [16, 18, 20, 22, 24];
  const bases = ['#c9a571', '#bf9864', '#b48b58', '#a87f4e', '#9b7345'];
  grades.forEach((bf, i) => {
    const card = document.createElement('article');
    card.className = 'grade';
    const tex = kraftTexture(bases[i]);
    const c = tex.image as HTMLCanvasElement;
    c.className = 'tex';
    card.appendChild(c);
    card.insertAdjacentHTML(
      'beforeend',
      `<div class="g-top mono"><span>Grade ${String(i + 1).padStart(2, '0')}</span><span>Kraft</span></div>
       <div class="g-num">${bf}<small>BF</small></div>
       <div class="stamp">KAYGAON</div>
       <div class="g-meta">100–250 GSM<br/>Liners & flutes for corrugated boxes</div>`,
    );
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `rotateY(${x * 10}deg) rotateX(${-y * 10}deg) translateZ(10px)`;
    });
    card.addEventListener('pointerleave', () => (card.style.transform = ''));
    host.appendChild(card);
  });
}

/** Enquiry form → mailto with every field in the body. */
export function initContactForm() {
  const form = document.getElementById('enquiry') as HTMLFormElement;
  const note = document.getElementById('f-note')!;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = new FormData(form);
    const name = String(d.get('name') ?? '').trim();
    const nameInput = form.elements.namedItem('name') as HTMLInputElement;
    if (!name) {
      nameInput.classList.add('invalid');
      nameInput.focus();
      note.textContent = 'Please add your name.';
      return;
    }
    nameInput.classList.remove('invalid');
    const rows: [string, string][] = [
      ['Name', name],
      ['Company', String(d.get('company') ?? '')],
      ['City', String(d.get('city') ?? '')],
      ['BF', String(d.get('bf') ?? '')],
      ['GSM', String(d.get('gsm') ?? '')],
      ['Reel width', String(d.get('width') ?? '')],
      ['Monthly MT', String(d.get('mt') ?? '')],
    ];
    const msg = String(d.get('message') ?? '');
    const body = rows.map(([k, v]) => `${k}: ${v || '-'}`).join('\n') + `\n\nMessage:\n${msg || '-'}`;
    const company = rows[1][1];
    const subject = `Kraft paper enquiry — ${name}${company ? ` (${company})` : ''}`;
    location.href = `mailto:sales@kaygaonpm.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    note.textContent = 'Opening your mail app…';
  });
}
