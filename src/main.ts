// STRATA — application bootstrap.
//
// Owns the renderer, pipeline, level manager, camera, and the render loop.
// Per frame:
//   1. Step the CA pyramid (LevelManager.step).
//   2. Decide native & parent levels from the camera's continuous zoom.
//   3. Render native level → nativeScratch (screen-sized).
//   4. Render parent level → parentScratch (screen-sized).
//   5. Blend the two by blendT → composedScratch.
//   6. EffectComposer: bloom composedScratch → screen.
//   7. Update HUD.

import {
  Vector2,
  WebGLRenderer,
  ClampToEdgeWrapping,
  HalfFloatType,
  RGBAFormat,
  LinearFilter,
  WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

import { CONFIG } from './config';
import { Pipeline } from './render/Pipeline';
import { LevelManager } from './engine/LevelManager';
import { Camera2D } from './engine/Camera2D';
import { attachControls } from './input/controls';
import { levelColorArray } from './render/Palette';
import { makeMaterial } from './shaders/materials';
import { renderFrag } from './shaders/render.frag';
import { blendFrag } from './shaders/blend.frag';
import { injectStructures } from './seed/structures';

// ── DOM + renderer ────────────────────────────────────────────────────
const container = document.getElementById('app');
if (!container) throw new Error('#app missing');

const renderer = new WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false,
  depth: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0x000000, 1);
container.appendChild(renderer.domElement);

const pipeline = new Pipeline(renderer);

let w = window.innerWidth;
let h = window.innerHeight;
renderer.setSize(w, h);

// ── World / camera / levels ───────────────────────────────────────────
const camera = new Camera2D(w, h);
const manager = new LevelManager(pipeline);

// Seed level 0 with the random soup, then overlay glider-gun / pulsar
// anchors so structure is visible from frame 0.
manager.seedLevel0();
injectStructures(manager);

// ── Render scratch targets (screen-sized) ─────────────────────────────
function makeScreenTarget(): WebGLRenderTarget {
  return new WebGLRenderTarget(w, h, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: false,
    wrapS: ClampToEdgeWrapping,
    wrapT: ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
  });
}

let nativeScratch = makeScreenTarget();
let parentScratch = makeScreenTarget();
let composed = makeScreenTarget();

// ── Reusable materials ───────────────────────────────────────────────
// makeMaterial auto-substitutes null sampler2D uniforms with a placeholder
// texture so Three.js detects the correct uniform type on first render.
const nativeRenderMat = makeMaterial(renderFrag, {
  u_state: null,
  u_xform: [0, 0, 1, 1],
  u_color: [0, 1, 1],
  u_boost: 1.0,
  u_resolution: [w, h],
});
const parentRenderMat = makeMaterial(renderFrag, {
  u_state: null,
  u_xform: [0, 0, 1, 1],
  u_color: [1, 1, 1],
  u_boost: 0.9,
  u_resolution: [w, h],
});
const blendMat = makeMaterial(blendFrag, {
  u_native: null,
  u_parent: null,
  u_t: 0.0,
  u_resolution: [w, h],
});

// ── Post: bloom over composed target → screen ─────────────────────────
// We feed `composed.texture` into the composer via a tiny ShaderPass that
// just samples it, then bloom, then OutputPass handles colorspace + blit.
const composer = new EffectComposer(renderer);
composer.setSize(w, h);

