// Cloudflare Pages middleware: host-aware indexing rules, www -> apex redirects,
// private-surface noindex and Accept: text/markdown negotiation.
// Logic and tests live in tools/edge/site-edge.mjs (npm run test:site-edge).
// Has no effect on GitHub Pages, which serves files only.

import { handleSiteRequest } from '../tools/edge/site-edge.mjs';

export const onRequest = (context) => handleSiteRequest(context.request, () => context.next(), context.env);
