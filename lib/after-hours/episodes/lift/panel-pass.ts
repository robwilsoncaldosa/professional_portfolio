import { BufferAttribute, BufferGeometry, Camera, GLSL3, Mesh, RawShaderMaterial, Scene, Vector2, type IUniform, type ShaderMaterialParameters, type WebGLRenderer } from 'three';

const VERTEX = /* glsl */ `
precision highp float;
/** Three only draws geometry that has a position; here its x is the number of a corner. */
in vec3 position;
out vec2 vUv;
/** Corners on the page (height 1, origin in the middle): top left, top right, bottom right, bottom left. */
uniform vec2 uQuad[4];
uniform vec4 uLens;
uniform float uBleed;
void main() {
  int i = int(position.x);
  vec2 before = uQuad[(i + 3) % 4], at = uQuad[i], after = uQuad[(i + 1) % 4];
  at -= uBleed * (normalize(before - at) + normalize(after - at));
  vUv = at / vec2(uLens.y, 1.0) + 0.5;
  gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
}
`;

export type Quad = [Vector2, Vector2, Vector2, Vector2];
export const createQuad = (): Quad => [new Vector2(), new Vector2(), new Vector2(), new Vector2()];

/** Draws one panel of the page: only the pixels inside its four corners run the shader. */
export class PanelPass {
  private readonly material: RawShaderMaterial;
  private readonly geometry = new BufferGeometry();
  private readonly scene = new Scene();
  private readonly camera = new Camera();

  constructor(fragmentShader: string, uniforms: Record<string, IUniform>, options: ShaderMaterialParameters = {}) {
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 3, 2, 0, 2, 1].flatMap((corner) => [corner, 0, 0])), 3));
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader,
      uniforms: { uBleed: { value: 0 }, ...uniforms },
      depthTest: false,
      depthWrite: false,
      ...options,
    });
    const mesh = new Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  /** Compiles for the current render target without blocking the page. */
  compile(renderer: WebGLRenderer) {
    return renderer.compileAsync(this.scene, this.camera);
  }

  /** @param bleed how far to draw past the corners, in page heights */
  render(renderer: WebGLRenderer, bleed = 0) {
    this.material.uniforms.uBleed.value = bleed;
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
