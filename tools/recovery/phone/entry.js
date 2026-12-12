export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/health' && request.method === 'GET') return health(env);
    if (
      pathname === '/api/health' &&
      request.method === 'POST' &&
      request.headers.get('X-Check') === 'storage'
    )
      return health(env, fetch, 'roundtrip');
    if (pathname === '/api/recovery') return gateway(request, env);
    if (pathname === '/api/callback-line') {
      if (!request.headers.get('oai-authenticated-user-id'))
        return reply(401, { error: 'Sign in again to refresh.' });
      return callbackLine(request, env);
    }
    const file = assets[pathname === '/' ? '/index.html' : pathname];
    if (!file || !['GET', 'HEAD'].includes(request.method)) return new Response('Not found', { status: 404 });
    const body = request.method === 'HEAD' ? null : Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0));
    return new Response(body, {
      headers: {
        'Content-Type': file.mime,
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'private, no-store'
      }
    });
  }
};
