// Cloudflare Workers Static Assets entrypoint for https://pimentoworks.com.
// Reuses the shared host-aware discovery middleware in tools/edge/site-edge.mjs
// (unit-tested by npm run test:site-edge).

import { PUBLIC_ROUTES, SITE } from '../discovery/site.config.mjs';
import { callbackLine } from './callback-line.mjs';
import { handleSiteRequest } from './site-edge.mjs';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin === SITE.origin && url.pathname === '/api/callback-line') return callbackLine(request, env);
    const response = await handleSiteRequest(request, () => env.ASSETS.fetch(request), env);
    const site = request.headers.get('Sec-Fetch-Site');
    if (url.origin === SITE.origin && request.method === 'GET' && response.ok &&
        request.headers.get('Sec-Fetch-Mode') === 'navigate' &&
        (site === 'cross-site' || site === 'none') && request.headers.get('Sec-GPC') !== '1' &&
        PUBLIC_ROUTES.some(route => route.path === url.pathname)) {
      console.log({ event: 'public_landing', page: url.pathname });
    }
    return response;
  }
};
