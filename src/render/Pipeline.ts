// STRATA render pipeline.
//
// Every GPU compute step in STRATA is a full-screen quad rendered into a
// floating-point render target. This class is the single primitive that
// owns the shared quad geometry, the orthographic "no-view" camera, and a
// reusable scene, and lets callers say:
//
//   pipeline.run(material, target)
//
// meaning "draw this shader's output into this render target."
//
// All actual shader logic lives in ShaderMaterial factories elsewhere; this
// file is intentionally dumb on purpose.

import {
  ClampToEdgeWrapping,
  HalfFloatType,
  FloatType,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  Mesh,
  WebGLRenderer,
  WebGLRenderTarget,
  type ShaderMaterial,
} from 'three';

export class Pipeline {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadGeom = new PlaneGeometry(2, 2);
  private readonly quadMesh: Mesh;

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
    // A single reusable mesh. We swap its material per pass.
    this.quadMesh = new Mesh(this.quadGeom, undefined);
    this.scene.add(this.quadMesh);
  }

  /** Access the underlying renderer (for readbacks etc.). */
  getRenderer(): WebGLRenderer { return this.renderer; }

  /**
   * Render `material`'s output into `target` (or to screen if target omitted).
   * Caller is responsible for binding target textures to the material *before*
   * calling — Three.js will warn (and many drivers will fail) if a render
   * target is both sampled and rendered in the same pass.
   */
  run(material: ShaderMaterial, target: WebGLRenderTarget | null): void {
    this.quadMesh.material = material;
    const prev = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(prev);
  }

  /** Read a single texel from a render target (slow; CPU readback). */
  readPixel(target: WebGLRenderTarget, x: number, y: number): Uint8Array {
    const buf = new Uint8Array(4);
    this.renderer.readRenderTargetPixels(target, x, y, 1, 1, buf);
    return buf;
  }

  dispose(): void {
    this.quadGeom.dispose();
  }
}

/**
 * Make a fresh floating-point render target suitable for CA state storage.
 * RGBA, 16-bit half-float (or full float), nearest filtering, toroidal wrap.
 */
export function makeFloatTarget(
  size: number,
  textureType: 'HalfFloat' | 'Float',
  wrap: boolean,
): WebGLRenderTarget {
  const type = textureType === 'HalfFloat' ? HalfFloatType : FloatType;
  const wrapMode = wrap ? RepeatWrapping : ClampToEdgeWrapping;

  const target = new WebGLRenderTarget(size, size, {
    type,
    format: RGBAFormat,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    generateMipmaps: false,
    wrapS: wrapMode,
    wrapT: wrapMode,
    depthBuffer: false,
    stencilBuffer: false,
  });

  target.texture.needsUpdate = true;
  return target;
}
