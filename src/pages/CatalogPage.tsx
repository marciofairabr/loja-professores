import { useSearchParams } from 'react-router-dom';
import type { SchoolYear, Subject } from '../../shared/types';
import { FilterBar } from '../components/FilterBar';
import { ProductCard } from '../components/ProductCard';
import { useCatalog } from '../context/CatalogContext';
import { filterProducts, sortProducts, type SortOption } from '../lib/catalog';
import { useDocumentTitle } from '../lib/useDocumentTitle';

export function CatalogPage() {
  useDocumentTitle();
  const [params] = useSearchParams();
  const { products, status, error, reload } = useCatalog();
  const materia = (params.get('materia') as Subject | null) ?? undefined;
  const ano = (params.get('ano') as SchoolYear | null) ?? undefined;
  const q = params.get('q') ?? undefined;
  const ordem = (params.get('ordem') as SortOption | null) ?? 'relevancia';

  const results = sortProducts(filterProducts(products, { materia, ano, q }), ordem);

  return (
    <main>
      <section className="border-b border-line bg-white/40">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-terracotta">
            Materiais digitais para professores
          </p>
          <h1 className="mt-4 max-w-3xl font-display text-4xl font-semibold leading-[1.05] text-ink sm:text-6xl">
            Sua próxima aula já está pronta.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">
            Planos de aula, slides e bancos de questões alinhados à BNCC, organizados por matéria e ano.
            Baixe, adapte e use na sala de aula hoje mesmo.
          </p>
          <ul className="mt-8 flex flex-wrap gap-x-8 gap-y-3 text-sm font-medium text-ink">
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="text-forest">
                ✓
              </span>
              Material pronto para usar
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="text-forest">
                ✓
              </span>
              Arquivos editáveis
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="text-forest">
                ✓
              </span>
              Pagamento seguro pela Kiwify e Hotmart
            </li>
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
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
              {materia || ano || q ? (
                <p className="text-sm text-muted">
                  Bons materiais para a sua turma estão logo abaixo.
                </p>
              ) : null}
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
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
