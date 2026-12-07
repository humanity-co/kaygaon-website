import type * as THREE from 'three';
import type { StageId } from '../config/stages';
import type { Quality } from '../core/quality';
import type { SteamEmitter } from '../fx/Steam';

export interface FrameContext {
  /** journey progress 0..1 (smoothed) */
  p: number;
  time: number;
  dt: number;
  quality: Quality;
  camera: THREE.PerspectiveCamera;
}

/** A thin HUD callout: mono text + leader line to a point in the 3D world. */
export interface LabelDef {
  text: string;
  stage: StageId;
  /** world-space anchor; called every frame so it can follow moving objects */
  anchor: () => THREE.Vector3;
  /** screen offset of the label from the anchor (px, at 1440 wide) */
  offset: [number, number];
  /** local stage window in which it is visible */
  window?: [number, number];
  /** optional live value, re-rendered each frame */
  value?: () => string;
}

export interface SceneModule {
  readonly group: THREE.Object3D;
  readonly labels?: LabelDef[];
  readonly steam?: SteamEmitter[];
  update(ctx: FrameContext): void;
}
