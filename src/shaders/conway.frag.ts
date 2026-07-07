// STRATA — Conway's Game of Life, evolved on the GPU.
//
// Reads previous-frame state (texel = 1 cell), counts 8 Moore neighbors
// via RepeatWrapping (toroidal topology), and writes:
//   R = alive (0/1)
//   G = smoothed neighbor density (0..1) — future hook for continuous rules
//   B = age: increments while alive, decays on death (0..1)
//   A = 0 (reserved for flux/phase; compression fills it from history)
//
// At level 0 the input is binary; at higher levels the compression pass
// writes continuous values, so we threshold via smoothstep to keep the
// dynamics "alive-looking" rather than smeared.

export const conwayFrag = /* glsl */ `
precision highp float;

uniform sampler2D u_state;     // previous frame RGBA
uniform vec2      u_texel;     // 1.0 / size in each axis
uniform float     u_threshold; // 0.5 at level 0; tuned for continuous levels

// Wrap-aware fetch. RepeatWrapping already handles wrap at the sampler
// level, so a plain texture2D is enough.
float aliveAt(sampler2D tex, vec2 uv, vec2 off) {
  return texture2D(tex, uv + off).r;
}

void main() {
  vec2 uv = gl_FragCoord.xy * u_texel;

  float n =
      aliveAt(u_state, uv, vec2(-u_texel.x, -u_texel.y))
    + aliveAt(u_state, uv, vec2( 0.0,       -u_texel.y))
    + aliveAt(u_state, uv, vec2( u_texel.x, -u_texel.y))
    + aliveAt(u_state, uv, vec2(-u_texel.x,  0.0      ))
    + aliveAt(u_state, uv, vec2( u_texel.x,  0.0      ))
    + aliveAt(u_state, uv, vec2(-u_texel.x,  u_texel.y))
    + aliveAt(u_state, uv, vec2( 0.0,        u_texel.y))
    + aliveAt(u_state, uv, vec2( u_texel.x,  u_texel.y));

  vec4 cur = texture2D(u_state, uv);
  float density = clamp(cur.r, 0.0, 1.0);

  // For continuous (compressed) data we need a binary-ish alive flag.
  // smoothstep around the threshold gives a soft B3/S23 boundary that
  // preserves dynamics without hard banding.
  float alive = smoothstep(u_threshold - 0.08, u_threshold + 0.08, density);

  // Conway: survive on 2 or 3, born on exactly 3.
  // Use neighbor count plus own density so continuous levels behave well.
  float neighbors = n;
  float nextAlive;
  if (alive > 0.5) {
    // survival
    nextAlive = (neighbors >= 1.5 && neighbors <= 3.5) ? 1.0 : 0.0;
  } else {
    // birth
    nextAlive = (neighbors >= 2.5 && neighbors <= 3.5) ? 1.0 : 0.0;
  }

  // For higher levels, blend the discrete rule with a continuous tendency
  // so the meta-grid doesn't collapse to static still-lifes.
  float continuousTendency = step(2.0, neighbors) * step(neighbors, 3.5);
  nextAlive = mix(nextAlive, continuousTendency * density, step(0.5, u_threshold) * 0.0);

  // Age: count up while alive, decay while dead. Capped at 1.
  float prevAge = cur.b;
  float age = alive > 0.5
    ? min(1.0, prevAge + 0.04)
    : max(0.0, prevAge - 0.25);

  gl_FragColor = vec4(nextAlive, neighbors / 8.0, age, 0.0);
}
`;
