// STRATA global configuration.
// All tunables live here. Nothing magic in the shaders or engine should
// change without also updating this file.

export const CONFIG = {
  // ── Grid ──────────────────────────────────────────────────────────────
  /** Edge length in cells of the finest (level 0) grid. */
  baseGridSize: 2048,
  /** Side length of the compression block: N×N cells of level k → 1 cell of level k+1. */
  blockSize: 4,
  /** Hard cap on lazily-generated levels. 2048/4^7 = 2 cells; deeper is meaningless. */
  maxLevels: 7,

  // ── Render-target formats ─────────────────────────────────────────────
  // RGBA 16-bit float keeps continuous density/flux/age/phase without banding.
  textureType: 'HalfFloat' as 'HalfFloat' | 'Float',
  // Wrap edges — the grid is topologically a torus (gliders leaving return).
  wrap: true,

  // ── Compression / history ─────────────────────────────────────────────
  /** Exponential-smoothing factor for the history buffer (higher = longer memory). */
  historyAlpha: 0.6,
  /** Step level k every 2^k frames — coarse levels evolve slower, keeps cost flat. */
  levelStepExponent: 1,

  // ── Camera / zoom ─────────────────────────────────────────────────────
  /** Initial cell-to-pixel ratio at level 0 (1 cell ≈ 1 px). */
  initialZoomScale: 1.0,
  /** Min and max continuous zoom scale (in 4× level steps). */
  minZoomScale: 0.5, // a touch inside level 0
  maxZoomScale: Math.pow(4, 6) * 2, // a touch past deepest level
  /** Wheel zoom speed (exponential). */
  wheelZoomRate: 0.0014,
  /** Cross-fade mid-point bias: 0.5 = symmetric, >0.5 favors parent earlier. */
  blendBias: 0.5,

  // ── Bloom (UnrealBloomPass) ───────────────────────────────────────────
  bloom: {
    strength: 0.85,
    radius: 0.45,
    threshold: 0.0, // cells are emissive; threshold 0 → everything blooms softly
  },

  // ── Initial seed ──────────────────────────────────────────────────────
  seed: {
    /** Random fill density for the soup (0–1). */
    density: 0.18,
    /** Glider guns / oscillators seeded as structure anchors. */
    seedStructures: true,
    /** Number of random gliders added on top of the soup. */
    randomGliders: 80,
  },

  // ── Misc ──────────────────────────────────────────────────────────────
  fpsTarget: 60,
} as const;

export type AppConfig = typeof CONFIG;
