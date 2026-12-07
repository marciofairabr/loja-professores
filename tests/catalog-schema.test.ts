import { describe, expect, it } from 'vitest';
import {
  SEED_PRODUCTS,
  SEED_RECORDS,
  productDraftSchema,
  productPublishedSchema,
  toPublicProduct,
} from '../shared/catalog/schema';
import { slugify } from '../shared/slug';

describe('schema de produto', () => {
  it('aceita rascunho mínimo e aplica defaults', () => {
    const draft = productDraftSchema.parse({
      id: 'p1',
      slug: 'aula-de-fracoes',
      nome: 'Aula de frações',
      materia: 'matematica',
      anoEscolar: '6ano',
    });
    expect(draft.status).toBe('rascunho');
    expect(draft.precoCentavos).toBe(0);
    expect(draft.inclui).toEqual([]);
    expect(draft.provedor).toBeNull();
    expect(draft.previaArquivoCompleto).toBe(false);
  });

  it('recusa publicar sem capa, checkout, provedor e preço', () => {
    const result = productPublishedSchema.safeParse({
      id: 'p1',
      slug: 'aula-de-fracoes',
      nome: 'Aula de frações',
      materia: 'matematica',
      anoEscolar: '6ano',
    });
    expect(result.success).toBe(false);
  });

  it('semeia 9 registros válidos para publicação', () => {
    expect(SEED_RECORDS).toHaveLength(9);
    for (const record of SEED_RECORDS) {
      expect(productPublishedSchema.safeParse(record).success).toBe(true);
    }
  });

  it('projeção pública esconde caminhos privados', () => {
    const publicProduct = toPublicProduct(SEED_RECORDS[0]);
    expect('arquivoConteudo' in publicProduct).toBe(false);
    expect('amostraConteudo' in publicProduct).toBe(false);
    expect(publicProduct.temArquivo).toBe(true);
    expect(publicProduct.temPreviewPdf).toBe(false);
  });

  it('semeia produtos públicos com o mesmo conteúdo dos registros', () => {
    expect(SEED_PRODUCTS).toHaveLength(9);
    expect(SEED_PRODUCTS[0].nome).toBe(SEED_RECORDS[0].nome);
    expect(SEED_PRODUCTS[0].status).toBe('publicado');
  });

  it('gera slug sem acento', () => {
    expect(slugify('Funções na prática: 8º ano')).toBe('funcoes-na-pratica-8-ano');
  });
});
