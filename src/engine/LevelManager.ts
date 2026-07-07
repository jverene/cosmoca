// STRATA — Level Manager.
//
// Owns the recursive pyramid of CA levels. Responsibilities:
//
//   • Lazy-allocate levels as the user zooms out (never destroy — dormant).
//   • Step each level on its own cadence (level k every 2^k frames).
//   • Compress level N → N+1 on the parent's cadence.
//   • Maintain ping-pong swap ("current") and history EMA per level.
//
// The compression + step cadence keeps total GPU cost roughly flat as the
// user zooms: deeper levels run less often, and they're smaller too.

import type { Level, RuleSpec } from '../types';
import { CONFIG } from '../config';
import { Pipeline } from '../render/Pipeline';
import { createGridTextures, disposeGridTextures } from './GridTextures';
import { conwayRule } from '../rules/conway';
import { makeMaterial } from '../shaders/materials';
import { historyFrag } from '../shaders/history.frag';
import { compressFrag } from '../shaders/compress.frag';
import { seedFrag } from '../shaders/seed.frag';

export class LevelManager {
  readonly baseSize: number;
  readonly blockSize: number;
  readonly pipeline: Pipeline;
  readonly rule: RuleSpec;

  /** levels[0] always exists; deeper ones are lazily created. */
  readonly levels: Level[] = [];
  /** Frame counter (advanced once per RAF). */
  private frame = 0;

  // Reusable materials. (Stateless across levels except for uniforms bound per call.)
  private historyMat = makeMaterial(historyFrag, {
    u_history: null,
    u_state: null,
    u_texel: [0, 0],
    u_alpha: CONFIG.historyAlpha,
  });
  private compressMat = makeMaterial(compressFrag, {
    u_state: null,
    u_history: null,
    u_inTexel: [0, 0],
    u_blockSize: CONFIG.blockSize,
  });

  constructor(pipeline: Pipeline, rule: RuleSpec = conwayRule) {
    this.pipeline = pipeline;
    this.baseSize = CONFIG.baseGridSize;
    this.blockSize = CONFIG.blockSize;
    this.rule = rule;

    // Level 0 always exists.
    this.levels.push(this.createLevel(0));
  }

  /** Edge length at level k. */
  sizeAt(level: number): number {
    return Math.max(1, Math.floor(this.baseSize / Math.pow(this.blockSize, level)));
  }

  private createLevel(index: number): Level {
    const size = this.sizeAt(index);
    const lvl: Level = {
      index,
      size,
      textures: createGridTextures(size),
      current: 'stateA',
      exists: true,
    };
    return lvl;
  }

  /** Initialize level 0 with the seed soup. */
  seedLevel0(): void {
    const lvl = this.levels[0];
    const seedMat = makeMaterial(seedFrag, {
      u_resolution: [lvl.size, lvl.size],
      u_density: CONFIG.seed.density,
      u_seed: Math.random() * 1000,
    });
    // Seed into stateA; mark stateA as current.
    this.pipeline.run(seedMat, lvl.textures.stateA);
    lvl.current = 'stateA';
    seedMat.dispose();
  }

  /** Lazy-create levels up to and including `levelIndex`. */
  ensureLevel(levelIndex: number): void {
    const maxIdx = Math.min(levelIndex, CONFIG.maxLevels - 1);
    while (this.levels.length <= maxIdx) {
      const next = this.createLevel(this.levels.length);
      this.levels.push(next);
    }
  }

  /** Advance the whole pyramid by one frame. */
  step(): void {
    const f = this.frame;
    // Determine deepest currently-existing level we should compute.
    const N = this.levels.length;

    for (let k = 0; k < N; k++) {
      const cadence = 1 << (k * CONFIG.levelStepExponent); // 2^k
      if (f % cadence !== 0) continue;

      const lvl = this.levels[k];

      // (1) Compress from level k-1 → k (except for level 0).
      if (k > 0) {
        this.compressInto(k);
      }

      // (2) Evolve level k.
      this.evolve(lvl);

      // (3) Update history EMA for level k.
      this.updateHistory(lvl);
    }

    this.frame++;
  }

  /** Run one rule step on `lvl`, swapping ping/pong. */
  private evolve(lvl: Level): void {
    const input = lvl.textures[lvl.current];
    const outputKey = lvl.current === 'stateA' ? 'stateB' : 'stateA';
    const output = lvl.textures[outputKey];

    const mat = this.rule.createMaterial(lvl.index, lvl.size);
    mat.uniforms.u_state.value = input.texture;
    this.pipeline.run(mat, output);
    mat.dispose();

    lvl.current = outputKey;
  }

  /** Compress level k-1's state → level k's *input* target. */
  private compressInto(k: number): void {
    const parent = this.levels[k - 1];
    const child = this.levels[k];

    const parentState = parent.textures[parent.current];
    const parentHist = parent.textures.history;
    // Write into child's *non-current* target; evolve() will read from it
    // as input and write into the current one, so we set current = other.
    const writeKey = child.current === 'stateA' ? 'stateB' : 'stateA';
    const writeTarget = child.textures[writeKey];

    this.compressMat.uniforms.u_state.value = parentState.texture;
    this.compressMat.uniforms.u_history.value = parentHist.texture;
    this.compressMat.uniforms.u_inTexel.value = [1 / parent.size, 1 / parent.size];
    this.pipeline.run(this.compressMat, writeTarget);

    child.current = writeKey;
  }

  /** EMA-update the history buffer for `lvl` from its current state. */
  private updateHistory(lvl: Level): void {
    const state = lvl.textures[lvl.current];
    this.historyMat.uniforms.u_state.value = state.texture;
    this.historyMat.uniforms.u_history.value = lvl.textures.history.texture;
    this.historyMat.uniforms.u_texel.value = [1 / lvl.size, 1 / lvl.size];
    this.pipeline.run(this.historyMat, lvl.textures.history);
  }

  /** Frame counter (for cadence decisions outside the manager). */
  get frameCount(): number { return this.frame; }

  /** Deepest existing level index. */
  get deepestLevel(): number { return this.levels.length - 1; }

  dispose(): void {
    for (const lvl of this.levels) disposeGridTextures(lvl.textures);
    this.historyMat.dispose();
    this.compressMat.dispose();
    this.levels.length = 0;
  }
}
