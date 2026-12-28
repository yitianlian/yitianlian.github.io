import { readFileSync, writeFileSync } from 'node:fs';
import { load } from 'cheerio';

// Use the finished static HTML, including data tables and step descriptions.
// Readers cannot run our interactive controls or resolve root-relative assets.
export function addFeedContent({ dir }) {
  const file = new URL('feed.xml', dir);
  const feed = load(readFileSync(file, 'utf8'), { xml: true });
  feed('entry').each((_, entry) => {
    const url = new URL(feed(entry).find('link').first().attr('href'));
    const page = new URL(url.pathname.slice(1) + 'index.html', dir);
    const $ = load(readFileSync(page, 'utf8'));
    const body = $('.story-page .prose');
    if (!body.length || $('.byline .draft').length) throw new Error('Invalid feed entry ' + url);
    body.find('script, style, link, [hidden], input, svg, template, .flow-map').remove();
    body.find('button, astro-island, astro-slot').each((_, node) => $(node).replaceWith($(node).contents()));
    body.find('[href], [src]').each((_, node) => {
      for (const attr of ['href', 'src']) {
        const value = $(node).attr(attr);
        if (value) $(node).attr(attr, new URL(value, url).href);
      }
    });
    const content = feed('<content type="html"/>').attr('xml:base', url.href).text(body.html());
    feed(entry).append(content);
  });
  writeFileSync(file, feed.xml());
}
