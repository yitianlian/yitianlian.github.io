import { getCollection, type CollectionEntry } from 'astro:content';

export const preview = process.env.COASTAL_DRAFTS === '1';

export function slugify(text: string) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
}

type Entry = CollectionEntry<'blog'>;
export type Post = Entry['data'] & {
  entry: Entry;
  date: Date;
  slug: string;
  url: string;
  minutes: number;
  draft: boolean;
};

const entries = await getCollection('blog');
const draftDate = new Date();
const articles = entries.map((entry): Post => {
  const { data, id, body = '' } = entry;
  const draft = id.startsWith('drafts/');
  const [slug, locale] = id.split('/').slice(-2);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !data.lang.startsWith(locale))
    throw new Error('Invalid slug or language: ' + id);
  if (!draft && (!data.date || data.studio)) throw new Error('Invalid publication: ' + id);
  if (draft && !preview) throw new Error('Draft in production: ' + id);
  const url = data.permalink ?? '/blog/' + slug + (locale === 'en' ? '-en/' : '/');
  const prose = body.replace(/^(?:import |export |<).*$/gm, '').replace(/```[\s\S]*?```/g, '').replace(/\]\([^)]+\)/g, ']');
  const han = prose.match(/\p{Script=Han}/gu)?.length ?? 0;
  const words = prose.match(/[a-zA-Z0-9_]+/g)?.length ?? 0;
  const minutes = Math.ceil(han / 400 + words / 160);
  return { ...data, entry, draft, slug, url, date: data.date ?? draftDate, minutes };
});
if (new Set(articles.map(p => p.url)).size !== articles.length)
  throw new Error('Duplicate article URL');
for (const post of articles) {
  const pairId = post.entry.id.replace(/(zh|en)$/, post.lang === 'en' ? 'zh' : 'en');
  const other = articles.find(p => p.entry.id === pairId);
  if (post.translation && post.translation !== other?.url)
    throw new Error('Translation mismatch: ' + post.entry.id);
  if (other) post.translation = other.url;
}

export const studio = articles.find(post => post.studio);
export const posts = articles.filter(post => !post.studio)
  .sort((a, b) => b.date.getTime() - a.date.getTime() || a.slug.localeCompare(b.slug) || b.lang.localeCompare(a.lang));
