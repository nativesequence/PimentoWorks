// Tiny SQL adapter so the same code runs on Durable Object SQLite (production)
// and node:sqlite (tests).

export type Row = Record<string, unknown>;

export interface Db {
  all<T = Row>(sql: string, ...params: unknown[]): T[];
  one<T = Row>(sql: string, ...params: unknown[]): T | null;
  run(sql: string, ...params: unknown[]): void;
  script(sql: string): void;
  transaction<T>(fn: () => T): T;
}

function norm(params: unknown[]): Array<string | number | null> {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (typeof p === 'number' || typeof p === 'string') return p;
    return JSON.stringify(p);
  });
}

interface DoSql {
  exec(query: string, ...bindings: unknown[]): { toArray(): Row[] };
}

export function durableDb(storage: { sql: DoSql; transactionSync<T>(fn: () => T): T }): Db {
  return {
    all: <T>(sql: string, ...p: unknown[]) => storage.sql.exec(sql, ...norm(p)).toArray() as T[],
    one: <T>(sql: string, ...p: unknown[]) => (storage.sql.exec(sql, ...norm(p)).toArray()[0] as T) ?? null,
    run: (sql: string, ...p: unknown[]) => {
      storage.sql.exec(sql, ...norm(p));
    },
    script: (sql: string) => {
      storage.sql.exec(sql);
    },
    transaction: <T>(fn: () => T) => storage.transactionSync(fn),
  };
}

interface NodeSqlite {
  prepare(sql: string): { all(...p: unknown[]): unknown[]; get(...p: unknown[]): unknown; run(...p: unknown[]): unknown };
  exec(sql: string): void;
}

export function nodeDb(db: NodeSqlite): Db {
  let depth = 0;
  return {
    all: <T>(sql: string, ...p: unknown[]) => db.prepare(sql).all(...norm(p)).map((r) => ({ ...(r as Row) })) as T[],
    one: <T>(sql: string, ...p: unknown[]) => {
      const r = db.prepare(sql).get(...norm(p));
      return r ? ({ ...(r as Row) } as T) : null;
    },
    run: (sql: string, ...p: unknown[]) => {
      db.prepare(sql).run(...norm(p));
    },
    script: (sql: string) => db.exec(sql),
    transaction: <T>(fn: () => T) => {
      if (depth > 0) return fn();
      depth++;
      db.exec('BEGIN');
      try {
        const out = fn();
        db.exec('COMMIT');
        return out;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      } finally {
        depth--;
      }
    },
  };
}

