// STRATA — seed shader for level 0.
//
// One-shot initialization. Fills the level-0 state target with a random
// soup at the configured density. Cell RGBA on init:
//   R = alive (0/1)    — hash-thresholded
//   G = 0              — neighbor density computed on first step
//   B = 0              — age, starts at 0
//   A = 0
//
// Structured patterns (gliders, guns) are overlaid afterward from the CPU
// via a DataTexture stamp pass.

export const seedFrag = /* glsl */ `
precision highp float;

uniform vec2  u_resolution; // = grid size
uniform float u_density;    // 0..1
uniform float u_seed;       // arbitrary seed offset

// Cheap deterministic hash → [0,1].
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  float r = hash(px + vec2(u_seed));
  float alive = step(1.0 - u_density, r);
  gl_FragColor = vec4(alive, 0.0, 0.0, 0.0);
}
`;
