import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type Db = DatabaseSync;

export function createDatabase(path: string): DatabaseSync {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON');
  return db;
}

export function migrate(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'pendente',
      buyer_name TEXT,
      buyer_email TEXT,
      total_cents INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchases (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id),
      provider TEXT NOT NULL CHECK (provider IN ('kiwify', 'hotmart', 'testenovoprovedor')),
      external_id TEXT,
      status TEXT NOT NULL DEFAULT 'pendente',
      amount_cents INTEGER NOT NULL,
      items_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS purchases_external
      ON purchases(provider, external_id) WHERE external_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS purchases_order ON purchases(order_id);

    CREATE TABLE IF NOT EXISTS unmatched_events (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      external_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (provider, external_id)
    );

    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      bloqueado TEXT NOT NULL DEFAULT '0',
      motivo_bloqueio TEXT,
      data_bloqueio TEXT
    );

    CREATE TABLE IF NOT EXISTS member_sessions (
      token TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id),
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS member_sessions_member ON member_sessions(member_id);

    CREATE TABLE IF NOT EXISTS entitlements (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id),
      product_id TEXT NOT NULL,
      order_id TEXT NOT NULL REFERENCES orders(id),
      purchase_id TEXT NOT NULL REFERENCES purchases(id),
      granted_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'liberado',
      release_at TEXT,
      released_at TEXT,
      UNIQUE (member_id, product_id)
    );

    CREATE INDEX IF NOT EXISTS entitlements_member ON entitlements(member_id);

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      nome TEXT NOT NULL,
      materia TEXT NOT NULL,
      ano_escolar TEXT NOT NULL,
      descricao TEXT NOT NULL DEFAULT '',
      resumo TEXT NOT NULL DEFAULT '',
      inclui_json TEXT NOT NULL DEFAULT '[]',
      bncc TEXT,
      preco_centavos INTEGER NOT NULL DEFAULT 0,
      preco_de_centavos INTEGER,
      provedor TEXT,
      plataforma_produto_id TEXT NOT NULL DEFAULT '',
      checkout_url TEXT NOT NULL DEFAULT '',
      imagem TEXT NOT NULL DEFAULT '',
      nota REAL NOT NULL DEFAULT 0,
      avaliacoes INTEGER NOT NULL DEFAULT 0,
      selo TEXT,
      tipo TEXT NOT NULL DEFAULT 'material',
      formato_conteudo TEXT,
      paginas_preview INTEGER NOT NULL DEFAULT 3,
      previa_arquivo_completo INTEGER NOT NULL DEFAULT 0,
      imagens_preview_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'rascunho',
      arquivo_conteudo TEXT,
      amostra_conteudo TEXT,
      arquivos_conteudo_json TEXT NOT NULL DEFAULT '[]',
      modo_liberacao TEXT NOT NULL DEFAULT 'apos_7_dias',
      upsell_product_id TEXT NOT NULL DEFAULT '',
      downsell_product_id TEXT NOT NULL DEFAULT '',
      criado_em TEXT NOT NULL,
      atualizado_em TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS products_status ON products(status);
    CREATE INDEX IF NOT EXISTS products_platform ON products(plataforma_produto_id);

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      criado_em TEXT NOT NULL,
      expira_em TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meta (
      chave TEXT PRIMARY KEY,
      valor TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_tracking (
      order_id TEXT PRIMARY KEY,
      buyer_email TEXT,
      funnel_session_id TEXT,
      first_purchase INTEGER NOT NULL DEFAULT 0,
      first_purchase_computed INTEGER NOT NULL DEFAULT 0,
      consent_analise INTEGER,
      consent_marketing INTEGER,
      funnel_events_json TEXT NOT NULL DEFAULT '[]',
      conv_meta_status TEXT NOT NULL DEFAULT 'pendente',
      conv_meta_sent_at TEXT,
      conv_ga4_status TEXT NOT NULL DEFAULT 'pendente',
      conv_ga4_sent_at TEXT,
      conv_ads_status TEXT NOT NULL DEFAULT 'pendente',
      conv_ads_sent_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_tracking_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT,
      buyer_email TEXT,
      session_id TEXT,
      kind TEXT NOT NULL,
      platform TEXT,
      providers_json TEXT NOT NULL DEFAULT '[]',
      funnel_events_json TEXT NOT NULL DEFAULT '[]',
      consent_analise INTEGER,
      consent_marketing INTEGER,
      first_purchase INTEGER,
      detail_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS purchase_tracking_history_email
      ON purchase_tracking_history(buyer_email, created_at);
  `);

  ensureColumn(db, 'products', 'arquivos_conteudo_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'products', 'modo_liberacao', "TEXT NOT NULL DEFAULT 'apos_7_dias'");
  ensureColumn(db, 'products', 'upsell_product_id', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'products', 'downsell_product_id', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'entitlements', 'status', "TEXT NOT NULL DEFAULT 'liberado'");
  ensureColumn(db, 'entitlements', 'release_at', 'TEXT');
  ensureColumn(db, 'entitlements', 'released_at', 'TEXT');
  ensureColumn(db, 'members', 'bloqueado', "TEXT NOT NULL DEFAULT '0'");
  ensureColumn(db, 'members', 'motivo_bloqueio', 'TEXT');
  ensureColumn(db, 'members', 'data_bloqueio', 'TEXT');
  ensureColumn(db, 'purchases', 'buyer_email', 'TEXT');
  ensureColumn(db, 'purchase_tracking', 'funnel_session_id', 'TEXT');
  ensureColumn(db, 'purchase_tracking', 'first_purchase_computed', "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, 'purchase_tracking_history', 'session_id', 'TEXT');
  // Indice criado apos o ensureColumn: bancos nascidos de versoes intermediarias
  // podem ter a tabela de historico ainda sem a coluna session_id.
  db.exec(
    'CREATE INDEX IF NOT EXISTS purchase_tracking_history_session ON purchase_tracking_history(session_id)',
  );
  migratePurchaseTrackingHistory(db);
  db.exec("UPDATE entitlements SET status = 'liberado' WHERE status IS NULL OR status = ''");
  db.exec("UPDATE entitlements SET released_at = COALESCE(released_at, granted_at) WHERE status = 'liberado'");

  migratePurchasesProviderCheck(db);
}

function migratePurchasesProviderCheck(db: DatabaseSync): void {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='purchases'")
    .get() as { sql?: string } | undefined;
  const sql = row?.sql ?? '';
  if (!sql || sql.includes("'testenovoprovedor'")) return;

  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  try {
    db.exec(`
      CREATE TABLE purchases_new (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL REFERENCES orders(id),
        provider TEXT NOT NULL CHECK (provider IN ('kiwify', 'hotmart', 'testenovoprovedor')),
        external_id TEXT,
        status TEXT NOT NULL DEFAULT 'pendente',
        amount_cents INTEGER NOT NULL,
        items_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO purchases_new (id, order_id, provider, external_id, status, amount_cents, items_json, created_at, updated_at)
      SELECT id, order_id, provider, external_id, status, amount_cents, items_json, created_at, updated_at FROM purchases;
      DROP TABLE purchases;
      ALTER TABLE purchases_new RENAME TO purchases;
      CREATE UNIQUE INDEX IF NOT EXISTS purchases_external
        ON purchases(provider, external_id) WHERE external_id IS NOT NULL;
      CREATE INDEX IF NOT EXISTS purchases_order ON purchases(order_id);
    `);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}

function migratePurchaseTrackingHistory(db: DatabaseSync): void {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='purchase_tracking_history'")
    .get() as { sql?: string } | undefined;
  const sql = row?.sql ?? '';
  if (!sql || !sql.includes('order_id TEXT NOT NULL')) return;

  const columns = db.prepare('PRAGMA table_info(purchase_tracking_history)').all() as {
    name: string;
  }[];
  const sessionExpr = columns.some((item) => item.name === 'session_id') ? 'session_id' : 'NULL';

  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  try {
    db.exec(`
      CREATE TABLE purchase_tracking_history_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id TEXT,
        buyer_email TEXT,
        session_id TEXT,
        kind TEXT NOT NULL,
        platform TEXT,
        providers_json TEXT NOT NULL DEFAULT '[]',
        funnel_events_json TEXT NOT NULL DEFAULT '[]',
        consent_analise INTEGER,
        consent_marketing INTEGER,
        first_purchase INTEGER,
        detail_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
      INSERT INTO purchase_tracking_history_new
        (id, order_id, buyer_email, session_id, kind, platform, providers_json,
         funnel_events_json, consent_analise, consent_marketing, first_purchase,
         detail_json, created_at)
      SELECT id, order_id, buyer_email, ${sessionExpr}, kind, platform, providers_json,
             funnel_events_json, consent_analise, consent_marketing, first_purchase,
             detail_json, created_at
        FROM purchase_tracking_history;
      DROP TABLE purchase_tracking_history;
      ALTER TABLE purchase_tracking_history_new RENAME TO purchase_tracking_history;
      CREATE INDEX IF NOT EXISTS purchase_tracking_history_email
        ON purchase_tracking_history(buyer_email, created_at);
      CREATE INDEX IF NOT EXISTS purchase_tracking_history_session
        ON purchase_tracking_history(session_id);
    `);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}

function ensureColumn(
  db: DatabaseSync,
  table: string,
  column: string,
  definition: string,
): void {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!columns.some((item) => item.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
