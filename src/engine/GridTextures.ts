// STRATA — owns the ping-pong state + history textures for one level.

import type { GridTextures } from '../types';
import { CONFIG } from '../config';
import { makeFloatTarget } from '../render/Pipeline';

/** Allocate the three render targets backing a level. */
export function createGridTextures(size: number): GridTextures {
  return {
    stateA: makeFloatTarget(size, CONFIG.textureType, CONFIG.wrap),
    stateB: makeFloatTarget(size, CONFIG.textureType, CONFIG.wrap),
    history: makeFloatTarget(size, CONFIG.textureType, CONFIG.wrap),
  };
}

/** Dispose all GPU resources for a level's textures. */
export function disposeGridTextures(t: GridTextures): void {
  t.stateA.dispose();
  t.stateB.dispose();
  t.history.dispose();
}
