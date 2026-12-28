const chinese = document.documentElement.lang.startsWith("zh");
const prose = document.querySelector('.prose');
const outline = document.querySelector('.outline');
const headings = prose.querySelectorAll('h2[id]:not(.sr-only), h3[id]');

// Keep short pieces uncluttered. On narrow screens the outline folds away.
if (outline && headings.length >= 3) {
  const list = outline.querySelector('ol');
  const details = outline.querySelector('details');
  const wide = matchMedia('(min-width: 1320px)');
  for (const heading of headings) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.textContent = heading.textContent;
    link.href = '#' + encodeURIComponent(heading.id);
    if (heading.tagName === 'H3') item.className = 'subheading';
    item.append(link);
    list.append(item);
  }
  // Follow the reading position without changing the URL or taking focus.
  const links = [...list.querySelectorAll('a')];
  let current;
  function highlightSection() {
    const index = [...headings].findLastIndex(h => h.getBoundingClientRect().top <= innerHeight * .3);
    const next = links[Math.max(0, index)];
    if (next === current) return;
    current?.removeAttribute('aria-current');
    current = next;
    current.setAttribute('aria-current', 'location');
    if (wide.matches && details.open) {
      const bounds = outline.getBoundingClientRect();
      const row = current.getBoundingClientRect();
      if (row.bottom > bounds.bottom || row.top < bounds.top) outline.scrollTop += row.top - bounds.top - 50;
    }
  }
  details.open = wide.matches;
  addEventListener('scroll', highlightSection, { passive: true });
  highlightSection();
  wide.addEventListener('change', () => { details.open = wide.matches; });
  outline.hidden = false;
}

// A closed disclosure has no measurable width until the reader opens it.
const codeWidths = window.ResizeObserver && new ResizeObserver(entries => {
  for (const {target} of entries) {
    if (target.scrollWidth > target.clientWidth) target.tabIndex = 0;
    else target.removeAttribute('tabindex');
  }
});
for (const pre of prose.querySelectorAll('pre')) {
  if (codeWidths) codeWidths.observe(pre);
  else pre.tabIndex = 0;
  const code = pre.querySelector('code');
  if (!code || !navigator.clipboard?.writeText) continue;
  const block = document.createElement('div');
  block.className = 'code-block';
  const language = pre.dataset.language || pre.closest('[class*="language-"]')?.className.match(/language-([^ ]+)/)?.[1];
  const controls = document.createElement('div');
  controls.textContent = language || 'Code';
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.textContent = chinese ? '复制' : 'Copy';
  copy.setAttribute('aria-live', 'polite');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      copy.textContent = chinese ? '已复制' : 'Copied';
    } catch {
      copy.textContent = chinese ? '请手动复制' : 'Select code to copy';
      window.getSelection()?.selectAllChildren(code);
    }
    setTimeout(() => { copy.textContent = chinese ? '复制' : 'Copy'; }, 1800);
  });
  controls.append(copy);
  pre.replaceWith(block);
  block.append(controls, pre);
}

const reader = document.querySelector('.reader');
const article = document.querySelector('.story-page');
reader.hidden = false;
for (const group of reader.querySelectorAll('[data-pref]')) {
  const key = group.dataset.pref;
  const buttons = [...group.querySelectorAll('button')];
  function choose(value) {
    article.dataset[key] = value;
    for (const button of buttons) button.setAttribute('aria-pressed', button.value === value);
  }
  let saved;
  try { saved = localStorage.getItem('reading.' + key); } catch {}
  choose(buttons.some(b => b.value === saved) ? saved : 'default');
  for (const button of buttons) button.onclick = () => {
    choose(button.value);
    try { localStorage.setItem('reading.' + key, button.value); } catch {}
  };
}
document.addEventListener('pointerdown', event => {
  if (!reader.contains(event.target)) reader.open = false;
});
reader.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    reader.open = false;
    reader.querySelector('summary').focus();
  }
});

// Only opt-in, flat tables reorder. The third click restores the author's order.
for (const table of prose.querySelectorAll('table.sortable, [data-sortable] table')) {
  table.classList.add('sortable');
  const body = table.tBodies[0];
  const header = table.tHead?.rows[0];
  if (!body || !header || table.querySelector('[colspan],[rowspan]')) continue;
  const rows = [...body.rows];
  const collator = new Intl.Collator(document.documentElement.lang, { numeric: true });
  for (const cell of header.cells) {
    const value = row => row.cells[cell.cellIndex]?.textContent.trim() || '';
    const missing = v => ['', '—', '–', 'N/A'].includes(v);
    const number = v => Number(v.replaceAll(',', '').replace(/%$/, '').replace('−', '-'));
    const numeric = rows.every(r => missing(value(r)) || Number.isFinite(number(value(r))));
    const button = document.createElement('button');
    button.type = 'button';
    button.append(...cell.childNodes);
    cell.append(button);
    button.addEventListener('click', () => {
      const last = cell.getAttribute('aria-sort');
      for (const other of header.cells) other.removeAttribute('aria-sort');
      if (last === 'descending') return body.append(...rows);
      const direction = last === 'ascending' ? -1 : 1;
      cell.setAttribute('aria-sort', direction === 1 ? 'ascending' : 'descending');
      body.append(...[...rows].sort((a,b) => {
        const x = value(a), y = value(b);
        if (missing(x) || missing(y)) return Number(missing(x)) - Number(missing(y));
        return direction * (numeric ? number(x) - number(y) : collator.compare(x,y));
      }));
    });
  }
}

if (article.querySelector('img')) import('./figures.js');
