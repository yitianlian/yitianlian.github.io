import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { addFeedContent } from './scripts/feed-content.mjs';
import { preparePreview } from './scripts/preview-media.mjs';

const preview = process.env.COASTAL_DRAFTS === '1';
export default defineConfig({
  site: 'https://yitianlian.github.io',
  output: 'static',
  outDir: preview ? './local/draft-site' : './dist',
  publicDir: preview ? preparePreview() : './public',
  cacheDir: preview ? './node_modules/.astro-preview' : './node_modules/.astro',
  integrations: [mdx(), react(), { name: 'full-atom-feed', hooks: { 'astro:build:done': addFeedContent } }],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath],
      rehypePlugins: [[rehypeKatex, { output: 'mathml', strict: 'ignore' }]],
    }),
    shikiConfig: { themes: { light: 'github-light', dark: 'github-dark' }, wrap: false },
  },
  devToolbar: { enabled: false },
});
