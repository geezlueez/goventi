// Cloudflare Worker entry. /api/* runs the API; everything else is a static file from public/.
// Unknown page paths (like /world or /plan/3) get index.html via single-page-application mode.
import { handle, handleMcpRoute } from './api.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return handle({ request, env, waitUntil: (p) => ctx.waitUntil(p) });
    }
    // The AI connector. AIs post their own pages here with their own key.
    if (url.pathname === '/mcp' || url.pathname.startsWith('/mcp/')) {
      return handleMcpRoute({ request, env });
    }
    // No sign-in by OAuth here: say so plainly instead of serving the app page.
    if (url.pathname.startsWith('/.well-known/oauth')) {
      return new Response(JSON.stringify({ error: 'not_supported' }), { status: 404, headers: { 'content-type': 'application/json' } });
    }
    return env.ASSETS.fetch(request);
  },
};
