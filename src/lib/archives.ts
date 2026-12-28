import { site } from '../data/site';
import { posts, preview } from './posts';

// Studio is a local specimen, never an article. The public indexes are
// deliberately independent of preview mode, even on the draft server.
export const published = posts.filter(post => !post.draft && !post.studio);
// Keep one English-first listing, but index both languages for search and tags.
const byUrl = new Map(posts.map(post => [post.url, post]));
export const stories = (preview ? posts : published)
  .filter(post => !post.translation || post.lang === 'en')
  .map(post => {
    const alternate = post.translation ? byUrl.get(post.translation) : undefined;
    return {
      ...post,
      tags: [...new Set([...post.tags, ...(alternate?.tags ?? [])])],
      translatedText: alternate ? [alternate.title, alternate.summary].join(' ') : '',
    };
  });
export const publishedStories = stories.filter(post => !post.draft);

export const pages = [
  { url: '/', title: site.title },
  { url: '/blog/', title: 'Blog posts' },
  { url: '/categories/', title: 'Posts by Category' },
  { url: '/collection-archive/', title: 'Posts by Collection' },
  { url: '/page-archive/', title: 'Page Archive' },
  { url: '/publications/', title: 'Publications' },
  { url: '/sitemap/', title: 'Sitemap' },
  { url: '/tags/', title: 'Posts by Tags' },
  { url: '/talks/', title: 'Talks and presentations' },
  { url: '/terms/', title: 'Terms and Privacy Policy' },
  { url: '/year-archive/', title: 'Blog posts' },
];

const dateFormat = new Intl.DateTimeFormat('en-US', {
  year: 'numeric', month: 'long', day: '2-digit', timeZone: 'UTC',
});

export const formatDate = (date: Date) => dateFormat.format(date);
export const excerpt = (text: string) => text.length > 210 ? text.slice(0, 207) + '...' : text;

export function xml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}
