import type { APIRoute } from 'astro';
import { talks } from '../data/site';
import { pages, published, xml } from '../lib/archives';

export const GET: APIRoute = ({ site }) => {
  function entry(path: string, modified?: Date) {
    const lastmod = modified ? `<lastmod>${modified.toISOString()}</lastmod>` : '';
    return `  <url><loc>${xml(new URL(path, site).href)}</loc>${lastmod}</url>`;
  }
  const urls = [
    ...published.map(post => entry(post.url, post.updated ?? post.date)),
    ...talks.map(talk => entry(talk.url, new Date(talk.date))),
    ...pages.map(page => entry(page.url)),
  ];
  return new Response(`<?xml version="1.0" encoding="utf-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>\n`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
