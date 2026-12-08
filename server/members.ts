import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';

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
  input: { memberId: string; productId: string; orderId: string; purchaseId: string; now?: Date },
): void {
  const now = (input.now ?? new Date()).toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO entitlements (id, member_id, product_id, order_id, purchase_id, granted_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(randomUUID(), input.memberId, input.productId, input.orderId, input.purchaseId, now);
}

export function listEntitledProductIds(db: DatabaseSync, memberId: string): string[] {
  const rows = db
    .prepare('SELECT product_id FROM entitlements WHERE member_id = ? ORDER BY granted_at DESC')
    .all(memberId) as { product_id: string }[];
  return rows.map((r) => r.product_id);
}

export function memberHasEntitlement(db: DatabaseSync, memberId: string, productId: string): boolean {
  const row = db
    .prepare('SELECT 1 as ok FROM entitlements WHERE member_id = ? AND product_id = ? LIMIT 1')
    .get(memberId, productId) as { ok: number } | undefined;
  return Boolean(row);
}
