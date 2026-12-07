import { beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, migrate } from '../server/db';
import {
  ProductInUseError,
  PublishValidationError,
  SlugTakenError,
  createProductRecord,
  deleteProductRecord,
  getRecordById,
  getRecordBySlug,
  listAllRecords,
  publishProductRecord,
  seedCatalog,
  updateProductRecord,
} from '../server/products';

let db: ReturnType<typeof createDatabase>;

beforeEach(() => {
  db = createDatabase(':memory:');
  migrate(db);
});

describe('repositório de produtos', () => {
  it('semeia uma única vez', () => {
    expect(seedCatalog(db)).toBe(9);
    expect(seedCatalog(db)).toBe(0);
    expect(listAllRecords(db)).toHaveLength(9);
  });

  it('salva rascunho mínimo e gera slug', () => {
    const product = createProductRecord(db, {
      nome: 'Aula de frações',
      materia: 'matematica',
      anoEscolar: '6ano',
    });
    expect(product).toMatchObject({
      status: 'rascunho',
      slug: 'aula-de-fracoes',
      precoCentavos: 0,
    });
    expect(getRecordById(db, product.id)).toEqual(product);
  });

  it('não publica produto incompleto', () => {
    const draft = createProductRecord(db, {
      nome: 'Rascunho',
      materia: 'matematica',
      anoEscolar: '6ano',
    });
    expect(() => publishProductRecord(db, draft.id)).toThrow(PublishValidationError);
  });

  it('recusa slug duplicado com erro de domínio', () => {
    seedCatalog(db);
    expect(() =>
      createProductRecord(db, {
        nome: 'Outra',
        slug: 'matematica-8ano-funcoes',
        materia: 'matematica',
        anoEscolar: '8ano',
      }),
    ).toThrow(SlugTakenError);
  });

  it('update preserva o status publicado', () => {
    seedCatalog(db);
    const existing = getRecordBySlug(db, 'matematica-8ano-funcoes')!;
    const updated = updateProductRecord(db, existing.id, { ...existing, precoCentavos: 4590 });
    expect(updated.status).toBe('publicado');
    expect(updated.precoCentavos).toBe(4590);
  });

  it('bloqueia exclusão de produto já comprado', () => {
    seedCatalog(db);
    const existing = getRecordBySlug(db, 'matematica-8ano-funcoes')!;
    db.prepare(
      `INSERT INTO orders (id,status,total_cents,created_at,updated_at) VALUES ('o1','pago',3990,'x','x')`,
    ).run();
    db.prepare(
      `INSERT INTO purchases (id,order_id,provider,status,amount_cents,items_json,created_at,updated_at)
       VALUES ('p1','o1','kiwify','pago',3990,?,'x','x')`,
    ).run(JSON.stringify({ productId: existing.id }));
    expect(() => deleteProductRecord(db, existing.id)).toThrow(ProductInUseError);
  });

  it('exclui produto nunca vendido', () => {
    const draft = createProductRecord(db, {
      nome: 'Descartável',
      materia: 'historia',
      anoEscolar: '7ano',
    });
    deleteProductRecord(db, draft.id);
    expect(getRecordById(db, draft.id)).toBeNull();
  });
});
