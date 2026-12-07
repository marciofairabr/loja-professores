import { Link } from 'react-router-dom';
import type { Product } from '../../shared/catalog/schema';
import { SUBJECT_LABELS, YEAR_LABELS } from '../lib/catalog';
import { formatBRL } from '../lib/money';
import { ProductCover } from './ProductCover';

export function ProductCard({ product }: { product: Product }) {
  return (
    <article
      data-testid="product-card"
      className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-white/70 p-3 transition-shadow hover:shadow-lg"
    >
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
          <span className="absolute left-3 top-3 rounded-full bg-ink px-3 py-1 text-xs font-semibold uppercase tracking-wide text-paper">
            {product.selo}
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
          <Link
            to={`/produto/${product.slug}`}
            className="rounded-full border border-line px-4 py-2 text-sm font-semibold text-ink transition-colors hover:border-terracotta hover:text-terracotta"
          >
            Ver material
          </Link>
        </div>
      </div>
    </article>
  );
}
