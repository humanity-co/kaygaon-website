/**
 * The journey: one continuous scroll story. Each stage owns a slice of the
 * journey's scroll progress (0..1). Scenes, camera keys, copy panels and HUD
 * labels all key off these ids, so re-timing the story happens here.
 */
export type StageId =
  | 'hero'
  | 'gate'
  | 'bales'
  | 'pulper'
  | 'cleaning'
  | 'machine'
  | 'reel'
  | 'box'
  | 'world';

export interface StageStat {
  value: string;
  unit: string;
}

export interface StageDef {
  id: StageId;
  /** journey progress where the stage starts / ends */
  start: number;
  end: number;
  kicker: string;
  title: string;
  body?: string;
  stats?: StageStat[];
  /** layout variant of the copy panel */
  layout?: 'hero' | 'left' | 'right' | 'center' | 'numbers';
}

export const STAGES: StageDef[] = [
  {
    id: 'hero',
    start: 0,
    end: 0.09,
    kicker: 'Kaygaon Paper Mills · Maharashtra',
    title: 'From second-hand fibre to first-class strength.',
    body: "Recycled kraft paper for India's corrugated packaging. Kaygaon, Maharashtra. Since 1992.",
    layout: 'hero',
  },
  {
    id: 'gate',
    start: 0.09,
    end: 0.2,
    kicker: 'The gate',
    title: 'Every load, weighed in.',
    body: 'Recovered paper & imported OCC, weighed and checked at the gate.',
    layout: 'left',
  },
  {
    id: 'bales',
    start: 0.2,
    end: 0.3,
    kicker: 'Raw material',
    title: 'One raw material.',
    body: 'Waste paper — the only raw material we need.',
    layout: 'right',
  },
  {
    id: 'pulper',
    start: 0.3,
    end: 0.405,
    kicker: 'Hydrapulper',
    title: 'Into the vortex.',
    body: 'Pulping: bales broken down into fibre and water.',
    layout: 'left',
  },
  {
    id: 'cleaning',
    start: 0.405,
    end: 0.49,
    kicker: 'Stock preparation',
    title: 'Cleaning & refining.',
    body: 'Pulp runs through cleaners and screens. What is not fibre falls away.',
    layout: 'right',
  },
  {
    id: 'machine',
    start: 0.49,
    end: 0.635,
    kicker: 'The paper machine',
    title: 'A sheet is born.',
    body: 'Headbox to wire, through the press and over a long row of steaming dryer cylinders.',
    stats: [
      { value: '2', unit: 'machines · PM-1 & PM-2' },
      { value: '244 / 335', unit: 'cm deckle' },
    ],
    layout: 'left',
  },
  {
    id: 'reel',
    start: 0.635,
    end: 0.745,
    kicker: 'Reel & rewinder',
    title: 'Wound to order.',
    body: 'The sheet winds onto a jumbo reel, then the rewinder cuts it to buyer widths.',
    stats: [
      { value: '72,000', unit: 'MT a year' },
      { value: '16–24', unit: 'BF' },
      { value: '100–250', unit: 'GSM' },
    ],
    layout: 'numbers',
  },
  {
    id: 'box',
    start: 0.745,
    end: 0.855,
    kicker: 'Corrugation',
    title: 'Then it becomes a box.',
    body: "Our kraft becomes the liners and flutes of India's corrugated boxes.",
    layout: 'right',
  },
  {
    id: 'world',
    start: 0.855,
    end: 1,
    kicker: 'Reach',
    title: 'Across India, and beyond.',
    body: 'A dealer network across India. Reels shipped to Singapore, China, the USA and the Middle East.',
    layout: 'center',
  },
];

export const stageById = (id: StageId): StageDef => {
  const s = STAGES.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown stage ${id}`);
  return s;
};

/** Progress local to a stage, clamped 0..1 */
export const stageLocal = (p: number, id: StageId): number => {
  const s = stageById(id);
  return Math.min(1, Math.max(0, (p - s.start) / (s.end - s.start)));
};

export const stageIndexAt = (p: number): number => {
  for (let i = STAGES.length - 1; i >= 0; i--) if (p >= STAGES[i].start - 1e-6) return i;
  return 0;
};
