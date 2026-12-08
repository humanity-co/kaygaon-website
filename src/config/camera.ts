import type { CameraKey } from '../core/CameraRig';

/**
 * The flight path. One key per beat; `p` is journey progress (see stages.ts).
 * Positions/looks are world units in the diorama (see scenes/site.ts LAYOUT).
 */
export const CAMERA_KEYS: CameraKey[] = [
  // 01 hero — the whole mill at dusk
  { p: 0.0, pos: [12, 70, 130], look: [8, -9, -2], fov: 37 },
  { p: 0.065, pos: [-10, 50, 100], look: [-12, -2, 0], fov: 38 },
  // 02 gate
  { p: 0.1, pos: [-28, 24, 44], look: [-55, 1, 20], fov: 40 },
  { p: 0.15, pos: [-31, 14, 24], look: [-52, 1.5, 15], fov: 40 },
  { p: 0.19, pos: [-35, 10, 17], look: [-50, 2.2, 9], fov: 40 },
  // 03 bales
  { p: 0.225, pos: [-18, 14, 25], look: [-31, 2, 2], fov: 40 },
  { p: 0.275, pos: [-15, 12, 21], look: [-25, 3.4, 1], fov: 40 },
  // 04 pulper — approach, rise over the rim, dive in
  { p: 0.315, pos: [-11, 16, 13], look: [-14.5, 4.5, 0], fov: 40 },
  { p: 0.355, pos: [-12.8, 11.5, 3.2], look: [-14, 4, 0], fov: 44 },
  { p: 0.392, pos: [-13.0, 7.6, 1.4], look: [-14, 2.5, -0.3], fov: 52 },
  // 05 cleaning
  { p: 0.43, pos: [-7, 11, 19], look: [0.5, 3.2, 1], fov: 40 },
  { p: 0.47, pos: [5, 9.5, 19], look: [2.5, 3, 0.5], fov: 40 },
  // 06 paper machine
  { p: 0.505, pos: [11, 8.5, 16], look: [18.5, 2.4, 0], fov: 40 },
  { p: 0.545, pos: [20, 7.5, 13.5], look: [24.5, 2.2, 0], fov: 40 },
  { p: 0.585, pos: [31, 9.5, 16], look: [35, 3, 0], fov: 40 },
  { p: 0.625, pos: [42, 13.5, 20], look: [46, 3.4, 0], fov: 40 },
  // 07 reel + rewinder
  { p: 0.665, pos: [50.5, 10.5, 20], look: [58.6, 3, 0], fov: 40 },
  { p: 0.71, pos: [58, 15, 21], look: [62.5, 2.2, 0], fov: 40 },
  { p: 0.745, pos: [68, 11, 22], look: [69, 2, 5], fov: 40 },
  // 08 box
  { p: 0.775, pos: [73.5, 8.5, 18.5], look: [79, 2, 6.2], fov: 40 },
  { p: 0.815, pos: [82, 8, 18.5], look: [87.6, 2, 6.2], fov: 40 },
  { p: 0.85, pos: [93, 10.5, 21.5], look: [93.5, 2.2, 6.2], fov: 40 },
  // 09 world — rise into the night and meet the globe
  { p: 0.885, pos: [72, 62, 92], look: [44, 44, -10], fov: 42 },
  { p: 0.935, pos: [32, 196, 128], look: [28, 198, -40], fov: 40 },
  { p: 1.0, pos: [28, 200, 112], look: [28, 196.5, -40], fov: 40 },
];
