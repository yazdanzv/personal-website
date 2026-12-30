export interface Place {
  chapter: string;
  step: number;
}

/** Follows which chapter and step the visitor is reading, opens that item and marks it in the header. */
export function trackChapters(story: HTMLElement, onChange: (place: Place) => void) {
  const chapters = [...story.querySelectorAll<HTMLElement>('[data-chapter]')].map((element) => ({
    element,
    name: element.dataset.chapter!,
    items: [...element.querySelectorAll<HTMLElement>('[data-step]')],
    ticks: [...element.querySelectorAll<HTMLElement>('.ticks span')],
    link: document.querySelectorAll(`header nav a[href$="/${element.dataset.chapter}/"]`),
  }));
  let current: Place = { chapter: '', step: -1 };
  let frame = 0;

  const stepLength = (chapter: (typeof chapters)[number]) => (chapter.element.offsetHeight - innerHeight) / Math.max(1, chapter.items.length);

  const update = () => {
    frame = 0;
    const chapter = chapters.findLast(({ element }) => element.getBoundingClientRect().top <= innerHeight * 0.5) ?? chapters[0]!;
    const travelled = -chapter.element.getBoundingClientRect().top;
    const step = Math.min(Math.max(0, chapter.items.length - 1), Math.max(0, Math.floor(travelled / Math.max(1, stepLength(chapter)))));
    if (chapter.name === current.chapter && step === current.step) return;
    current = { chapter: chapter.name, step };
    for (const { name, items, ticks, link } of chapters) {
      const here = name === chapter.name;
      link.forEach((a) => a.classList.toggle('is-here', here));
      if (!here) continue;
      items.forEach((item, index) => {
        item.classList.toggle('is-open', index === step);
        item.querySelector('button')!.setAttribute('aria-expanded', String(index === step));
      });
      ticks.forEach((tick, index) => tick.classList.toggle('is-on', index === step));
    }
    onChange(current);
  };

  for (const chapter of chapters)
    chapter.items.forEach((item, index) =>
      item.querySelector('button')!.addEventListener('click', () =>
        scrollTo({ top: chapter.element.offsetTop + story.offsetTop + (index + 0.5) * stepLength(chapter), behavior: 'instant' }),
      ),
    );
  const queue = () => (frame ||= requestAnimationFrame(update));
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  story.classList.add('is-tracking');
  update();
}
