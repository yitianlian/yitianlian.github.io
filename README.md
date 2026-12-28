# Chengxing Xie

[Academic homepage and blog](https://yitianlian.github.io/). Astro generates static HTML. MDX articles can use Astro components, SVG and optional React islands. No Ruby or database is required.

## Local development

Use Node 24 (see .nvmrc) and npm. Run `npm ci`, then `npm run dev` for the public site. Use `npm run drafts` to include local drafts on http://localhost:4784/blog/. Restart the preview after adding media. Don't expose the development server to the public.

- Edit the profile, navigation and talks in `src/data/site.ts`, the homepage in `src/data/biography.mdx` and the shared publication list in `src/data/papers.md`.
- Edit the page shell in `src/layouts/Base.astro` and article layout in `src/layouts/Article.astro`. Assets in `public/` are copied verbatim. Keep private sources out of that directory.
- Each post has a directory in `src/content/blog/`. Historical posts keep their original permalink. New posts have a Chinese and an English version. The language switch and alternate links follow the pair automatically.

## Writing

```sh
npm run post -- technology my-slug "标题"
# Or import a Markdown source under a different, unused slug
npm run import -- note my-note /absolute/path/to/source.md
npm run check -- --drafts
```

Use technology, humanities or note. Complete both titles, summaries and bodies under `drafts/<slug>/`. Put local images under `media/` there and link them as `/_draft_media/<slug>/filename.webp`. Keep drafts backed up separately. Imported Markdown stays in .md files. MDX evaluates code, so review external material before converting it.

For interactive posts, share numeric data between translations and keep the surrounding prose and labels in the appropriate language. In a trusted .mdx file, import a component after the metadata and leave blank lines around its invocation.

```mdx
import Chart from '@components/Chart.astro'
import measurements from './measurements.json'

<Chart chart={measurements} />
```

Charts accept a title, axis, unit, labels, type (line or bar), source and 1–4 series with names and numeric values. Use null for missing points. The chart starts as a data table. Use Architecture for a step-by-step diagram, Figure for images, Hotspots for annotations, Compare and Switcher for image comparisons. Use a React component with `client:visible` for a custom interactive experiment. Supply a meaningful static state. Inline math uses single dollars and display math uses double dollars on separate lines.

Run `npm run post -- ready my-slug` only when both versions are ready to move into the public source tree. Optionally append YYYY-MM-DD. This moves the article folder, shared data, code and referenced images locally. Run `npm run release:check -- my-slug` to verify both public URLs, language links, indexes and feed before publishing. No writing command performs a Git operation.

## Checks and deployment

- `npm run typecheck` checks Astro/TypeScript. `npm run check` runs the authoring tests, builds dist and validates internal references, archive entries, the Atom feed and sitemap.
- `npm run check -- --drafts` writes to local/draft-site. With Python Playwright and Chromium installed, `npm run check:ui` exercises the resulting pages offline. The interactive studio is available only when its local specimen is present.
- GitHub Pages must use **GitHub Actions** as its build source for the Astro migration. The workflow validates changes and deploys only dist on master. Never publish the repository root as a static artifact.

Originally based on Academic Pages and Minimal Mistakes. See LICENSE and the SIL Open Font Licenses under public/assets/fonts.
