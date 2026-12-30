/** The wall of blocks behind the about photo. The photo is built from blocks once, then the wall answers to the pointer, taps and scrolling. */
const DEPTH = 0.2;
const RIPPLE = 1500;
const LAND = 520;
const RISE = 620;

interface Block {
  x: number;
  y: number;
  rest: number;
  height: number;
  seed: number;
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
  let request = 0;
  let before = 0;
  let whole: HTMLCanvasElement | null = null;

  const readTones = () => {
    const base = getComputedStyle(frame).backgroundColor.match(/\d+/g)!.slice(0, 3).map(Number);
    const shade = (amount: number) => `rgb(${base.map((v) => Math.round(amount < 0 ? v * (1 + amount) : v + (255 - v) * amount)).join(' ')})`;
    // For 24 heights: the top face, then the sides facing right, left, down and up. Light comes from the upper left.
    tones = Array.from({ length: 24 }, (_, i) => [shade(-0.13 + (i / 23) * 0.36), shade(-0.36), shade(-0.25), shade(-0.42), shade(-0.18)]);
  };

  const measure = () => {
    ratio = Math.min(devicePixelRatio, 2);
    [width, height] = [frame.clientWidth, frame.clientHeight];
    for (const canvas of [wall, build]) [canvas.width, canvas.height] = [Math.round(width * ratio), Math.round(height * ratio)];
    const columns = Math.round(clamp(width / 40, 9, 16));
    size = width / columns;
    // The layout can still shift while the photo is being built, and the wall must not jump to its final state then.
    const building = frame.classList.contains('is-building');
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
    whole = null;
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

  /** Blocks of the photo land from the bottom up. Returns false when the last one is in place. */
  function drawBuild(now: number) {
    const context = build.getContext('2d')!;
    if (!whole) {
      whole = document.createElement('canvas');
      [whole.width, whole.height] = [build.width, build.height];
      const box = photo.getBoundingClientRect();
      const outer = frame.getBoundingClientRect();
      const scale = Math.max(box.width / photo.naturalWidth, box.height / photo.naturalHeight);
      const [w, h] = [photo.naturalWidth * scale, photo.naturalHeight * scale];
      whole.getContext('2d')!.drawImage(photo, (box.left - outer.left + (box.width - w) / 2) * ratio, (box.bottom - outer.top - h) * ratio, w * ratio, h * ratio);
    }
    context.clearRect(0, 0, build.width, build.height);
    let busy = false;
    for (const { x, y, seed } of blocks) {
      const progress = clamp((now - started - 180 - (1 - y / height) * RISE - seed * 260) / LAND);
      if (progress < 1) busy = true;
      if (!progress) continue;
      const eased = 1 - (1 - progress) ** 3;
      const [left, top] = [Math.round((x - size / 2) * ratio), Math.round((y - size / 2) * ratio)];
      const [w, h] = [Math.round((x + size / 2) * ratio) - left, Math.round((y + size / 2) * ratio) - top];
      const scale = 1 + (1 - eased) * 0.7;
      const rise = (1 - eased) * size * 2.4 * ratio;
      context.globalAlpha = clamp(progress * 3);
      context.drawImage(whole, left, top, w, h, left - (w * (scale - 1)) / 2, top - (h * (scale - 1)) / 2 - rise, w * scale, h * scale);
    }
    return busy;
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
    photo.style.translate = `${((width / 2 - view.x) / width) * 22}px 0`;
    if (frame.classList.contains('is-building')) {
      if (drawBuild(now)) active = true;
      else {
        frame.classList.remove('is-building');
        build.remove();
        ripples.push({ x: width / 2, y: height * 0.42, start: now });
        active = true;
      }
    }
    if (active && !document.hidden) wake();
    else before = 0;
  }
  const wake = () => (request ||= requestAnimationFrame(render));

  if (motion.matches) frame.classList.remove('is-building');
  if (frame.classList.contains('is-building')) started = performance.now();
  readTones();
  measure();
  Object.assign(view, viewpoint());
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
  frame.addEventListener('pointerleave', () => {
    pointer = null;
    wake();
  });
  frame.addEventListener('click', (event) => {
    if (motion.matches) return;
    ripples.push({ ...locate(event as PointerEvent), start: performance.now() });
    wake();
  });
  addEventListener('scroll', () => {
    if (frame.getBoundingClientRect().bottom > 0) wake();
  }, { passive: true });
  document.addEventListener('visibilitychange', wake);
  const recolor = () => {
    readTones();
    wake();
  };
  new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-palette'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolor);
  wake();
}
