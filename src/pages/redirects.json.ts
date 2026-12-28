import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site }) => Response.json({
  '/about/': new URL('/', site),
  '/about.html': new URL('/', site),
  '/wordpress/blog-posts/': new URL('/year-archive/', site),
});
