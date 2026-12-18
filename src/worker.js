// Entrada del Worker: Mini App (/), datos en vivo (/api/clima) y bot de Telegram (/telegram).
import base, { fetchWeather, buildAppData } from './index.js';
import page from './app.html';

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/') {
      return new Response(page, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } });
    }
    if (req.method === 'GET' && url.pathname === '/api/clima') {
      try {
        const data = buildAppData(await fetchWeather(7));
        return new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' } });
      } catch (e) {
        return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502, headers: { 'content-type': 'application/json' } });
      }
    }
    return base.fetch(req, env, ctx);
  },
};
