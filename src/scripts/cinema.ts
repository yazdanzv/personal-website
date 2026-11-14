// Presentation-only motion. Content stays visible without JavaScript.
const root = document.documentElement;
const home = document.querySelector<HTMLElement>('#home');
const scene = document.querySelector<HTMLElement>('.film-stage');
const portrait = document.querySelector<HTMLElement>('.film-portrait');
const title = document.querySelector<HTMLElement>('.film-name-first');
const bottom = document.querySelector<HTMLElement>('.film-bottom');
const motionButton = document.querySelector<HTMLButtonElement>('[data-motion]');
const replayButton = document.querySelector<HTMLButtonElement>('[data-replay]');

if (home && scene && portrait && title && bottom && motionButton && replayButton) {
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const staticReview = new URLSearchParams(location.search).get('motion') === 'reduced';
  let paused = false;
  let reduced = preference.matches || staticReview;
  let frame = 0;
  let visible = true;
  let pointerX = 0, pointerY = 0, currentX = 0, currentY = 0;
  let entranceAnimations: Animation[] = [];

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

  function schedule() { if (!frame) frame = requestAnimationFrame(draw); }
  function draw() {
    frame = 0;
    const scroll = window.scrollY;
    root.style.setProperty('--read-progress', String(scroll / Math.max(1, document.documentElement.scrollHeight - innerHeight)));
    if (reduced || document.hidden || !scene || !visible) return;
    currentX += (pointerX - currentX) * .09;
    currentY += (pointerY - currentY) * .09;
    const progress = Math.min(1, scroll / scene.offsetHeight);
    root.style.setProperty('--title-drift', `${progress * -70}px`);
    root.style.setProperty('--portrait-x', `${currentX * 8}px`);
    root.style.setProperty('--portrait-y', `${currentY * 5}px`);
    if (Math.abs(pointerX - currentX) > .01 || Math.abs(pointerY - currentY) > .01) schedule();
  }
  function updateMotion() {
    reduced = paused || preference.matches || staticReview;
    root.classList.toggle('cinema-motion', !reduced);
    root.classList.toggle('reduced-motion', reduced);
    if (motionButton) {
      motionButton.textContent = reduced ? 'Motion paused' : 'Pause motion';
      motionButton.setAttribute('aria-pressed', String(reduced));
    }
    if (reduced) {
      entranceAnimations.forEach(animation => animation.cancel());
      ['--portrait-x','--portrait-y','--title-drift'].forEach(name => root.style.setProperty(name,'0px'));
    }
    schedule();
  }
  function intro() {
    if (reduced || !title || !portrait || !bottom) return;
    entranceAnimations.forEach(animation => animation.cancel());
    const options: KeyframeAnimationOptions = { duration: 1500, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' };
    entranceAnimations = [
      title.animate([{ opacity: 0, translate: '0 60px', filter: 'blur(8px)' }, { opacity: 1, translate: '0 0', filter: 'blur(0)' }], options),
      portrait.animate([{ opacity: 0, translate: '0 25px' }, { opacity: 1, translate: '0 0' }], { ...options, delay: 150, duration: 1700 }),
      bottom.animate([{ opacity: 0, translate: '0 20px' }, { opacity: 1, translate: '0 0' }], { ...options, delay: 350, duration: 1100 })
    ];
  }
  scene.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reduced) return;
    const bounds = scene.getBoundingClientRect();
    pointerX = ((event.clientX - bounds.left) / bounds.width - .5) * 2;
    pointerY = ((event.clientY - bounds.top) / bounds.height - .5) * 2;
    schedule();
  });
  scene.addEventListener('pointerleave', () => { pointerX = pointerY = 0; schedule(); });
  document.querySelectorAll<HTMLElement>('.case-art').forEach(art => {
    art.addEventListener('pointermove', event => {
      if (reduced) return;
      const bounds = art.getBoundingClientRect();
      art.style.setProperty('--trace-x', `${event.clientX - bounds.left}px`);
      art.style.setProperty('--trace-y', `${event.clientY - bounds.top}px`);
    });
  });
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) entranceAnimations.forEach(animation => animation.cancel());
    schedule();
  });
  preference.addEventListener('change', updateMotion);
  motionButton.addEventListener('click', () => { paused = !paused; updateMotion(); });
  replayButton.addEventListener('click', () => { home.scrollIntoView({ behavior: 'instant' }); intro(); });
  updateMotion();
  intro();
}
