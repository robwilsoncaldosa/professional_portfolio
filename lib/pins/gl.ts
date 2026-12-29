// Just enough WebGL 2 for the portrait and the companies' signs, so that this side of the
// site never has to download a 3D library.

type Value = number | readonly number[];

export interface Stage {
  gl: WebGL2RenderingContext;
  /** One value for a float, up to four for a vector. */
  set: (name: string, value: Value) => void;
  /** One buffer of pins, `stride` bytes each. The unit box is drawn once for every pin. */
  pins: (data: ArrayBuffer, stride: number, layout: { at: number; size: number; type: 'u8' | 'u16'; offset: number }[]) => void;
  resize: (width: number, height: number, ratio: number) => void;
  /** All pins, or only the first `count`. */
  draw: (count?: number) => void;
  dispose: () => void;
}

/** A pin: a front face and four sides, one unit wide and one deep. Its back is never seen. */
function box() {
  const vertices: number[] = [];
  const index: number[] = [];
  const quad = (corners: number[][], normal: number[]) => {
    const start = vertices.length / 6;
    corners.forEach((corner) => vertices.push(...corner, ...normal));
    index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  const h = 0.5;
  quad([[-h, -h, 1], [h, -h, 1], [h, h, 1], [-h, h, 1]], [0, 0, 1]);
  quad([[h, -h, 0], [h, h, 0], [h, h, 1], [h, -h, 1]], [1, 0, 0]);
  quad([[-h, h, 0], [-h, -h, 0], [-h, -h, 1], [-h, h, 1]], [-1, 0, 0]);
  quad([[h, h, 0], [-h, h, 0], [-h, h, 1], [h, h, 1]], [0, 1, 0]);
  quad([[-h, -h, 0], [h, -h, 0], [h, -h, 1], [-h, -h, 1]], [0, -1, 0]);
  return { vertices: new Float32Array(vertices), index: new Uint16Array(index) };
}

export const pause = (ms = 16) => new Promise((done) => setTimeout(done, ms));

export async function createStage(canvas: HTMLCanvasElement, vertex: string, fragment: string): Promise<Stage> {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) throw new Error('No WebGL 2');
  const program = gl.createProgram();
  const shaders = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, source]) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, `#version 300 es\nprecision highp float;\n${source}`);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  // Asking for the result too early would hold up the whole page, so wait until the driver says it is done.
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await pause();
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(shaders.map((shader) => gl.getShaderInfoLog(shader)).join('\n') || 'Shader failed');
  }
  gl.useProgram(program);

  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  const { vertices, index } = box();
  const buffers = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()];
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);

  const places = new Map<string, WebGLUniformLocation | null>();
  let count = 0;

  return {
    gl,
    set(name, value) {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
      const place = places.get(name)!;
      if (typeof value === 'number') gl.uniform1f(place, value);
      else if (value.length === 2) gl.uniform2fv(place, value);
      else if (value.length === 3) gl.uniform3fv(place, value);
      else gl.uniform4fv(place, value);
    },
    pins(data, stride, layout) {
      count = data.byteLength / stride;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[2]);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      layout.forEach(({ at, size, type, offset }) => {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, size, type === 'u8' ? gl.UNSIGNED_BYTE : gl.UNSIGNED_SHORT, type === 'u8', stride, offset);
        gl.vertexAttribDivisor(at, 1);
      });
    },
    resize(width, height, ratio) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(only = count) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawElementsInstanced(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0, only);
    },
    dispose() {
      buffers.forEach((buffer) => gl.deleteBuffer(buffer));
      shaders.forEach((shader) => gl.deleteShader(shader));
      gl.deleteVertexArray(array);
      gl.deleteProgram(program);
    },
  };
}

/** A colour token exactly as the page shows it, 0 to 1. */
export function token(name: string, node: Element = document.documentElement): readonly [number, number, number] {
  const value = parseInt(getComputedStyle(node).getPropertyValue(name).trim().slice(1), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

export const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Draws only while something moves and the canvas is on screen; `step` returns
 * true once everything has come to rest.
 */
export function createLoop(canvas: HTMLCanvasElement, step: (dt: number) => boolean) {
  let frame = 0;
  let last = 0;
  let visible = false;
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frame = 0;
    if (!step(dt) && visible && !document.hidden) frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (frame || !visible || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };
  const watch = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    wake();
  });
  watch.observe(canvas);
  document.addEventListener('visibilitychange', wake);
  return {
    wake,
    dispose() {
      cancelAnimationFrame(frame);
      visible = false;
      watch.disconnect();
      document.removeEventListener('visibilitychange', wake);
    },
  };
}

/** Moves `from` towards `to`, evenly at any frame rate, and says when it has arrived. */
export function approach(from: number, to: number, amount: number, close: number) {
  const next = from + (to - from) * amount;
  return Math.abs(to - next) <= close ? to : next;
}
