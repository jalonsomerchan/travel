import { onRequestGet } from '../functions/api/stay22.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/stay22' && request.method === 'GET') {
      return onRequestGet({ request, env });
    }

    return env.ASSETS.fetch(request);
  },
};
