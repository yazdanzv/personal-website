import { createRenderer } from './renderer';
import { career, COLUMNS, layers, mergeSortPasses, platform, portrait, ROWS, word, type Shape, type Span } from './shapes';

const FOV = 0.5;
const SORT_PASS = 620;
const WORD_HOLD = 2600;
const WORD_MORPH = 1500;

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const range = (value: number, from: number, to: number) => clamp((value - from) / (to - from));

export async function startStage(stage: HTMLElement) {
  const canvas = stage.querySelector('canvas')!;
  const renderer = createRenderer(canvas);
  if (!renderer) return void stage.classList.add('is-static');

  const image = new Image();
  image.src = stage.dataset.portrait!;
  await Promise.all([image.decode(), document.fonts.load("700 72px 'Antonio'", 'HeloSrvus'), document.fonts.load("800 72px 'Vazirmatn'", 'سلام')]);
  const sampler = document.createElement('canvas');
  sampler.width = COLUMNS;
  sampler.height = ROWS;
  const context = sampler.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);

  const face = portrait(context.getImageData(0, 0, COLUMNS, ROWS).data);
  const bars = career(JSON.parse(stage.dataset.career!) as Span[]);
  const greetings = [word('سلام', "800 SIZE 'Vazirmatn', sans-serif"), word('Hello', "700 SIZE 'Antonio', sans-serif"), word('Servus', "700 SIZE 'Antonio', sans-serif")];
  const story = [face, platform(), layers(12), layers(6), bars, greetings[0]!];
  const last = story.length - 1;

  const scenes = [...document.querySelectorAll<HTMLElement>('[data-scene]')];
  const copies = scenes.map((scene) => scene.querySelector<HTMLElement>('.copy')!);
  const labels = [...document.querySelectorAll<HTMLElement>('[data-anchor]')];
  const sortStatus = document.querySelector<HTMLElement>('[data-sort-status]')!;
  const sortButton = document.querySelector<HTMLButtonElement>('[data-sort]')!;
  const pauseButton = document.querySelector<HTMLButtonElement>('[data-pause]')!;
  const systemStill = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  let still = systemStill.matches;

  let colors: Record<string, number[]> = {};
  const readColors = () => {
    const style = getComputedStyle(document.documentElement);
    const hex = (name: string) => {
      const value = style.getPropertyValue(name).trim();
      return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);
    };
    colors = {
      low: hex('--scene-low'),
      mid: hex('--scene-mid'),
      high: hex('--scene-high'),
      old: hex('--scene-old'),
      ground: style.getPropertyValue('--surface-950').trim().split(/\s+/).map((v) => Number(v) / 255),
    };
  };

  // Where the page is: the position between shapes, and how far the upgrade wave has run.
  const read = () => {
    const local = scenes.map((scene) => {
      const box = scene.getBoundingClientRect();
      return clamp(-box.top / Math.max(1, box.height));
    });
    const [hero, work, research, time] = local as [number, number, number, number];
    const target = range(hero, 0.35, 1) + range(work, 0.55, 1) + range(research, 0.12, 0.4) + range(research, 0.55, 1) + range(time, 0.55, 1);
    return { target, wave: range(work, 0.04, 0.5) * 1.1 };
  };

  let sorting: { passes: Shape[]; elapsed: number } | null = null;
  const sort = () => {
    if (sorting) renderer.release(sorting.passes);
    sorting = { passes: mergeSortPasses(face), elapsed: -350 };
    sortButton.hidden = true;
    wake();
  };
  const finishSort = () => {
    if (sorting) renderer.release(sorting.passes);
    sorting = null;
    sortStatus.textContent = `Sorted in ${Math.ceil(Math.log2(COLUMNS))} passes.`;
    sortButton.hidden = false;
  };

  let { target, wave } = read();
  let position = target;
  let wavePosition = wave;
  let greeting = 0;
  let greetingTime = 0;
  let clock = 0;
  let hover = 0;
  const aim = { x: 0, y: 0 };
  const tilt = { x: 0, y: 0 };
  let frame = 0;
  let before = 0;

  // On tall screens the blocks fill the space between the header and the text, which differs per scene and per phone.
  const sceneOfShape = [0, 1, 2, 2, 3, 4];
  let spaces = sceneOfShape.map(() => ({ size: 0.45, shift: 0.4 }));
  const measure = () => {
    const height = stage.clientHeight;
    const header = document.querySelector('header')!.offsetHeight;
    spaces = sceneOfShape.map((index) => {
      const copy = copies[index]!;
      const text = copy.firstElementChild!.getBoundingClientRect().top - copy.getBoundingClientRect().top;
      const bottom = Math.max(text - 10, header + height * 0.2);
      return { size: (bottom - header) / height, shift: 1 - (header + bottom) / height };
    });
  };

  function cameraFor(from: Shape, to: Shape, blend: number) {
    const aspect = canvas.width / canvas.height;
    const wide = aspect > 1;
    const half = Math.tan(FOV / 2);
    const index = Math.min(Math.floor(position), last);
    const [here, next] = [spaces[index]!, spaces[Math.min(index + 1, last)]!];
    const between = smooth(position - index);
    const size = lerp(here.size, next.size, between) * 0.94;
    const distance = (shape: Shape) =>
      Math.max(shape.view.height / 2 / half / (wide ? 0.84 : size), shape.view.width / 2 / (half * aspect) / (wide ? 0.49 : 0.9));
    const t = smooth(blend);
    const yaw = lerp(from.view.yaw, to.view.yaw, t) + tilt.x * 0.22;
    const pitch = lerp(from.view.pitch, to.view.pitch, t) + tilt.y * 0.12;
    const reach = lerp(distance(from), distance(to), t) * (1 + Math.sin(t * Math.PI) * 0.12);
    const eye = [Math.sin(yaw) * Math.cos(pitch) * reach, Math.sin(pitch) * reach, Math.cos(yaw) * Math.cos(pitch) * reach] as const;
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const right = [cy, 0, -sy];
    const up = [-sy * sp, cp, -cy * sp];
    const back = [sy * cp, sp, cy * cp];
    const [near, far, f] = [10, 2400, 1 / half];
    // Moves the vanishing point so the blocks sit beside the text on wide screens and above it on tall ones.
    const [shiftX, shiftY] = wide ? [0.46, -0.03] : [0, lerp(here.shift, next.shift, between)];
    const [a, b] = [(far + near) / (near - far), (2 * far * near) / (near - far)];
    const matrix: number[] = [];
    for (let axis = 0; axis < 3; axis++) {
      matrix.push((f / aspect) * right[axis]! - shiftX * back[axis]!, f * up[axis]! - shiftY * back[axis]!, a * back[axis]!, -back[axis]!);
    }
    matrix.push(shiftX * reach, shiftY * reach, a * -reach + b, reach);
    // The pointer projected onto the plane the portrait stands on.
    const pointer = [((aim.x - shiftX) * reach * aspect) / f, ((-aim.y - shiftY) * reach) / f];
    return { matrix, eye: [...eye], pointer };
  }

  function placeLabels(matrix: number[]) {
    const strength = still ? Number(Math.round(position) === 4) : 1 - clamp(Math.abs(position - 4) * 3.5);
    labels.forEach((label, index) => {
      label.style.opacity = String(strength);
      label.style.visibility = strength ? 'visible' : 'hidden';
      if (!strength) return;
      const [x, y, z] = bars.anchors[index] as [number, number, number];
      const at = (row: number) => matrix[row]! * x + matrix[4 + row]! * y + matrix[8 + row]! * z + matrix[12 + row]!;
      const w = at(3);
      label.style.transform = `translate(${((at(0) / w + 1) / 2) * stage.clientWidth}px, ${((1 - at(1) / w) / 2) * stage.clientHeight}px) translateY(-100%)`;
    });
  }

  function render(now: number) {
    frame = 0;
    const delta = before ? Math.min(50, now - before) : 16;
    before = now;
    clock += still ? 0 : delta;
    ({ target, wave } = read());
    const follow = still ? 1 : 1 - Math.exp(-delta * 0.0065);
    // The portrait finishes sorting before the story moves on.
    position = still ? Math.round(target) : lerp(position, sorting ? 0 : target, follow);
    wavePosition = still ? Number(target >= 0.5) * 1.1 : lerp(wavePosition, wave, follow);
    if (Math.abs(position - target) < 0.0005) position = target;
    tilt.x = lerp(tilt.x, still ? 0 : aim.x, follow * 0.6);
    tilt.y = lerp(tilt.y, still ? 0 : aim.y, follow * 0.6);

    let from = story[Math.min(Math.floor(position), last)]!;
    let to = story[Math.min(Math.floor(position) + 1, last)]!;
    let blend = position % 1;
    let stagger = 0.7;
    let arc = 46;

    if (sorting) {
      sorting.elapsed += delta * (target > 0 ? 8 : 1);
      const pass = Math.max(0, Math.floor(sorting.elapsed / SORT_PASS));
      const total = sorting.passes.length - 1;
      if (pass >= total) finishSort();
      else {
        from = sorting.passes[pass]!;
        to = sorting.passes[pass + 1]!;
        blend = range(sorting.elapsed - pass * SORT_PASS, 0, SORT_PASS * 0.82);
        stagger = 0.25;
        arc = 5;
        const text = `Merge sort, pass ${pass + 1} of ${total}`;
        if (sortStatus.textContent !== text) sortStatus.textContent = text;
      }
    }
    if (position > last - 1) {
      to = greetings[greeting]!;
      if (position > last - 0.02) {
        from = greetings[greeting]!;
        to = greetings[(greeting + 1) % greetings.length]!;
        greetingTime += still ? 0 : delta;
        blend = range(greetingTime, WORD_HOLD, WORD_HOLD + WORD_MORPH);
        arc = 30;
        if (blend === 1) {
          greeting = (greeting + 1) % greetings.length;
          greetingTime = 0;
          from = to;
          blend = 0;
        }
      } else greetingTime = 0;
    }

    const { matrix, eye, pointer } = cameraFor(from, to, blend);
    hover = lerp(hover, still || sorting ? 0 : 1 - clamp(position * 5), follow);
    renderer!.draw(from, to, {
      ...colors, camera: matrix, eye, blend, stagger, arc, wave: wavePosition, time: clock / 1000, hover,
      pointer: finePointer.matches ? pointer : [999, 999],
    });
    placeLabels(matrix);
    // Text fades as it leaves, so it never crosses the blocks.
    for (const copy of copies) copy.style.opacity = String(1 - clamp((-copy.getBoundingClientRect().top / innerHeight) * 4));
    // Rest when nothing on stage is moving.
    const active = sorting || position !== target || Math.abs(wavePosition - wave) > 0.001 || position < 0.2 || position > last - 1
      || Math.abs(tilt.x - aim.x) + Math.abs(tilt.y - aim.y) > 0.004;
    if (still || document.hidden || !active) before = 0;
    else frame = requestAnimationFrame(render);
  }

  function wake() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(render);
  }
  const resize = () => {
    const ratio = Math.min(devicePixelRatio, innerWidth < 900 ? 1.75 : 2);
    canvas.width = Math.round(stage.clientWidth * ratio);
    canvas.height = Math.round(stage.clientHeight * ratio);
    measure();
    wake();
  };

  new ResizeObserver(resize).observe(stage);
  new MutationObserver(() => {
    readColors();
    wake();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-palette'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    readColors();
    wake();
  });
  addEventListener('scroll', wake, { passive: true });
  document.addEventListener('visibilitychange', wake);
  addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    aim.x = (event.clientX / innerWidth) * 2 - 1;
    aim.y = (event.clientY / innerHeight) * 2 - 1;
    if (!still) wake();
  });

  const setStill = (value: boolean) => {
    still = value;
    pauseButton.textContent = still ? 'Play motion' : 'Pause motion';
    pauseButton.classList.toggle('is-still', still);
    if (still && sorting) finishSort();
    sortButton.hidden = still || Boolean(sorting);
    wake();
  };
  pauseButton.addEventListener('click', () => setStill(!still));
  systemStill.addEventListener('change', () => setStill(systemStill.matches));
  sortButton.addEventListener('click', sort);

  readColors();
  resize();
  pauseButton.hidden = false;
  if (!still && target < 0.02) sort();
  else finishSort();
  setStill(still);
  stage.classList.add('is-ready');
}
