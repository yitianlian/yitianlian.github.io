// Keep the entire site usable with CSS alone. Enhance controls once the DOM is ready.
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const theme = document.querySelector('.theme');
const isDark = () => root.dataset.theme === 'dark';
const paused = () => reduced.matches || root.hasAttribute('data-paused');

function label(button, text) {
  button.title = text;
  button.setAttribute('aria-label', text);
}

function syncTheme() {
  label(theme, isDark() ? 'Switch to light mode' : 'Switch to dark mode');
}

theme.hidden = false;
syncTheme();
theme.addEventListener('click', async () => {
  const next = isDark() ? 'light' : 'dark';
  const update = () => {
    root.dataset.theme = next;
    try { localStorage.theme = next; } catch {}
    syncTheme();
  };
  if (document.startViewTransition && !paused()) {
    await document.startViewTransition(update).finished;
  } else {
    update();
  }
});

// Only a mouse previews on hover. Touch and keyboard users toggle directly.
const portrait = document.querySelector('.portrait');
if (portrait) {
  portrait.disabled = false;
  portrait.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') portrait.classList.add('preview');
  });
  portrait.addEventListener('pointerleave', () => portrait.classList.remove('preview'));
  portrait.addEventListener('click', event => {
    if (event.pointerType === 'mouse' && portrait.classList.contains('preview')) return;
    portrait.classList.remove('preview');
    portrait.setAttribute('aria-pressed', portrait.getAttribute('aria-pressed') !== 'true');
  });
}

// Generate a small refraction map for each capsule shape. Only the bevel
// bends the backdrop, so the foreground text never moves or loses focus.
function glassEdges() {
  if (!CSS.supports('backdrop-filter', 'url("#lens")') || !window.ResizeObserver) return;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  document.body.append(svg);

  function drawLens(element, filter) {
    const w = element.offsetWidth;
    const h = element.offsetHeight;
    if (!w || !h) return;
    const map = document.createElement('canvas');
    map.width = w;
    map.height = h;
    const ctx = map.getContext('2d');
    if (!ctx) return;
    const pixels = ctx.createImageData(w, h);
    const radius = Math.min(w, h) / 2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - Math.max(radius, Math.min(x, w - radius));
        const dy = y - Math.max(radius, Math.min(y, h - radius));
        const d = Math.sqrt(dx * dx + dy * dy);
        const strength = Math.max(0, 1 - (radius - d) / 9) ** 2;
        const offset = 4 * (y * w + x);
        pixels.data[offset] = 128 - dx / radius * 126 * strength;
        pixels.data[offset + 1] = 128 - dy / radius * 126 * strength;
        pixels.data[offset + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    filter.firstElementChild.setAttribute('href', map.toDataURL());
    element.style.setProperty('--lens', 'url(#' + filter.id + ')');
  }

  const filters = new Map();
  const observer = new ResizeObserver(entries => {
    for (const {target} of entries) drawLens(target, filters.get(target));
  });
  document.querySelectorAll('.navigation, .identity .contacts a, .theme, .motion').forEach((element, i) => {
    const filter = document.createElementNS(ns, 'filter');
    filter.id = 'lens-' + i;
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    filter.innerHTML = '<feImage x="0%" y="0%" width="100%" height="100%" preserveAspectRatio="none" result="map"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G" scale="27"/>';
    svg.append(filter);
    filters.set(element, filter);
    observer.observe(element);
    element.addEventListener('pointermove', event => {
      if (paused() || event.pointerType !== 'mouse') return;
      const box = element.getBoundingClientRect();
      element.style.setProperty('--light', (event.clientX - box.left) / box.width * 100 + '%');
    });
    element.addEventListener('pointerleave', () => element.style.removeProperty('--light'));
  });
}
if (!paused() && isDark() && !document.body.classList.contains('journal')) {
  if (window.requestIdleCallback) requestIdleCallback(glassEdges);
  else addEventListener('load', glassEdges);
}

export { root, reduced, isDark, paused, label };
