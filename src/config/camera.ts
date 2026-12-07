import type { CameraKey } from '../core/CameraRig';

/**
 * The flight path. One key per beat; `p` is journey progress (see stages.ts).
 * Positions/looks are world units in the diorama (see scenes/site.ts LAYOUT).
 */
export const CAMERA_KEYS: CameraKey[] = [
  // 01 hero — the whole mill at dusk
  { p: 0.0, pos: [8, 64, 128], look: [14, 0, -8], fov: 36 },
  { p: 0.065, pos: [-12, 46, 98], look: [-8, 2, -2], fov: 38 },
  // 02 gate
  { p: 0.1, pos: [-34, 19, 52], look: [-52, 2, 16], fov: 40 },
  { p: 0.15, pos: [-33, 12, 38], look: [-50, 2, 12], fov: 40 },
  { p: 0.19, pos: [-37, 9.5, 27], look: [-49, 2.5, 8], fov: 40 },
  // 03 bales
  { p: 0.225, pos: [-24, 12, 23], look: [-33, 2, 2], fov: 40 },
  { p: 0.275, pos: [-19, 10, 19], look: [-25, 3.2, 1], fov: 40 },
  // 04 pulper — approach, rise over the rim, dive in
  { p: 0.315, pos: [-11, 16, 13], look: [-14.5, 4.5, 0], fov: 40 },
  { p: 0.355, pos: [-14, 11.5, 3.2], look: [-14, 4, 0], fov: 44 },
  { p: 0.392, pos: [-14, 7.4, 0.9], look: [-14, 2.5, -0.3], fov: 52 },
  // 05 cleaning
  { p: 0.43, pos: [-5, 8.5, 15], look: [0.5, 3.4, 1.5], fov: 40 },
  { p: 0.47, pos: [5, 6.5, 14], look: [4, 3, 1], fov: 40 },
  // 06 paper machine
  { p: 0.505, pos: [12.5, 7, 13], look: [18.5, 2.4, 0], fov: 40 },
  { p: 0.545, pos: [21, 5.4, 9.5], look: [24.5, 2.2, 0], fov: 40 },
  { p: 0.585, pos: [30, 6.2, 10.5], look: [34.5, 3, 0], fov: 40 },
  { p: 0.625, pos: [42, 9.5, 14], look: [46, 3.6, 0], fov: 40 },
  // 07 reel + rewinder
  { p: 0.665, pos: [54, 6.4, 11.5], look: [58.6, 3, 0], fov: 40 },
  { p: 0.71, pos: [60.5, 5.6, 10.5], look: [63.8, 2, 0], fov: 40 },
  { p: 0.745, pos: [66, 7.5, 14], look: [67, 2, 4], fov: 40 },
  // 08 box
  { p: 0.775, pos: [74, 6.5, 22.5], look: [78.5, 2, 12], fov: 40 },
  { p: 0.815, pos: [82.5, 5.6, 20.5], look: [84.5, 1.9, 12], fov: 40 },
  { p: 0.85, pos: [90, 8.2, 25], look: [89, 2, 12], fov: 40 },
  // 09 world — rise into the night and meet the globe
  { p: 0.885, pos: [72, 62, 92], look: [44, 44, -10], fov: 42 },
  { p: 0.935, pos: [32, 198, 118], look: [28, 205, -40], fov: 40 },
  { p: 1.0, pos: [28, 204, 102], look: [28, 205, -40], fov: 40 },
];
