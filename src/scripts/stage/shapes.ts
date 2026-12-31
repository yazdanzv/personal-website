/** Every shape is the same 15,600 blocks: 120 × 130 pixels, or 130 projects of 120 blocks, or 12 layers of 1,300. */
export const COLUMNS = 120;
export const ROWS = 130;
export const COUNT = COLUMNS * ROWS;

/** Per block: position xyz, size xyz, tone (0 dark to 1 light, below 0 fading into the background), phase (when the upgrade wave reaches it, -1 for never, plus 2 to fill an empty block). */
export const STRIDE = 8;

export interface Label {
  text: string;
  at: [number, number, number];
  /** Notes are plain text; names sit on a plate. */
  note?: boolean;
  /** Begins at its point instead of being centred on it. */
  start?: boolean;
}

export interface Shape {
  data: Float32Array;
  view: { yaw: number; pitch: number; width: number; height: number };
  labels?: Label[];
  /** Shapes of one family glide into each other instead of flying apart. */
  family?: string;
  /** Time on stage before the next frame of the same step. */
  hold?: number;
  /** Whether some blocks change from old to new once the shape has arrived. */
  waves: boolean;
}

const shape = (view: Shape['view'], place: (index: number) => number[]): Shape => {
  const data = new Float32Array(COUNT * STRIDE);
  let waves = false;
  for (let i = 0; i < COUNT; i++) {
    const block = place(i);
    waves ||= block[7]! >= 0 && block[7]! < 4;
    data.set(block, i * STRIDE);
  }
  return { data, view, waves };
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
  return passes.slice(0, Math.ceil(Math.log2(COLUMNS)) + 1).map((data) => ({ data, view: sorted.view, waves: false }));
}

/** 130 projects on a 13 × 10 floor, each drawn at the average size. */
export const platform = (): Shape => ({
  labels: [{ text: '130 projects: Java 11 to 17', at: [44, 8, -40] }],
  ...shape({ yaw: -0.72, pitch: 0.56, width: 116, height: 84 }, (i) => {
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
  }),
});

/** Transformer layers. The distilled version keeps every second one; the rest sink into the layer below. */
export const layers = (kept: 12 | 6): Shape => ({
  family: 'layers',
  hold: 1900,
  labels: [{ text: kept === 12 ? 'BERT: 12 layers' : 'DistilBERT: 6 layers', at: [0, kept === 12 ? 40 : 22, 0] }],
  ...shape({ yaw: -0.68, pitch: 0.34, width: 98, height: 88 }, (i) => {
    const layer = Math.floor(i / 1300);
    const cell = i % 1300;
    const survives = kept === 12 || layer % 2 === 0;
    const y = kept === 12 ? (layer - 5.5) * 6.2 : (Math.floor(layer / 2) - 2.5) * 6.2;
    const size = survives ? 1 : 0;
    return [((cell % 50) - 24.5) * 1.4, y, (Math.floor(cell / 50) - 12.5) * 1.4, 1.22 * size, 1.5 * size, 1.22 * size, (kept === 12 ? 0.3 : 0.55) + grain(i) * 0.14 + (layer / 12) * 0.25, -1];
  }),
});

export interface Span {
  name: string;
  from: number;
  to: number;
}

const duration = (months: number) => {
  const parts = [[Math.floor(months / 12), 'year'], [months % 12, 'month']] as const;
  return parts.filter(([count]) => count).map(([count, unit]) => `${count} ${unit}${count > 1 ? 's' : ''}`).join(' ');
};

