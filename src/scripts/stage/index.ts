import type { Place } from './chapters';
import { createRenderer } from './renderer';
import {
  caching, career, COLUMNS, decoupling, dysgraphia, kiosks, layers, localization, mergeSortPasses, platform, portrait, ROWS, sentiment, timeRules, word,
  type Shape, type Span,
} from './shapes';

const FOV = 0.5;
const SORT_PASS = 620;
const FLY = 1350;
const GLIDE = 900;
const WAVE_DELAY = 350;
const WAVE = 2300;
const WAVE_END = 1.1;

/** What the blocks do while one item of the text is open. Frames play one after another. */
interface Step {
  frames: Shape[];
  loop?: boolean;
}

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const range = (value: number, from: number, to: number) => clamp((value - from) / (to - from));

/** Builds the scene and returns a function that moves it to another place in the text. */
export async function createStage(stage: HTMLElement, story: HTMLElement) {
  const canvas = stage.querySelector('canvas')!;
  const renderer = createRenderer(canvas);
  if (!renderer) throw new Error('WebGL 2 is not available');

  const image = new Image();
  image.src = stage.dataset.portrait!;
  await Promise.all([image.decode(), document.fonts.load("700 72px 'Antonio'", 'HeloSrvus'), document.fonts.load("800 72px 'Vazirmatn'", 'سلام')]);
  const sampler = document.createElement('canvas');
  sampler.width = COLUMNS;
  sampler.height = ROWS;
  const context = sampler.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);

  const face = portrait(context.getImageData(0, 0, COLUMNS, ROWS).data);
  const today = new Date();
  // A role without an end is still running, so its row reaches the visitor's current month.
  const spans = (JSON.parse(stage.dataset.career!) as (Omit<Span, 'to'> & { to: number | null })[]).map((span): Span => ({ ...span, to: span.to ?? today.getFullYear() * 12 + today.getMonth() }));
  const greet = (text: string, font: string): Shape => ({ ...word(text, font), hold: 2400, family: 'greeting' });
  const film: Record<string, Step[]> = {
    home: [{ frames: [face] }],
    experience: spans.map((_, active) => ({ frames: [career(spans, active)] })),
    engineering: [{ frames: [platform()] }, { frames: [caching()] }, { frames: [timeRules()] }, { frames: decoupling() }, { frames: kiosks() }, { frames: localization() }],
    research: [{ frames: [layers(12), layers(6)] }, { frames: sentiment() }, { frames: [dysgraphia()] }],
    about: [{ frames: [{ ...face, view: { ...face.view, yaw: 0.5, pitch: 0.12 } }] }],
    contact: [{ frames: [greet('سلام', "800 SIZE 'Vazirmatn', sans-serif"), greet('Hello', "700 SIZE 'Antonio', sans-serif"), greet('Servus', "700 SIZE 'Antonio', sans-serif")], loop: true }],
  };

  const copies = new Map([...story.querySelectorAll<HTMLElement>('[data-chapter]')].map((chapter) => [chapter.dataset.chapter!, chapter.querySelector<HTMLElement>('.copy')!]));
  const labelList = stage.querySelector<HTMLElement>('.anchors')!;
  const sortStatus = story.querySelector<HTMLElement>('[data-sort-status]')!;
  const sortButton = story.querySelector<HTMLButtonElement>('[data-sort]')!;
  const pauseButton = story.querySelector<HTMLButtonElement>('[data-pause]')!;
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

  let place: Place = { chapter: 'home', step: 0 };
  let playing = film.home![0]!;
  let frameIndex = 0;
  let from = face;
  let to = face;
  let blend = 1;
  let waveFrom = 0;
  let wave = 0;
  let elapsed = 0;
  const wanted = () => film[place.chapter]?.[place.step] ?? film.home![0]!;
  const show = (shape: Shape) => {
    waveFrom = wave;
    from = to;
    to = shape;
    blend = 0;
    wave = 0;
    elapsed = 0;
  };

  let sorting: { passes: Shape[]; elapsed: number } | null = null;
  const finishSort = () => {
    if (sorting) renderer.release(sorting.passes);
    sorting = null;
    sortStatus.textContent = `Sorted in ${Math.ceil(Math.log2(COLUMNS))} passes.`;
    sortButton.hidden = still;
  };
  const sort = () => {
    if (sorting) renderer.release(sorting.passes);
    sorting = { passes: mergeSortPasses(face), elapsed: -350 };
    sortButton.hidden = true;
    wake();
  };

  let clock = 0;
  let hover = 0;
  const aim = { x: 0, y: 0 };
  const tilt = { x: 0, y: 0 };
  let frame = 0;
  let before = 0;

  // On tall screens the blocks fill the space between the header and the text, which differs per chapter and per phone.
  const spaces = new Map<string, { size: number; shift: number }>();
  const space = { size: 0.45, shift: 0.4 };
  let header = 76;
  const measure = () => {
    const height = stage.clientHeight;
    header = document.querySelector('header')!.offsetHeight;
    for (const [name, copy] of copies) {
      const text = copy.firstElementChild!.getBoundingClientRect().top - copy.getBoundingClientRect().top;
      const bottom = Math.max(text - 10, header + height * 0.2);
      spaces.set(name, { size: (bottom - header) / height, shift: 1 - (header + bottom) / height });
    }
  };

  function cameraFor(a: Shape, b: Shape, amount: number) {
    const aspect = canvas.width / canvas.height;
    const wide = aspect > 1;
    const half = Math.tan(FOV / 2);
    const distance = (shape: Shape) =>
      Math.max(shape.view.height / 2 / half / (wide ? 0.84 : space.size * 0.94), shape.view.width / 2 / (half * aspect) / (wide ? 0.49 : 0.9));
    const t = smooth(amount);
    const yaw = lerp(a.view.yaw, b.view.yaw, t) + tilt.x * 0.22;
    const pitch = lerp(a.view.pitch, b.view.pitch, t) + tilt.y * 0.12;
    const reach = lerp(distance(a), distance(b), t) * (1 + Math.sin(t * Math.PI) * (a.family && a.family === b.family ? 0 : 0.12));
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const right = [cy, 0, -sy];
    const up = [-sy * sp, cp, -cy * sp];
    const back = [sy * cp, sp, cy * cp];
    const [near, far, f] = [10, 2400, 1 / half];
    // Moves the vanishing point so the blocks sit beside the text on wide screens and above it on tall ones.
    const [shiftX, shiftY] = wide ? [0.46, -0.03] : [0, space.shift];
    const [m, n] = [(far + near) / (near - far), (2 * far * near) / (near - far)];
    const matrix: number[] = [];
    for (let axis = 0; axis < 3; axis++)
      matrix.push((f / aspect) * right[axis]! - shiftX * back[axis]!, f * up[axis]! - shiftY * back[axis]!, m * back[axis]!, -back[axis]!);
    matrix.push(shiftX * reach, shiftY * reach, m * -reach + n, reach);
    // The pointer projected onto the plane the portrait stands on.
    const pointer = [((aim.x - shiftX) * reach * aspect) / f, ((-aim.y - shiftY) * reach) / f];
    return { matrix, eye: back.map((v) => v * reach), pointer };
  }

  const labels = new Map<Shape, { element: HTMLElement; width: number }[]>();
  let labelled: Shape | null = null;
  function placeLabels(matrix: number[]) {
    const shape = blend > 0.7 ? to : from;
    const strength = sorting ? 0 : blend > 0.7 ? range(blend, 0.75, 1) : 1 - range(blend, 0, 0.15);
    if (!labels.has(shape))
      labels.set(shape, (shape.labels ?? []).map(({ text, note }) => {
        const element = document.createElement('li');
        element.textContent = text;
        element.classList.toggle('is-note', Boolean(note));
        labelList.append(element);
        return { element, width: element.offsetWidth };
      }));
    if (labelled !== shape) {
      labels.get(labelled!)?.forEach(({ element }) => (element.style.visibility = 'hidden'));
      labelled = shape;
    }
    const [width, height] = [stage.clientWidth, stage.clientHeight];
    const left = width > height ? width * 0.45 : 8;
    // A label is left out when it would cover another one or, on phones, the pause button.
    const taken = width > height ? [] : [{ x: width - 56, y: header + 52, size: 56 }];
    const pause = taken[0];
    labels.get(shape)!.forEach(({ element, width: size }, index) => {
      const { at: [x, y, z], start } = shape.labels![index]!;
      const at = (row: number) => matrix[row]! * x + matrix[4 + row]! * y + matrix[8 + row]! * z + matrix[12 + row]!;
      const py = Math.max(header + 38, ((1 - at(1) / at(3)) / 2) * height);
      const right = pause && Math.abs(py - pause.y) <= 28 ? pause.x - 4 : width - (pause ? 8 : 28);
      const px = clamp(((at(0) / at(3) + 1) / 2) * width - (start ? 0 : size / 2), left, right - size);
      const free = taken.every((other) => px > other.x + other.size + 2 || px + size + 2 < other.x || Math.abs(py - other.y) > 28);
      if (free) taken.push({ x: px, y: py, size });
      element.style.visibility = free && strength > 0.01 ? 'visible' : 'hidden';
      element.style.opacity = String(strength);
      element.style.transform = `translate(${px}px, ${py}px) translateY(-100%)`;
    });
  }

  /** Moves the film forward and returns the two shapes and the settings for this moment. */
  function advance(delta: number) {
    const next = wanted();
    if (sorting) {
      sorting.elapsed += delta * (next === film.home![0] ? 1 : 8);
      const pass = Math.max(0, Math.floor(sorting.elapsed / SORT_PASS));
      const total = sorting.passes.length - 1;
      if (pass >= total) finishSort();
      else {
        const text = `Merge sort, pass ${pass + 1} of ${total}`;
        if (sortStatus.textContent !== text) sortStatus.textContent = text;
        return { a: sorting.passes[pass]!, b: sorting.passes[pass + 1]!, amount: range(sorting.elapsed - pass * SORT_PASS, 0, SORT_PASS * 0.82), stagger: 0.25, arc: 5 };
      }
    }
    if (still) {
      playing = next;
      frameIndex = next.loop ? 0 : next.frames.length - 1;
      from = to = next.frames[frameIndex]!;
      blend = 1;
      wave = WAVE_END;
    } else if (blend < 1) {
      const family = from.family && from.family === to.family;
      blend = Math.min(1, blend + (delta / (family ? GLIDE : FLY)) * (next === playing ? 1 : 2.2));
    } else if (next !== playing) {
      playing = next;
      frameIndex = 0;
      show(next.frames[0]!);
    } else {
      elapsed += delta;
      wave = to.waves ? range(elapsed, WAVE_DELAY, WAVE_DELAY + WAVE) * WAVE_END : WAVE_END;
      const more = frameIndex + 1 < playing.frames.length || playing.loop;
      if (more && elapsed > (to.hold ?? 0)) {
        frameIndex = (frameIndex + 1) % playing.frames.length;
        show(playing.frames[frameIndex]!);
      }
    }
    const family = from.family && from.family === to.family;
    const arc = !family ? 46 : from.family === 'career' || from.family === 'sentiment' ? 0 : from.family === 'greeting' ? 30 : 9;
    return { a: from, b: to, amount: blend, stagger: family ? 0.35 : 0.7, arc };
  }

  function render(now: number) {
    frame = 0;
    const delta = before ? Math.min(50, now - before) : 16;
    before = now;
    clock += still ? 0 : delta;
    const follow = still ? 1 : 1 - Math.exp(-delta * 0.0065);
    tilt.x = lerp(tilt.x, still ? 0 : aim.x, follow * 0.6);
    tilt.y = lerp(tilt.y, still ? 0 : aim.y, follow * 0.6);
    const room = spaces.get(place.chapter) ?? space;
    const roomMoves = Math.abs(room.size - space.size) + Math.abs(room.shift - space.shift) > 0.0005;
    space.size = lerp(space.size, room.size, follow);
    space.shift = lerp(space.shift, room.shift, follow);

    const { a, b, amount, stagger, arc } = advance(delta);
    const { matrix, eye, pointer } = cameraFor(a, b, amount);
    const portraitShown = to.data === face.data && blend === 1 && !sorting;
    hover = lerp(hover, portraitShown && !still ? 1 : 0, follow);
    renderer!.draw(a, b, {
      ...colors, camera: matrix, eye, blend: amount, stagger, arc, waveA: blend < 1 ? waveFrom : wave, waveB: wave, time: clock / 1000, hover,
      pointer: finePointer.matches ? pointer : [999, 999],
    });
    placeLabels(matrix);
    // Text fades as it leaves, so it never crosses the blocks.
    for (const copy of copies.values()) copy.style.opacity = String(1 - clamp((-copy.getBoundingClientRect().top / innerHeight) * 4));

    // Rest when nothing on stage is moving.
    const active = sorting || blend < 1 || portraitShown || hover > 0.01 || wave < WAVE_END || wanted() !== playing || playing.loop || frameIndex + 1 < playing.frames.length
      || roomMoves || Math.abs(tilt.x - aim.x) + Math.abs(tilt.y - aim.y) > 0.004;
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
    labels.forEach((list) => list.forEach((label) => (label.width = label.element.offsetWidth)));
    measure();
    wake();
  };

  new ResizeObserver(resize).observe(stage);
  const recolor = () => {
    readColors();
    wake();
  };
  new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-palette'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolor);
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
  Object.assign(space, spaces.get('home'));
  pauseButton.hidden = false;
  finishSort();
  if (!still && scrollY < innerHeight * 0.4) sort();
  setStill(still);
  stage.classList.add('is-ready');

  return (next: Place) => {
    place = next;
    wake();
  };
}
