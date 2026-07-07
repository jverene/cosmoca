// STRATA — SmoothLife RuleSpec (stub, architected-for not shipped).
//
// SmoothLife generalizes Conway to continuous state via a smoothstep
// birth/survival function over a kernel. The slot exists so the rule can
// be dropped in without touching the engine; for the MVP it throws if used.

import type { RuleSpec } from '../types';

export const smoothlifeRule: RuleSpec = {
  name: 'smoothlife',
  createMaterial: () => {
    throw new Error(
      'SmoothLife is architected-for but not implemented in the MVP. ' +
      'See shaders/conway.frag for the reference pattern.',
    );
  },
};
