// The index itself is the search index. No extra request or client-side Markdown.
const search = document.querySelector('.search input');
const sections = document.querySelectorAll('.filters button');
const stories = Array.from(document.querySelectorAll('.story'), link => ({
  link,
  text: (link.textContent + ' ' + link.dataset.search).toLowerCase()
}));
const empty = document.querySelector('.empty');
const url = new URL(location.href);
let selected = url.searchParams.get('section') || '';
if (![...sections].some(item => item.dataset.section === selected)) selected = '';

function filter() {
  const query = search.value.trim().toLowerCase();
  for (const item of sections) item.setAttribute('aria-pressed', item.dataset.section === selected);
  for (const {link, text} of stories) {
    link.hidden = (selected && link.dataset.section !== selected) || !text.includes(query);
  }
  empty.hidden = stories.some(({link}) => !link.hidden);
  for (const [key, value] of [['section', selected], ['q', search.value.trim()]]) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href !== location.href) history.replaceState(null, '', url);
}

search.parentElement.hidden = false;
search.value = url.searchParams.get('q') || '';
search.addEventListener('input', filter);
for (const item of sections) {
  item.parentElement.hidden = false;
  item.addEventListener('click', () => {
    selected = item.dataset.section;
    filter();
  });
}
filter();
