import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const schema = z.object({
  title: z.string().min(1),
  section: z.string().default('Technology'),
  lang: z.enum(['en', 'zh-CN']),
  summary: z.string().default(''),
  date: z.coerce.date().optional(),
  updated: z.coerce.date().optional(),
  tags: z.array(z.string()).default([]),
  categories: z.array(z.string()).optional(),
  translation: z.string().optional(),
  permalink: z.string().regex(/^\/(?:[\w-]+\/)+$/).optional(),
  cover: z.string().optional(),
  cover_alt: z.string().optional(),
  show_cover: z.boolean().optional(),
  caption: z.string().optional(),
  feedback: z.literal('email').optional(),
  discussion: z.url({ protocol: /^https$/ }).optional(),
  math: z.boolean().optional(),
  toc: z.boolean().optional(),
  starred: z.boolean().optional(),
  studio: z.boolean().optional(),
});

const preview = process.env.COASTAL_DRAFTS === '1';
const pattern = '*/{zh,en}.{md,mdx}';
export const collections = {
  blog: defineCollection({
    loader: glob({
      base: '.',
      pattern: ['src/content/blog/' + pattern, ...(preview ? ['drafts/' + pattern] : [])],
      generateId: ({ entry }) => entry.replace(/\.mdx?$/, ''),
    }),
    schema,
  }),
};
