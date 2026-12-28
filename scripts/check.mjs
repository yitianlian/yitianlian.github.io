import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { load } from 'cheerio';
import assert from 'node:assert/strict';

const args = process.argv.slice(2);
const preview = args[0] === '--drafts';
const release = args[0] === '--release' && args[1];
assert(!args.length || (preview && args.length === 1) ||
  (release && args.length === 2 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(release)),
  'Use npm run check [-- --drafts] or npm run release:check -- <slug>');
const root = resolve(preview ? 'local/draft-site' : 'dist');
const run = (...cmd) => execFileSync(process.execPath, cmd, {
  stdio: 'inherit', env: { ...process.env, COASTAL_DRAFTS: preview ? '1' : '0' },
});
for (const name of readdirSync('public/assets/js')) if (name.endsWith('.js')) run('--check', 'public/assets/js/' + name);
run('--test', 'scripts/author.test.mjs');
run('node_modules/astro/bin/astro.mjs', 'build');
const origin = 'https://yitianlian.github.io';
const pages = new Map();
const files = readdirSync(root, {recursive:true});
const read = path => readFileSync(join(root, path), 'utf8');
const feed = load(read('feed.xml'), {xml:true});
const sitemap = load(read('sitemap.xml'), {xml:true});
const locations = sitemap('loc').toArray().map(el => sitemap(el).text());
const links = feed('entry link').toArray().map(el => feed(el).attr('href'));
assert(locations.length && links.length, 'Empty feed or sitemap');
assert.equal(feed('entry content').length, feed('entry').length, 'Missing article bodies in feed');
for (const path of files) {
  assert(!/(^|\/)(?:\.agents|drafts|_drafts|SKILL\.md)(\/|$)/.test(path), path);
  if (!preview) assert(!/^(?:_studio|studio|_draft_media)(\/|$)/.test(path), path);
  if (!path.endsWith('.html')) continue;
  const $ = load(read(path));
  const ids = $('[id]').toArray().map(el => $(el).attr('id'));
  assert.equal(new Set(ids).size, ids.length, 'Duplicate ID in ' + path);
  assert.equal($('img:not([alt]),img:not([src]),.katex-error').length, 0, 'Check images/math in ' + path);
  if (!preview) assert.equal($('.draft, [src*="/_draft_media/"], [src*="/_studio/"]').length, 0, path);
  pages.set(path, $);
}
let checked = 0;
function checkUrl(path, ref) {
  const url = new URL(ref, origin + '/' + path.replace(/index\.html$/, ''));
  if (url.origin !== origin) return;
  let name = relative(root, join(root, decodeURIComponent(url.pathname)));
  assert(!name.startsWith('..'), path + ': invalid path ' + ref);
  if (!name || name.endsWith('/') || statSync(join(root, name), { throwIfNoEntry: false })?.isDirectory())
    name = join(name, 'index.html');
  if (!existsSync(join(root, name)) && pages.has(name + '.html')) name += '.html';
  assert(statSync(join(root, name), {throwIfNoEntry:false})?.size, path + ': missing ' + ref);
  if (url.hash && pages.has(name)) {
    const target = pages.get(name);
    assert(target('[id]').toArray().some(el => target(el).attr('id') === decodeURIComponent(url.hash.slice(1))),
      path + ': missing anchor ' + ref);
  }
  checked++;
  return name;
}
for (const ref of [...locations, ...links]) checkUrl('index.html', ref);
for (const [path, $] of pages) {
  for (const attr of ['href', 'src', 'data-night', 'component-url', 'renderer-url']) {
    $('[' + attr + ']').each((_, el) => checkUrl(path, $(el).attr(attr)));
  }
  if (!$('.story-page').length) continue;
  const route = '/' + path.replace(/index\.html$/, '');
  assert.equal($('main h1').length, 1, path);
  assert.equal($('link[rel=canonical]').attr('href'), origin + route, path);
  const translation = $('.lang-switch').attr('href');
  if (translation) {
    const pair = pages.get(checkUrl(path, translation));
    assert.equal(pair('.lang-switch').attr('href'), route, 'Missing reciprocal translation for ' + path);
    assert.equal(pair('html').attr('lang'), $('.lang-switch').attr('hreflang'), path);
  }
  const privatePage = !!$('.draft,.specimen-label').length;
  for (const list of [locations, links]) assert.equal(list.includes(origin + route), !privatePage, path);
  if ($('.specimen-label').length) continue;
  const primary = !translation || $('html').attr('lang') === 'en';
  const blog = pages.get('blog/index.html');
  const archive = pages.get('year-archive/index.html');
  for (const rows of [blog('.story-link'), archive('.entry-title')]) {
    assert.equal(rows.toArray().filter(el => el.attribs.href === route).length, Number(primary), 'Listing: ' + route);
  }
  if (translation && primary) {
    if (!privatePage) {
      const entry = feed('entry').filter((_, el) => feed(el).find('link').first().attr('href') === origin + route);
      assert.equal(entry.length, 1);
      assert.equal(entry.find('[hreflang="zh-CN"]').attr('href'), origin + translation);
    }
    const row = blog('.story-link').filter((_, el) => blog(el).attr('href') === route).closest('.story');
    assert.equal(row.find('[hreflang="zh-CN"]').attr('href'), translation);
    assert.equal(row.find('[hreflang="en"]').attr('href'), route);
  }
}
if (release) {
  assert(!existsSync('drafts/' + release), 'Draft still present');
  for (const suffix of ['', '-en']) {
    const page = pages.get('blog/' + release + suffix + '/index.html');
    assert(page && page('.lang-switch').length === 1, 'Missing bilingual release: ' + release);
  }
}
console.log('Verified ' + pages.size + ' HTML pages and ' + checked + ' local references in ' + root);
