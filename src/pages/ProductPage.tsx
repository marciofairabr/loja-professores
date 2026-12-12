import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ProductCover } from '../components/ProductCover';
import { PreviewSection } from '../components/PreviewSection';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { useConsent } from '../context/ConsentContext';
import { useTracking } from '../context/TrackingContext';
import { consentSnapshot, getProductPreview, reportFunnel } from '../lib/api';
import { getProductBySlug, SUBJECT_COLORS, SUBJECT_LABELS, YEAR_LABELS } from '../lib/catalog';
import { formatBRL } from '../lib/money';
import { getFunnelEvents, getFunnelSessionId } from '../lib/tracking';
import { useDocumentTitle } from '../lib/useDocumentTitle';
import type { ProductPreviewView } from '../../shared/types';
import { NotFoundPage } from './NotFoundPage';

export function ProductPage() {
  const { slug } = useParams();
  const { products, status } = useCatalog();
  const product = slug ? getProductBySlug(products, slug) : undefined;
  const { add, state } = useCart();
  const { track } = useTracking();
  const { consent } = useConsent();
  const [justAdded, setJustAdded] = useState(false);
  const [preview, setPreview] = useState<ProductPreviewView | null>(null);
  const viewed = useRef<string | null>(null);

  useDocumentTitle(product?.nome);

  useEffect(() => {
    if (!product || viewed.current === product.id) return;
    viewed.current = product.id;
    track('ViewContent', {
      items: [{ id: product.id, nome: product.nome, precoCentavos: product.precoCentavos }],
    });
  }, [product, track]);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    getProductPreview(slug)
      .then((value) => {
        if (active) setPreview(value);
      })
      .catch(() => {
        // prévia é opcional; falha silenciosa mantém a página utilizável
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (status === 'carregando') {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12" aria-label="Carregando material">
        <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,380px)_1fr] lg:gap-14">
          <div className="aspect-[4/5] w-full animate-pulse rounded-2xl border border-line bg-white/60" />
          <div className="space-y-4">
            <div className="h-4 w-40 animate-pulse rounded bg-line/70" />
            <div className="h-10 w-3/4 animate-pulse rounded bg-line/70" />
            <div className="h-24 w-full animate-pulse rounded bg-line/50" />
            <div className="h-44 w-full animate-pulse rounded-2xl bg-white/60" />
          </div>
        </div>
      </main>
    );
  }

  if (!product) {
    // Falha ao carregar o catálogo mantém o 404; produto ausente volta ao
    // catálogo com o aviso de indisponibilidade (vale para qualquer slug).
    if (status === 'erro') return <NotFoundPage />;
    return (
      <Navigate to={slug ? `/?produto-indisponivel=${encodeURIComponent(slug)}` : '/'} replace />
    );
  }

  const inCart = state.items.some((item) => item.productId === product.id);
  const filledStars = Math.max(0, Math.min(5, Math.round(product.nota)));
  const starsText = '★'.repeat(filledStars) + '☆'.repeat(5 - filledStars);

  function handleAdd() {
    add(product!.id);
    track('AddToCart', {
      items: [{ id: product!.id, nome: product!.nome, precoCentavos: product!.precoCentavos }],
    });
    reportFunnel({
      sessionId: getFunnelSessionId(),
      events: getFunnelEvents(),
      consent: consentSnapshot(consent),
    }).catch(() => {});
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
              <p className="font-display text-lg font-semibold text-ink">
                {product.tipo === 'ebook' ? 'Ebook' : product.tipo === 'infoproduto' ? 'Digital' : 'PDF'}
              </p>
              {product.tipo === 'ebook' ? 'leitura prática' : 'pronto para imprimir'}
            </div>
            <div className="rounded-xl border border-line bg-white/60 px-2 py-3">
              <p className="font-display text-lg font-semibold text-ink">
                {product.formatoConteudo ? 'Formato' : 'Editável'}
              </p>
              {product.formatoConteudo ?? 'slides e planos'}
            </div>
            <div className="rounded-xl border border-line bg-white/60 px-2 py-3">
              <p className="font-display text-lg font-semibold text-ink">
                {product.bncc ? 'BNCC' : 'Prático'}
              </p>
              {product.bncc ? 'alinhado' : 'uso imediato'}
            </div>
          </div>
        </div>

        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-terracotta">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: SUBJECT_COLORS[product.materia] }}
            />
            <span>
              {SUBJECT_LABELS[product.materia]} · {YEAR_LABELS[product.anoEscolar]}
            </span>
          </p>
          <h1 className="mt-3 font-display text-3xl font-semibold leading-tight text-ink sm:text-4xl">
            {product.nome}
          </h1>

          <div
            className="mt-3 flex items-center gap-2 text-sm text-muted"
            aria-label={`Nota ${product.nota.toFixed(1)} de 5 em ${product.avaliacoes} avaliações`}
          >
            <span aria-hidden="true" className="text-terracotta">
              {starsText}
            </span>
            <span className="font-semibold text-ink">{product.nota.toFixed(1)}</span>
            <span>· {product.avaliacoes} avaliações de professores</span>
          </div>

          <p className="mt-5 text-lg leading-relaxed text-muted">{product.descricao}</p>

          {preview ? <PreviewSection {...preview} /> : null}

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

            {inCart ? (
              <Link
                to="/carrinho"
                className="mt-5 block w-full rounded-full bg-forest px-6 py-3.5 text-center text-base font-semibold text-white transition-colors hover:bg-forest/90"
              >
                {justAdded ? 'Adicionado! Ir para o carrinho' : 'Já está no carrinho — ir para o carrinho'}
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleAdd}
                className="mt-5 w-full rounded-full bg-ink px-6 py-3.5 text-base font-semibold text-paper transition-colors hover:bg-terracotta"
              >
                Adicionar ao carrinho
              </button>
            )}

            <p aria-live="polite" className="mt-2 min-h-5 text-center text-sm font-medium text-forest">
              {justAdded ? 'Material adicionado ao carrinho.' : ''}
            </p>

            {!inCart ? (
              <Link
                to="/carrinho"
                className="mt-1 block text-center text-sm font-semibold text-terracotta hover:underline"
              >
                Ver carrinho
              </Link>
            ) : null}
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