/** A timeline seen from the front: one row per role, one tile per month, and a shared axis with a line at every January. */
export function career(spans: Span[], active: number): Shape {
  const start = Math.min(...spans.map((span) => span.from));
  const end = Math.max(...spans.map((span) => span.to)) + 1;
  const pitch = 118 / (end - start);
  const x = (month: number) => (month - start) * pitch - 59;
  const y = (lane: number) => ((spans.length - 1) / 2 - lane) * 22;
  const [top, floor] = [y(0) + 9, y(spans.length - 1) - 10];
  const chosen = spans[active]!;
  const years = Array.from({ length: Math.floor(end / 12) - Math.ceil(start / 12) + 1 }, (_, i) => (Math.ceil(start / 12) + i) * 12).filter((month) => month < end - 2);

  const parts: number[][] = [];
  for (let month = start; month < end; month++) {
    const on = month >= chosen.from && month <= chosen.to;
    parts.push([x(month + 0.5), floor, -1, pitch * 0.72, on ? 1.4 : 0.5, on ? 1.4 : 0.5, on ? 0.66 : -0.5, -1]);
  }
  const line = (month: number, width: number, tone: number) => {
    for (let i = 0; i < 40; i++) parts.push([x(month), floor + ((i + 0.5) / 40) * (top - floor), -1, width, (top - floor) / 40, width, tone, -1]);
  };
  years.forEach((month) => line(month, 0.2, -0.72));
  line(end, 0.45, 0.62);

  // Every tile is a stack of blocks without gaps, so it looks solid but still breaks apart between chapters.
  const tiles = spans.flatMap((span, lane) => Array.from({ length: span.to - span.from + 1 }, (_, n) => ({ lane, month: span.from + n })));
  const rows = Math.floor((COUNT - parts.length) / tiles.length / 6);
  const bars = shape({ yaw: -0.13, pitch: 0.1, width: 128, height: top - floor + 18 }, (i) => {
    const tile = tiles[Math.floor(i / (rows * 6))];
    if (!tile) return parts[i - tiles.length * rows * 6] ?? [0, floor, 0, 0, 0, 0, 0, -1];
    const unit = i % (rows * 6);
    const on = tile.lane === active;
    const [height, depth] = on ? [8.5, 5] : [4.5, 2];
    return [
      x(tile.month + 0.5), y(tile.lane) + ((Math.floor(unit / 6) + 0.5) / rows - 0.5) * height, ((unit % 6) + 0.5) * (depth / 6) - depth / 2 - 1,
      pitch * 0.72, height / rows, depth / 6,
      on ? 0.64 : -0.55, on ? 2 + ((tile.month - chosen.from) / (chosen.to - chosen.from + 1)) * 0.5 : -1,
    ];
  });
  return {
    ...bars,
    family: 'career',
    labels: [
      // The first label wins when space is short, so the open role comes first.
      { text: `${chosen.name}, ${duration(chosen.to - chosen.from + 1)}`, at: [x(chosen.from), y(active) + 6, 0], start: true },
      ...spans.flatMap((span, lane) => (lane === active ? [] : [{ text: span.name, at: [x(span.from), y(lane) + 3.5, 0] as Label['at'], note: true, start: true }])),
      { text: 'Today', at: [x(end), floor - 6.5, -1], note: true },
      ...years.map((month) => ({ text: String(month / 12), at: [x(month), floor - 6.5, -1] as Label['at'], note: true })),
    ],
  };
}

/** Phase for blocks that stay in the old colour. */
const NEVER = 9;

/** A cuboid standing on y, centred on x and z. */
interface Cuboid {
  at: [number, number, number];
  size: [number, number, number];
  tone?: number;
  phase?: number;
}

/** Fills cuboids with roughly cubic blocks. Shapes with equal sizes get equal block counts, so they map one to one. */
function build(cuboids: Cuboid[], view: Shape['view'], extra: Partial<Shape> = {}): Shape {
  const volume = cuboids.reduce((sum, { size: [w, h, d] }) => sum + w * h * d, 0);
  let unit = Math.cbrt(volume / COUNT);
  const cells = (size: Cuboid['size']) => size.map((side) => Math.max(1, Math.round(side / unit))) as Cuboid['size'];
  const count = () => cuboids.reduce((sum, { size }) => sum + cells(size).reduce((a, b) => a * b, 1), 0);
  while (count() > COUNT) unit *= 1.01;
  const blocks = cuboids.flatMap(({ at, size, tone = 0.5, phase = -1 }) => {
    const [nx, ny, nz] = cells(size);
    const [w, h, d] = [size[0] / nx, size[1] / ny, size[2] / nz];
    return Array.from({ length: nx * ny * nz }, (_, i) => [
      at[0] - size[0] / 2 + ((i % nx) + 0.5) * w,
      at[1] + (Math.floor(i / (nx * nz)) + 0.5) * h,
      at[2] - size[2] / 2 + ((Math.floor(i / nx) % nz) + 0.5) * d,
      w * 0.93, h * 0.93, d * 0.93,
      tone + grain(i) * 0.1, phase,
    ]);
  });
  return { ...shape(view, (i) => blocks[i] ?? [0, 0, 0, 0, 0, 0, 0, -1]), ...extra };
}

