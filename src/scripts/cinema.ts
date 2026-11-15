// Presentation-only motion. Small and touch screens keep a stable, readable scene.
const root = document.documentElement;
const home = document.querySelector<HTMLElement>('#home');
const scene = document.querySelector<HTMLElement>('.film-stage');
const portrait = document.querySelector<HTMLElement>('.film-portrait');
const title = document.querySelector<HTMLElement>('.film-name-first');
const bottom = document.querySelector<HTMLElement>('.film-bottom');
const progressBar = document.querySelector<HTMLElement>('.film-progress');
const portraitLabel = document.querySelector<HTMLElement>('[data-portrait-label]');
const motionButton = document.querySelector<HTMLButtonElement>('[data-motion]');
const replayButton = document.querySelector<HTMLButtonElement>('[data-replay]');

if (home && scene && portrait && title && bottom && motionButton && replayButton) {
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const interactiveDesktop = matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)');
  const staticReview = new URLSearchParams(location.search).get('motion') === 'reduced';
  let paused = false;
  let reduced = preference.matches || staticReview;
  let moving = false;
  let frame = 0;
  let visible = true;
  let pointerX = 0, pointerY = 0, currentX = 0, currentY = 0;
  let entranceAnimations: Animation[] = [];
  let labelTimer: number | undefined;
  let labelIndex = 0;
  let labels: string[] = [];
  try {
    const values: unknown = JSON.parse(portraitLabel?.dataset.labels ?? '[]');
    if (Array.isArray(values)) labels = values.filter((value): value is string => typeof value === 'string');
  } catch { /* Keep the initial focus label. */ }

  const revealNodes = document.querySelectorAll<HTMLElement>('main > section:not(#home) header, #experience article, #engineering article, #research .editorial-panel, #research .mt-14 > .grid > article, .film-notes figure, .work-caption, #skills article, #education .page-shell > div, #about h2, #about .grid > div, #contact h2, #contact form');
  revealNodes.forEach(node => { node.dataset.cinemaReveal = ''; });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-in'); observer.unobserve(entry.target); }
    }), { threshold: .06, rootMargin: '0px 0px -20px 0px' });
    revealNodes.forEach(node => observer.observe(node));
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); }).observe(scene);
  } else {
    revealNodes.forEach(node => node.classList.add('is-in'));
  }

  function schedule() { if (!frame && !document.hidden) frame = requestAnimationFrame(draw); }
  function draw() {
    frame = 0;
    if (document.hidden) return;
    const scroll = window.scrollY;
    const progress = scroll / Math.max(1, root.scrollHeight - innerHeight);
    // Update one small layer, rather than invalidating inherited styles across the page.
    if (progressBar) progressBar.style.transform = `scaleX(${Math.min(1, Math.max(0, progress))})`;
    if (!moving || !scene || !portrait || !visible) return;
    currentX += (pointerX - currentX) * .09;
    currentY += (pointerY - currentY) * .09;
    scene.style.setProperty('--title-drift', `${Math.min(1, scroll / scene.offsetHeight) * -70}px`);
    portrait.style.setProperty('--portrait-x', `${currentX * 8}px`);
    portrait.style.setProperty('--portrait-y', `${currentY * 5}px`);
    if (Math.abs(pointerX - currentX) > .01 || Math.abs(pointerY - currentY) > .01) schedule();
  }
  function updateMotion() {
    reduced = paused || preference.matches || staticReview;
    moving = !reduced && interactiveDesktop.matches;
    root.classList.toggle('cinema-motion', moving);
    root.classList.toggle('reduced-motion', reduced);
    if (motionButton) {
      motionButton.textContent = reduced ? 'Motion paused' : 'Pause motion';
      motionButton.setAttribute('aria-pressed', String(reduced));
    }
    if (!moving) {
      entranceAnimations.forEach(animation => animation.cancel());
      entranceAnimations = [];
      pointerX = pointerY = currentX = currentY = 0;
      scene?.style.removeProperty('--title-drift');
      portrait?.style.removeProperty('--portrait-x');
      portrait?.style.removeProperty('--portrait-y');
    }
    if (labelTimer !== undefined) window.clearInterval(labelTimer);
    labelTimer = undefined;
    if (moving && labels.length > 1) {
      labelTimer = window.setInterval(() => {
        if (document.hidden || !visible || !portraitLabel) return;
        labelIndex = (labelIndex + 1) % labels.length;
        portraitLabel.textContent = labels[labelIndex];
      }, 4200);
    }
    schedule();
  }
  function intro() {
    if (!moving || !title || !bottom) return;
    entranceAnimations.forEach(animation => animation.cancel());
    const options: KeyframeAnimationOptions = { duration: 1300, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' };
    // The portrait is always visible: never fade, blur, or animate a masked image on load.
    entranceAnimations = [
      title.animate([{ opacity: 0, translate: '0 45px' }, { opacity: 1, translate: '0 0' }], options),
      bottom.animate([{ opacity: 0, translate: '0 20px' }, { opacity: 1, translate: '0 0' }], { ...options, delay: 250, duration: 1000 })
    ];
  }
  scene.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || !moving) return;
    const bounds = scene.getBoundingClientRect();
    pointerX = ((event.clientX - bounds.left) / bounds.width - .5) * 2;
    pointerY = ((event.clientY - bounds.top) / bounds.height - .5) * 2;
    schedule();
  });
  scene.addEventListener('pointerleave', () => { pointerX = pointerY = 0; if (moving) schedule(); });
  document.querySelectorAll<HTMLElement>('.case-art').forEach(art => {
    art.addEventListener('pointermove', event => {
      if (!moving || event.pointerType !== 'mouse') return;
      const bounds = art.getBoundingClientRect();
      art.style.setProperty('--trace-x', `${event.clientX - bounds.left}px`);
      art.style.setProperty('--trace-y', `${event.clientY - bounds.top}px`);
    });
  });
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      entranceAnimations.forEach(animation => animation.cancel());
      cancelAnimationFrame(frame);
      frame = 0;
    } else schedule();
  });
  preference.addEventListener('change', updateMotion);
  interactiveDesktop.addEventListener('change', updateMotion);
  motionButton.addEventListener('click', () => { paused = !paused; updateMotion(); });
  replayButton.addEventListener('click', () => { home.scrollIntoView({ behavior: 'instant' }); intro(); });
  updateMotion();
  intro();
}
