// STRATA — compression kernel.
//
// This is the heart of the project. A block of BLOCK×BLOCK cells at level N
// produces one cell at level N+1, carrying dynamical information — not just
// a color average.
//
// For each output texel (at level N+1, size S_out) we sample the BLOCK×BLOCK
// region at level N (size S_in = S_out * BLOCK). For each sample we gather:
//
//   density   = state.r          (alive-ness)
//   flux      = |state - history|.r   (how much this cell is changing)
//   age       = state.b          (stability: long-lived cells score high)
//
// Outputs:
//   R = mean density over the block            (0..1)
//   G = mean flux    over the block            (0..1)   "how alive"
//   B = mean age     over the block            (0..1)   "how stable"
//   A = phase / motion direction               (0..1)   encoded gradient
//
// We compute phase as the angle of the density gradient across the block,
// packed to [0,1]. The next level's evolution can read this to bias motion.
//
// The math is intentionally light: BLOCK=4 → 16 texture fetches, every
// 2^k frames. Cost is flat regardless of zoom.

export const compressFrag = /* glsl */ `
precision highp float;

#define BLOCK 4

uniform sampler2D u_state;     // level N state
uniform sampler2D u_history;   // level N history (for flux)
uniform vec2      u_inTexel;   // 1/size at level N
uniform float     u_blockSize; // = BLOCK, passed to avoid const-folding issues

void main() {
  // Output UV at level N+1 → top-left corner of the source block at level N.
  // gl_FragCoord is in *output* pixels (size S_out). Each output pixel maps
  // to a BLOCK×BLOCK region of input pixels. We center the sampling grid.
  vec2 outPx = gl_FragCoord.xy - 0.5;             // [0..S_out-1]
  vec2 inOrigin = outPx * u_blockSize;            // [0..S_in - BLOCK]
  vec2 inCenter = (inOrigin + (u_blockSize - 1.0) * 0.5) * u_inTexel;

  float density = 0.0;
  float flux    = 0.0;
  float age     = 0.0;
  float wSum    = 0.0;

  // Gradient accumulators for phase: weighted density in x and y.
  float gx = 0.0;
  float gy = 0.0;

  for (int j = 0; j < BLOCK; j++) {
    for (int i = 0; i < BLOCK; i++) {
      vec2 offset = vec2(float(i), float(j));
      vec2 inUV = (inOrigin + offset + 0.5) * u_inTexel;

      vec4 s = texture2D(u_state,   inUV);
      vec4 h = texture2D(u_history, inUV);

      float d = s.r;
      float f = abs(s.r - h.r);
      float a = s.b;

      // Radial-ish weight emphasizing block center; cheap tent from offsets.
      vec2 dC = offset - (u_blockSize - 1.0) * 0.5;
      float w = 1.0; // uniform; cheaper and stable
      wSum += w;

      density += d * w;
      flux    += f * w;
      age     += a * w;

      // Gradient of density for phase: dot offset direction with density.
      gx += dC.x * d;
      gy += dC.y * d;
    }
  }

  density /= wSum;
  flux    /= wSum;
  age     /= wSum;

  // Phase: angle of (gx,gy) mapped to [0,1]. Magnitude ignored for now.
  float ang = atan(gy, gx);              // [-PI, PI]
  float phase = (ang / 6.28318530718) + 0.5; // [0,1]

  // Boost flux so even modest activity reads at meta-level.
  flux = clamp(flux * 2.5, 0.0, 1.0);

  // Density is the dominant signal — scale slightly so dense regions bloom.
  density = clamp(density * 1.15, 0.0, 1.0);

  gl_FragColor = vec4(density, flux, age, phase);
}
`;