/** The twelve edges of a box, for things that contain other things. */
const edges = ([x, y, z]: Cuboid['at'], [w, h, d]: Cuboid['size'], look: Partial<Cuboid>): Cuboid[] => {
  const t = 1.5;
  const sides = [-1, 1];
  return [
    ...sides.flatMap((a) => sides.map((b) => ({ ...look, at: [x + (a * w) / 2, y, z + (b * d) / 2] as Cuboid['at'], size: [t, h, t] as Cuboid['size'] }))),
    ...sides.flatMap((a) => [0, h].map((b) => ({ ...look, at: [x, y + b - t / 2, z + (a * d) / 2] as Cuboid['at'], size: [w, t, t] as Cuboid['size'] }))),
    ...sides.flatMap((a) => [0, h].map((b) => ({ ...look, at: [x + (a * w) / 2, y + b - t / 2, z] as Cuboid['at'], size: [t, t, d] as Cuboid['size'] }))),
  ];
};
const range = (length: number) => Array.from({ length }, (_, i) => i);

/** A new value leaves node 1, passes through Redis and reaches the other nodes. Ehcache 2 stands beside it, still in use. */
export function caching(): Shape {
  const nodes = [-46, -12, 22];
  return build(
    [
      { at: [-12, -28, 6], size: [84, 7, 26], tone: 0.4, phase: 0.18 },
      ...nodes.flatMap((x, i): Cuboid[] => [
        { at: [x, -21, 0], size: [2, 27, 2], tone: 0.5, phase: i ? 0.42 : 0.04 },
        { at: [x, 6, 0], size: [24, 2.5, 24], tone: 0.2, phase: NEVER },
        { at: [x, 8.5, 0], size: [13, 13, 13], tone: 0.68, phase: i ? 0.72 : -1 },
      ]),
      ...range(3).map((i): Cuboid => ({ at: [62, -28 + i * 13, 0], size: [22, 8, 22], tone: 0.6, phase: NEVER })),
    ],
    { yaw: -0.5, pitch: 0.36, width: 150, height: 78 },
    {
      labels: [
        ...nodes.map((x, i): Label => ({ text: `Node ${i + 1}`, at: [x, 24, 0] })),
        { text: 'Redis, shared', at: [-12, -34, 20] },
        { text: 'Ehcache 2', at: [62, 12, 0] },
      ],
    },
  );
}

/** An example day in half hours: the booking behind, the calculated valuation in front. */
export function timeRules(): Shape {
  const kinds = [...Array(12).fill('work'), 'pause', ...Array(4).fill('work'), ...Array(4).fill('overtime')] as ('work' | 'pause' | 'overtime')[];
  const height = { work: 13, pause: 1, overtime: 26 };
  const x = (i: number) => (i - 10) * 5.6;
  return build(
    [
      ...kinds.map((_, i): Cuboid => ({ at: [x(i), -12, -20], size: [4.6, 4, 15], tone: 0.9 })),
      ...kinds.map((kind, i): Cuboid => ({ at: [x(i), -12, 14], size: [4.6, height[kind], 15], tone: kind === 'overtime' ? 0.75 : 0.42, phase: (i / 21) * 0.85 })),
    ],
    { yaw: -0.42, pitch: 0.52, width: 138, height: 74 },
    {
      labels: [
        { text: 'Booking, never changed', at: [-22, -4, -20] },
        { text: 'Work', at: [x(3), 5, 14] },
        { text: 'Pause', at: [x(12), -7, 14] },
        { text: 'Overtime', at: [x(18.5), 18, 14] },
      ],
    },
  );
}

