import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { author } from './author.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'coastal-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = name => join(root, name);
  const write = (name, data) => writeFileSync(path(name), data);
  const read = name => readFileSync(path(name), 'utf8');
  const run = (...args) => author(root, args);
  mkdirSync(path('external'));
  function ingest(text, ...args) {
    write('external/文章.md', text);
    try {
      return run('import', 'technology', 'example', path('external/文章.md'), ...args);
    } finally {
      assert.equal(read('external/文章.md'), text);
    }
  }
  const complete = name => write('drafts/example/' + name, read('drafts/example/' + name)
    .replace('[Translate] ', '').replace('[待翻译] ', '').replace(/^summary: .*$/m, 'summary: Synopsis') + 'Body.  \n');
  const ready = (date = '2024-02-29') => run('post', 'ready', 'example', date);
  return { path, write, read, run, ingest, complete, ready };
}

const png = Buffer.from('\x89PNG\r\n\x1a\n', 'latin1');
const published = 'src/content/blog/example/';
const front = text => parse(text.split('---\n')[1]);

test('scaffold bilingual drafts, reject placeholders and preserve shared files', t => {
  const { path, run, write, read, ready, complete } = fixture(t);
  const title = '中文标题: "hello" # \\path';
  run('post', 'technology', 'example', title);
  assert.equal(front(read('drafts/example/zh.mdx')).title, title);
  assert.equal(front(read('drafts/example/en.mdx')).lang, 'en');
  assert.throws(() => run('post', 'technology', 'example', 'Other'));
  assert.throws(() => run('post', 'technology', 'example-en', 'Other'));
  assert.throws(() => ready());
  complete('zh.mdx');
  assert.throws(() => ready());
  complete('en.mdx');
  write('drafts/example/zh.mdx', read('drafts/example/zh.mdx').replace('---\n', '---\n# Keep this comment\ndate: 1999-01-01\n'));
  write('drafts/example/labels.zh.json', '{"id":"test"}');
  write('drafts/example/Plot.tsx', 'export default function Plot() { return null }');
  for (const date of ['2023-02-29', '2025-1-01', 'bad']) assert.throws(() => ready(date));
  ready();
  assert.equal(front(read(published + 'zh.mdx')).date, '2024-02-29');
  assert.match(read(published + 'zh.mdx'), /Keep this comment/);
  assert.equal(read(published + 'labels.zh.json'), '{"id":"test"}');
  assert.match(read(published + 'Plot.tsx'), /Plot/);
  assert.ok(!existsSync(path('drafts/example')));
  assert.throws(() => run('post', 'note', 'example', 'Other'));
});

test('validate slug, kind, title and symlinked directories', t => {
  const { run, path } = fixture(t);
  for (const args of [['note','../oops','OK'], ['note','a--b','OK'], ['note','studio','OK'],
    ['humanities','a','\n'], ['technology','b','title\ntags: []'], ['unknown','test','Title']]) {
    assert.throws(() => run('post', ...args));
  }
  symlinkSync(path('external'), path('drafts'));
  assert.throws(() => run('post', 'note', 'example', 'Title'));
  assert.ok(!existsSync(path('external/example')));
});

test('import plain Markdown, strip routing, deduplicate and promote cover and image', t => {
  const { path, write, read, ingest, ready, complete } = fixture(t);
  write('external/图 1.png', png);
  ingest('---\ntitle: 示例\nlang: zh-CN\ntags: [测试]\nlayout: hidden\npermalink: /other/\ndate: 1999-01-01\ndescription: 引言\ncover: "./图 1.png"\n---\n# 示例\n\n![图](图%201.png "标题")\n');
  const md = read('drafts/example/zh.md');
  assert.deepEqual(front(md), { title: '示例', lang: 'zh-CN', tags: ['测试'], section: 'Technology', summary: '引言', cover: '/_draft_media/example/figure-1.png' });
  assert.ok(!md.includes('# 示例'));
  assert.ok(md.includes('![图](/_draft_media/example/figure-1.png "标题")'));
  assert.deepEqual(readdirSync(path('drafts/example/media')), ['figure-1.png']);
  assert.throws(() => ingest('# New title'));
  complete('en.mdx');
  ready();
  const post = read(published + 'zh.md');
  assert.ok(!post.includes('_draft_media'));
  assert.ok(post.includes('/images/posts/example/figure-1.png'));
  assert.deepEqual(readFileSync(path('public/images/posts/example/figure-1.png')), png);
});

test('keep code, expressions, hard breaks, remote images and distinct headings', t => {
  const { ingest, read } = fixture(t);
  const body = ['[test](https://example.com)  ', '{danger()}', '- [x] ~~done~~', '',
    '~~~html', '<script>x</script>', '![img](missing.png)', '~~~', '',
    '![External](https://example.invalid/image.jpg)', ''].join('\n');
  ingest('Another heading\n=======\n\n## Subheading\n\n' + body, 'Custom title');
  const md = read('drafts/example/en.md');
  assert.ok(md.includes('## Another heading\n\n### Subheading'));
  assert.ok(md.endsWith(body));
});

test('reject unsafe or ambiguous inputs before writing a draft', t => {
  const { write, path, ingest } = fixture(t);
  write('outside.png', png);
  write('external/fake.jpg', 'wrong header');
  symlinkSync(path('outside.png'), path('external/link.png'));
  for (const source of ['![missing](missing.png)', '![](../outside.png)', '![](link.png)', '![](fake.jpg)',
    '![](file:///outside.png)', '<script>alert(1)</script>', '[link](javascript:test)', '[link](java&#x73;cript:test)',
    'text\n{: onclick="x"}', '![ref][one]\n\n[one]: foo.png', '<img src="none"/>']) {
    assert.throws(() => ingest('# Title\n\n' + source), source);
    assert.ok(!existsSync(path('drafts/example')));
  }
  assert.throws(() => ingest('No heading'));
  assert.throws(() => ingest('---\ntitle: missing close'));
});

test('missing and unrelated assets, linked files, and destination conflicts preserve original draft', t => {
  const { path, write, read, ingest, ready, complete } = fixture(t);
  write('external/image.png', png);
  ingest('# Picture\n\n![figure](image.png)');
  complete('zh.mdx');
  complete('en.md');
  const draft = read('drafts/example/en.md');
  write('drafts/example/media/extra.png', png);
  assert.throws(() => ready(), /unreferenced/);
  rmSync(path('drafts/example/media/extra.png'));
  symlinkSync(path('external/文章.md'), path('drafts/example/files.ts'));
  assert.throws(() => ready(), /regular file/);
  rmSync(path('drafts/example/files.ts'));
  symlinkSync(path('external'), path('public'));
  assert.throws(() => ready(), /Unsafe directory/);
  unlinkSync(path('public'));
  rmSync(path('drafts/example/media/figure-1.png'));
  assert.throws(() => ready(), /Missing media/);
  assert.equal(read('drafts/example/en.md'), draft);
  assert.ok(!existsSync(path(published)));
});
