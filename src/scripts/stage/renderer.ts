import { COUNT, STRIDE, type Shape } from './shapes';

const vertex = `#version 300 es
in vec3 corner; in vec3 normal;
in vec3 posA; in vec3 sizeA; in vec2 lookA;
in vec3 posB; in vec3 sizeB; in vec2 lookB;
in vec4 seed;
uniform mat4 camera;
uniform float blend, stagger, arc, waveA, waveB, time, hover;
uniform vec2 pointer;
uniform vec3 low, mid, high, old, ground, eye;
out vec3 color;
const vec3 LIGHT = vec3(-0.42, 0.72, 0.55);

vec3 ramp(float tone) {
  if (tone < 0.0) return mix(mid, ground, -tone);
  return tone < 0.5 ? mix(low, mid, tone * 2.0) : mix(mid, high, tone * 2.0 - 1.0);
}
vec3 spin(vec3 v, vec3 axis, float angle) {
  return v * cos(angle) + cross(axis, v) * sin(angle) + axis * dot(axis, v) * (1.0 - cos(angle));
}
vec4 look(vec2 value, float wave) {
  // Phases from 2 to 4 fill an empty block instead of upgrading an old one.
  bool fills = value.y >= 2.0 && value.y < 4.0;
  float phase = fills ? value.y - 2.0 : value.y;
  float done = phase < 0.0 ? 1.0 : smoothstep(phase, phase + 0.07, wave);
  float passing = phase < 0.0 ? 0.0 : sin(done * 3.14159);
  return vec4(mix(fills ? ramp(-0.55) : mix(old, ground, 0.35 * (1.0 - value.x)), ramp(value.x), done), passing);
}
void main() {
  float m = clamp(blend * (1.0 + stagger) - seed.x * stagger, 0.0, 1.0);
  m = m * m * (3.0 - 2.0 * m);
  float flight = sin(m * 3.14159);
  vec4 a = look(lookA, waveA), b = look(lookB, waveB);
  vec3 size = mix(sizeA, sizeB, m);
  vec3 pos = mix(posA, posB, m);
  pos += (seed.yzw - 0.5) * vec3(1.0, 0.8, 1.3) * flight * arc;
  pos.y += mix(a.w, b.w, m) * 5.0;

  float near = hover * exp(-dot(pos.xy - pointer, pos.xy - pointer) / 170.0);
  float lift = hover * (0.7 + 0.7 * sin(time * 1.1 + pos.x * 0.07 + pos.y * 0.05)) + near * 11.0;
  lift *= step(0.5, size.x);
  size.z += lift;
  pos.z += lift * 0.5;

  vec3 axis = normalize(seed.wyz - 0.5 + vec3(0.001));
  float angle = flight * min(arc, 40.0) * 0.06 * (seed.y + 0.4);
  vec3 world = pos + spin(corner * size, axis, angle);
  vec3 n = spin(normal, axis, angle);
  float lit = 0.5 + 0.62 * max(dot(n, normalize(LIGHT)), 0.0);
  vec3 base = mix(a.rgb, b.rgb, m);
  color = mix(ground, base, min(lit, 1.0)) + max(lit - 1.0, 0.0) * 0.5 * high;
  color = mix(color, high, near * 0.35);
  color = mix(color, ground, clamp((distance(world, eye) / length(eye) - 1.0) * 0.75, 0.0, 0.6));
  gl_Position = camera * vec4(world, 1.0);
}`;

const fragment = `#version 300 es
precision mediump float;
in vec3 color; out vec4 pixel;
void main() { pixel = vec4(color, 1.0); }`;

function cube() {
  const vertices: number[] = [];
  for (let axis = 0; axis < 3; axis++)
    for (const side of [-1, 1])
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) {
        const corner = [0, 0, 0];
        corner[axis] = side / 2;
        corner[(axis + 1) % 3] = (u * side) / 2;
        corner[(axis + 2) % 3] = v / 2;
        const normal = [0, 0, 0];
        normal[axis] = side;
        vertices.push(...corner, ...normal);
      }
  return new Float32Array(vertices);
}

export type Uniforms = Record<string, number | number[]>;

/** Draws all blocks in one instanced call, blending between two shapes on the GPU. Returns null without WebGL 2. */
export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const attribute = (buffer: WebGLBuffer, name: string, size: number, stride: number, offset: number, perBlock: boolean) => {
    const location = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride * 4, offset * 4);
    gl.vertexAttribDivisor(location, perBlock ? 1 : 0);
  };
  const filled = (data: Float32Array) => {
    const buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  };
  const box = filled(cube());
  attribute(box, 'corner', 3, 6, 0, false);
  attribute(box, 'normal', 3, 6, 3, false);
  attribute(filled(Float32Array.from({ length: COUNT * 4 }, () => Math.random())), 'seed', 4, 4, 0, true);

  const buffers = new Map<Shape, WebGLBuffer>();
  const bound: Record<string, Shape | undefined> = {};
  const bind = (shape: Shape, slot: 'A' | 'B') => {
    if (bound[slot] === shape) return;
    bound[slot] = shape;
    if (!buffers.has(shape)) buffers.set(shape, filled(shape.data));
    const buffer = buffers.get(shape)!;
    attribute(buffer, `pos${slot}`, 3, STRIDE, 0, true);
    attribute(buffer, `size${slot}`, 3, STRIDE, 3, true);
    attribute(buffer, `look${slot}`, 2, STRIDE, 6, true);
  };
  const locations = new Map<string, WebGLUniformLocation | null>();
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);

  return {
    draw(from: Shape, to: Shape, uniforms: Uniforms) {
      bind(from, 'A');
      bind(to, 'B');
      for (const [name, value] of Object.entries(uniforms)) {
        if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
        const location = locations.get(name)!;
        if (typeof value === 'number') gl.uniform1f(location, value);
        else if (value.length === 16) gl.uniformMatrix4fv(location, false, value);
        else if (value.length === 3) gl.uniform3fv(location, value);
        else gl.uniform2fv(location, value);
      }
      const [r, g, b] = uniforms.ground as [number, number, number];
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(r, g, b, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, COUNT);
    },
    /** Frees shapes that will not be drawn again, such as finished sorting passes. */
    release(shapes: Shape[]) {
      for (const shape of shapes) {
        gl.deleteBuffer(buffers.get(shape) ?? null);
        buffers.delete(shape);
      }
    },
  };
}
