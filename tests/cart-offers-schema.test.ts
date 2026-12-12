import { describe, expect, it } from 'vitest';
import { productDraftSchema, productPublishedSchema } from '../shared/catalog/schema';

const minimalDraft = {
  id: 'p1',
  slug: 'aula-de-fracoes',
  nome: 'Aula de frações',
  materia: 'matematica',
  anoEscolar: '6ano',
} as const;

const publishableProduct = {
  ...minimalDraft,
  descricao:
    'Material completo de frações com exercícios, gabarito e atividades prontas para aplicar em aula.',
  resumo:
    'Resumo completo do material de frações com atividades prontas para aplicar em aula.',
  inclui: ['Apostila completa', 'Exercícios resolvidos', 'Gabarito comentado'],
  imagem: '/covers/aula-de-fracoes.jpg',
  precoCentavos: 1990,
  provedor: 'kiwify',
  plataformaProdutoId: 'prod-fracoes-1',
  checkoutUrl: 'https://pay.example.com/checkout/fracoes',
} as const;

describe('ofertas de carrinho (upsell/downsell) no schema', () => {
  it('rascunho mínimo tem upsellProductId e downsellProductId vazios por padrão', () => {
    const draft = productDraftSchema.parse(minimalDraft);
    expect(draft.upsellProductId).toBe('');
    expect(draft.downsellProductId).toBe('');
  });

  it('publicação rejeita upsellProductId igual ao próprio produto', () => {
    const result = productPublishedSchema.safeParse({
      ...publishableProduct,
      upsellProductId: publishableProduct.id,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some((issue) => issue.path.join('.') === 'upsellProductId'),
      ).toBe(true);
    }
  });

  it('publicação rejeita downsellProductId igual ao próprio produto', () => {
    const result = productPublishedSchema.safeParse({
      ...publishableProduct,
      downsellProductId: publishableProduct.id,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some((issue) => issue.path.join('.') === 'downsellProductId'),
      ).toBe(true);
    }
  });

  it('publicação rejeita upsell e downsell iguais entre si', () => {
    const result = productPublishedSchema.safeParse({
      ...publishableProduct,
      upsellProductId: 'outro-produto',
      downsellProductId: 'outro-produto',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some((issue) => issue.path.join('.') === 'downsellProductId'),
      ).toBe(true);
    }
  });

  it('publicação aceita produto válido sem ofertas vinculadas', () => {
    const result = productPublishedSchema.safeParse(publishableProduct);
    expect(result.success).toBe(true);
  });
});
