// STRATA — level blend shader.
//
// Cross-fades two screen-sized rendered level outputs (native N and parent
// N+1) by blend fraction t. Both inputs are already in screen space, so we
// just sample at screenUV and weight them.
//
// Inputs are pre-multiplied emissive RGBA, so the cross-fade is a clean
// linear blend in emissive space.

export const blendFrag = /* glsl */ `
precision highp float;

uniform sampler2D u_native;     // rendered level N
uniform sampler2D u_parent;     // rendered level N+1
uniform float     u_t;          // 0 = fully native, 1 = fully parent
uniform vec2      u_resolution;

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;

  vec4 n = texture2D(u_native, uv);
  vec4 p = texture2D(u_parent, uv);

  float wN = 1.0 - u_t;
  float wP = u_t;

  vec3 col = n.rgb * wN + p.rgb * wP;
  float a  = n.a   * wN + p.a   * wP;

  gl_FragColor = vec4(col, a);
}
`;
