import { site } from '../data/site';
import { posts, preview } from './posts';

// Studio is a local specimen, never an article. The public indexes are
// deliberately independent of preview mode, even on the draft server.
export const published = posts.filter(post => !post.draft && !post.studio);
export const stories = preview ? posts.filter(post => !post.studio) : published;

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
