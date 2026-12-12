import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  SEED_RECORDS,
  productDraftSchema,
  productPublishedSchema,
  productRecordSchema,
  slugSchema,
  type ProductRecord,
  type ProductStatus,
} from '../shared/catalog/schema';
import { slugify } from '../shared/slug';
import { withTransaction } from './db';

export class SlugTakenError extends Error {
  constructor(slug: string) {
    super(`O slug "${slug}" já está em uso.`);
    this.name = 'SlugTakenError';
  }
}

export class ProductNotFoundError extends Error {
  constructor(id: string) {
    super(`Produto ${id} não encontrado.`);
    this.name = 'ProductNotFoundError';
  }
}

export class ProductInUseError extends Error {
  constructor() {
    super('Produto já vendido; arquive em vez de excluir.');
    this.name = 'ProductInUseError';
  }
}

export interface PublishIssue {
  path: string;
  message: string;
}

export class PublishValidationError extends Error {
  readonly issues: PublishIssue[];

  constructor(issues: PublishIssue[]) {
    super('Produto incompleto para publicação.');
    this.name = 'PublishValidationError';
    this.issues = issues;
  }
}

export function isStoredPath(value: string): boolean {
  if (!value || value.includes('\0') || value.includes('\\')) return false;
  if (value.startsWith('/') || /^[a-zA-Z]:/.test(value)) return false;
  return value.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

const storedPathSchema = z.string().min(1).refine(isStoredPath, 'Caminho de arquivo inválido.');

export const productInputSchema = productDraftSchema
  .omit({ id: true, status: true })
  .extend({
    slug: slugSchema.optional(),
    arquivoConteudo: storedPathSchema.nullable().optional(),
    arquivosConteudo: z
      .array(
        z.object({
          caminho: storedPathSchema,
          nome: z.string().trim().min(1).max(200),
        }),
      )
      .max(50)
      .optional(),
    amostraConteudo: storedPathSchema.nullable().optional(),
  });

export type ProductInput = z.input<typeof productInputSchema>;

const COLUMNS = [
  'id',
  'slug',
  'nome',
  'materia',
  'ano_escolar',
  'descricao',
  'resumo',
  'inclui_json',
  'bncc',
  'preco_centavos',
  'preco_de_centavos',
  'provedor',
  'plataforma_produto_id',
  'checkout_url',
  'imagem',
  'nota',
  'avaliacoes',
  'selo',
  'tipo',
  'formato_conteudo',
  'paginas_preview',
  'previa_arquivo_completo',
  'imagens_preview_json',
  'status',
  'arquivo_conteudo',
  'amostra_conteudo',
  'arquivos_conteudo_json',
  'modo_liberacao',
  'upsell_product_id',
  'downsell_product_id',
  'criado_em',
  'atualizado_em',
] as const;

type Column = (typeof COLUMNS)[number];

interface ProductRow {
  id: string;
  slug: string;
  nome: string;
  materia: string;
  ano_escolar: string;
  descricao: string;
  resumo: string;
  inclui_json: string;
  bncc: string | null;
  preco_centavos: number;
  preco_de_centavos: number | null;
  provedor: string | null;
  plataforma_produto_id: string;
  checkout_url: string;
  imagem: string;
  nota: number;
  avaliacoes: number;
  selo: string | null;
  tipo: string;
  formato_conteudo: string | null;
  paginas_preview: number;
  previa_arquivo_completo: number;
  imagens_preview_json: string;
  status: string;
  arquivo_conteudo: string | null;
  amostra_conteudo: string | null;
  arquivos_conteudo_json: string;
  modo_liberacao: string | null;
  upsell_product_id: string | null;
  downsell_product_id: string | null;
  criado_em: string;
  atualizado_em: string;
}

function parseStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function parseProductFiles(raw: string): { caminho: string; nome: string }[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      if (item === null || typeof item !== 'object') return [];
      const { caminho, nome } = item as { caminho?: unknown; nome?: unknown };
      return typeof caminho === 'string' && typeof nome === 'string' && caminho && nome
        ? [{ caminho, nome }]
        : [];
    });
  } catch {
    return [];
  }
}

function rowToRecord(row: ProductRow): ProductRecord {
  return productRecordSchema.parse({
    id: row.id,
    slug: row.slug,
    nome: row.nome,
    materia: row.materia,
    anoEscolar: row.ano_escolar,
    descricao: row.descricao,
    resumo: row.resumo,
    inclui: parseStringArray(row.inclui_json),
    bncc: row.bncc ?? undefined,
    precoCentavos: row.preco_centavos,
    precoDeCentavos: row.preco_de_centavos ?? undefined,
    provedor: row.provedor ?? null,
    plataformaProdutoId: row.plataforma_produto_id,
    checkoutUrl: row.checkout_url,
    imagem: row.imagem,
    nota: row.nota,
    avaliacoes: row.avaliacoes,
    selo: row.selo ?? undefined,
    tipo: row.tipo,
    formatoConteudo: row.formato_conteudo ?? undefined,
    paginasPreview: row.paginas_preview,
    previaArquivoCompleto: Boolean(row.previa_arquivo_completo),
    imagensPreview: parseStringArray(row.imagens_preview_json),
    status: row.status,
    arquivoConteudo: row.arquivo_conteudo,
    amostraConteudo: row.amostra_conteudo,
    arquivosConteudo: parseProductFiles(row.arquivos_conteudo_json),
    modoLiberacao: (row.modo_liberacao as any) ?? 'apos_7_dias',
    upsellProductId: row.upsell_product_id ?? '',
    downsellProductId: row.downsell_product_id ?? '',
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em,
  });
}

