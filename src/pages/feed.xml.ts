import type { APIRoute } from 'astro';
import { site, author } from '../data/site';
import { published, publishedStories, xml } from '../lib/archives';

// Keep the Atom feed and stable Jekyll IDs so existing readers don't see
// a fresh copy of every article after the migration.
export const GET: APIRoute = ({ site: origin }) => {
  const url = (path: string) => xml(new URL(path, origin).href);
  const entries = publishedStories.map(post => {
    const href = url(post.url);
    return `  <entry xml:lang="${xml(post.lang)}">
    <id>${href.replace(/\/$/, '')}</id>
    <title>${xml(post.title)}</title>
    <link rel="alternate" type="text/html" href="${href}" hreflang="${xml(post.lang)}" />
    ${post.translation ? `<link rel="alternate" type="text/html" href="${url(post.translation)}" hreflang="zh-CN" />` : ''}
    <published>${post.date.toISOString()}</published>
    <updated>${(post.updated ?? post.date).toISOString()}</updated>
    <summary>${xml(post.summary)}</summary>
    ${post.tags.map(tag => `<category term="${xml(tag)}" />`).join('\n    ')}
  </entry>`;
  });
  const updated = published.reduce((latest, post) => {
    const modified = post.updated ?? post.date;
    return modified > latest ? modified : latest;
  }, new Date(0));
  return new Response(`<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>${url('/feed.xml')}</id>
  <link rel="self" type="application/atom+xml" href="${url('/feed.xml')}" />
  <link rel="alternate" type="text/html" href="${url('/')}" />
  <title>${xml(site.title)}</title>
  <subtitle>${xml(site.description)}</subtitle>
  <updated>${updated.toISOString()}</updated>
  <author><name>${xml(author.name)}</name><email>${xml(author.email)}</email></author>
${entries.join('\n')}
</feed>\n`, { headers: { 'Content-Type': 'application/atom+xml; charset=utf-8' } });
};
