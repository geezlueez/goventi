// Cloudflare Worker entry. /api/* runs the API; everything else is a static file from public/.
// Unknown page paths (like /world or /plan/3) get index.html via single-page-application mode.
import { handle } from './api.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return handle({ request, env, waitUntil: (p) => ctx.waitUntil(p) });
    }
    return env.ASSETS.fetch(request);
  },
};
