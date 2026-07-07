// STRATA — initial structure injector.
//
// Overlays a handful of glider-gun / oscillator patterns onto level 0's
// current state target, so the user sees structure (not just soup) from
// frame 0. Run once at startup.
//
// Implementation: build a small FloatType RGBA DataTexture per stamp, run a
// fragment shader that max-blends the stamp into the existing state, then
// swap ping/pong so the next read sees the stamped state.

import {
  DataTexture,
  RGBAFormat,
  FloatType,
  NearestFilter,
  RepeatWrapping,
} from 'three';
import type { Level } from '../types';
import type { LevelManager } from '../engine/LevelManager';
import type { Pipeline } from '../render/Pipeline';
import { makeMaterial } from '../shaders/materials';
import { CONFIG } from '../config';

const stampFrag = /* glsl */ `
precision highp float;

uniform sampler2D u_state;        // existing level-0 state
uniform sampler2D u_stamp;        // small stamp texture (R = alive)
uniform vec2      u_texel;        // 1/size at level 0
uniform vec2      u_stampTexel;   // 1/stampSize
uniform vec2      u_offsetCells;  // top-left corner in cells
uniform vec2      u_stampSize;    // stamp width/height in cells

void main() {
  vec2 cellPx = gl_FragCoord.xy - 0.5;       // [0..size-1]
  vec2 stampPx = cellPx - u_offsetCells;

  vec4 base = texture2D(u_state, cellPx * u_texel);

  // Outside stamp region → keep base; otherwise max-blend stamp on top.
  vec4 stampVal = vec4(0.0);
  if (stampPx.x >= 0.0 && stampPx.y >= 0.0
      && stampPx.x < u_stampSize.x && stampPx.y < u_stampSize.y) {
    stampVal = texture2D(u_stamp, (stampPx + 0.5) * u_stampTexel);
  }

  float alive = max(base.r, stampVal.r);
  gl_FragColor = vec4(alive, base.g, base.b, base.a);
}
`;

interface Stamp { data: Float32Array; width: number; height: number }

// Cast helper for TS 5.9's stricter Float32Array<ArrayBufferLike> typing
// vs three's DataTexture constructor (which wants BufferSource).
function asBufferSource(a: Float32Array): BufferSource {
  return a as unknown as BufferSource;
}

function makeStamp(rows: string[]): Stamp {
  const height = rows.length;
  const width = Math.max(...rows.map(r => r.length));
  const buffer = new ArrayBuffer(width * height * 4 * 4); // 4 floats × 4 bytes
  const data = new Float32Array(buffer);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ch = rows[y][x] ?? '0';
      const alive = ch === '1' || ch === 'O' || ch === '#' ? 1 : 0;
      const idx = (y * width + x) * 4;
      data[idx] = alive;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 0;
    }
  }
  return { data, width, height };
}

// Gosper glider gun — endless stream of gliders, ideal "structure anchor".
const GOSPER_GUN = [
  '........................O...........',
  '......................O.O...........',
  '............OO......OO............OO',
  '...........O...O....OO............OO',
  'OO........O.....O...OO..............',
  'OO........O...O.OO....O.O...........',
  '..........O.....O.......O...........',
  '...........O...O....................',
  '............OO......................',
];

// Pulsar — period-3 oscillator. Visible "breathing" structure.
const PULSAR = [
  '..OOO...OOO..',
  '.............',
  'O....O.O....O',
  'O....O.O....O',
  'O....O.O....O',
  '..OOO...OOO..',
  '.............',
  '..OOO...OOO..',
  'O....O.O....O',
  'O....O.O....O',
  'O....O.O....O',
  '.............',
  '..OOO...OOO..',
];

const GLIDER = ['.O.', '..O', 'OOO'];

export function injectStructures(manager: LevelManager): void {
  if (!CONFIG.seed.seedStructures) return;
  const size = manager.baseSize;
  const lvl: Level = manager.levels[0];
  const pipeline = manager.pipeline;

  stampInto(makeStamp(GOSPER_GUN), Math.floor(size * 0.15), Math.floor(size * 0.20), size, lvl, pipeline);
  stampInto(makeStamp(GOSPER_GUN), Math.floor(size * 0.55), Math.floor(size * 0.70), size, lvl, pipeline);

  for (let i = 0; i < 4; i++) {
    stampInto(
      makeStamp(PULSAR),
      Math.floor(Math.random() * (size - 16)),
      Math.floor(Math.random() * (size - 16)),
      size, lvl, pipeline,
    );
  }

  const glider = makeStamp(GLIDER);
  for (let i = 0; i < CONFIG.seed.randomGliders; i++) {
    stampInto(
      glider,
      Math.floor(Math.random() * (size - 4)),
      Math.floor(Math.random() * (size - 4)),
      size, lvl, pipeline,
    );
  }
}

function stampInto(
  stamp: Stamp,
  ox: number,
  oy: number,
  levelSize: number,
  lvl: Level,
  pipeline: Pipeline,
): void {
  const tex = new DataTexture(asBufferSource(stamp.data), stamp.width, stamp.height, RGBAFormat, FloatType);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.minFilter = NearestFilter;
  tex.magFilter = NearestFilter;
  tex.needsUpdate = true;

  const input = lvl.textures[lvl.current];
  const writeKey = lvl.current === 'stateA' ? 'stateB' : 'stateA';
  const output = lvl.textures[writeKey];

  const mat = makeMaterial(stampFrag, {
    u_state: input.texture,
    u_stamp: tex,
    u_texel: [1 / levelSize, 1 / levelSize],
    u_stampTexel: [1 / stamp.width, 1 / stamp.height],
    u_offsetCells: [ox, oy],
    u_stampSize: [stamp.width, stamp.height],
  });

  pipeline.run(mat, output);
  lvl.current = writeKey;

  mat.dispose();
  tex.dispose();
}
