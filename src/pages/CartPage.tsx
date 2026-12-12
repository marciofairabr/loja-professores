import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ProductCover } from '../components/ProductCover';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { buildCheckoutSteps, groupByProvider, resolveCartOffers } from '../lib/checkout';
import { formatBRL } from '../lib/money';
import { useDocumentTitle } from '../lib/useDocumentTitle';

const PROVIDER_LABEL = { kiwify: 'Kiwify', hotmart: 'Hotmart', testenovoprovedor: 'Teste Novo Provedor' } as const;

export function CartPage() {
  useDocumentTitle('Carrinho');
  const { items, state, add, remove, subtotalCents } = useCart();
  const { products } = useCatalog();
  const byId = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const offers = resolveCartOffers(items, byId);
  const [declined, setDeclined] = useState<ReadonlySet<string>>(new Set<string>());
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set<string>());

  const visibleOffers = offers.filter(
    (offer) =>
      !dismissed.has(offer.source.id) && !(declined.has(offer.source.id) && !offer.downsell),
  );

  if (items.length === 0) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-terracotta">Carrinho</p>
        <h1 className="mt-4 font-display text-4xl font-semibold text-ink">Seu carrinho está vazio</h1>
        <p className="mt-4 text-lg leading-relaxed text-muted">
          Explore o catálogo e escolha os materiais que vão economizar o seu próximo domingo.
        </p>
        <Link
          to="/"
          className="mt-8 inline-flex rounded-full bg-ink px-6 py-3 text-sm font-semibold text-paper transition-colors hover:bg-terracotta"
        >
          Ver materiais
        </Link>
      </main>
    );
  }

  const groups = groupByProvider(buildCheckoutSteps(state, items));

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-display text-4xl font-semibold text-ink">Seu carrinho</h1>
      <p className="mt-2 text-muted">
        {items.length} {items.length === 1 ? 'material' : 'materiais'} prontos para ir para a sua aula.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div>
          <ul className="space-y-4">
            {items.map((product) => (
              <li
                key={product.id}
                className="flex gap-4 rounded-2xl border border-line bg-white/70 p-4"
              >
                <Link to={`/produto/${product.slug}`} className="shrink-0">
                  <ProductCover
                    product={product}
                    className="h-28 w-22 rounded-lg object-cover sm:h-32 sm:w-26"
                  />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
                    {product.provedor ? PROVIDER_LABEL[product.provedor] : 'Material digital'}
                  </p>
                  <h2 className="mt-1 font-display text-lg font-semibold leading-snug text-ink">
                    <Link to={`/produto/${product.slug}`} className="hover:text-terracotta">
                      {product.nome}
                    </Link>
                  </h2>
                  <p className="mt-1 text-sm text-muted">Material digital · acesso imediato</p>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                    <p className="font-display text-xl font-semibold text-ink">
                      {formatBRL(product.precoCentavos)}
                    </p>
                    <button
                      type="button"
                      onClick={() => remove(product.id)}
                      aria-label={`Remover ${product.nome}`}
                      className="rounded-full border border-line px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:border-terracotta hover:text-terracotta"
                    >
                      Remover
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {visibleOffers.length > 0 && (
            <section className="mt-8">
              <h2 className="font-display text-2xl font-semibold text-ink">Complete sua compra</h2>
              <ul className="mt-4 space-y-4">
                {visibleOffers.map((offer) => {
                  if (declined.has(offer.source.id)) {
                    if (!offer.downsell) return null;
                    const downsell = offer.downsell;
                    return (
                      <li
                        key={offer.source.id}
                        className="flex gap-4 rounded-2xl border border-line bg-white/70 p-4"
                      >
                        <div className="shrink-0">
                          <ProductCover
                            product={downsell}
                            className="h-28 w-22 rounded-lg object-cover sm:h-32 sm:w-26"
                          />
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col">
                          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
                            Uma opção mais econômica
                          </p>
                          <h3 className="mt-1 font-display text-lg font-semibold leading-snug text-ink">
                            {downsell.nome}
                          </h3>
                          <p className="mt-1 text-sm text-muted">Material digital · acesso imediato</p>
                          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                            <p className="font-display text-xl font-semibold text-ink">
                              {formatBRL(downsell.precoCentavos)}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => add(downsell.id)}
                                aria-label={`Adicionar ${downsell.nome}`}
                                className="rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-paper transition-colors hover:bg-terracotta"
                              >
                                Adicionar
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDismissed((prev) => new Set(prev).add(offer.source.id))
                                }
                                className="rounded-full border border-line px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:border-terracotta hover:text-terracotta"
                              >
                                Dispensar
                              </button>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  }

                  const upsell = offer.upsell;
                  return (
                    <li
                      key={offer.source.id}
                      className="flex gap-4 rounded-2xl border border-line bg-white/70 p-4"
                    >
                      <div className="shrink-0">
                        <ProductCover
                          product={upsell}
                          className="h-28 w-22 rounded-lg object-cover sm:h-32 sm:w-26"
                        />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
                          {upsell.provedor ? PROVIDER_LABEL[upsell.provedor] : 'Material digital'}
                        </p>
                        <h3 className="mt-1 font-display text-lg font-semibold leading-snug text-ink">
                          {upsell.nome}
                        </h3>
                        <p className="mt-1 text-sm text-muted">Material digital · acesso imediato</p>
                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                          <p className="font-display text-xl font-semibold text-ink">
                            {formatBRL(upsell.precoCentavos)}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => add(upsell.id)}
                              aria-label={`Adicionar ${upsell.nome}`}
                              className="rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-paper transition-colors hover:bg-terracotta"
                            >
                              Adicionar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (offer.downsell) {
                                  setDeclined((prev) => new Set(prev).add(offer.source.id));
                                } else {
                                  setDismissed((prev) => new Set(prev).add(offer.source.id));
                                }
                              }}
                              className="rounded-full border border-line px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:border-terracotta hover:text-terracotta"
                            >
                              Não, obrigado
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        <aside className="h-fit rounded-2xl border border-line bg-white/80 p-6 lg:sticky lg:top-6">
          <h2 className="font-display text-xl font-semibold text-ink">Resumo</h2>
          <dl className="mt-4 space-y-2 text-sm">
            {groups.map((group) => (
              <div key={group.provider} className="flex justify-between text-muted">
                <dt>
                  {PROVIDER_LABEL[group.provider]}{' '}
                  <span className="text-xs">({group.count})</span>
                </dt>
                <dd>{formatBRL(group.subtotalCents)}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
            <span className="font-semibold text-ink">Total</span>
            <span className="font-display text-2xl font-semibold text-ink">
              {formatBRL(subtotalCents)}
            </span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            O pagamento é concluído no site da plataforma de cada material. Você será guiado etapa por
            etapa.
          </p>
          <Link
            to="/checkout"
            className="mt-5 block rounded-full bg-ink px-6 py-3 text-center text-sm font-semibold text-paper transition-colors hover:bg-terracotta"
          >
            Ir para o checkout
          </Link>
          <Link
            to="/"
            className="mt-3 block text-center text-sm font-medium text-muted hover:text-terracotta"
          >
            Continuar comprando
          </Link>
        </aside>
      </div>
    </main>
  );
}
