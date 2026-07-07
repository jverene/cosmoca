// STRATA — input controls.
//
// Wires DOM events (wheel, drag, touch, resize) to Camera2D. Pure CPU
// orchestration per the spec — no GPU work here.

import type { Camera2D } from '../engine/Camera2D';

export interface ControlsHandle {
  dispose(): void;
}

export function attachControls(
  el: HTMLElement,
  camera: Camera2D,
  onResize: () => void,
): ControlsHandle {
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    camera.zoomByWheel(e.deltaY, e.clientX, e.clientY);
  };

  const onPointerDown = (e: PointerEvent) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    el.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    camera.panBy(dx, dy);
  };

  const onPointerUp = (e: PointerEvent) => {
    dragging = false;
    try { el.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  };

  // Touch pinch zoom.
  let pinchDist = 0;
  let pinchCenter = { x: 0, y: 0 };
  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      pinchDist = dist(t0.clientX, t0.clientY, t1.clientX, t1.clientY);
      pinchCenter = { x: (t0.clientX + t1.clientX) / 2, y: (t0.clientY + t1.clientY) / 2 };
    }
  };
  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const d = dist(t0.clientX, t0.clientY, t1.clientX, t1.clientY);
      if (pinchDist > 0) {
        const delta = (pinchDist - d) * 4; // emulate wheel
        camera.zoomByWheel(delta, pinchCenter.x, pinchCenter.y);
      }
      pinchDist = d;
      pinchCenter = { x: (t0.clientX + t1.clientX) / 2, y: (t0.clientY + t1.clientY) / 2 };
    }
  };

  el.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('pointerdown', onPointerDown);
  el.addEventListener('pointermove', onPointerMove);
  el.addEventListener('pointerup', onPointerUp);
  el.addEventListener('pointercancel', onPointerUp);
  el.addEventListener('touchstart', onTouchStart, { passive: false });
  el.addEventListener('touchmove', onTouchMove, { passive: false });

  const onResizeEvt = () => onResize();
  window.addEventListener('resize', onResizeEvt);

  return {
    dispose() {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('resize', onResizeEvt);
    },
  };
}

function dist(x0: number, y0: number, x1: number, y1: number): number {
  return Math.hypot(x1 - x0, y1 - y0);
}
