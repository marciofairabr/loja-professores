import { Link, useNavigate } from 'react-router-dom';
import type { Product } from '../../shared/catalog/schema';
import { useCart } from '../context/CartContext';
import { useConsent } from '../context/ConsentContext';
import { useTracking } from '../context/TrackingContext';
import { consentSnapshot, reportFunnel } from '../lib/api';
import { SUBJECT_COLORS, SUBJECT_LABELS, YEAR_LABELS } from '../lib/catalog';
import { formatBRL } from '../lib/money';
import { getFunnelEvents, getFunnelSessionId } from '../lib/tracking';
import { ProductCover } from './ProductCover';

export function ProductCard({
  product,
  addGoesToCheckout = true,
}: {
  product: Product;
  addGoesToCheckout?: boolean;
}) {
  const navigate = useNavigate();
  const { state, add } = useCart();
  const { track } = useTracking();
  const { consent } = useConsent();
  const inCart = state.items.some((item) => item.productId === product.id);
  const discountPct =
    product.precoDeCentavos && product.precoDeCentavos > product.precoCentavos
      ? Math.round(((product.precoDeCentavos - product.precoCentavos) / product.precoDeCentavos) * 100)
      : null;

  return (
    <article
      data-testid="product-card"
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-white/70 p-3 transition-shadow hover:shadow-lg"
    >
      <div
        aria-hidden="true"
        className="-mx-3 -mt-3 mb-3 h-1.5"
        style={{ backgroundColor: SUBJECT_COLORS[product.materia] }}
      />
      <Link
        to={`/produto/${product.slug}`}
        className="relative block overflow-hidden rounded-xl"
        tabIndex={-1}
        aria-hidden="true"
      >
        <ProductCover
          product={product}
          className="aspect-[4/5] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        {product.selo ? (
          <span className="absolute left-3 top-3 -rotate-3 rounded-full bg-chalk px-3 py-1 text-xs font-bold uppercase tracking-wide text-board-deep shadow-sm">
            {product.selo}
          </span>
        ) : null}
        {discountPct ? (
          <span className="absolute right-3 top-3 rounded-full bg-forest px-2.5 py-1 text-xs font-semibold text-white">
            -{discountPct}%
          </span>
        ) : null}
      </Link>

      <div className="flex flex-1 flex-col px-1 pb-1 pt-4">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
          {SUBJECT_LABELS[product.materia]} · {YEAR_LABELS[product.anoEscolar]}
        </p>
        <h3 className="mt-2 font-display text-xl font-semibold leading-snug text-ink">
          <Link to={`/produto/${product.slug}`} className="hover:text-terracotta">
            {product.nome}
          </Link>
        </h3>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{product.descricao}</p>

        <div className="mt-3 flex items-center gap-1 text-sm text-muted" aria-label={`Nota ${product.nota} de 5`}>
          <span aria-hidden="true" className="text-terracotta">
            ★
          </span>
          <span className="font-semibold text-ink">{product.nota.toFixed(1)}</span>
          <span>({product.avaliacoes})</span>
        </div>

        <div className="mt-auto flex items-end justify-between gap-2 pt-4">
          <div>
            {product.precoDeCentavos ? (
              <p className="text-xs text-muted line-through">{formatBRL(product.precoDeCentavos)}</p>
            ) : null}
            <p className="font-display text-2xl font-semibold text-ink">
              {formatBRL(product.precoCentavos)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {inCart ? (
              <Link
                to="/carrinho"
                className="rounded-full bg-forest/10 px-3.5 py-2 text-xs font-semibold text-forest transition-colors hover:bg-forest/20"
              >
                No carrinho
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  add(product.id);
                  track('AddToCart', {
                    items: [
                      { id: product.id, nome: product.nome, precoCentavos: product.precoCentavos },
                    ],
                  });
                  reportFunnel({
                    sessionId: getFunnelSessionId(),
                    events: getFunnelEvents(),
                    consent: consentSnapshot(consent),
                  }).catch(() => {});
                  // Compra direta pelo catálogo (modo seguro desligável no admin):
                  // desligado, fica na tela e o fluxo volta à revisão do carrinho.
                  if (addGoesToCheckout) navigate('/checkout');
                }}
                aria-label={`Adicionar ${product.nome} ao carrinho`}
                className="rounded-full bg-ink px-3.5 py-2 text-xs font-semibold text-paper transition-colors hover:bg-terracotta"
              >
                Adicionar
              </button>
            )}
            <Link
              to={`/produto/${product.slug}`}
              className="rounded-full border border-line px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:border-terracotta hover:text-terracotta"
            >
              Ver material
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
