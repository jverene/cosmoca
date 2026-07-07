// STRATA — 2D camera for the infinite zoom.
//
// State:
//   zoomScale : pixels-per-cell at level 0
//   pan       : world-cell offset (which cell sits at the screen center)
//
// Derivations:
//   continuousLevel = log(zoomScale) / log(blockSize)
//   nativeLevel     = floor(continuousLevel)
//   blendT          = continuousLevel - nativeLevel   (in [0,1))
//
//   At a given level k, a cell is blockSize^k base-cells wide, so it
//   occupies  zoomScale * blockSize^k  screen pixels.
//
// For each level we produce an affine world→texture UV transform
// (offset.xy + screenUV * scale.xy) that maps the visible region into the
// level's [0,1]² texture space. This is what the render shader consumes.

import { CONFIG } from '../config';
import type { ZoomState } from '../types';

export interface LevelXform {
  /** xy = UV offset, zw = UV scale (combined: texUV = offset + screenUV * scale). */
  offsetScale: [number, number, number, number];
}

export class Camera2D {
  /** Pixels per base-cell. */
  zoomScale: number;
  /** World-cell coordinate at screen center. */
  panX: number;
  panY: number;
  /** Viewport size in pixels. */
  width: number;
  height: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.zoomScale = CONFIG.initialZoomScale;
    this.panX = CONFIG.baseGridSize / 2;
    this.panY = CONFIG.baseGridSize / 2;
  }

  setSize(w: number, h: number): void {
    this.width = w;
    this.height = h;
  }

  /** Wheel handler. `deltaY` from a WheelEvent. */
  zoomByWheel(deltaY: number, mouseX: number, mouseY: number): void {
    // Zoom around the mouse position so the cursor stays on the same cell.
    const before = this.screenToCell(mouseX, mouseY);
    const factor = Math.exp(-deltaY * CONFIG.wheelZoomRate);
    this.zoomScale = clamp(this.zoomScale * factor, CONFIG.minZoomScale, CONFIG.maxZoomScale);
    const after = this.screenToCell(mouseX, mouseY);
    // Compensate pan so the cell under the cursor doesn't move.
    this.panX += before.x - after.x;
    this.panY += before.y - after.y;
  }

  /** Pan by a screen-pixel delta. */
  panBy(dxPixels: number, dyPixels: number): void {
    this.panX -= dxPixels / this.cellSizeAtLevel0();
    this.panY += dyPixels / this.cellSizeAtLevel0();
  }

  /** Pixels per base-cell at the current zoom. */
  cellSizeAtLevel0(): number {
    return this.zoomScale;
  }

  /** Pixels per cell at level k. */
  cellSizeAtLevel(k: number): number {
    return this.zoomScale * Math.pow(CONFIG.blockSize, k);
  }

  /** Screen pixel → world base-cell coordinate. */
  screenToCell(sx: number, sy: number): { x: number; y: number } {
    const halfW = this.width / 2;
    const halfH = this.height / 2;
    const px = (sx - halfW) / this.cellSizeAtLevel0() + this.panX;
    const py = (halfH - sy) / this.cellSizeAtLevel0() + this.panY;
    return { x: px, y: py };
  }

  /** Continuous zoom → level index + blend. */
  zoomState(): ZoomState {
    const continuousLevel = Math.log(this.zoomScale) / Math.log(CONFIG.blockSize);
    const nativeLevel = Math.max(0, Math.floor(continuousLevel));
    const blendT = continuousLevel - nativeLevel;
    return {
      zoomScale: this.zoomScale,
      continuousLevel,
      nativeLevel,
      blendT,
    };
  }

  /**
   * Affine transform mapping screenUV ∈ [0,1]² → level-k texture UV ∈ [0,1]².
   *
   * IMPORTANT: gl_FragCoord in WebGL has its origin at the BOTTOM-left, so
   * screenUV.y = 0 corresponds to the bottom of the screen. We compute the
   * world-cell at the bottom-left corner accordingly.
   *
   * We convert base-cell → level-k cell (divide by blockSize^k) → texture UV
   * (divide by levelSize). The scale component is
   *   (screen pixels) / (cellPx at level k) / levelSize.
   */
  levelXform(levelSize: number, level: number): LevelXform {
    const cellPx = this.cellSizeAtLevel(level);
    const halfW = this.width / 2;
    const halfH = this.height / 2;
    const cellPx0 = this.cellSizeAtLevel0();

    // World base-cell at the bottom-left of the screen.
    //   x: left edge → panX - halfW/cellPx0
    //   y: bottom edge (gl_FragCoord.y=0) → panY - halfH/cellPx0
    const leftCellX = this.panX - halfW / cellPx0;
    const bottomCellY = this.panY - halfH / cellPx0;

    // Convert base-cell → level-k cell → texture UV.
    const blockSizePow = Math.pow(CONFIG.blockSize, level);
    const scale = 1 / (cellPx * levelSize);
    const offsetX = (leftCellX / blockSizePow) / levelSize;
    const offsetY = (bottomCellY / blockSizePow) / levelSize;

    return {
      offsetScale: [offsetX, offsetY, this.width * scale, this.height * scale],
    };
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