const MIGRATIONS: string[] = [
  `
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS prospects (
    id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    batch TEXT, source TEXT, company TEXT NOT NULL, url TEXT, domain TEXT, category TEXT, city TEXT,
    first_name TEXT, last_name TEXT, title TEXT, email TEXT, linkedin TEXT, timezone TEXT,
    brand TEXT NOT NULL, offer TEXT NOT NULL, hook TEXT, notes TEXT,
    fit_score INTEGER, fit_reasons TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'new', specimen_id TEXT
  );
  CREATE INDEX IF NOT EXISTS prospects_status ON prospects(status, created_at);
  CREATE INDEX IF NOT EXISTS prospects_domain ON prospects(domain);
  CREATE INDEX IF NOT EXISTS prospects_email ON prospects(email);
  CREATE TABLE IF NOT EXISTS research (
    id TEXT PRIMARY KEY, prospect_id TEXT NOT NULL, created_at INTEGER NOT NULL,
    kind TEXT NOT NULL, engine TEXT, status TEXT NOT NULL, data TEXT NOT NULL, cost_usd REAL NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS research_prospect ON research(prospect_id, created_at);
  CREATE TABLE IF NOT EXISTS specimens (
    id TEXT PRIMARY KEY, num INTEGER NOT NULL, slug TEXT NOT NULL UNIQUE, prospect_id TEXT,
    brand TEXT NOT NULL, offer TEXT NOT NULL, company TEXT NOT NULL, url TEXT, domain TEXT,
    first_name TEXT, email TEXT, timezone TEXT,
    content TEXT NOT NULL, copy TEXT NOT NULL,
    state TEXT NOT NULL, published_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, archived_at INTEGER,
    retain_until INTEGER NOT NULL, outcome TEXT NOT NULL DEFAULT 'active', notes TEXT NOT NULL DEFAULT '',
    snoozed_until INTEGER, done INTEGER NOT NULL DEFAULT 0,
    touch1_sent_at INTEGER, touch2_sent_at INTEGER, touch3_sent_at INTEGER, subject_variant INTEGER NOT NULL DEFAULT 0,
    gmail_thread_id TEXT, last_message_id TEXT,
    replied_at INTEGER, reply_command TEXT, reply_intent TEXT, reply_snippet TEXT, reply_draft TEXT,
    ooo_until INTEGER, bounced_at INTEGER, unsubscribed_at INTEGER,
    views INTEGER NOT NULL DEFAULT 0, human_reads INTEGER NOT NULL DEFAULT 0, suspect_hits INTEGER NOT NULL DEFAULT 0,
    downloads_md INTEGER NOT NULL DEFAULT 0, downloads_json INTEGER NOT NULL DEFAULT 0, copies INTEGER NOT NULL DEFAULT 0,
    late_hits INTEGER NOT NULL DEFAULT 0, max_scroll INTEGER NOT NULL DEFAULT 0, dwell_ms INTEGER NOT NULL DEFAULT 0,
    first_view_at INTEGER, last_view_at INTEGER, last_human_at INTEGER, updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS specimens_state ON specimens(state, expires_at);
  CREATE INDEX IF NOT EXISTS specimens_thread ON specimens(gmail_thread_id);
  CREATE INDEX IF NOT EXISTS specimens_email ON specimens(email);
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT, specimen_id TEXT, at INTEGER NOT NULL, type TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}'
  );
  CREATE INDEX IF NOT EXISTS events_specimen ON events(specimen_id, at);
  CREATE INDEX IF NOT EXISTS events_at ON events(at);
  CREATE TABLE IF NOT EXISTS touches (
    id TEXT PRIMARY KEY, specimen_id TEXT NOT NULL, step INTEGER NOT NULL, status TEXT NOT NULL,
    subject TEXT NOT NULL, to_email TEXT NOT NULL, scheduled_for INTEGER, sent_at INTEGER,
    gmail_message_id TEXT, gmail_thread_id TEXT, rfc_message_id TEXT, error TEXT,
    created_at INTEGER NOT NULL, approved_by TEXT
  );
  CREATE INDEX IF NOT EXISTS touches_specimen ON touches(specimen_id, step);
  CREATE TABLE IF NOT EXISTS suppression (
    value TEXT PRIMARY KEY, kind TEXT NOT NULL, reason TEXT NOT NULL, source TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ai_ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
    purpose TEXT NOT NULL, ref TEXT, status TEXT NOT NULL, input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0, cost_usd REAL NOT NULL DEFAULT 0, note TEXT
  );
  CREATE INDEX IF NOT EXISTS ai_ledger_at ON ai_ledger(at);
  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, ref TEXT NOT NULL, status TEXT NOT NULL,
    run_after INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, payload TEXT NOT NULL DEFAULT '{}',
    error TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS jobs_due ON jobs(status, run_after);
  CREATE TABLE IF NOT EXISTS gmail_seen (id TEXT PRIMARY KEY, at INTEGER NOT NULL);
  `,
];

export function migrate(db: Db): void {
  db.script('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);');
  const row = db.one<{ value: string }>("SELECT value FROM meta WHERE key = 'schema_version'");
  let version = row ? Number(row.value) : 0;
  while (version < MIGRATIONS.length) {
    db.script(MIGRATIONS[version]);
    version++;
    db.run("INSERT INTO meta (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", String(version));
  }
}

export function getMeta<T>(db: Db, key: string): T | null {
  const row = db.one<{ value: string }>('SELECT value FROM meta WHERE key = ?', key);
  if (!row) return null;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return null;
  }
}

export function setMeta(db: Db, key: string, value: unknown): void {
  db.run(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    JSON.stringify(value),
  );
}

export function deleteMeta(db: Db, key: string): void {
  db.run('DELETE FROM meta WHERE key = ?', key);
}
