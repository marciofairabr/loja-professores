import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ProductCover } from '../components/ProductCover';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { getProductBySlug, SUBJECT_LABELS, YEAR_LABELS } from '../lib/catalog';
import { formatBRL } from '../lib/money';
import { NotFoundPage } from './NotFoundPage';

export function ProductPage() {
  const { slug } = useParams();
  const { products, status } = useCatalog();
  const product = slug ? getProductBySlug(products, slug) : undefined;
  const { add, state } = useCart();
  const [justAdded, setJustAdded] = useState(false);

  if (status === 'carregando') {
    return (
      <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <p className="text-muted">Carregando material…</p>
      </main>
    );
  }

  if (!product) return <NotFoundPage />;

  const inCart = state.items.some((item) => item.productId === product.id);

  function handleAdd() {
    add(product!.id);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 2200);
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <nav aria-label="Você está em" className="text-sm text-muted">
        <Link to="/" className="hover:text-terracotta">
          Catálogo
        </Link>
        <span aria-hidden="true" className="mx-2">
          /
        </span>
        <span className="text-ink">{product.nome}</span>
      </nav>

      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,380px)_1fr] lg:gap-14">
        <div>
          <ProductCover product={product} className="aspect-[4/5] w-full rounded-2xl object-cover shadow-md" />
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs text-muted">
            <div className="rounded-xl border border-line bg-white/60 px-2 py-3">
              <p className="font-display text-lg font-semibold text-ink">PDF</p>
              pronto para imprimir
            </div>
            <div className="rounded-xl border border-line bg-white/60 px-2 py-3">
              <p className="font-display text-lg font-semibold text-ink">Editável</p>
              slides e planos
            </div>
            <div className="rounded-xl border border-line bg-white/60 px-2 py-3">
              <p className="font-display text-lg font-semibold text-ink">BNCC</p>
              alinhado
            </div>
          </div>
        </div>

        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-terracotta">
            {SUBJECT_LABELS[product.materia]} · {YEAR_LABELS[product.anoEscolar]}
          </p>
          <h1 className="mt-3 font-display text-3xl font-semibold leading-tight text-ink sm:text-4xl">
            {product.nome}
          </h1>

          <div className="mt-3 flex items-center gap-2 text-sm text-muted">
            <span aria-hidden="true" className="text-terracotta">
              ★★★★★
            </span>
            <span className="font-semibold text-ink">{product.nota.toFixed(1)}</span>
            <span>· {product.avaliacoes} avaliações de professores</span>
          </div>

          <p className="mt-5 text-lg leading-relaxed text-muted">{product.descricao}</p>

          <section className="mt-8 rounded-2xl border border-line bg-white/60 p-6">
            <h2 className="font-display text-xl font-semibold text-ink">O que está incluso</h2>
            <ul className="mt-4 space-y-2.5">
              {product.inclui.map((item) => (
                <li key={item} className="flex gap-3 text-sm leading-relaxed text-ink">
                  <span aria-hidden="true" className="mt-0.5 font-bold text-forest">
                    ✓
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </section>

          {product.bncc ? (
            <section className="mt-5 rounded-2xl border border-line bg-white/40 p-6">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                Habilidade BNCC
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink">{product.bncc}</p>
            </section>
          ) : null}

          <p className="mt-5 text-xs leading-relaxed text-muted">
            Licença de uso pessoal para um professor. O material pode ser adaptado para as suas turmas,
            mas não pode ser revendido ou redistribuído.
          </p>

          <div className="mt-8 rounded-2xl border border-line bg-white/80 p-6 shadow-sm">
            <div className="flex items-end gap-3">
              {product.precoDeCentavos ? (
                <p className="text-base text-muted line-through">{formatBRL(product.precoDeCentavos)}</p>
              ) : null}
              <p className="font-display text-4xl font-semibold text-ink">
                {formatBRL(product.precoCentavos)}
              </p>
            </div>
            <p className="mt-1 text-sm text-muted">Pagamento único. Acesso imediato após a confirmação.</p>

            <button
              type="button"
              onClick={handleAdd}
              className="mt-5 w-full rounded-full bg-ink px-6 py-3.5 text-base font-semibold text-paper transition-colors hover:bg-terracotta"
            >
              {justAdded ? 'Adicionado!' : inCart ? 'Adicionar novamente' : 'Adicionar ao carrinho'}
            </button>
            <p aria-live="polite" className="mt-2 min-h-5 text-center text-sm font-medium text-forest">
              {justAdded ? 'Material adicionado ao carrinho.' : ''}
            </p>

            <Link
              to="/carrinho"
              className="mt-1 block text-center text-sm font-semibold text-terracotta hover:underline"
            >
              Ver carrinho
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-14">
        <Link to="/" className="text-sm font-semibold text-muted hover:text-terracotta">
          ← Voltar ao catálogo
        </Link>
      </div>
    </main>
  );
}
