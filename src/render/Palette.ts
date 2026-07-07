// STRATA palette — per-level spectral signatures.
//
// Per the spec:
//   L0 cyan, L1 white, L2 amber, L3 magenta, L4+ cycle/interpolate.
// All colors are emissive on void-black, so we keep them bright.

import type { RGB } from '../types';

const CYAN: RGB = { r: 0.0, g: 1.0, b: 1.0 };
const WHITE: RGB = { r: 1.0, g: 1.0, b: 1.0 };
const AMBER: RGB = { r: 1.0, g: 0.75, b: 0.0 };
const MAGENTA: RGB = { r: 1.0, g: 0.0, b: 1.0 };

// For L4+ we cycle the hue around an emissive ring.
function hslToRgb(h: number, s: number, l: number): RGB {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
  };
  return { r: f(0), g: f(8), b: f(4) };
}

/** Distinct spectral color for a level index. */
export function levelColor(level: number): RGB {
  switch (level) {
    case 0: return CYAN;
    case 1: return WHITE;
    case 2: return AMBER;
    case 3: return MAGENTA;
    default: {
      // L4+ cycles around hue at high saturation, bright.
      const hue = ((level - 4) * 0.13) % 1; // slow drift
      return hslToRgb(hue, 0.85, 0.6);
    }
  }
}

/** Pack into the [r,g,b] array form Three.js uniforms like. */
export function levelColorArray(level: number): [number, number, number] {
  const c = levelColor(level);
  return [c.r, c.g, c.b];
}
