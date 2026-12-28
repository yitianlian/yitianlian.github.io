import { root, reduced, isDark, paused, label } from './site.js';

const motion = document.querySelector('.motion');
const hero = document.querySelector('.hero');
const water = createWater(document.querySelector('.water'));
const rail = new Map(Array.from(document.querySelectorAll('.rail a'), link => [link.hash, link]));
const chapters = [...document.querySelectorAll('.chapters section')];
let reading = false;
let active;

function syncMotion() {
  motion.hidden = reduced.matches;
  label(motion, paused() ? 'Play animation' : 'Pause animation');
  water.setActive(!paused() && !document.hidden && !reading);
}

motion.addEventListener('click', () => {
  root.toggleAttribute('data-paused');
  try { localStorage.motion = paused() ? 'off' : 'on'; } catch {}
  syncMotion();
});
reduced.addEventListener('change', syncMotion);
document.addEventListener('visibilitychange', syncMotion);
syncMotion();

function onScroll() {
  const inText = hero.getBoundingClientRect().bottom < innerHeight * .62;
  if (reading !== inText) {
    reading = inText;
    document.body.classList.toggle('reading-mode', reading);
    syncMotion();
  }
  if (!inText) return;
  // Match anchors by heading rather than assuming the rail mirrors every section.
  let current = chapters[0];
  for (const chapter of chapters) {
    if (chapter.getBoundingClientRect().top >= innerHeight * .38) break;
    current = chapter;
  }
  const link = rail.get('#' + current?.querySelector('h2')?.id);
  if (link !== active) {
    active?.removeAttribute('aria-current');
    link?.setAttribute('aria-current', 'location');
    active = link;
  }
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
onScroll();
if ('IntersectionObserver' in window) {
  const reveal = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      if (!paused()) target.classList.add('enter');
      reveal.unobserve(target);
    }
  });
  chapters.forEach(section => reveal.observe(section));
}

// Restrict drawing to a shallow strip of sea. Each wave crest catches light
// briefly. Pointer taps emit short-lived concentric ripples in perspective.
function createWater(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { setActive() {} };
  let width, height, frame, last = 0;
  const ripples = [];
  const crests = Array.from({ length: 175 }, () => ({
    x: Math.random(), depth: Math.random() ** 2, phase: Math.random() * 6.28,
    rate: 1.1 + Math.random() * 2.6
  }));

  function size() {
    width = canvas.width = canvas.clientWidth;
    height = canvas.height = canvas.clientHeight;
  }

  function paint(now) {
    frame = requestAnimationFrame(paint);
    if (now - last < 40) return;
    last = now;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = ctx.strokeStyle = 'white';
    const time = now / 1000;
    const opacity = isDark() ? .5 : .8;
    for (const {x, depth, phase, rate} of crests) {
      const glint = Math.sin(time * rate + phase);
      if (glint < .76) continue;
      const strength = (glint - .76) / .24;
      ctx.globalAlpha = strength * opacity;
      const px = x * width + Math.sin(time + phase) * 6;
      const py = depth * height + Math.cos(time * rate) * (1 + depth * 3);
      const radius = (1 + depth * 3) * strength;
      ctx.beginPath();
      ctx.ellipse(px, py, radius * 1.5, .4 + radius * .18, 0, 0, 2 * Math.PI);
      ctx.fill();
    }
    while (ripples.length && now - ripples[0].start > 2000) ripples.shift();
    for (const {x, y, start} of ripples) {
      const t = (now - start) / 2000;
      for (let k = 0; k < 3; k++) {
        const r = 140 * Math.sqrt(Math.max(0, t - k * .08));
        if (!r) continue;
        ctx.globalAlpha = (1 - t) ** 2 * .84;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * .24, 0, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
  }

  addEventListener('pointerdown', event => {
    if (!frame || event.target.closest('a, button')) return;
    const y = event.clientY - canvas.getBoundingClientRect().top;
    if (y > 0 && ripples.length < 8) ripples.push({ x: event.clientX, y, start: performance.now() });
  });
  addEventListener('resize', () => { if (frame) size(); });
  return {
    setActive(run) {
      if (run && !frame) {
        size();
        frame = requestAnimationFrame(paint);
      } else if (!run && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
        ripples.length = 0;
        ctx.clearRect(0, 0, width, height);
      }
    }
  };
}