/** Business logic locked inside the old screens, then standing alone behind one contract. */
export function decoupling(): Shape[] {
  const view = { yaw: -0.62, pitch: 0.4, width: 112, height: 92 };
  const locked: Cuboid = { at: [0, -9, 0], size: [46, 14, 46], tone: 0.62 };
  const parts = (free: boolean): Cuboid[] => [
    { ...locked, at: [0, free ? -38 : -9, 0] },
    { at: [0, free ? -8 : -26, 0], size: [76, 3, 46], tone: 0.4, phase: free ? -1 : NEVER },
    { at: [-23, free ? 20 : 22, 0], size: [32, 7, 34], tone: 0.55, phase: NEVER },
    { at: [23, free ? 20 : 22, 0], size: [32, 7, 34], tone: 0.8, phase: free ? -1 : NEVER },
    ...[-23, 23].map((x): Cuboid => ({ at: [x, -5, 0], size: [2, free ? 25 : 25, 2], tone: 0.4, phase: free ? -1 : NEVER })),
    { at: [0, -24, 0], size: [2, 16, 2], tone: 0.4, phase: free ? -1 : NEVER },
  ];
  return [
    build([...parts(false).slice(0, 1), ...edges([0, -26, 0], [72, 50, 62], { tone: 0.7, phase: NEVER })], view, {
      hold: 1900,
      family: 'decoupling',
      labels: [{ text: 'Vaadin 8 screens', at: [0, 30, 0] }, { text: 'Business logic, locked in', at: [0, -14, 26] }],
    }),
    build(parts(true), view, {
      family: 'decoupling',
      labels: [
        { text: 'Vaadin 8', at: [-23, 33, 0] },
        { text: 'Vaadin 23', at: [23, 33, 0] },
        { text: 'Shared contract', at: [34, -3, 24] },
        { text: 'Business logic', at: [0, -34, 25] },
      ],
    }),
  ];
}

/** Entries wait at the kiosks while offline, then arrive at the server. */
export function kiosks(): Shape[] {
  const rows = [-30, 0, 30];
  const stored = [4, 3, 5];
  const entries = stored.flatMap((length, row) => range(length).map((n) => ({ x: -40 + n * 11, z: rows[row]! * 0.5 })));
  const scene = (online: boolean) =>
    build(
      [
        ...entries.map(({ x, z }, i): Cuboid => ({
          at: online ? [46 + ((i % 3) - 1) * 10, -18 + Math.floor(i / 6) * 10, (Math.floor((i % 6) / 3) - 0.5) * 12] : [x, -18, z],
          size: [8, 8, 8],
          tone: 0.6,
        })),
        ...rows.map((z, i): Cuboid => ({ at: [-12, -21, z * 0.5], size: [78, 1.6, 2.4], tone: 0.7, phase: online ? 0.05 + i * 0.12 : NEVER })),
        ...rows.flatMap((z): Cuboid[] => [
          { at: [-58, -18, z * 0.8], size: [5, 26, 15], tone: 0.75, phase: NEVER },
          { at: [-54.5, -5, z * 0.8], size: [2, 9, 11], tone: 0.8 },
        ]),
        ...edges([46, -20, 0], [40, 34, 36], { tone: 0.9, phase: NEVER }),
      ],
      { yaw: 0.5, pitch: 0.5, width: 146, height: 84 },
      {
        hold: 1900,
        family: 'kiosks',
        labels: [
          { text: 'Kiosks', at: [-58, 12, -30] },
          online ? { text: 'Server: all entries received', at: [40, 20, 0] } : { text: 'Server: offline', at: [46, 20, 0] },
          ...(online ? [] : [{ text: 'Entries stored locally', at: [-20, -22, 44] } as Label]),
        ],
      },
    );
  return [scene(false), scene(true)];
}

