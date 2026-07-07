// STRATA — history buffer shader.
//
// Cheap variance proxy. Each step we blend the current state into the
// history target with an exponential moving average:
//
//   h' = h * alpha + state * (1 - alpha)
//
// The compression pass then computes |state - history| as "flux" — how much
// this region is changing. Static still-lifes drop to ~0, gliders/chaos stay
// high. One RGBA texture ≈ K frames of memory for a single-channel signal,
// which is plenty for our purposes.

export const historyFrag = /* glsl */ `
precision highp float;

uniform sampler2D u_history;
uniform sampler2D u_state;
uniform vec2      u_texel;
uniform float     u_alpha; // EMA weight for the *old* history

void main() {
  vec2 uv = gl_FragCoord.xy * u_texel;
  vec4 h = texture2D(u_history, uv);
  vec4 s = texture2D(u_state,   uv);
  gl_FragColor = mix(s, h, u_alpha);
}
`;
