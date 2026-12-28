// Native controls, with ordinary figures and captions as the no-script fallback.
const root = document.documentElement;
const article = document.querySelector('.story-page');
const zh = root.lang.startsWith('zh');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const animate = () => !reduced.matches && !root.hasAttribute('data-paused');

const variants = [...article.querySelectorAll('img[data-night]')].map(img => [img, img.getAttribute('src')]);
if (variants.length) {
  function updateImages() {
    for (const [img, src] of variants) img.src = root.dataset.theme === 'dark' ? img.dataset.night : src;
  }
  new MutationObserver(updateImages).observe(root, {attributes: true, attributeFilter: ['data-theme']});
  updateImages();
}

for (const group of article.querySelectorAll('.visual-switch')) {
  const controls = group.querySelector('.segment');
  const frames = [...group.querySelectorAll('figure')];
  const tabs = [...controls.children];
  if (!frames.length || frames.length !== tabs.length) continue;
  function select(index) {
    frames.forEach((frame,i) => {
      frame.hidden = i !== index;
      tabs[i].setAttribute('aria-pressed', i === index);
    });
  }
  let requested = Math.max(0, tabs.findIndex(tab => tab.dataset.label === group.dataset.initial));
  select(requested);
  controls.hidden = false;
  tabs.forEach((button, i) => {
    button.addEventListener('click', async () => {
      requested = i;
      const img = frames[i].querySelector('img');
      img.loading = 'eager';
      group.setAttribute('aria-busy', 'true');
      // On slow networks, the latest choice wins. Keep the previous image visible until then.
      try { await img.decode(); } catch { /* the alt text still identifies a missing frame */ }
      if (requested !== i) return;
      group.removeAttribute('aria-busy');
      select(i);
      if (animate() && group.dataset.motion !== 'none') {
        frames[i].animate([{opacity:.46},{opacity:1}], {duration:240, easing:'ease-out'});
      }
    });
  });
}

for (const region of article.querySelectorAll('.comparison')) {
  const slider = region.querySelector('input');
  const labels = [...region.querySelectorAll('span')].map(el => el.textContent);
  if (labels.length !== 2) continue;
  const update = () => {
    region.style.setProperty('--split', slider.value + '%');
    slider.setAttribute('aria-valuetext', labels[0] + ' ' + slider.value + '%, ' + labels[1] + ' ' + (100 - slider.value) + '%');
  };
  slider.hidden = false;
  slider.addEventListener('input', update);
  update();
  region.classList.add('active');
}

// The numbered controls and native disclosures share a single state.
article.querySelectorAll('.annotated').forEach((map, index) => {
  const notes = [...map.querySelectorAll(':scope > details')];
  map.querySelectorAll('.pin-surface button').forEach((pin, i) => {
    const note = notes[i];
    note.id = `figure-note-${index}-${i}`;
    pin.hidden = false;
    pin.setAttribute('aria-controls', note.id);
    pin.setAttribute('aria-expanded', note.open);
    pin.onclick = () => { note.open = !note.open; };
    note.ontoggle = () => {
      pin.setAttribute('aria-expanded', note.open);
      if (note.open) for (const other of notes) if (other !== note) other.open = false;
    };
  });
});

// A single dialog for all full-size views. The native dialog owns focus and Escape.
const viewer = document.createElement('dialog');
viewer.className = 'image-viewer';
viewer.setAttribute('aria-label', zh ? '图片预览' : 'Image preview');
viewer.innerHTML = '<form method="dialog"><button type="button" aria-pressed="false"></button><button value="close">×</button></form><div><img alt=""></div><p></p>';
const [zoom, close] = viewer.querySelectorAll('button');
const full = viewer.querySelector('img');
const viewport = viewer.querySelector('div');
close.setAttribute('aria-label', zh ? '关闭' : 'Close');
function magnify(large) {
  zoom.setAttribute('aria-pressed', large);
  zoom.textContent = large ? (zh ? '适应窗口' : 'Fit') : (zh ? '放大' : 'Zoom in');
  viewer.classList.toggle('large', large);
  viewport.scrollTo((viewport.scrollWidth - viewport.clientWidth) / 2, (viewport.scrollHeight - viewport.clientHeight) / 2);
}
zoom.onclick = () => magnify(!viewer.classList.contains('large'));
full.onclick = zoom.onclick;
viewer.onclick = event => {
  if (event.target === viewer || event.target === viewport) viewer.close();
};
viewer.onclose = () => full.removeAttribute('src');

if (typeof viewer.showModal === 'function') {
  document.body.append(viewer);
  for (const img of article.querySelectorAll('img')) {
    if (img.closest('a, button, .comparison, .pin-surface, [data-static], .article-chart') || !img.alt) continue;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'enlarge';
    trigger.setAttribute('aria-label', (zh ? '查看大图，' : 'Enlarge ') + img.alt);
    trigger.setAttribute('aria-haspopup', 'dialog');
    img.replaceWith(trigger);
    trigger.append(img);
    trigger.onclick = () => {
      full.src = img.currentSrc || img.src;
      full.alt = img.alt;
      viewer.querySelector('p').textContent = img.closest('figure')?.querySelector('figcaption')?.textContent.trim() || img.alt;
      viewer.showModal();
      magnify(false);
    };
  }
}

if ('IntersectionObserver' in window) {
  const reveal = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      reveal.unobserve(target);
      if (animate()) target.classList.add('in-view');
    }
  });
  article.querySelectorAll('.plate[data-motion="reveal"]').forEach(plate => reveal.observe(plate));
}
