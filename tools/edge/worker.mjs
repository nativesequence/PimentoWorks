// Cloudflare Workers Static Assets entrypoint for https://pimentoworks.com.
// Reuses the shared host-aware discovery middleware in tools/edge/site-edge.mjs
// (unit-tested by npm run test:site-edge).

import { handleSiteRequest } from './site-edge.mjs';

export default {
  fetch(request, env) {
    return handleSiteRequest(request, () => env.ASSETS.fetch(request), env);
  }
};
