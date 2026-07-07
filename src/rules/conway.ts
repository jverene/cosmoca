// STRATA — Conway's Game of Life RuleSpec.
//
// One step = render the Conway fragment shader from input → output.
// Level 0 is binary; deeper levels (fed by compression) pass a higher
// threshold so continuous density stays alive-looking.

import type { RuleSpec } from '../types';
import { makeMaterial } from '../shaders/materials';
import { conwayFrag } from '../shaders/conway.frag';

export const conwayRule: RuleSpec = {
  name: 'conway',
  createMaterial: (_level: number, levelSize: number) => {
    // makeMaterial auto-substitutes the null sampler with a placeholder
    // texture so Three.js detects the sampler2D type on first render.
    const threshold = 0.5;
    return makeMaterial(conwayFrag, {
      u_state: null,
      u_texel: [1 / levelSize, 1 / levelSize],
      u_threshold: threshold,
    });
  },
};