function toColumnValues(record: ProductRecord): Record<Column, string | number | null> {
  return {
    id: record.id,
    slug: record.slug,
    nome: record.nome,
    materia: record.materia,
    ano_escolar: record.anoEscolar,
    descricao: record.descricao,
    resumo: record.resumo,
    inclui_json: JSON.stringify(record.inclui),
    bncc: record.bncc ?? null,
    preco_centavos: record.precoCentavos,
    preco_de_centavos: record.precoDeCentavos ?? null,
    provedor: record.provedor,
    plataforma_produto_id: record.plataformaProdutoId,
    checkout_url: record.checkoutUrl,
    imagem: record.imagem,
    nota: record.nota,
    avaliacoes: record.avaliacoes,
    selo: record.selo ?? null,
    tipo: record.tipo,
    formato_conteudo: record.formatoConteudo ?? null,
    paginas_preview: record.paginasPreview,
    previa_arquivo_completo: record.previaArquivoCompleto ? 1 : 0,
    imagens_preview_json: JSON.stringify(record.imagensPreview),
    status: record.status,
    arquivo_conteudo: record.arquivoConteudo,
    amostra_conteudo: record.amostraConteudo,
    arquivos_conteudo_json: JSON.stringify(record.arquivosConteudo),
    modo_liberacao: record.modoLiberacao,
    upsell_product_id: record.upsellProductId,
    downsell_product_id: record.downsellProductId,
    criado_em: record.criadoEm,
    atualizado_em: record.atualizadoEm,
  };
}

function insertRecord(db: DatabaseSync, record: ProductRecord): void {
  const values = toColumnValues(record);
  const placeholders = COLUMNS.map(() => '?').join(', ');
  db.prepare(`INSERT INTO products (${COLUMNS.join(', ')}) VALUES (${placeholders})`).run(
    ...COLUMNS.map((column) => values[column]),
  );
}

function updateRecord(db: DatabaseSync, record: ProductRecord): void {
  const values = toColumnValues(record);
  const assignments = COLUMNS.filter((column) => column !== 'id')
    .map((column) => `${column} = ?`)
    .join(', ');
  db.prepare(`UPDATE products SET ${assignments} WHERE id = ?`).run(
    ...COLUMNS.filter((column) => column !== 'id').map((column) => values[column]),
    record.id,
  );
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && error.message.includes('UNIQUE constraint failed');
}

function slugTaken(db: DatabaseSync, slug: string): boolean {
  return Boolean(db.prepare('SELECT 1 FROM products WHERE slug = ?').get(slug));
}

