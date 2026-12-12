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

export interface CartOffer {
  source: Product;
  upsell: Product;
  downsell: Product | null;
}

export function resolveCartOffers(
  items: Product[],
  byId: ReadonlyMap<string, Product>,
): CartOffer[] {
  const cartIds = new Set(items.map((item) => item.id));
  const seen = new Set<string>();
  const offers: CartOffer[] = [];

  for (const item of items) {
    const upId = item.upsellProductId;
    if (!upId) continue;
    const upsell = byId.get(upId);
    if (!upsell || upsell.id === item.id || cartIds.has(upsell.id) || seen.has(upsell.id)) {
      continue;
    }
    seen.add(upsell.id);

    let downsell: Product | null = null;
    const downId = item.downsellProductId;
    if (downId) {
      const candidate = byId.get(downId);
      if (
        candidate &&
        candidate.id !== item.id &&
        candidate.id !== upsell.id &&
        !cartIds.has(candidate.id)
      ) {
        downsell = candidate;
      }
    }

    offers.push({ source: item, upsell, downsell });
  }

  return offers;
}

