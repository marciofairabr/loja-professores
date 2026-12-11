import type { Product } from '../../shared/catalog/schema';
import type { Provider } from '../../shared/types';
import type { CartState } from './cart';

export interface CheckoutStep {
  productId: string;
  provider: Provider;
  title: string;
  amountCents: number;
}

const PROVIDER_ORDER: Provider[] = ['kiwify', 'hotmart', 'testenovoprovedor'];

export function buildCheckoutSteps(cart: CartState, products: Product[]): CheckoutStep[] {
  const byId = new Map(products.map((product) => [product.id, product]));
  const items = cart.items
    .map((item) => byId.get(item.productId))
    .filter((product): product is Product => Boolean(product));

  return PROVIDER_ORDER.flatMap((provider) =>
    items
      .filter((product) => product.provedor === provider)
      .map((product) => ({
        productId: product.id,
        provider,
        title: product.nome,
        amountCents: product.precoCentavos,
      })),
  );
}

export function groupByProvider(
  steps: CheckoutStep[],
): { provider: Provider; count: number; subtotalCents: number }[] {
  return PROVIDER_ORDER.filter((provider) => steps.some((step) => step.provider === provider)).map(
    (provider) => {
      const group = steps.filter((step) => step.provider === provider);
      return {
        provider,
        count: group.length,
        subtotalCents: group.reduce((total, step) => total + step.amountCents, 0),
      };
    },
  );
}

export function appendRefs(url: string, param: string | undefined, value: string): string {
  if (!param) return url;
  const target = new URL(url);
  target.searchParams.set(param, value);
  return target.toString();
}

