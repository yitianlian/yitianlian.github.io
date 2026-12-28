// Local authoring only. External Markdown is never treated as executable MDX.
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';

const sections = new Map([['technology', 'Technology'], ['humanities', 'Humanities'], ['note', 'Notes']]);
const usage = `npm run post -- <technology|humanities|note> <slug> "Title"
npm run import -- <technology|humanities|note> <slug> <source.md> ["Title"]
npm run post -- ready <slug> [YYYY-MM-DD]`;
const markdown = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
const fail = message => { throw new Error(message); };
const today = () => new Date().toLocaleDateString('sv-SE');

function titleLine(title) {
  if (typeof title !== 'string' || !title.trim() || /[\r\n\0]/.test(title)) fail('Supply a one-line title.');
  return title.trim();
}

function readText(path) {
  if (!lstatSync(path).isFile()) fail(`Expected a regular file: ${path}`);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path));
  if (text.includes('\0')) fail('Expected UTF-8 text.');
  return text.replace(/\r\n?/g, '\n');
}

function split(text) {
  if (!text.startsWith('---\n')) return [{}, text];
  const end = /^---[ \t]*(?:\n|$)/m.exec(text.slice(4));
  if (!end) fail('Unclosed YAML front matter.');
  const data = parse(text.slice(4, 4 + end.index), { maxAliasCount: 0 }) ?? {};
  if (typeof data !== 'object' || Array.isArray(data)) fail('Expected a YAML mapping.');
  return [data, text.slice(4 + end.index + end[0].length)];
}

function document(data, body) {
  return '---\n' + stringify(data, { lineWidth: 0 }) + '---\n\n' + body.replace(/^\n+/, '');
}

function image(path) {
  if (!lstatSync(path).isFile()) fail(`Expected a regular image: ${path}`);
  const bytes = readFileSync(path);
  const header = bytes.toString('latin1', 0, 16);
  const type = extname(path).toLowerCase();
  if (!(type === '.png' && header.startsWith('\x89PNG\r\n\x1a\n') ||
        /^\.jpe?g$/.test(type) && header.startsWith('\xff\xd8\xff') ||
        type === '.gif' && /^GIF8[79]a/.test(header) ||
        type === '.webp' && header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP' ||
        type === '.avif' && header.slice(4, 12) === 'ftypavif')) {
    fail(`Unsupported or mismatched image: ${path}`);
  }
  return bytes;
}

