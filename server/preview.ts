import { createHmac, timingSafeEqual } from 'node:crypto';
import { productFiles, type ProductRecord } from '../shared/catalog/schema';
import type { ProductPreviewView } from '../shared/types';

const TOKEN_TTL_MS = 5 * 60 * 1000;

export function selectPreviewFile(record: ProductRecord): string | null {
  if (record.amostraConteudo) return record.amostraConteudo;
  if (record.previaArquivoCompleto) return productFiles(record)[0]?.caminho ?? null;
  return null;
}

function sign(productId: string, exp: number, secret: string): string {
  return createHmac('sha256', secret).update(`${productId}.${exp}`).digest('base64url');
}

export function signPreviewToken(
  productId: string,
  secret: string,
  now: Date = new Date(),
): string {
  const exp = now.getTime() + TOKEN_TTL_MS;
  return `${exp}.${sign(productId, exp, secret)}`;
}

export function verifyPreviewToken(
  productId: string,
  token: string,
  secret: string,
  now: Date = new Date(),
): boolean {
  if (!token) return false;
  const [expRaw, signature] = token.split('.');
  if (!expRaw || !signature) return false;

  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp <= now.getTime()) return false;

  const expected = Buffer.from(sign(productId, exp, secret));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function buildPreviewView(
  record: ProductRecord,
  {
    secret,
    urlPrefix = '/api/products',
  }: { secret: string; urlPrefix?: string },
): ProductPreviewView {
  const file = selectPreviewFile(record);
  return {
    resumo: record.resumo,
    imagens: record.imagensPreview,
    pdf: file
      ? {
          url: `${urlPrefix}/${record.id}/preview.pdf?t=${signPreviewToken(record.id, secret)}`,
          paginas: record.paginasPreview,
        }
      : null,
  };
}
