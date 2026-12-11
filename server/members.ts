import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';

export type EntitlementStatus = 'pendente' | 'liberado';

export interface MemberRow {
  id: string;
  email: string;
  name: string | null;
  password_hash: string;
  created_at: string;
  updated_at: string;
}

export interface MemberSessionRow {
  token: string;
  member_id: string;
  created_at: string;
  expires_at: string;
}

const emailSchema = z.string().trim().toLowerCase().email();
const passwordSchema = z.string().min(8).max(100);

export function normalizeEmail(email: string): string {
  return emailSchema.parse(email);
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(passwordSchema.parse(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [algo, salt, hash] = stored.split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const actual = Buffer.from(hash, 'hex');
  const expected = scryptSync(password, salt, 64);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function findMemberByEmail(db: DatabaseSync, email: string): MemberRow | null {
  const row = db.prepare('SELECT * FROM members WHERE email = ?').get(normalizeEmail(email)) as
    | MemberRow
    | undefined;
  return row ?? null;
}

export function findMemberById(db: DatabaseSync, id: string): MemberRow | null {
  const row = db.prepare('SELECT * FROM members WHERE id = ?').get(id) as MemberRow | undefined;
  return row ?? null;
}

export function upsertMemberFromPurchase(
  db: DatabaseSync,
  input: { email: string; name?: string | null; now?: Date },
): MemberRow {
  const now = (input.now ?? new Date()).toISOString();
  const email = normalizeEmail(input.email);
  const existing = findMemberByEmail(db, email);
  if (existing) {
    if (input.name && !existing.name) {
      db.prepare('UPDATE members SET name = ?, updated_at = ? WHERE id = ?').run(input.name, now, existing.id);
      return findMemberById(db, existing.id)!;
    }
    return existing;
  }
  // Placeholder password hash; member sets real password on first access.
  const placeholder = `locked$${randomBytes(16).toString('hex')}`;
  const id = randomUUID();
  db.prepare(
    'INSERT INTO members (id, email, name, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(id, email, input.name ?? null, placeholder, now, now);
  return findMemberById(db, id)!;
}

export function setMemberPassword(db: DatabaseSync, memberId: string, password: string, now = new Date()): void {
  db.prepare('UPDATE members SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    hashPassword(password),
    now.toISOString(),
    memberId,
  );
}

export function createSession(db: DatabaseSync, memberId: string, now = new Date()): MemberSessionRow {
  const token = randomBytes(32).toString('hex');
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    'INSERT INTO member_sessions (token, member_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  ).run(token, memberId, createdAt, expiresAt);
  return { token, member_id: memberId, created_at: createdAt, expires_at: expiresAt };
}

export function getSessionMember(db: DatabaseSync, token: string | undefined | null, now = new Date()): MemberRow | null {
  if (!token) return null;
  const session = db.prepare('SELECT * FROM member_sessions WHERE token = ?').get(token) as
    | MemberSessionRow
    | undefined;
  if (!session) return null;
  if (new Date(session.expires_at).getTime() <= now.getTime()) {
    db.prepare('DELETE FROM member_sessions WHERE token = ?').run(token);
    return null;
  }
  return findMemberById(db, session.member_id);
}

export function deleteSession(db: DatabaseSync, token: string): void {
  db.prepare('DELETE FROM member_sessions WHERE token = ?').run(token);
}

export function grantEntitlement(
  db: DatabaseSync,
  input: {
    memberId: string;
    productId: string;
    orderId: string;
    purchaseId: string;
    status?: EntitlementStatus;
    releaseAt?: string | null;
    now?: Date;
  },
): { granted: boolean; status: EntitlementStatus } {
  const now = (input.now ?? new Date()).toISOString();
  const status = input.status ?? 'liberado';
  const releaseAt = input.releaseAt ?? null;
  const releasedAt = status === 'liberado' ? now : null;

  const existing = db
    .prepare('SELECT id, status FROM entitlements WHERE member_id = ? AND product_id = ? LIMIT 1')
    .get(input.memberId, input.productId) as { id: string; status: EntitlementStatus } | undefined;

  if (!existing) {
    db.prepare(
      `INSERT INTO entitlements
        (id, member_id, product_id, order_id, purchase_id, granted_at, status, release_at, released_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      randomUUID(),
      input.memberId,
      input.productId,
      input.orderId,
      input.purchaseId,
      now,
      status,
      releaseAt,
      releasedAt,
    );
    return { granted: true, status };
  }

  // Don't downgrade an already released entitlement; but allow filling release info / keeping pending.
  if (existing.status === 'liberado') {
    return { granted: false, status: 'liberado' };
  }

  if (status === 'liberado') {
    db.prepare(
      `UPDATE entitlements
          SET status = 'liberado', release_at = ?, released_at = COALESCE(released_at, ?), granted_at = granted_at
        WHERE id = ?`,
    ).run(releaseAt, now, existing.id);
    return { granted: true, status: 'liberado' };
  }

  if (releaseAt) {
    db.prepare('UPDATE entitlements SET release_at = COALESCE(release_at, ?) WHERE id = ?').run(releaseAt, existing.id);
  }
  return { granted: false, status: 'pendente' };
}

export function releaseDueEntitlements(db: DatabaseSync, now = new Date()): number {
  const nowIso = now.toISOString();
  const result = db
    .prepare(
      `UPDATE entitlements
          SET status = 'liberado', released_at = COALESCE(released_at, ?)
        WHERE status = 'pendente' AND release_at IS NOT NULL AND release_at <= ?`,
    )
    .run(nowIso, nowIso) as { changes?: number };
  return Number(result.changes ?? 0);
}

export function listEntitledProductIds(db: DatabaseSync, memberId: string, now = new Date()): string[] {
  releaseDueEntitlements(db, now);
  const rows = db
    .prepare(
      `SELECT product_id FROM entitlements
        WHERE member_id = ? AND status = 'liberado'
        ORDER BY COALESCE(released_at, granted_at) DESC`,
    )
    .all(memberId) as { product_id: string }[];
  return rows.map((r) => r.product_id);
}

export function memberHasEntitlement(db: DatabaseSync, memberId: string, productId: string, now = new Date()): boolean {
  releaseDueEntitlements(db, now);
  const row = db
    .prepare(
      `SELECT 1 as ok FROM entitlements
        WHERE member_id = ? AND product_id = ? AND status = 'liberado'
        LIMIT 1`,
    )
    .get(memberId, productId) as { ok: number } | undefined;
  return Boolean(row);
}

export function getMemberEntitlement(
  db: DatabaseSync,
  memberId: string,
  productId: string,
): { status: EntitlementStatus; release_at: string | null } | null {
  const row = db
    .prepare('SELECT status, release_at FROM entitlements WHERE member_id = ? AND product_id = ? LIMIT 1')
    .get(memberId, productId) as { status: EntitlementStatus; release_at: string | null } | undefined;
  return row ?? null;
}

export interface MemberStatsRow {
  id: string;
  email: string;
  name: string | null;
  created_at: string;
  updated_at: string;
  entitlements_count: number;
}

export function listMembersWithStats(db: DatabaseSync): MemberStatsRow[] {
  releaseDueEntitlements(db);
  return db
    .prepare(
      `SELECT m.id, m.email, m.name, m.created_at, m.updated_at,
              COUNT(CASE WHEN e.status = 'liberado' THEN 1 END) AS entitlements_count
         FROM members m
         LEFT JOIN entitlements e ON e.member_id = m.id
        GROUP BY m.id
        ORDER BY m.created_at DESC`,
    )
    .all() as unknown as MemberStatsRow[];
}

export interface MemberEntitlementRow {
  id: string;
  product_id: string;
  order_id: string;
  purchase_id: string;
  granted_at: string;
  status: EntitlementStatus;
  release_at: string | null;
  released_at: string | null;
}

export function listMemberEntitlements(db: DatabaseSync, memberId: string): MemberEntitlementRow[] {
  releaseDueEntitlements(db);
  return db
    .prepare(
      `SELECT id, product_id, order_id, purchase_id, granted_at, status, release_at, released_at
         FROM entitlements
        WHERE member_id = ?
        ORDER BY CASE WHEN status = 'pendente' THEN 0 ELSE 1 END, COALESCE(release_at, granted_at) DESC`,
    )
    .all(memberId) as unknown as MemberEntitlementRow[];
}

export function grantManualEntitlement(
  db: DatabaseSync,
  input: { memberId: string; productId: string; releaseAt?: string | null; releaseNow?: boolean; now?: Date },
): { granted: boolean; status: EntitlementStatus } {
  const now = (input.now ?? new Date()).toISOString();
  const status: EntitlementStatus = input.releaseNow ? 'liberado' : 'pendente';
  const releaseAt = input.releaseNow ? now : (input.releaseAt ?? null);

  const existing = db
    .prepare('SELECT id, status FROM entitlements WHERE member_id = ? AND product_id = ? LIMIT 1')
    .get(input.memberId, input.productId) as { id: string; status: EntitlementStatus } | undefined;

  if (existing) {
    if (existing.status === 'liberado') return { granted: false, status: 'liberado' };
    db.prepare(
      `UPDATE entitlements
          SET status = ?, release_at = ?, released_at = CASE WHEN ? = 'liberado' THEN COALESCE(released_at, ?) ELSE released_at END
        WHERE id = ?`,
    ).run(status, releaseAt, status, now, existing.id);
    return { granted: true, status };
  }

  const orderId = randomUUID();
  const purchaseId = randomUUID();
  db.prepare(
    `INSERT INTO orders (id, status, buyer_name, buyer_email, total_cents, created_at, updated_at)
     VALUES (?, 'pago', ?, (SELECT email FROM members WHERE id = ?), 0, ?, ?)`,
  ).run(orderId, 'Liberação manual (admin)', input.memberId, now, now);
  db.prepare(
    `INSERT INTO purchases (id, order_id, provider, external_id, status, amount_cents, items_json, created_at, updated_at)
     VALUES (?, ?, 'kiwify', ?, 'pago', 0, ?, ?, ?)`,
  ).run(
    purchaseId,
    orderId,
    `manual-${purchaseId}`,
    JSON.stringify({
      productId: input.productId,
      title: 'Liberação manual',
      checkoutUrl: '',
      plataformaProdutoId: 'manual',
    }),
    now,
    now,
  );
  db.prepare(
    `INSERT INTO entitlements (id, member_id, product_id, order_id, purchase_id, granted_at, status, release_at, released_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    randomUUID(),
    input.memberId,
    input.productId,
    orderId,
    purchaseId,
    now,
    status,
    releaseAt,
    status === 'liberado' ? now : null,
  );
  return { granted: true, status };
}

export function releaseEntitlementNow(
  db: DatabaseSync,
  memberId: string,
  productId: string,
  now = new Date(),
): boolean {
  const nowIso = now.toISOString();
  const result = db
    .prepare(
      `UPDATE entitlements
          SET status = 'liberado', released_at = COALESCE(released_at, ?), release_at = COALESCE(release_at, ?)
        WHERE member_id = ? AND product_id = ? AND status != 'liberado'`,
    )
    .run(nowIso, nowIso, memberId, productId) as { changes?: number };
  return Number(result.changes ?? 0) > 0;
}

export function revokeEntitlement(db: DatabaseSync, memberId: string, productId: string): boolean {
  const result = db
    .prepare('DELETE FROM entitlements WHERE member_id = ? AND product_id = ?')
    .run(memberId, productId) as { changes?: number };
  return Number(result.changes ?? 0) > 0;
}
