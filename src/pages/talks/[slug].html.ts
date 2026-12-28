import type { APIRoute } from 'astro';
import { talks } from '../../data/site';

export function getStaticPaths() {
  return talks.map(talk => ({
    params: { slug: talk.url.split('/')[2] },
    props: { url: talk.url },
  }));
}

export const GET: APIRoute = ({ props, redirect }) => redirect(props.url, 301);
