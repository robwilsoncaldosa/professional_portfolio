import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  GLSL3,
  Mesh,
  RawShaderMaterial,
  Scene,
  type IUniform,
  type WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';

const VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/**
 * One full-screen triangle with a GLSL3 fragment shader. Your fragment gets
 * `in vec2 vUv` and must declare and write `out vec4 outColor` itself:
 *
 *   precision highp float;
 *   in vec2 vUv; out vec4 outColor;
 *   uniform sampler2D tScene;
 *   void main() { outColor = texture(tScene, vUv); }
 */
export class FullscreenPass {
  readonly material: RawShaderMaterial;
  private readonly scene = new Scene();
  private readonly camera = new Camera();
  private readonly geometry = new BufferGeometry();

  constructor(fragmentShader: string, uniforms: Record<string, IUniform> = {}) {
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  get uniforms() {
    return this.material.uniforms;
  }

  /** Compiles for the current render target without blocking the page. */
  compile(renderer: WebGLRenderer) {
    return renderer.compileAsync(this.scene, this.camera);
  }

  render(renderer: WebGLRenderer, target: WebGLRenderTarget | null) {
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
