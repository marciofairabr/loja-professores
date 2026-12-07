import { beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, migrate } from '../server/db';
import { createOrder, deriveOrderStatus, getOrderView } from '../server/orders';
import { seedCatalog } from '../server/products';

let db: ReturnType<typeof createDatabase>;

beforeEach(() => {
  db = createDatabase(':memory:');
  migrate(db);
  seedCatalog(db);
});

describe('createOrder', () => {
  it('cria uma compra por item com snapshot de preço', () => {
    const order = createOrder(db, {
      productIds: ['matematica-8ano-funcoes', 'portugues-9ano-redacao'],
    });
    expect(order.totalCents).toBe(6980);
    expect(order.purchases).toHaveLength(2);
    expect(order.purchases.map((purchase) => purchase.provider)).toEqual(['kiwify', 'hotmart']);
    expect(order.purchases[0]).toMatchObject({ status: 'pendente', amountCents: 3990 });
  });

  it('rejeita id desconhecido, vazio e mais de 20 itens', () => {
    expect(() => createOrder(db, { productIds: ['nao-existe'] })).toThrow();
    expect(() => createOrder(db, { productIds: [] })).toThrow();
    expect(() =>
      createOrder(db, { productIds: Array(21).fill('matematica-8ano-funcoes') }),
    ).toThrow();
  });

  it('não expõe e-mail do comprador na view pública', () => {
    const order = createOrder(db, { productIds: ['matematica-8ano-funcoes'] });
    expect('buyerEmail' in getOrderView(db, order.id)!).toBe(false);
  });
});

describe('deriveOrderStatus', () => {
  const now = new Date('2026-12-07T12:00:00Z');
  const recent = '2026-12-07T10:00:00Z';
  const old = '2026-12-06T10:00:00Z';

  it('todos pagos', () => {
    expect(deriveOrderStatus([{ status: 'pago' }, { status: 'pago' }], recent, now)).toBe('pago');
  });

  it('parcial', () => {
    expect(deriveOrderStatus([{ status: 'pago' }, { status: 'pendente' }], recent, now)).toBe(
      'parcial',
    );
  });

  it('reembolsado', () => {
    expect(
      deriveOrderStatus([{ status: 'reembolsado' }, { status: 'reembolsado' }], recent, now),
    ).toBe('reembolsado');
  });

  it('recusado', () => {
    expect(deriveOrderStatus([{ status: 'recusado' }, { status: 'pendente' }], recent, now)).toBe(
      'recusado',
    );
  });

  it('abandonado após 24h', () => {
    expect(deriveOrderStatus([{ status: 'pendente' }], old, now)).toBe('abandonado');
  });
});
