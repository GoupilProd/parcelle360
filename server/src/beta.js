import { analyserAnnonce } from './assistant.js';
export { AssistantBudget } from './budget.js';

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/v1/assistant/annonce') return analyserAnnonce(request, env);
    if (pathname === '/health' && request.method === 'GET') {
      return Response.json({ service: 'parcelle360-ia-beta', mode: env.AI_ACCESS_MODE, enabled: env.AI_ENABLED === 'true' && Boolean(env.AI && env.AI_BUDGET && env.AI_RATE_LIMITER), dailyLimit: 15 },
        { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });
    }
    return new Response('Not found', { status: 404 });
  },
};
