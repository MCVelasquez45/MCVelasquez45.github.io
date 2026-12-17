// Motion + lazy 3D hero. Everything here is progressive enhancement:
// with JS off, reduced motion, or no WebGL, the page is complete and the static network SVG stays.
const root = document.documentElement;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

root.classList.add('js');
if (reduceMotion) root.classList.add('reduced');

// Header background once the page scrolls.
const header = document.querySelector('.site-header');
const onScroll = () => header.classList.toggle('is-scrolled', scrollY > 24);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

const whenIdle = (fn, timeout = 1200) =>
  'requestIdleCallback' in window ? requestIdleCallback(fn, { timeout }) : setTimeout(fn, 200);

// 3D scene: start only after first paint and load, then on idle.
function scheduleScene() {
  const host = document.querySelector('.hero-visual');
  if (!host) return;
  const start = () => whenIdle(() => {
    import('./network.js')
      .then((m) => m.mountNetwork(host))
      .catch((err) => { console.warn('3D scene unavailable, keeping static network.', err); });
  });
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}

// Card tilt + cursor glow (fine pointers only).
function initTilt() {
  document.querySelectorAll('.card').forEach((card) => {
    let raf = 0;
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        card.style.setProperty('--ry', `${(x - 0.5) * 7}deg`);
        card.style.setProperty('--rx', `${(0.5 - y) * 7}deg`);
        card.style.setProperty('--mx', `${x * 100}%`);
        card.style.setProperty('--my', `${y * 100}%`);
      });
    });
    card.addEventListener('pointerleave', () => {
      cancelAnimationFrame(raf);
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  });
}

async function initMotion() {
  const [{ gsap }, { ScrollTrigger }, { default: Lenis }] = await Promise.all([
    import('gsap'), import('gsap/ScrollTrigger'), import('lenis'),
  ]);
  gsap.registerPlugin(ScrollTrigger);

  // Smooth scrolling, driven by GSAP's ticker so ScrollTrigger stays in sync.
  const lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, anchors: { offset: -72 } });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  window.__lenis = lenis;

  // Keep keyboard focus jumps (Tab, skip link) working with Lenis.
  document.querySelector('.skip')?.addEventListener('click', () => {
    lenis.scrollTo('#main', { immediate: true });
  });

  // Hero eases out as you scroll past it.
  gsap.to('.hero-content', {
    yPercent: -18, opacity: 0, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 20%', scrub: true },
  });
  gsap.to('.hero-visual', {
    opacity: 0.15, scale: 1.06, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
  });
  gsap.to('.scroll-cue', {
    opacity: 0, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: '15% top', scrub: true },
  });

  // Section reveals.
  gsap.utils.toArray('[data-reveal]').forEach((el) => {
    gsap.from(el, {
      y: 36, autoAlpha: 0, duration: 1, ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 85%', once: true },
    });
  });
  gsap.utils.toArray('[data-stagger]').forEach((group) => {
    gsap.from(group.children, {
      y: 44, autoAlpha: 0, duration: 0.9, ease: 'power3.out', stagger: 0.1,
      clearProps: 'transform,opacity,visibility',
      scrollTrigger: { trigger: group, start: 'top 82%', once: true },
    });
  });
}

if (!reduceMotion) {
  initMotion().catch((err) => console.warn('Motion unavailable.', err));
  if (finePointer) initTilt();
  if (hasWebGL()) scheduleScene();
}
