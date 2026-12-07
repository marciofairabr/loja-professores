import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { ProductRecord } from '../shared/catalog/schema';
import type {
  OrderStatus,
  OrderView,
  Provider,
  PurchaseStatus,
  PurchaseView,
} from '../shared/types';
import { withTransaction } from './db';
import { getRecordById } from './products';

export interface OrderRow {
  id: string;
  status: OrderStatus;
  buyer_name: string | null;
  buyer_email: string | null;
  total_cents: number;
  created_at: string;
  updated_at: string;
}

export interface PurchaseRow {
  id: string;
  order_id: string;
  provider: Provider;
  external_id: string | null;
  status: PurchaseStatus;
  amount_cents: number;
  items_json: string;
  created_at: string;
  updated_at: string;
}

export interface PurchaseItem {
  productId: string;
  title: string;
  checkoutUrl: string;
  plataformaProdutoId: string;
}

const createOrderSchema = z
  .object({
    productIds: z.array(z.string().min(1)).min(1).max(20),
  })
  .refine((value) => new Set(value.productIds).size === value.productIds.length, {
    message: 'produtos duplicados no pedido',
  });

export function getPurchaseItems(purchase: PurchaseRow): PurchaseItem {
  return JSON.parse(purchase.items_json) as PurchaseItem;
}

export function findPurchase(db: DatabaseSync, id: string): PurchaseRow | null {
  const row = db.prepare('SELECT * FROM purchases WHERE id = ?').get(id) as PurchaseRow | undefined;
  return row ?? null;
}

export function createOrder(
  db: DatabaseSync,
  input: { productIds: string[]; now?: Date },
): OrderView {
  const { productIds } = createOrderSchema.parse({ productIds: input.productIds });
  const now = input.now ?? new Date();
  const createdAt = now.toISOString();

  const resolved: (ProductRecord & { provedor: Provider })[] = [];
  for (const id of productIds) {
    const record = getRecordById(db, id);
    if (!record || record.status !== 'publicado' || !record.provedor) {
      throw new Error('produto indisponível no catálogo');
    }
    resolved.push({ ...record, provedor: record.provedor });
  }
  const totalCents = resolved.reduce((total, product) => total + product.precoCentavos, 0);
  const orderId = randomUUID();

  withTransaction(db, () => {
    db.prepare(
      'INSERT INTO orders (id, status, total_cents, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    ).run(orderId, 'pendente', totalCents, createdAt, createdAt);

    const insertPurchase = db.prepare(
      `INSERT INTO purchases
        (id, order_id, provider, external_id, status, amount_cents, items_json, created_at, updated_at)
       VALUES (?, ?, ?, NULL, 'pendente', ?, ?, ?, ?)`,
    );

    for (const product of resolved) {
      const items: PurchaseItem = {
        productId: product.id,
        title: product.nome,
        checkoutUrl: product.checkoutUrl,
        plataformaProdutoId: product.plataformaProdutoId,
      };
      insertPurchase.run(
        randomUUID(),
        orderId,
        product.provedor,
        product.precoCentavos,
        JSON.stringify(items),
        createdAt,
        createdAt,
      );
    }
  });

  return getOrderView(db, orderId, now)!;
}

export function getOrderView(
  db: DatabaseSync,
  id: string,
  now: Date = new Date(),
): OrderView | null {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as OrderRow | undefined;
  if (!order) return null;

  const rows = db
    .prepare('SELECT * FROM purchases WHERE order_id = ? ORDER BY created_at ASC, rowid ASC')
    .all(id) as unknown as PurchaseRow[];

  const purchases: PurchaseView[] = rows.map((row) => {
    const item = getPurchaseItems(row);
    return {
      id: row.id,
      provider: row.provider,
      status: row.status,
      amountCents: row.amount_cents,
      title: item.title,
      checkoutUrl: item.checkoutUrl,
      productId: item.productId,
    };
  });

  return {
    id: order.id,
    status: deriveOrderStatus(purchases, order.created_at, now),
    totalCents: order.total_cents,
    createdAt: order.created_at,
    purchases,
  };
}

export function deriveOrderStatus(
  purchases: { status: PurchaseStatus }[],
  createdAt: string,
  now: Date,
): OrderStatus {
  const statuses = purchases.map((purchase) => purchase.status);
  if (statuses.length === 0) return 'pendente';
  if (statuses.every((status) => status === 'pago')) return 'pago';
  if (statuses.some((status) => status === 'pago')) return 'parcial';
  if (statuses.every((status) => status === 'reembolsado')) return 'reembolsado';
  if (statuses.some((status) => status === 'reembolsado')) return 'reembolsado';
  if (statuses.some((status) => status === 'recusado')) return 'recusado';

  const ageMs = now.getTime() - new Date(createdAt).getTime();
  if (statuses.every((status) => status === 'pendente') && ageMs > 24 * 60 * 60 * 1000) {
    return 'abandonado';
  }
  return 'pendente';
}

export function refreshOrderStatus(db: DatabaseSync, orderId: string, now: Date = new Date()): void {
  const order = db.prepare('SELECT created_at FROM orders WHERE id = ?').get(orderId) as
    | { created_at: string }
    | undefined;
  if (!order) return;

  const purchases = db
    .prepare('SELECT status FROM purchases WHERE order_id = ?')
    .all(orderId) as { status: PurchaseStatus }[];

  const status = deriveOrderStatus(purchases, order.created_at, now);
  db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run(
    status,
    now.toISOString(),
    orderId,
  );
}

export function setPurchaseStatus(
  db: DatabaseSync,
  purchaseId: string,
  status: PurchaseStatus,
  now: Date = new Date(),
): void {
  const purchase = findPurchase(db, purchaseId);
  if (!purchase) throw new Error('compra inexistente');
  withTransaction(db, () => {
    db.prepare('UPDATE purchases SET status = ?, updated_at = ? WHERE id = ?').run(
      status,
      now.toISOString(),
      purchaseId,
    );
    refreshOrderStatus(db, purchase.order_id, now);
  });
}
