import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { findMemberByEmail, revokeEntitlement, listMemberEntitlements } from '../members';
import { findRecordByPlatformProductId } from '../products';
import type { NormalizedEvent } from './normalized';

export interface CancelAccessResult {
  memberId?: string;
  email?: string;
  productId?: string;
  entitlementsRevoked: number;
}

export function cancelAccessForWebhook(
  db: DatabaseSync,
  event: NormalizedEvent,
  now: Date = new Date(),
): CancelAccessResult {
  const result: CancelAccessResult = {
    email: event.buyerEmail,
    productId: event.productId,
    entitlementsRevoked: 0,
  };

  if (!event.buyerEmail || !event.productId) {
    return result;
  }

  const member = findMemberByEmail(db, event.buyerEmail.trim());
  if (!member) {
    // Usuário não cadastrado; nada para revogar
    return result;
  }

  result.memberId = member.id;

  // Revoke entitlements for this product and this member
  const entitlements = listMemberEntitlements(db, member.id);
  for (const ent of entitlements) {
    if (ent.product_id === event.productId) {
      const revoked = revokeEntitlement(db, member.id, ent.product_id);
      if (revoked) {
        result.entitlementsRevoked++;
      }
    }
  }

  // Opcional: também atualizar o status da compra/pedido se houver referência
  if (event.reference?.orderId) {
    db.prepare(
      'UPDATE orders SET status = ? WHERE id = ?',
    ).run('cancelado', event.reference.orderId);
  }

  return result;
}
