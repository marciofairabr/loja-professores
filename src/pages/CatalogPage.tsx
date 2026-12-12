import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { SchoolYear, Subject } from '../../shared/types';
import { FilterBar, SubjectPills } from '../components/FilterBar';
import { ProductCard } from '../components/ProductCard';
import { ProductUnavailableDialog } from '../components/ProductUnavailableDialog';
import { useCatalog } from '../context/CatalogContext';
import { getSiteSettings } from '../lib/api';
import { filterProducts, sortProducts, type SortOption } from '../lib/catalog';
import { useDocumentTitle } from '../lib/useDocumentTitle';

export function CatalogPage() {
  useDocumentTitle();
  const [params, setParams] = useSearchParams();
  const { products, status, error, reload } = useCatalog();
  const [addGoesToCheckout, setAddGoesToCheckout] = useState(true);
  const unavailableSlug = params.get('produto-indisponivel');

  function closeUnavailable() {
    setParams(
      (current) => {
        current.delete('produto-indisponivel');
        return current;
      },
      { replace: true },
    );
  }

  function seeOtherOptions() {
    closeUnavailable();
    document.getElementById('catalogo-opcoes')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  useEffect(() => {
    let active = true;
    getSiteSettings()
      .then((settings) => {
        if (active) setAddGoesToCheckout(settings.catalogAddGoesToCheckout);
      })
      .catch(() => {
        // Sem a configuração, vale o comportamento atual (direto ao checkout).
      });
    return () => {
      active = false;
    };
  }, []);
  const materia = (params.get('materia') as Subject | null) ?? undefined;
  const ano = (params.get('ano') as SchoolYear | null) ?? undefined;
  const q = params.get('q') ?? undefined;
  const ordem = (params.get('ordem') as SortOption | null) ?? 'relevancia';

  const results = sortProducts(filterProducts(products, { materia, ano, q }), ordem);

  return (
    <main>
      <section className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-8">
        <div
          className="relative overflow-hidden rounded-3xl bg-board px-6 py-12 sm:px-10 sm:py-16"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(247,243,232,0.05) 0 1px, transparent 1px 28px), repeating-linear-gradient(90deg, rgba(247,243,232,0.04) 0 1px, transparent 1px 28px), radial-gradient(120% 120% at 20% 0%, rgba(255,255,255,0.08), transparent 55%)',
          }}
        >
          <p
            aria-hidden="true"
            className="absolute right-8 top-8 hidden -rotate-6 font-hand text-2xl text-chalk xl:block"
          >
            feito à mão, pronto pra sua aula
          </p>
          <h1 className="max-w-3xl font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-giz sm:text-5xl lg:text-6xl">
            <span className="bg-[linear-gradient(transparent_64%,rgba(242,201,76,0.45)_64%)]">
              Sua próxima aula já está pronta.
            </span>
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-giz/80">
            Planos de aula, slides e bancos de questões por matéria e ano. Baixe, adapte e use na
            sala de aula.
          </p>
          <SubjectPills />
          <ul className="mt-8 flex flex-wrap gap-x-8 gap-y-3 text-sm font-medium text-giz/80">
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="text-chalk">
                ✓
              </span>
              Alinhado à BNCC
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="text-chalk">
                ✓
              </span>
              Acesso na área de membros após a confirmação
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="text-chalk">
                ✓
              </span>
              Pagamento na Kiwify, Hotmart ou Teste Novo Provedor
            </li>
          </ul>
        </div>
      </section>

      <section id="catalogo-opcoes" className="mx-auto max-w-6xl scroll-mt-6 px-4 py-10 sm:px-6">
        <FilterBar />

        {status === 'carregando' ? (
          <div
            aria-label="Carregando materiais"
            className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
          >
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                data-testid="product-skeleton"
                className="h-80 animate-pulse rounded-2xl border border-line bg-white/60"
              />
            ))}
          </div>
        ) : status === 'erro' ? (
          <div role="alert" className="mt-8 rounded-2xl border border-dashed border-line bg-white/60 p-10 text-center">
            <p className="font-display text-2xl text-ink">Não foi possível carregar o catálogo</p>
            <p className="mt-2 text-muted">{error}</p>
            <button
              type="button"
              onClick={reload}
              className="mt-6 rounded-full bg-ink px-6 py-3 text-sm font-semibold text-paper hover:bg-terracotta"
            >
              Tentar novamente
            </button>
          </div>
        ) : (
          <>
            <div className="mt-8 flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm text-muted" aria-live="polite">
                {results.length === 0
                  ? 'Nenhum material encontrado'
                  : `${results.length} ${results.length === 1 ? 'material' : 'materiais'} encontrados`}
              </p>
            </div>

            {results.length === 0 ? (
              <div className="mt-8 rounded-2xl border border-dashed border-line bg-white/50 p-12 text-center">
                <p className="font-display text-2xl text-ink">Nada por aqui ainda</p>
                <p className="mt-2 text-muted">
                  Tente outra matéria, outro ano ou uma busca mais curta.
                </p>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {results.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    addGoesToCheckout={addGoesToCheckout}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <ProductUnavailableDialog
        open={Boolean(unavailableSlug)}
        onClose={closeUnavailable}
        onSeeOptions={seeOtherOptions}
      />
    </main>
  );
}
