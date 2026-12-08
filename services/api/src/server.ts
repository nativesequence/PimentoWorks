import http from 'node:http';
import { createSeededStore } from './seed.ts';
import { handleApiRequest } from './router.ts';

const PORT = Number(process.env.PORT || 8787);
const store = createSeededStore();

const server = http.createServer(async (req, res) => {
  const origin = `http://${req.headers.host || '127.0.0.1:' + PORT}`;
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const body = chunks.length ? Buffer.concat(chunks) : undefined;

  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (typeof v === 'string') headers.set(k, v);
    else if (Array.isArray(v)) headers.set(k, v.join(', '));
  }

  const webReq = new Request(new URL(req.url || '/', origin), {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body
  });

  const webRes = await handleApiRequest(webReq, store, process.env.STUDIO_SIGNING_SECRET);
  res.writeHead(webRes.status, Object.fromEntries(webRes.headers.entries()));
  const text = await webRes.text();
  res.end(text);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Pimento Works Platform API listening on http://127.0.0.1:${PORT}`);
});
