# Kaygaon Paper Mills — website

A scroll-driven 3D story of how Kaygaon turns waste paper into kraft reels:
one continuous camera flight through a procedurally modelled diorama of the
mill, followed by the products, story and contact sections.

**Stack:** Vite · TypeScript · Three.js r170 · GSAP ScrollTrigger · Lenis ·
postprocessing (bloom, AgX tone mapping, vignette, film grain).
No external models or images: every object, texture and sign is generated in code.

## Run

```bash
npm i
npm run dev        # http://localhost:5173
npm run build      # type-check + static build into dist/
npm run preview    # serve dist/ locally
```

Node 18+ (tested on Node 22).

### Debug URL flags

| Flag        | Effect                                                            |
|-------------|-------------------------------------------------------------------|
| `?q=low`    | force quality tier (`low`, `mid`, `high`) — low disables shadows  |
| `?fast`     | shorten the preloader (handy while iterating)                     |

In the console, `__kg.goto(0.55)` jumps the journey to a progress value (0–1).

## Deploy

The build is a fully static `dist/` folder with relative asset paths.

- **Vercel:** import the repo; `vercel.json` sets `npm run build` → `dist`.
- **Netlify:** import the repo; `netlify.toml` sets the same.
- Any static host / S3 / Cloudflare Pages: upload `dist/`.

## Structure

```
index.html                 markup for nav, HUD, preloader and the HTML sections
src/
  main.ts                  boot: fonts → preloader → App.build → sections
  config/
    stages.ts              the 9 journey stages: scroll ranges + copy (edit text here)
    camera.ts              camera flight keys (position + look-at per beat)
  core/
    App.ts                 builds scene modules, runs the single render loop
    Renderer.ts            WebGL renderer, post stack, adaptive DPR governor
    CameraRig.ts           CatmullRom position/target splines, damping, cursor parallax
    ScrollController.ts    Lenis + ScrollTrigger → journey progress
    Environment.ts         dusk lighting, IBL, shadow frustum that follows the camera, sky
    quality.ts             device tiering (particles, shadows, MSAA, DPR caps)
  scenes/                  one module per stage, all in one connected diorama
    site.ts                board, NH 753F, walls, gate, PM-1/PM-2 halls, chimney, ETP, godowns, trees
    gate.ts                truck + weighbridge + LED readout
    bales.ts               bale yard, forklift choreography, conveyor
    pulper.ts              hydrapulper tank, vortex shader, paper shreds
    cleaning.ts            centrifugal cleaners, glass hero cleaner, screen, pipework
    paperMachine.ts        headbox, wire, press, two-tier dryers, the continuous web
    reel.ts                pope reel (growing), rewinder + slitter
    box.ts                 flute forming, liners, folding carton, pallet stack
    world.ts               dotted globe (Natural Earth land mask), arcs, stars
    vehicles.ts            truck + forklift builders
    types.ts               SceneModule / LabelDef interfaces
  shaders/                 sky, vortex, paper web, steam, globe dots/body/arcs, noise
  fx/Steam.ts              instanced soft-particle steam (one draw call)
  lib/                     rounded geometry helpers, materials palette, canvas textures, math
  ui/                      Preloader, Hud (leader-line labels, counter, rail), StagePanels, Sections
  data/landmask.ts         1° land mask derived from Natural Earth 110m (public domain)
  styles/main.css          design tokens + layout
```

### How a stage works

Each scene module exports a `group` (added to the scene), optional `labels`
(HUD callouts anchored to 3D points) and optional `steam` emitters, and an
`update(ctx)` called every frame with the smoothed journey progress `ctx.p`.
Modules derive their own local 0–1 time with `stageLocal(ctx.p, 'stageId')`,
so re-timing the story only means editing `config/stages.ts` and
`config/camera.ts`.

### Adding things later (e.g. a gallery)

- A new HTML section: add markup after `#products` in `index.html`, style it in
  `main.css`, and wire any motion in `ui/Sections.ts` (GSAP/ScrollTrigger are
  already registered; Lenis drives scrolling).
- A new 3D beat: add a stage to `STAGES`, a camera key or two in `CAMERA_KEYS`,
  and a module in `src/scenes/` registered in `App.build`.

## Performance & accessibility

- Adaptive DPR: the renderer drops/raises pixel ratio to hold ~60 fps.
- Tiering: phones get fewer particles, no shadows on low tier, lower DPR caps.
- Heavy particle systems only update while their stage is near the camera.
- `prefers-reduced-motion`: native scrolling (no Lenis), no idle orbit or
  cursor parallax, slower ambient animation, no scroll reveals.
- The canvas fades and stops rendering once the HTML sections cover it.

## Content notes

All facts come from the company brief. The weighbridge readout figure in the
gate scene is an illustrative animation, not a plant statistic, and the
short domestic arcs on the globe are a visual of the dealer network, not a
list of dealer locations.
