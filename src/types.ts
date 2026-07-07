// STRATA — core types.
//
// A Level is one resolution of the recursive CA pyramid. Level 0 is the
// finest; each higher level is the compression of the one below.
//
// Cell RGBA layout (shared across all shaders):
//   R = alive-ness / density       (0..1)
//   G = local neighbor density     (0..1)   [smoothed, for continuous rules]
//   B = age / stability            (0..1)   [how long this cell has been "on"]
//   A = flux / phase               (0..1)   [compression fills from history]

import type { ShaderMaterial, WebGLRenderTarget } from 'three';

/** A pair of ping-pong render targets plus a history buffer. */
export interface GridTextures {
  stateA: WebGLRenderTarget;
  stateB: WebGLRenderTarget;
  history: WebGLRenderTarget;
}

/** One level of the infinite-zoom pyramid. */
export interface Level {
  index: number;
  size: number; // edge length in cells: baseSize / blockSize^index
  textures: GridTextures;
  /** Most-recently-written state target (swapped each step). */
  current: 'stateA' | 'stateB';
  /** Lazy generation: false until first stepped. */
  exists: boolean;
}

/**
 * A RuleSpec produces a ShaderMaterial for one evolution step at a level.
 * The LevelManager is responsible for binding `u_state` to the input target
 * and running the material through the Pipeline into the output target.
 *
 * This keeps rules GPU-native and renderer-agnostic: a rule is just a
 * fragment shader + uniform defaults. Swapping rules = swapping factories.
 */
export interface RuleSpec {
  name: string;
  /** Per-level material factory. `levelSize` is the edge length of this level. */
  createMaterial: (level: number, levelSize: number) => ShaderMaterial;
}

/** Continuous zoom → continuous level index + fractional blend. */
export interface ZoomState {
  /** Pixels-per-cell at level 0. */
  zoomScale: number;
  /** Continuous level index (0 = finest). */
  continuousLevel: number;
  /** Native level index = floor(continuousLevel). */
  nativeLevel: number;
  /** Blend fraction toward the parent: 0 = fully native, 1 = fully parent. */
  blendT: number;
}

/** Color triplet 0..1 for a level's spectral signature. */
export interface RGB {
  r: number;
  g: number;
  b: number;
}
