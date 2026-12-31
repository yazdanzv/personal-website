/** The wall of blocks behind the about photo. The photo starts as an old version made of small blocks, and new parts replace it one at a time.
 * Pointing at it or tapping it brings the old version back in that area. */
const DEPTH = 0.2;
const RIPPLE = 1500;
const HOLD = 650;
const SWAP = 460;
const PEEK = 1500;
/** Room beside the frame, so the moving photo never shows its edge. */
const PAD = 24;

interface Block {
  x: number;
  y: number;
  rest: number;
  height: number;
  seed: number;
}

interface Part {
  x: number;
  y: number;
  delay: number;
  /** 0 is the old version, 1 the new one. */
  done: number;
}

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const noise = (x: number, y: number) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

export async function createPortrait(frame: HTMLElement) {
  const photo = frame.querySelector('img')!;
  const wall = frame.querySelector<HTMLCanvasElement>('.wall')!;
  const build = frame.querySelector<HTMLCanvasElement>('.build')!;
  const paint = wall.getContext('2d')!;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  await photo.decode();

  let [width, height, size, ratio] = [0, 0, 0, 1];
  let blocks: Block[] = [];
  let tones: string[][] = [];
  let ripples: { x: number; y: number; start: number }[] = [];
  let pointer: { x: number; y: number } | null = null;
  const view = { x: 0, y: 0 };
  let started = 0;
  let shift = 0;
  let request = 0;
  let before = 0;
  let parts: Part[] = [];
  let fresh: HTMLCanvasElement | null = null;
  let old: HTMLCanvasElement | null = null;

  const readTones = () => {
    const base = getComputedStyle(frame).backgroundColor.match(/\d+/g)!.slice(0, 3).map(Number);
    const shade = (amount: number) => `rgb(${base.map((v) => Math.round(amount < 0 ? v * (1 + amount) : v + (255 - v) * amount)).join(' ')})`;
    // For 24 heights: the top face, then the sides facing right, left, down and up. Light comes from the upper left.
    tones = Array.from({ length: 24 }, (_, i) => [shade(-0.13 + (i / 23) * 0.36), shade(-0.36), shade(-0.25), shade(-0.42), shade(-0.18)]);
  };

  const measure = () => {
    ratio = Math.min(devicePixelRatio, 2);
    [width, height] = [frame.clientWidth, frame.clientHeight];
    [wall.width, wall.height] = [Math.round(width * ratio), Math.round(height * ratio)];
    [build.width, build.height] = [Math.round((width + PAD * 2) * ratio), wall.height];
    const columns = Math.round(clamp(width / 40, 9, 16));
    size = width / columns;
    // The layout can still shift while the photo is being built, and the wall must not jump to its final state then.
    const age = started ? performance.now() - started : Infinity;
    const building = age < 700;
    blocks = [];
    for (let row = 0; row < Math.ceil(height / size); row++)
      for (let column = 0; column < columns; column++) {
        const [x, y] = [(column + 0.5) * size, (row + 0.5) * size];
        const seed = noise(column, row);
        // The wall steps towards the viewer away from the head, so every inner side shows.
        const reach = Math.hypot(x - width / 2, y - height * 0.42) / width;
        const rest = Math.max(0, Math.round((reach - 0.2) * 9 + (seed - 0.5) * 0.8)) * 0.24;
        blocks.push({ x, y, rest, height: building ? 0 : rest, seed });
      }
    parts = [];
    for (let row = 0; row < Math.ceil(height / size); row++)
      for (let column = -1; column <= columns; column++) {
        const delay = Math.hypot(column + 0.5 - columns / 2, row + 0.5 - (height / size) * 0.95) * 78 + noise(column, row) * 520;
        parts.push({ x: column * size, y: row * size, delay, done: age > HOLD + delay ? 1 : 0 });
      }
    fresh = old = null;
  };

  const viewpoint = () => {
    if (pointer) return { x: width * 0.5 + (pointer.x - width / 2) * 0.55, y: height * 0.45 + (pointer.y - height / 2) * 0.55 };
    const travelled = clamp(-frame.getBoundingClientRect().top / Math.max(1, height), -0.6, 1);
    return { x: width / 2, y: height * (0.42 + (motion.matches ? 0 : travelled * 0.55)) };
  };

  function drawWall(now: number, follow: number) {
    let moving = false;
    const age = started ? now - started : 1e6;
    for (const block of blocks) {
      let target = block.rest * clamp((age - block.seed * 300) / 700);
      if (pointer) target += 0.95 * Math.exp(-((block.x - pointer.x) ** 2 + (block.y - pointer.y) ** 2) / (size * 2.1) ** 2);
      for (const ripple of ripples) {
        const progress = (now - ripple.start) / RIPPLE;
        const gap = Math.hypot(block.x - ripple.x, block.y - ripple.y) - progress * Math.hypot(width, height);
        target += 1.1 * (1 - progress) * Math.exp(-((gap / (size * 1.5)) ** 2));
      }
      block.height += (target - block.height) * follow;
      if (Math.abs(target - block.height) > 0.002) moving = true;
      else block.height = target;
    }

    const far = (block: Block) => (block.x - view.x) ** 2 + (block.y - view.y) ** 2;
    const half = size / 2;
    const side = (color: string, a: number[], b: number[], scale: number) => {
      const lift = ([x, y]: number[]) => [view.x + (x! - view.x) * scale, view.y + (y! - view.y) * scale] as const;
      paint.fillStyle = color;
      paint.beginPath();
      paint.moveTo(a[0]!, a[1]!);
      paint.lineTo(b[0]!, b[1]!);
      paint.lineTo(...lift(b));
      paint.lineTo(...lift(a));
      paint.fill();
    };
    paint.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint.clearRect(0, 0, width, height);
    for (const { x, y, height: h } of [...blocks].sort((a, b) => far(b) - far(a))) {
      const scale = 1 + h * DEPTH;
      const tone = tones[Math.round(clamp(h / 2.4) * 23)]!;
      const [left, right, top, bottom] = [x - half, x + half, y - half, y + half];
      if (left > view.x) side(tone[2]!, [left, top], [left, bottom], scale);
      if (right < view.x) side(tone[1]!, [right, top], [right, bottom], scale);
      if (top > view.y) side(tone[4]!, [left, top], [right, top], scale);
      if (bottom < view.y) side(tone[3]!, [left, bottom], [right, bottom], scale);
      paint.fillStyle = tone[0]!;
      paint.fillRect(view.x + (left - view.x) * scale, view.y + (top - view.y) * scale, size * scale + 0.4, size * scale + 0.4);
    }
    return moving || age < 1000;
  }

  /** Draws the photo once, and the old version of it in small raised blocks. */
  function prepare() {
    const layer = () => Object.assign(document.createElement('canvas'), { width: build.width, height: build.height });
    fresh = layer();
    const context = fresh.getContext('2d', { willReadFrequently: true })!;
    const zoom = photo.getBoundingClientRect().width / photo.offsetWidth;
    const scale = Math.max(photo.offsetWidth / photo.naturalWidth, photo.offsetHeight / photo.naturalHeight) * zoom * ratio;
    const [w, h] = [photo.naturalWidth * scale, photo.naturalHeight * scale];
    context.imageSmoothingQuality = 'high';
    context.drawImage(photo, (build.width - w) / 2, build.height - h, w, h);

    const style = getComputedStyle(document.documentElement);
    const [low, mid, high] = ['--scene-low', '--scene-mid', '--scene-high'].map((name) => {
      const value = style.getPropertyValue(name).trim();
      return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
    }) as [number[], number[], number[]];
    const unit = (width * ratio) / 30;
    const columns = Math.ceil(build.width / unit);
    const rows = Math.ceil(build.height / unit);
    const small = Object.assign(document.createElement('canvas'), { width: columns, height: rows });
    const reader = small.getContext('2d', { willReadFrequently: true })!;
    reader.imageSmoothingQuality = 'high';
    reader.drawImage(fresh, 0, 0, build.width / unit, build.height / unit);
    const { data } = reader.getImageData(0, 0, columns, rows);
    old = layer();
    const blocky = old.getContext('2d')!;
    const color = (value: number[], amount: number) => `rgb(${value.map((v) => Math.round(v * amount)).join(' ')})`;
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < columns; column++) {
        const i = (row * columns + column) * 4;
        if (data[i + 3]! < 128) continue;
        const light = data[i]! * 0.3 + data[i + 1]! * 0.59 + data[i + 2]! * 0.11;
        const tone = clamp((light - 18) / 190) * 2;
        const face = low.map((v, k) => (tone < 1 ? v + (mid[k]! - v) * tone : mid[k]! + (high[k]! - mid[k]!) * (tone - 1)));
        const [x, y, inner] = [(column + 0.06) * unit, (row + 0.06) * unit, unit * 0.88];
        const depth = unit * (0.12 + (0.3 * light) / 255);
        blocky.fillStyle = color(face, 0.55);
        blocky.beginPath();
        blocky.moveTo(x + inner - depth, y - depth);
        blocky.lineTo(x + inner, y);
        blocky.lineTo(x + inner, y + inner);
        blocky.lineTo(x, y + inner);
        blocky.lineTo(x - depth, y + inner - depth);
        blocky.fill();
        blocky.fillStyle = color(face, 1);
        blocky.fillRect(x - depth, y - depth, inner, inner);
      }
  }

  /** Moves every part towards its old or new version. The canvas replaces the photo only while they differ. */
  function drawParts(now: number, delta: number) {
    const arrived = !started || now - started > HOLD + 2200;
    const aim = pointer && arrived ? { x: pointer.x - shift, y: pointer.y } : null;
    let changing = false;
    let mixed = false;
    for (const part of parts) {
      let goal = !started || now - started > HOLD + part.delay ? 1 : 0;
      if (aim) goal = 1 - clamp(1.5 - Math.hypot(part.x + size / 2 - aim.x, part.y + size / 2 - aim.y) / (size * 1.55));
      const step = delta / SWAP;
      part.done += clamp(goal - part.done, -step, step);
      if (Math.abs(goal - part.done) > 0.001) changing = true;
      else part.done = goal;
      if (part.done < 1) mixed = true;
    }
    frame.classList.toggle('is-changing', mixed);
    if (!mixed) return changing;

    if (!fresh || !old) prepare();
    const context = build.getContext('2d')!;
    context.clearRect(0, 0, build.width, build.height);
    const cell = ({ x, y }: Part) => {
      const [left, top] = [Math.max(0, Math.round((x + PAD) * ratio)), Math.round(y * ratio)];
      return [left, top, Math.min(build.width, Math.round((x + PAD + size) * ratio)) - left, Math.min(build.height, Math.round((y + size) * ratio)) - top] as const;
    };
    for (const part of parts) {
      const [left, top, w, h] = cell(part);
      if (part.done >= 1 || w <= 0 || h <= 0) continue;
      context.globalAlpha = clamp((1 - part.done) * 3);
      context.drawImage(old!, left, top, w, h, left, top, w, h);
    }
    for (const part of [...parts].sort((a, b) => b.done - a.done)) {
      const [left, top, w, h] = cell(part);
      if (!part.done || w <= 0 || h <= 0) continue;
      const lift = (1 - part.done) ** 3;
      const scale = 1 + lift * 0.5;
      context.globalAlpha = clamp(part.done * 2.4);
      context.drawImage(fresh!, left, top, w, h, left - (w * (scale - 1)) / 2, top - (h * (scale - 1)) / 2 - lift * size * 1.2 * ratio, w * scale, h * scale);
    }
    context.globalAlpha = 1;
    return changing;
  }

  function render(now: number) {
    request = 0;
    const delta = before ? Math.min(50, now - before) : 16;
    before = now;
    const follow = motion.matches ? 1 : 1 - Math.exp(-delta * 0.011);
    ripples = ripples.filter((ripple) => now - ripple.start < RIPPLE);
    const aim = viewpoint();
    view.x += (aim.x - view.x) * follow;
    view.y += (aim.y - view.y) * follow;
    const settling = Math.abs(aim.x - view.x) + Math.abs(aim.y - view.y) > 0.3;
    let active = drawWall(now, follow) || settling || ripples.length > 0;
    shift = ((width / 2 - view.x) / width) * 22;
    photo.style.translate = build.style.translate = `${shift}px 0`;
    if (drawParts(now, motion.matches ? SWAP : delta)) active = true;
    if (started && now - started > HOLD + 2200) {
      started = 0;
      ripples.push({ x: width / 2, y: height * 0.42, start: now });
      active = true;
    }
    if (active && !document.hidden) wake();
    else before = 0;
  }
  const wake = () => (request ||= requestAnimationFrame(render));

  // When the script arrives so late that the photo is already visible, it stays as it is.
  if (!motion.matches && getComputedStyle(photo).opacity === '0') started = performance.now();
  readTones();
  measure();
  Object.assign(view, viewpoint());
  frame.classList.toggle('is-changing', started > 0);
  frame.classList.remove('is-building');
  new ResizeObserver(() => {
    if (frame.clientWidth === width && frame.clientHeight === height) return;
    measure();
    wake();
  }).observe(frame);

  const locate = (event: PointerEvent) => {
    const box = frame.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  frame.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || motion.matches) return;
    pointer = locate(event);
    wake();
  });
  let peek: ReturnType<typeof setTimeout> | undefined;
  frame.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'mouse') return;
    pointer = null;
    wake();
  });
  // Safari reports the click after a tap as a mouse click, so the type is read when the finger goes down.
  let touched = false;
  frame.addEventListener('pointerdown', (event) => (touched = event.pointerType !== 'mouse'));
  frame.addEventListener('click', (event) => {
    if (motion.matches) return;
    ripples.push({ ...locate(event as PointerEvent), start: performance.now() });
    if (touched) {
      pointer = locate(event as PointerEvent);
      clearTimeout(peek);
      peek = setTimeout(() => {
        pointer = null;
        wake();
      }, PEEK);
    }
    wake();
  });
  addEventListener('scroll', () => {
    if (frame.getBoundingClientRect().bottom > 0) wake();
  }, { passive: true });
  document.addEventListener('visibilitychange', wake);
  const recolor = () => {
    readTones();
    old = null;
    wake();
  };
  new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-palette'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolor);
  wake();
}
