/** Every shape is the same 15,600 blocks: 120 × 130 pixels, or 130 projects of 120 blocks, or 12 layers of 1,300. */
export const COLUMNS = 120;
export const ROWS = 130;
export const COUNT = COLUMNS * ROWS;

/** Per block: position xyz, size xyz, tone (0 dark to 1 light), phase (when the upgrade wave reaches it, -1 for never). */
export const STRIDE = 8;

export interface Shape {
  data: Float32Array;
  view: { yaw: number; pitch: number; width: number; height: number };
}

const shape = (view: Shape['view'], place: (index: number) => number[]): Shape => {
  const data = new Float32Array(COUNT * STRIDE);
  for (let i = 0; i < COUNT; i++) data.set(place(i), i * STRIDE);
  return { data, view };
};
/** Small fixed variation so large flat areas do not look like plastic. */
const grain = (i: number) => ((i * 7919) % 101) / 101;

export function portrait(pixels: Uint8ClampedArray): Shape {
  return shape({ yaw: -0.2, pitch: 0.05, width: 126, height: 134 }, (i) => {
    const column = i % COLUMNS;
    const row = Math.floor(i / COLUMNS);
    const inside = pixels[i * 4 + 1]! > 127;
    const tone = pixels[i * 4]! / 255;
    const depth = inside ? 1.5 + tone * 13 : 0.6;
    const size = inside ? 0.9 : 0.3;
    return [column - COLUMNS / 2 + 0.5, ROWS / 2 - row - 0.5, depth / 2, size, size, depth, inside ? tone : 0.12, -1];
  });
}

/** Runs a real bottom-up merge sort on every row of a shuffled portrait and returns the state after each pass. */
export function mergeSortPasses(sorted: Shape): Shape[] {
  const passes: Float32Array[] = [];
  for (let width = 0; width < COLUMNS; width = width ? width * 2 : 1) passes.push(sorted.data.slice());
  passes.push(sorted.data.slice());
  for (let row = 0; row < ROWS; row++) {
    let line = Array.from({ length: COLUMNS }, (_, i) => i);
    for (let i = COLUMNS - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [line[i], line[j]] = [line[j]!, line[i]!];
    }
    const record = (pass: number) =>
      line.forEach((column, slot) => (passes[pass]![(row * COLUMNS + column) * STRIDE] = slot - COLUMNS / 2 + 0.5));
    record(0);
    for (let width = 1, pass = 1; width < COLUMNS; width *= 2, pass++) {
      const next: number[] = [];
      for (let start = 0; start < COLUMNS; start += width * 2) {
        const left = line.slice(start, start + width);
        const right = line.slice(start + width, start + width * 2);
        while (left.length && right.length) next.push(left[0]! <= right[0]! ? left.shift()! : right.shift()!);
        next.push(...left, ...right);
      }
      line = next;
      record(pass);
    }
  }
  return passes.slice(0, Math.ceil(Math.log2(COLUMNS)) + 1).map((data) => ({ data, view: sorted.view }));
}

/** 130 projects on a 13 × 10 floor, each drawn at the average size. */
export const platform = (): Shape =>
  shape({ yaw: -0.72, pitch: 0.56, width: 116, height: 84 }, (i) => {
    const project = Math.floor(i / 120);
    const block = i % 120;
    const px = project % 13;
    const pz = Math.floor(project / 13);
    const level = Math.floor(block / 20);
    return [
      (px - 6) * 7 + (block % 4) - 1.5,
      level * 1.1 - 3,
      (pz - 4.5) * 8.4 + (Math.floor(block / 4) % 5) - 2,
      0.92, 1.02, 0.92,
      0.3 + (level / 5) * 0.34 + grain(i) * 0.1,
      ((px + pz) / 21) * 0.8 + level * 0.018,
    ];
  });

/** Transformer layers. The distilled version keeps every second one; the rest sink into the layer below. */
export const layers = (kept: 12 | 6): Shape =>
  shape({ yaw: -0.68, pitch: 0.34, width: 98, height: 88 }, (i) => {
    const layer = Math.floor(i / 1300);
    const cell = i % 1300;
    const survives = kept === 12 || layer % 2 === 0;
    const y = kept === 12 ? (layer - 5.5) * 6.2 : (Math.floor(layer / 2) - 2.5) * 6.2;
    const size = survives ? 1 : 0;
    return [((cell % 50) - 24.5) * 1.4, y, (Math.floor(cell / 50) - 12.5) * 1.4, 1.22 * size, 1.5 * size, 1.22 * size, (kept === 12 ? 0.3 : 0.55) + grain(i) * 0.14 + (layer / 12) * 0.25, -1];
  });

export interface Span {
  from: number;
  to: number;
}

/** One bar per role on a shared time axis. Length is the number of months. */
export function career(spans: Span[]): Shape & { anchors: number[][] } {
  const start = Math.min(...spans.map((span) => span.from));
  const months = Math.max(...spans.map((span) => span.to)) - start + 1;
  const pitch = 118 / months;
  const total = spans.reduce((sum, span) => sum + span.to - span.from + 1, 0);
  const perMonth = Math.floor(COUNT / total);
  const slices = spans.flatMap((span, lane) => Array.from({ length: span.to - span.from + 1 }, (_, n) => ({ lane, month: span.from - start + n })));
  const across = 12;
  const z = (lane: number) => (lane - (spans.length - 1) / 2) * 24;
  const bars = shape({ yaw: -0.5, pitch: 0.62, width: 156, height: 96 }, (i) => {
    const slice = slices[Math.floor(i / perMonth)];
    const unit = i % perMonth;
    if (!slice) return [0, -4, 0, 0, 0, 0, 0, -1];
    const level = Math.floor(unit / across);
    return [(slice.month + 0.5) * pitch - 59, level * 1.05, z(slice.lane) + ((unit % across) - 5.5) * 1.05, pitch * 0.86, 0.95, 0.95, 0.22 + (slice.lane / spans.length) * 0.62 + grain(i) * 0.1, -1];
  });
  return { ...bars, anchors: spans.map((span, lane) => [(span.from - start) * pitch - 59, 11, z(lane) - 6]) };
}

/** Samples a word from the browser's own text rendering, so Persian letters join correctly. */
export function word(text: string, font: string): Shape {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  const size = 72;
  context.font = `${font.replace('SIZE', `${size}px`)}`;
  canvas.width = Math.ceil(context.measureText(text).width) + 8;
  canvas.height = size * 2;
  context.font = `${font.replace('SIZE', `${size}px`)}`;
  context.textBaseline = 'middle';
  context.fillText(text, 4, size);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const cells: [number, number][] = [];
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) if (data[(y * canvas.width + x) * 4 + 3]! > 120) cells.push([x, y]);
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const unit = Math.min(118 / (right - left + 1), 62 / (bottom - top + 1));
  const deep = Math.ceil(COUNT / cells.length);
  return shape({ yaw: -0.34, pitch: 0.16, width: 128, height: 76 }, (i) => {
    const [x, y] = cells[i % cells.length]!;
    const depth = Math.floor(i / cells.length);
    return [(x - (left + right) / 2) * unit, ((top + bottom) / 2 - y) * unit, (deep / 2 - depth) * unit * 1.6, unit * 0.9, unit * 0.9, unit * 1.45, 0.85 - (depth / deep) * 0.6 + grain(i) * 0.12, -1];
  });
}