function importMarkdown(source, override, slug, section, media) {
  const [fields, body] = split(readText(source));
  const directory = dirname(realpathSync(source));
  const files = new Map();
  function collect(url) {
    if (/^https?:\/\//i.test(url)) {
      console.warn('External image kept as a URL, not downloaded. Review before preview.');
      return url;
    }
    const relative = decodeURIComponent(url.split(/[?#]/)[0]);
    if (!relative || /^(?:\/|\w+:)|\\|(?:^|\/)\.[^/]/.test(relative)) fail('Use a relative image path.');
    const local = resolve(directory, relative);
    const file = realpathSync(local);
    if (local !== file || !file.startsWith(directory + sep)) fail('Image outside the source folder or symlink.');
    if (!files.has(file)) {
      const name = `figure-${files.size + 1}${extname(file).toLowerCase()}`;
      media.set(name, image(file));
      files.set(file, name);
    }
    return `/_draft_media/${slug}/${files.get(file)}`;
  }

  const tree = markdown.parse(body);
  const first = tree.children.find(n => n.type === 'heading' && n.depth === 1);
  const raw = node => body.slice(node.position.start.offset, node.position.end.offset);
  const heading = node => body.slice(node.children[0]?.position.start.offset, node.children.at(-1)?.position.end.offset).trim();
  const title = titleLine(override ?? fields.title ?? (first?.children.length ? heading(first) : undefined));
  const lang = typeof fields.lang === 'string' ? fields.lang : /[\u3400-\u9fff]/u.test(title + body) ? 'zh' : 'en';
  if (!/^(?:en|zh)(?:-|$)/i.test(lang)) fail('Expected a Chinese or English source.');
  const data = {
    title, section, lang: /^en/i.test(lang) ? 'en' : 'zh-CN',
    tags: [fields.tags].flat().filter(tag => typeof tag === 'string'),
    summary: [fields.summary, fields.description].find(value => typeof value === 'string') ?? ''
  };
  for (const key of ['math', 'starred', 'show_cover', 'toc', 'read_time']) {
    if (typeof fields[key] === 'boolean') data[key] = fields[key];
  }
  for (const key of ['cover_alt', 'caption']) if (typeof fields[key] === 'string') data[key] = fields[key];
  if (typeof fields.cover === 'string') data.cover = collect(fields.cover);

  // Apply edits right to left on source offsets. Code, tables and hard breaks stay byte-for-byte.
  const edits = [];
  function inspect(node) {
    if (node.type === 'html' || (node.type === 'text' && /\{:/u.test(node.value))) {
      fail(`Review HTML or inline attributes at line ${node.position.start.line}.`);
    }
    if (node.type === 'link' || node.type === 'definition') {
      const href = node.url.replace(/[\x00-\x20]/g, '');
      if (/^[^/?#]*:/.test(href) && !/^(?:https?:\/\/|mailto:|tel:)/i.test(href)) fail('Use web links only.');
    }
    if (node.type === 'imageReference') fail('Convert reference images to inline ![alt](path).');
    if (node.type === 'image') {
      const target = collect(node.url);
      if (target !== node.url) {
        const match = /^!\[[^\]]*\]\(\s*<?/.exec(raw(node));
        if (!match || !raw(node).startsWith(node.url, match[0].length)) fail('Use an unambiguous inline image path.');
        const start = node.position.start.offset + match[0].length;
        edits.push([start, start + node.url.length, target]);
      }
    }
    node.children?.forEach(inspect);
  }
  inspect(tree);
  let nested = false;
  for (const node of tree.children) {
    if (node.type !== 'heading' || !node.children.length) continue;
    if (node === first && heading(node) === title && !heading(node).includes('](')) {
      edits.push([node.position.start.offset, node.position.end.offset, '']);
    } else if (node.depth === 1 || nested) {
      nested = true;
      if (node.depth === 6) continue;
      edits.push([node.position.start.offset, node.children[0].position.start.offset, '#'.repeat(node.depth + 1) + ' ']);
      if (!raw(node).startsWith('#')) edits.push([node.children.at(-1).position.end.offset, node.position.end.offset, '']);
    }
  }
  let output = body;
  for (const [start, end, text] of edits.sort((a, b) => b[0] - a[0])) {
    output = output.slice(0, start) + text + output.slice(end);
  }
  return { data, body: output };
}

// Refuse linked parents, reserve each destination exclusively and undo only our own writes.
function install(root, groups) {
  const created = [];
  try {
    for (const [dir, entries] of groups) {
      let parent = root;
      for (const segment of dirname(dir).split('/')) {
        parent = join(parent, segment);
        if (!existsSync(parent)) mkdirSync(parent);
        if (!lstatSync(parent).isDirectory()) fail(`Unsafe directory: ${parent}`);
      }
      const path = join(root, dir);
      mkdirSync(path);
      created.push(path);
      for (const [name, text] of entries) writeFileSync(join(path, name), text, { flag: 'wx' });
    }
  } catch (error) {
    for (const path of created.reverse()) rmSync(path, { recursive: true });
    throw error;
  }
}

function promote(root, slug, date, draft, post, assets) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || Number.isNaN(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date) fail('Use a valid YYYY-MM-DD date.');
  if (!lstatSync(join(root, 'drafts')).isDirectory() || !lstatSync(draft).isDirectory()) fail('Unsafe draft directory.');
  const articles = new Map();
  const media = new Map();
  const languages = new Set();
  const prefix = `/_draft_media/${slug}/`;
  const references = new Set();
  for (const name of readdirSync(draft)) {
    const file = join(draft, name);
    if (name === 'media') {
      if (!lstatSync(file).isDirectory()) fail('Unsafe media directory.');
      for (const item of readdirSync(file)) {
        if (!/^[\w-]+\.[\w]+$/.test(item)) fail(`Review media file: ${item}`);
        media.set(item, image(join(file, item)));
      }
      continue;
    }
    const match = /^(zh|en)\.mdx?$/.exec(name);
    if (!match && !/^[\w-]+(?:\.[\w-]+)*\.(?:json|ya?ml|[jt]sx?|css|astro)$/.test(name)) fail(`Review unexpected file: ${name}`);
    let text = readText(file);
    if (match) {
      const lang = match[1];
      const [data, body] = split(text);
      if (languages.has(lang) || data.lang !== (lang === 'zh' ? 'zh-CN' : 'en')) fail(`Check the language of ${name}.`);
      languages.add(lang);
      titleLine(data.title);
      if (!body.trim() || !data.summary?.trim() || data.title.startsWith('[Translate] ') || data.title.startsWith('[待翻译] ')) {
        fail(`Finish the title, summary and article in ${name} before promotion.`);
      }
      // Leave the original author comments, scalar styles and body untouched.
      const header = text.slice(0, text.length - body.length);
      if (Object.hasOwn(data, 'date')) {
        if (!/^date:[^\n]*$/m.test(header)) fail(`Review the date field of ${name}.`);
        text = header.replace(/^date:[^\n]*$/m, 'date: ' + date) + body;
      } else {
        text = '---\ndate: ' + date + '\n' + text.slice(4);
      }
      if (split(text)[0].date !== date) fail(`Review the date field of ${name}.`);
    }
    for (const part of text.split(prefix).slice(1)) references.add(part.match(/^[\w.-]+/)?.[0]);
    text = text.replaceAll(prefix, '/' + assets + '/');
    if (text.includes('/_draft_media/')) fail(`Check draft media paths in ${name}.`);
    articles.set(name, text);
  }
  if (languages.size !== 2) fail('Complete both Chinese and English drafts before promotion.');
  for (const ref of references) if (!media.has(ref)) fail(`Missing media: ${ref}`);
  for (const name of media.keys()) if (!references.has(name)) fail(`Review unreferenced media: ${name}`);
  const groups = [[post, articles]];
  if (media.size) groups.push(['public/' + assets, media]);
  install(root, groups);
  // Never remove a file added by an editor or another process during promotion.
  for (const name of articles.keys()) unlinkSync(join(draft, name));
  for (const name of media.keys()) unlinkSync(join(draft, 'media', name));
  if (existsSync(join(draft, 'media'))) rmdirSync(join(draft, 'media'));
  rmdirSync(draft);
  return `Moved to ${post} locally. Run npm run release:check -- ${slug}.`;
}

export function author(root, [action, kind, slug, ...args]) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug ?? '') || slug === 'studio') fail(usage);
  // The translated route for slug 'example' occupies /blog/example-en/.
  const neighbours = [slug + '-en'];
  if (slug.endsWith('-en')) neighbours.push(slug.slice(0, -3));
  for (const name of neighbours) {
    if (existsSync(join(root, 'drafts', name)) || existsSync(join(root, 'src/content/blog', name))) {
      fail(`Route conflicts with the translation of another article: ${name}`);
    }
  }
  const draft = join(root, 'drafts', slug);
  const post = 'src/content/blog/' + slug;
  const assets = 'images/posts/' + slug;
  if (existsSync(join(root, post)) || existsSync(join(root, 'public', assets))) fail(`Slug in use: ${slug}`);
  if (action === 'post' && kind === 'ready' && args.length <= 1) {
    return promote(root, slug, args[0] ?? today(), draft, post, assets);
  }
  const section = sections.get(kind);
  if (!section || !((action === 'post' && args.length === 1) || (action === 'import' && [1, 2].includes(args.length)))) fail(usage);
  if (existsSync(draft)) fail(`Draft already exists: ${slug}`);
  const media = new Map();
  const { data, body } = action === 'import'
    ? importMarkdown(args[0], args[1], slug, section, media)
    : { data: { title: titleLine(args[0]), section, lang: 'zh-CN', tags: [], summary: '' }, body: '' };
  const zh = data.lang === 'zh-CN';
  const pair = { title: (zh ? '[Translate] ' : '[待翻译] ') + data.title, section, lang: zh ? 'en' : 'zh-CN', tags: data.tags, summary: '' };
  const entries = [
    [(zh ? 'zh' : 'en') + (action === 'import' ? '.md' : '.mdx'), document(data, body)],
    [zh ? 'en.mdx' : 'zh.mdx', document(pair, '')]
  ];
  const groups = [['drafts/' + slug, entries]];
  if (media.size) groups.push(['drafts/' + slug + '/media', media]);
  install(root, groups);
  return `Created drafts/${slug}/ with ${media.size} local images. Edit both languages and preview with npm run drafts.`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(author(fileURLToPath(new URL('../', import.meta.url)), process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
