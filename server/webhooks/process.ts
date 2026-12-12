import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { refreshOrderStatus, findPurchase, getPurchaseItems, type PurchaseRow } from '../orders';
import { withTransaction } from '../db';
import { grantEntitlement, upsertMemberFromPurchase } from '../members';
import { findRecordByPlatformProductId } from '../products';
import { cancelTrackingOnRefund, completeTrackingOnPaid } from '../purchaseTracking';
import type { NormalizedEvent } from './normalized';

export interface ProcessResult {
  matched: boolean;
  purchaseId?: string;
}

function canTransition(current: PurchaseRow['status'], next: NormalizedEvent['status']): boolean {
  if (current === next) return false;
  if (current === 'pendente') return true;
  if (current === 'pago') return next === 'reembolsado' || next === 'recusado';
  return false;
}

function purchaseMatchesProduct(purchase: PurchaseRow, platformProductId: string): boolean {
  const item = getPurchaseItems(purchase);
  return (
    item.plataformaProdutoId === platformProductId || item.productId === platformProductId
  );
}

function matchPurchase(
  db: DatabaseSync,
  event: NormalizedEvent,
  now: Date,
): PurchaseRow | null {
  if (event.reference?.purchaseId) {
    const byReference = findPurchase(db, event.reference.purchaseId);
    if (byReference && byReference.provider === event.provider) return byReference;
  }

  const byExternal = db
    .prepare('SELECT * FROM purchases WHERE provider = ? AND external_id = ?')
    .get(event.provider, event.externalId) as PurchaseRow | undefined;
  if (byExternal) return byExternal;

  if (event.reference?.orderId && event.productId) {
    const candidates = db
      .prepare('SELECT * FROM purchases WHERE order_id = ? AND provider = ?')
      .all(event.reference.orderId, event.provider) as unknown as PurchaseRow[];
    const matches = candidates.filter(
      (purchase) => purchase.status === 'pendente' && purchaseMatchesProduct(purchase, event.productId!),
    );
    if (matches.length === 1) return matches[0];
  }

  if (event.buyerEmail && event.productId) {
    const platformIds = new Set<string>([event.productId]);
    const catalogProduct = findRecordByPlatformProductId(db, event.productId);
    if (catalogProduct) platformIds.add(catalogProduct.id);

    const cutoff = new Date(now.getTime() - 72 * 60 * 60 * 1000).toISOString();
    const rows = db
      .prepare(
        `SELECT p.* FROM purchases p
         JOIN orders o ON o.id = p.order_id
         WHERE p.provider = ? AND p.status = 'pendente' AND o.buyer_email = ? AND p.created_at >= ?`,
      )
      .all(event.provider, event.buyerEmail, cutoff) as unknown as PurchaseRow[];

    const matches = rows.filter((purchase) =>
      [...platformIds].some((id) => purchaseMatchesProduct(purchase, id)),
    );
    if (matches.length === 1) return matches[0];
  }

  return null;
}

function grantAccessForPaidPurchase(db: DatabaseSync, purchase: PurchaseRow, event: NormalizedEvent, now: Date): void {
  if (event.status !== 'pago') return;
  const buyerEmail = event.buyerEmail?.trim();
  if (!buyerEmail) return;
  const item = getPurchaseItems(purchase);
  const member = upsertMemberFromPurchase(db, { email: buyerEmail, name: event.buyerName ?? null, now });

  const product = findRecordByPlatformProductId(db, item.plataformaProdutoId)
    ?? findRecordByPlatformProductId(db, item.productId);
  // fallback: local lookup by productId
  const productRow = db.prepare('SELECT modo_liberacao FROM products WHERE id = ?').get(item.productId) as
    | { modo_liberacao: string | null }
    | undefined;
  const modo = (product?.modoLiberacao ?? (productRow?.modo_liberacao as any) ?? 'apos_7_dias') as 'imediato' | 'apos_7_dias';
  const status = modo === 'imediato' ? 'liberado' : 'pendente';
  const releaseAt = modo === 'imediato' ? now.toISOString() : new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

  grantEntitlement(db, {
    memberId: member.id,
    productId: item.productId,
    orderId: purchase.order_id,
    purchaseId: purchase.id,
    status,
    releaseAt,
    now,
  });
}

export function processEvent(
  db: DatabaseSync,
  event: NormalizedEvent,
  now: Date = new Date(),
): ProcessResult {
  const purchase = matchPurchase(db, event, now);

  if (!purchase) {
    db.prepare(
      `INSERT OR IGNORE INTO unmatched_events
        (id, provider, external_id, payload_json, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      randomUUID(),
      event.provider,
      event.externalId,
      JSON.stringify(event),
      'sem compra correspondente',
      now.toISOString(),
    );
    return { matched: false };
  }

  if (canTransition(purchase.status, event.status)) {
    withTransaction(db, () => {
      db.prepare(
        'UPDATE purchases SET status = ?, external_id = COALESCE(external_id, ?), updated_at = ? WHERE id = ?',
      ).run(event.status, event.externalId, now.toISOString(), purchase.id);

      if (event.buyerEmail) {
        db.prepare(
          'UPDATE orders SET buyer_email = ?, buyer_name = COALESCE(?, buyer_name), updated_at = ? WHERE id = ?',
        ).run(event.buyerEmail, event.buyerName ?? null, now.toISOString(), purchase.order_id);
      }

      const updated = findPurchase(db, purchase.id)!;
      grantAccessForPaidPurchase(db, updated, event, now);
      refreshOrderStatus(db, purchase.order_id, now);
      if (event.status === 'pago') {
        completeTrackingOnPaid(db, {
          orderId: purchase.order_id,
          buyerEmail: event.buyerEmail ?? null,
          now,
        });
      } else if (event.status === 'reembolsado' || event.status === 'recusado') {
        cancelTrackingOnRefund(db, { orderId: purchase.order_id, now });
      }
    });
  } else if (purchase.status === 'pago' && event.status === 'pago') {
    // Idempotent replay: make sure entitlement exists if email is known.
    withTransaction(db, () => {
      const current = findPurchase(db, purchase.id)!;
      grantAccessForPaidPurchase(db, current, event, now);
      completeTrackingOnPaid(db, {
        orderId: purchase.order_id,
        buyerEmail: event.buyerEmail ?? null,
        now,
      });
    });
  }

  return { matched: true, purchaseId: purchase.id };
}