/** Three full copies of every text merge into one shared set; each market keeps its own wording. */
export function localization(): Shape[] {
  const markets = [
    { name: 'Germany', x: -48, own: [2] },
    { name: 'Austria', x: 0, own: [1, 6, 7] },
    { name: 'Switzerland', x: 48, own: [0, 5] },
  ];
  const tile = (i: number) => ({ x: ((i % 4) - 1.5) * 9, z: (Math.floor(i / 4) - 1) * 9 });
  const scene = (shared: boolean) =>
    build(
      [
        ...markets.map(({ x }): Cuboid => ({ at: [x, -28, 12], size: [40, 2, 32], tone: 0.3, phase: NEVER })),
        { at: [0, shared ? 12 : -28, shared ? -6 : 12], size: [40, 2, 32], tone: 0.3, phase: NEVER },
        ...markets.flatMap(({ x, own }) =>
          range(12).map((i): Cuboid => {
            const place = tile(i);
            const moves = shared && !own.includes(i);
            return {
              at: moves ? [place.x, 14, place.z - 6] : [x + place.x, -26, place.z + 12],
              size: [7, own.includes(i) ? 7 : 5, 7],
              tone: own.includes(i) ? 0.85 : 0.45,
              phase: shared ? -1 : NEVER,
            };
          }),
        ),
      ],
      { yaw: -0.4, pitch: 0.5, width: 146, height: 88 },
      {
        hold: 1900,
        family: 'localization',
        labels: [
          ...markets.map(({ name, x }): Label => ({ text: name, at: [x, -30, 34] })),
          shared ? { text: 'Shared texts, stored once', at: [0, 26, -6] } : { text: 'Three full copies', at: [0, -14, 0] },
        ],
      },
    );
  return [scene(false), scene(true)];
}

/** 100 columns, one per percent of accuracy. */
export function sentiment(): Shape[] {
  const scene = (correct: number) =>
    build(
      range(100).map((i): Cuboid => {
        const right = i < correct;
        const gained = i >= 86 && right;
        return { at: [((i % 10) - 4.5) * 8, -12, (4.5 - Math.floor(i / 10)) * -8], size: [6.4, gained ? 26 : right ? 11 : 2, 6.4], tone: gained ? 0.85 : 0.42, phase: right ? -1 : NEVER };
      }),
      { yaw: -0.6, pitch: 0.55, width: 122, height: 84 },
      {
        hold: 1900,
        family: 'sentiment',
        labels: [{ text: correct === 86 ? 'BERT alone: 86% correct' : 'With our hints: 89% correct', at: [0, 26, 0] }],
      },
    );
  return [scene(86), scene(89)];
}

/** Four writing tasks, five combinations with a classifier each, and one network that decides. */
export function dysgraphia(): Shape {
  const tones: Record<string, number> = { D: 0.1, S: 0.38, M: 0.62, P: 0.92 };
  const mixes = ['DMP', 'SMD', 'PMS', 'SPD', 'SPDM'];
  return build(
    [
      ...Object.values(tones).map((tone, i): Cuboid => ({ at: [-54, -14, (i - 1.5) * 21], size: [15, 7, 15], tone })),
      ...mixes.flatMap((mix, i) => [...mix].map((task, level): Cuboid => ({ at: [-10, -14 + level * 7, (i - 2) * 18], size: [12, 6.4, 12], tone: tones[task]! }))),
      ...range(5).map((i): Cuboid => ({ at: [48, -14 + i * 8, 0], size: [38, 3.4, 56], tone: 0.5, phase: 0.15 + i * 0.16 })),
    ],
    { yaw: -0.46, pitch: 0.5, width: 142, height: 88 },
    {
      labels: [
        { text: '4 writing tasks', at: [-54, 0, 0] },
        { text: '5 combinations', at: [-10, 18, -10] },
        { text: '5-layer network', at: [48, 27, 0] },
      ],
    },
  );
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