function uniqueSlug(db: DatabaseSync, base: string): string {
  const root = base || 'material';
  let candidate = root;
  let suffix = 2;
  while (slugTaken(db, candidate)) {
    candidate = `${root}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

export function seedCatalog(db: DatabaseSync): number {
  const seeded = db.prepare("SELECT valor FROM meta WHERE chave = 'catalog_seeded'").get() as
    | { valor: string }
    | undefined;
  if (seeded) return 0;

  return withTransaction(db, () => {
    for (const record of SEED_RECORDS) insertRecord(db, record);
    db.prepare("INSERT OR REPLACE INTO meta (chave, valor) VALUES ('catalog_seeded', ?)").run(
      new Date().toISOString(),
    );
    return SEED_RECORDS.length;
  });
}

export function listPublishedRecords(db: DatabaseSync): ProductRecord[] {
  return (db
    .prepare("SELECT * FROM products WHERE status = 'publicado' ORDER BY rowid ASC")
    .all() as unknown as ProductRow[]).map(rowToRecord);
}

export function listAllRecords(db: DatabaseSync): ProductRecord[] {
  return (db.prepare('SELECT * FROM products ORDER BY rowid ASC').all() as unknown as ProductRow[]).map(
    rowToRecord,
  );
}

export function getRecordById(db: DatabaseSync, id: string): ProductRecord | null {
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as ProductRow | undefined;
  return row ? rowToRecord(row) : null;
}

export function getRecordBySlug(db: DatabaseSync, slug: string): ProductRecord | null {
  const row = db.prepare('SELECT * FROM products WHERE slug = ?').get(slug) as ProductRow | undefined;
  return row ? rowToRecord(row) : null;
}

export function findRecordByPlatformProductId(
  db: DatabaseSync,
  platformProductId: string,
): ProductRecord | null {
  const row = db
    .prepare('SELECT * FROM products WHERE plataforma_produto_id = ? LIMIT 1')
    .get(platformProductId) as ProductRow | undefined;
  return row ? rowToRecord(row) : null;
}

export function createProductRecord(db: DatabaseSync, input: ProductInput): ProductRecord {
  const parsed = productInputSchema.parse(input);
  const id = randomUUID();
  const now = new Date().toISOString();
  const slug =
    parsed.slug === undefined ? uniqueSlug(db, slugify(parsed.nome)) : parsed.slug;

  if (parsed.slug !== undefined && slugTaken(db, parsed.slug)) {
    throw new SlugTakenError(parsed.slug);
  }

  const record = productRecordSchema.parse({
    ...parsed,
    id,
    slug,
    status: 'rascunho',
    arquivoConteudo: parsed.arquivoConteudo ?? null,
    amostraConteudo: parsed.amostraConteudo ?? null,
    arquivosConteudo: parsed.arquivosConteudo ?? [],
    criadoEm: now,
    atualizadoEm: now,
  });

  try {
    insertRecord(db, record);
  } catch (error) {
    if (isUniqueViolation(error)) throw new SlugTakenError(slug);
    throw error;
  }

  return getRecordById(db, id)!;
}

export function updateProductRecord(
  db: DatabaseSync,
  id: string,
  input: ProductInput,
): ProductRecord {
  const existing = getRecordById(db, id);
  if (!existing) throw new ProductNotFoundError(id);

  const parsed = productInputSchema.parse(input);
  const slug = parsed.slug ?? existing.slug;
  if (slug !== existing.slug && slugTaken(db, slug)) {
    throw new SlugTakenError(slug);
  }

  const record = productRecordSchema.parse({
    ...parsed,
    id,
    slug,
    status: existing.status,
    arquivoConteudo: parsed.arquivoConteudo === undefined ? existing.arquivoConteudo : parsed.arquivoConteudo,
    amostraConteudo: parsed.amostraConteudo === undefined ? existing.amostraConteudo : parsed.amostraConteudo,
    arquivosConteudo:
      parsed.arquivosConteudo === undefined
        ? existing.arquivosConteudo
        : parsed.arquivosConteudo,
    criadoEm: existing.criadoEm,
    atualizadoEm: new Date().toISOString(),
  });

  try {
    updateRecord(db, record);
  } catch (error) {
    if (isUniqueViolation(error)) throw new SlugTakenError(slug);
    throw error;
  }

  return getRecordById(db, id)!;
}

export function publishProductRecord(db: DatabaseSync, id: string): ProductRecord {
  const record = getRecordById(db, id);
  if (!record) throw new ProductNotFoundError(id);

  const result = productPublishedSchema.safeParse(record);
  if (!result.success) {
    throw new PublishValidationError(
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }

  db.prepare("UPDATE products SET status = 'publicado', atualizado_em = ? WHERE id = ?").run(
    new Date().toISOString(),
    id,
  );
  return getRecordById(db, id)!;
}

export function unpublishProductRecord(db: DatabaseSync, id: string): ProductRecord {
  const record = getRecordById(db, id);
  if (!record) throw new ProductNotFoundError(id);

  db.prepare("UPDATE products SET status = 'rascunho', atualizado_em = ? WHERE id = ?").run(
    new Date().toISOString(),
    id,
  );
  return getRecordById(db, id)!;
}

export function archiveProductRecord(db: DatabaseSync, id: string): ProductRecord {
  const record = getRecordById(db, id);
  if (!record) throw new ProductNotFoundError(id);

  db.prepare("UPDATE products SET status = 'arquivado', atualizado_em = ? WHERE id = ?").run(
    new Date().toISOString(),
    id,
  );
  return getRecordById(db, id)!;
}

function purchaseMentionsProduct(raw: string, productId: string): boolean {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.some(
        (item) => item !== null && typeof item === 'object' && (item as { productId?: unknown }).productId === productId,
      );
    }
    if (parsed !== null && typeof parsed === 'object') {
      return (parsed as { productId?: unknown }).productId === productId;
    }
    return false;
  } catch {
    return raw.includes(productId);
  }
}

export function deleteProductRecord(db: DatabaseSync, id: string): void {
  const record = getRecordById(db, id);
  if (!record) throw new ProductNotFoundError(id);

  const rows = db.prepare('SELECT items_json FROM purchases').all() as { items_json: string }[];
  const inPurchases = rows.some((row) => purchaseMentionsProduct(row.items_json, id));
  const inEntitlements = Boolean(
    db.prepare('SELECT 1 FROM entitlements WHERE product_id = ? LIMIT 1').get(id),
  );

  if (inPurchases || inEntitlements) throw new ProductInUseError();

  db.prepare('DELETE FROM products WHERE id = ?').run(id);
}

export function countByStatus(db: DatabaseSync): Record<ProductStatus, number> {
  const counts: Record<ProductStatus, number> = { rascunho: 0, publicado: 0, arquivado: 0 };
  const rows = db
    .prepare('SELECT status, COUNT(*) AS total FROM products GROUP BY status')
    .all() as { status: ProductStatus; total: number }[];
  for (const row of rows) counts[row.status] = row.total;
  return counts;
}