const inputPass = new ShaderPass({
  uniforms: { tDiffuse: { value: composed.texture } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() { gl_FragColor = texture2D(tDiffuse, vUv); }
  `,
});
composer.addPass(inputPass);

const bloomPass = new UnrealBloomPass(
  new Vector2(w, h),
  CONFIG.bloom.strength,
  CONFIG.bloom.radius,
  CONFIG.bloom.threshold,
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ── Controls + resize ─────────────────────────────────────────────────
attachControls(renderer.domElement, camera, () => {
  w = window.innerWidth;
  h = window.innerHeight;
  renderer.setSize(w, h);
  camera.setSize(w, h);
  composer.setSize(w, h);
  nativeScratch.dispose();
  parentScratch.dispose();
  composed.dispose();
  nativeScratch = makeScreenTarget();
  parentScratch = makeScreenTarget();
  composed = makeScreenTarget();
  inputPass.uniforms.tDiffuse.value = composed.texture;
  nativeRenderMat.uniforms.u_resolution.value = [w, h];
  parentRenderMat.uniforms.u_resolution.value = [w, h];
  blendMat.uniforms.u_resolution.value = [w, h];
});

// ── HUD ──────────────────────────────────────────────────────────────
const hudFps = document.getElementById('hud-fps');
const hudLevel = document.getElementById('hud-level');
const hudCells = document.getElementById('hud-cells');
const hudZoom = document.getElementById('hud-zoom');
let fpsFrames = 0;
let fpsLast = performance.now();
let fpsValue = 0;

function updateHUD(zs: ReturnType<Camera2D['zoomState']>): void {
  fpsFrames++;
  const now = performance.now();
  if (now - fpsLast >= 500) {
    fpsValue = (fpsFrames * 1000) / (now - fpsLast);
    fpsFrames = 0;
    fpsLast = now;
    if (hudFps) hudFps.textContent = `fps ${fpsValue.toFixed(0)}`;
  }
  if (hudLevel) hudLevel.textContent = `level ${zs.nativeLevel} (t=${zs.blendT.toFixed(2)})`;
  if (hudCells) {
    const cells = Math.round(manager.baseSize * manager.baseSize);
    hudCells.textContent = `cells ${cells.toLocaleString()} @ L0`;
  }
  if (hudZoom) hudZoom.textContent = `zoom ${zs.zoomScale.toFixed(2)}`;
}

// ── Loop ─────────────────────────────────────────────────────────────
function clamp01(v: number): number { return v < 0 ? 0 : v > 1 ? 1 : v; }
function smoothstepBias(x: number, bias: number): number {
  const t = clamp01(x + (0.5 - bias));
  return t * t * (3 - 2 * t);
}

function frame(): void {
  // 1. Advance the CA pyramid.
  manager.step();

  // 2. Pick which two levels to display.
  const zs = camera.zoomState();
  const native = Math.min(zs.nativeLevel, CONFIG.maxLevels - 1);
  const parent = Math.min(native + 1, CONFIG.maxLevels - 1);
  manager.ensureLevel(parent);

  const t = smoothstepBias(zs.blendT, CONFIG.blendBias);

  // 3. Render native level → nativeScratch.
  const nativeLvl = manager.levels[native];
  const xfN = camera.levelXform(nativeLvl.size, native);
  nativeRenderMat.uniforms.u_state.value = nativeLvl.textures[nativeLvl.current].texture;
  nativeRenderMat.uniforms.u_xform.value = xfN.offsetScale;
  nativeRenderMat.uniforms.u_color.value = levelColorArray(native);
  pipeline.run(nativeRenderMat, nativeScratch);

  // 4. Render parent level → parentScratch.
  const parentLvl = manager.levels[parent];
  const xfP = camera.levelXform(parentLvl.size, parent);
  parentRenderMat.uniforms.u_state.value = parentLvl.textures[parentLvl.current].texture;
  parentRenderMat.uniforms.u_xform.value = xfP.offsetScale;
  parentRenderMat.uniforms.u_color.value = levelColorArray(parent);
  pipeline.run(parentRenderMat, parentScratch);

  // 5. Blend → composed.
  blendMat.uniforms.u_native.value = nativeScratch.texture;
  blendMat.uniforms.u_parent.value = parentScratch.texture;
  blendMat.uniforms.u_t.value = t;
  pipeline.run(blendMat, composed);

  // 6. Bloom → screen.
  composer.render();

  // 7. HUD.
  updateHUD(zs);
}

function loop(): void {
  frame();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
