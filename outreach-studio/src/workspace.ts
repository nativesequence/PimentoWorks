// The Workspace Durable Object: single source of truth (SQLite), alarm-driven background work
// (room expiry, scheduled sends, Gmail sync, research jobs) and a hibernating WebSocket live feed.
import { DurableObject } from 'cloudflare:workers';
import { OutreachApp } from './core/app.ts';
import { durableDb } from './core/db.ts';
import type { LiveEvent } from './core/types.ts';
import type { WorkerEnv } from './worker.ts';

export class Workspace extends DurableObject<WorkerEnv> {
  app: OutreachApp;

  constructor(ctx: DurableObjectState, env: WorkerEnv) {
    super(ctx, env);
    this.app = new OutreachApp({
      db: durableDb(ctx.storage as never),
      env,
      fetch: (input, init) => fetch(input as RequestInfo, init),
      broadcast: (e) => this.broadcast(e),
      scheduleWake: (at) => this.wake(at),
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  override async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/live') {
      if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('expected websocket', { status: 426 });
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1], ['studio']);
      pair[1].send(JSON.stringify({ type: 'hello', at: Date.now(), message: 'live' }));
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    return this.app.handle(req);
  }

  override async alarm(): Promise<void> {
    await this.app.runDue();
  }

  async tick(): Promise<void> {
    const next = await this.ctx.storage.getAlarm();
    if (!next || next < Date.now() - 60_000) await this.app.runDue();
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 ? 1000 : code, 'bye');
    } catch {
      /* already closed */
    }
  }

  broadcast(e: LiveEvent): void {
    const payload = JSON.stringify(e);
    for (const ws of this.ctx.getWebSockets('studio')) {
      try {
        ws.send(payload);
      } catch {
        /* socket gone */
      }
    }
  }

  wake(at: number): void {
    this.ctx.waitUntil(
      (async () => {
        const current = await this.ctx.storage.getAlarm();
        if (!current || at < current || current < Date.now()) await this.ctx.storage.setAlarm(Math.max(at, Date.now() + 500));
      })(),
    );
  }
}
