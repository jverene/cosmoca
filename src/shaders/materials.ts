// STRATA — material factory helpers.
//
// Every shader pass is a ShaderMaterial with a trivial passthrough vertex
// shader and our fragment shader. This file is the single source of truth
// for that vertex shader and the make-material helper.
//
// IMPORTANT: Three.js infers a uniform's upload strategy from the value
// type at *first render*. If a sampler2D uniform starts as `null`, Three.js
// treats it as a float and never binds a texture later. To avoid this, we
// substitute a 1×1 placeholder texture for any null sampler initial value.

import { DataTexture, RGBAFormat, ShaderMaterial } from 'three';

export const passthroughVert = /* glsl */ `
void main() { gl_Position = vec4(position, 1.0); }
`;

/** Shared 1×1 black placeholder texture for sampler2D uniform initialization. */
const placeholderTexture = new DataTexture(
  new Uint8Array([0, 0, 0, 255]), 1, 1, RGBAFormat,
);
placeholderTexture.needsUpdate = true;

export interface UniformValue { [name: string]: unknown }

export function makeMaterial(
  frag: string,
  uniforms: UniformValue = {},
): ShaderMaterial {
  const u: Record<string, { value: unknown }> = {};
  for (const k of Object.keys(uniforms)) {
    // Substitute null samplers with the placeholder so Three.js detects
    // the sampler2D type on first render.
    const v = uniforms[k] === null ? placeholderTexture : uniforms[k];
    u[k] = { value: v };
  }
  return new ShaderMaterial({
    vertexShader: passthroughVert,
    fragmentShader: frag,
    uniforms: u,
    depthTest: false,
    depthWrite: false,
    transparent: false,
  });
}
