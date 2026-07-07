// STRATA — display shader.
//
// Renders one level's state texture into a screen-sized color target, using
// a world→texture affine transform (offset + scale) so the visible portion
// of the grid is mapped correctly regardless of pan/zoom.
//
// Output is emissive RGB (pre-multiplied by alpha) plus alpha = density.
// Downstream the blend pass cross-fades two such targets.

export const renderFrag = /* glsl */ `
precision highp float;

uniform sampler2D u_state;
uniform vec4      u_xform;   // xy = UV offset, zw = UV scale (screen→texUV)
uniform vec3      u_color;   // per-level palette color (0..1)
uniform float     u_boost;   // emissive gain for this level
uniform vec2      u_resolution;

void main() {
  vec2 screenUV = gl_FragCoord.xy / u_resolution;
  vec2 uv = u_xform.xy + screenUV * u_xform.zw;

  vec4 s = texture2D(u_state, uv);

  float density = s.r;
  float flux    = s.g;
  float age     = s.b;

  // Density dominates; flux adds a hot pulse to active regions.
  float intensity = density + 0.35 * flux;

  // Long-lived cells (high age) get a subtle warm lift so still-lifes
  // don't vanish — they look like "settled stars".
  intensity += 0.08 * age * density;

  intensity *= u_boost;
  intensity = clamp(intensity, 0.0, 2.0);

  vec3 col = u_color * intensity;

  // Pre-multiply: alpha = density so empty cells are transparent over void.
  gl_FragColor = vec4(col * density, density);
}
`;
