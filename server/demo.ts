import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { AppConfig } from './config';
import { findPurchase, getOrderView, getPurchaseItems, type PurchaseRow } from './orders';
import { processEvent } from './webhooks/process';
import type { NormalizedEvent } from './webhooks/normalized';

interface DemoDeps {
  db: DatabaseSync;
  config: AppConfig;
}

export function buildDemoEvent(purchase: PurchaseRow): NormalizedEvent {
  const item = getPurchaseItems(purchase);
  return {
    provider: purchase.provider,
    externalId: `demo-${purchase.id}`,
    status: 'pago',
    buyerName: 'Comprador Demo',
    buyerEmail: 'demo@exemplo.com',
    productId: item.plataformaProdutoId,
    amountCents: purchase.amount_cents,
    reference: { orderId: purchase.order_id, purchaseId: purchase.id },
  };
}

export function registerDemoRoutes(app: Express, deps: DemoDeps): void {
  if (deps.config.paymentMode !== 'demo') return;

  app.post('/api/demo/orders/:orderId/purchases/:purchaseId/pay', (req, res) => {
    const purchase = findPurchase(deps.db, req.params.purchaseId);
    if (!purchase || purchase.order_id !== req.params.orderId) {
      return res.status(404).json({ error: 'compra não encontrada' });
    }

    deps.db
      .prepare('UPDATE purchases SET external_id = COALESCE(external_id, ?) WHERE id = ?')
      .run(`demo-${purchase.id}`, purchase.id);

    const updated = findPurchase(deps.db, purchase.id)!;
    processEvent(deps.db, buildDemoEvent(updated));

    return res.json(getOrderView(deps.db, purchase.order_id));
  });
}
