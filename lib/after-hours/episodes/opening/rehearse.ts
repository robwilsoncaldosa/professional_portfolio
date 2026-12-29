import { BufferAttribute, BufferGeometry, Camera, Mesh, NoColorSpace, Scene, WebGLRenderTarget, type Material, type WebGLRenderer } from 'three';

/** Lets the page show a few frames before the next piece of heavy work. */
export const breather = (ms = 40) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Gets a scene ready while another one is on. Shaders are built beside the page,
 * but the graphics card finishes each one only when it first draws with it, and
 * everything stands still meanwhile. So `draw`, which draws the whole scene into a
 * tiny picture nobody sees, runs once for every material with only that one visible,
 * and the page breathes in between.
 */
export async function rehearse(renderer: WebGLRenderer, materials: Material[], draw: (target: WebGLRenderTarget) => void) {
  const scene = new Scene();
  const point = new BufferGeometry();
  point.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
  materials.forEach((material) => scene.add(new Mesh(point, material)));
  // The same kind of picture as the stage's own: a shader is finished for one kind only.
  const small = new WebGLRenderTarget(64, 40, { colorSpace: NoColorSpace });
  const onto = (target: WebGLRenderTarget, work: () => void) => {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    work();
    renderer.setRenderTarget(before);
  };
  let ready: Promise<unknown> = Promise.resolve();
  onto(small, () => { ready = renderer.compileAsync(scene, new Camera()); });
  await ready;
  point.dispose();
  const show = (only: Material | null) => materials.forEach((material) => { material.visible = !only || material === only; });
  for (const material of materials) {
    await breather();
    show(material);
    onto(small, () => draw(small));
    show(null);
  }
  small.dispose();
}
