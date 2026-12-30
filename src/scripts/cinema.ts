// Reveals, reading progress and the pointer light on figures for the detail pages.
const root = document.documentElement;
const progressBar = document.querySelector<HTMLElement>('.film-progress');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
const interactiveDesktop = matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)');

const updateMotion = () => {
  root.classList.toggle('cinema-motion', !preference.matches && interactiveDesktop.matches);
  root.classList.toggle('reduced-motion', preference.matches);
};
preference.addEventListener('change', updateMotion);
interactiveDesktop.addEventListener('change', updateMotion);

const observer = new IntersectionObserver(entries => entries.forEach(entry => {
  if (entry.isIntersecting) { entry.target.classList.add('is-in'); observer.unobserve(entry.target); }
}), { threshold: .06, rootMargin: '0px 0px -20px 0px' });
document.querySelectorAll<HTMLElement>('main > section header, #experience article, #engineering article, #research .editorial-panel, #research .mt-14 > .grid > article, .film-notes figure, .work-caption, #skills article, #education .page-shell > div, #about h1, #about .grid > div, #contact h1, #contact form').forEach(node => {
  node.dataset.cinemaReveal = '';
  observer.observe(node);
});

let frame = 0;
addEventListener('scroll', () => {
  frame ||= requestAnimationFrame(() => {
    frame = 0;
    const progress = scrollY / Math.max(1, root.scrollHeight - innerHeight);
    if (progressBar) progressBar.style.transform = `scaleX(${Math.min(1, Math.max(0, progress))})`;
  });
}, { passive: true });

document.querySelectorAll<HTMLElement>('.case-art').forEach(art => {
  art.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    const bounds = art.getBoundingClientRect();
    art.style.setProperty('--trace-x', `${event.clientX - bounds.left}px`);
    art.style.setProperty('--trace-y', `${event.clientY - bounds.top}px`);
  });
});

updateMotion();
