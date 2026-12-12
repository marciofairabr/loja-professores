import { z } from 'zod';
import raw from './products.json' with { type: 'json' };

export const subjectSchema = z.enum([
  'matematica',
  'portugues',
  'ciencias',
  'historia',
  'geografia',
  'ingles',
]);

export const schoolYearSchema = z.enum([
  '1ano',
  '2ano',
  '3ano',
  '4ano',
  '5ano',
  '6ano',
  '7ano',
  '8ano',
  '9ano',
  'medio',
]);

export const providerSchema = z.enum(['kiwify', 'hotmart', 'testenovoprovedor']);

export const accessReleaseModeSchema = z.enum(['imediato', 'apos_7_dias']);

export const productStatusSchema = z.enum(['rascunho', 'publicado', 'arquivado']);

export const slugSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const baseProductFields = {
  id: z.string().min(1),
  slug: slugSchema,
  nome: z.string().min(3),
  materia: subjectSchema,
  anoEscolar: schoolYearSchema,
  descricao: z.string().default(''),
  resumo: z.string().max(600).default(''),
  inclui: z.array(z.string().min(1)).default([]),
  bncc: z.string().optional(),
  precoCentavos: z.number().int().nonnegative().default(0),
  precoDeCentavos: z.number().int().positive().optional(),
  provedor: providerSchema.nullable().default(null),
  plataformaProdutoId: z.string().default(''),
  checkoutUrl: z.string().default(''),
  imagem: z.string().default(''),
  nota: z.number().min(0).max(5).default(0),
  avaliacoes: z.number().int().nonnegative().default(0),
  selo: z.string().optional(),
  tipo: z.enum(['material', 'ebook', 'infoproduto']).default('material'),
  formatoConteudo: z.string().optional(),
  paginasPreview: z.number().int().min(1).max(10).default(3),
  previaArquivoCompleto: z.boolean().default(false),
  imagensPreview: z.array(z.string().min(1)).max(8).default([]),
  status: productStatusSchema.default('rascunho'),
  modoLiberacao: accessReleaseModeSchema.default('apos_7_dias'),
  upsellProductId: z.string().default(''),
  downsellProductId: z.string().default(''),
};

export const productDraftSchema = z.object(baseProductFields);

export const productFileSchema = z.object({
  caminho: z.string().min(1),
  nome: z.string().min(1).max(200),
});

export const productRecordSchema = productDraftSchema.extend({
  arquivoConteudo: z.string().min(1).nullable().default(null),
  amostraConteudo: z.string().min(1).nullable().default(null),
  arquivosConteudo: z.array(productFileSchema).max(50).default([]),
  criadoEm: z.string(),
  atualizadoEm: z.string(),
});

export const productSchema = productDraftSchema.extend({
  temArquivo: z.boolean(),
  temPreviewPdf: z.boolean(),
});

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export const productPublishedSchema = productDraftSchema.superRefine((product, ctx) => {
  const issue = (path: string[], message: string) =>
    ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });

  if (product.descricao.trim().length < 40) {
    issue(['descricao'], 'A descrição precisa ter pelo menos 40 caracteres.');
  }
  if (product.resumo.trim().length < 40) {
    issue(['resumo'], 'O resumo precisa ter pelo menos 40 caracteres.');
  }
  if (product.inclui.length < 3) {
    issue(['inclui'], 'Liste pelo menos 3 itens inclusos.');
  }
  if (
    !product.imagem.startsWith('/covers/') &&
    !product.imagem.startsWith('/uploads/capas/')
  ) {
    issue(['imagem'], 'Envie uma imagem de capa antes de publicar.');
  }
  if (product.precoCentavos <= 0) {
    issue(['precoCentavos'], 'Defina um preço maior que zero.');
  }
  if (
    product.precoDeCentavos !== undefined &&
    product.precoDeCentavos <= product.precoCentavos
  ) {
    issue(['precoDeCentavos'], 'O preço "de" precisa ser maior que o preço atual.');
  }
  if (!product.provedor) {
    issue(['provedor'], 'Escolha a plataforma de pagamento.');
  }
  if (!product.plataformaProdutoId.trim()) {
    issue(['plataformaProdutoId'], 'Informe o ID do produto na plataforma.');
  }
  if (!isHttpsUrl(product.checkoutUrl)) {
    issue(['checkoutUrl'], 'Informe uma URL de checkout https válida.');
  }
  if (product.upsellProductId && product.upsellProductId === product.id) {
    issue(['upsellProductId'], 'O upsell não pode ser o próprio produto.');
  }
  if (product.downsellProductId && product.downsellProductId === product.id) {
    issue(['downsellProductId'], 'O downsell não pode ser o próprio produto.');
  }
  if (
    product.upsellProductId &&
    product.downsellProductId &&
    product.upsellProductId === product.downsellProductId
  ) {
    issue(['downsellProductId'], 'Upsell e downsell não podem ser o mesmo produto.');
  }
});

export type ProductDraft = z.infer<typeof productDraftSchema>;
export type ProductRecord = z.infer<typeof productRecordSchema>;
export type ProductFile = z.infer<typeof productFileSchema>;
export type Product = z.infer<typeof productSchema>;
export type ProductStatus = z.infer<typeof productStatusSchema>;
export type AccessReleaseMode = z.infer<typeof accessReleaseModeSchema>;

export function productFiles(
  record: Pick<ProductRecord, 'arquivoConteudo' | 'arquivosConteudo'>,
): ProductFile[] {
  const files = [...record.arquivosConteudo];
  if (
    record.arquivoConteudo &&
    !files.some((file) => file.caminho === record.arquivoConteudo)
  ) {
    files.unshift({
      caminho: record.arquivoConteudo,
      nome: record.arquivoConteudo.split('/').pop() ?? 'arquivo',
    });
  }
  return files;
}

export function deriveResumo(descricao: string): string {
  const clean = descricao.trim().replace(/\s+/g, ' ');
  if (clean.length <= 600) return clean;
  const cut = clean.slice(0, 600);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trim();
}

const SEED_TIME = '2026-12-07T00:00:00.000Z';
const rawProducts = raw as unknown[];

export const SEED_RECORDS: ProductRecord[] = z.array(productRecordSchema).parse(
  rawProducts.map((item) => {
    const product = item as Record<string, unknown>;
    return {
      ...product,
      status: 'publicado',
      resumo: deriveResumo(String(product.descricao ?? '')),
      imagensPreview: [],
      paginasPreview: 3,
      previaArquivoCompleto: false,
      amostraConteudo: null,
      arquivoConteudo:
        typeof product.arquivoConteudo === 'string' ? product.arquivoConteudo : null,
      arquivosConteudo: [],
      modoLiberacao: (product.modoLiberacao as string) ?? 'apos_7_dias',
      criadoEm: SEED_TIME,
      atualizadoEm: SEED_TIME,
    };
  }),
);

export function toPublicProduct(record: ProductRecord): Product {
  const draft = productDraftSchema.parse(record);
  return productSchema.parse({
    ...draft,
    temArquivo: productFiles(record).length > 0,
    temPreviewPdf: Boolean(
      record.amostraConteudo ||
        (record.previaArquivoCompleto && productFiles(record).length > 0),
    ),
  });
}

export const SEED_PRODUCTS: Product[] = SEED_RECORDS.map(toPublicProduct);

export function parseProducts(input: unknown): ProductDraft[] {
  return z.array(productPublishedSchema).parse(input);
}

// TODO(Task 5): remover alias; SERVER usa o banco a partir da Task 4.
export const PRODUCTS = SEED_PRODUCTS;
