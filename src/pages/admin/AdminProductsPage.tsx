import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ProductRecord } from '../../../shared/catalog/schema';
import type { ProductStatus } from '../../../shared/types';
import {
  adminArchive,
  adminDelete,
  adminListProducts,
  adminPublish,
  adminUnpublish,
} from '../../lib/adminApi';
import { SUBJECT_LABELS, YEAR_LABELS } from '../../lib/catalog';
import { formatBRL } from '../../lib/money';

type RowAction = 'publicar' | 'despublicar' | 'arquivar' | 'excluir';

const STATUS_LABELS: Record<ProductStatus, string> = {
  rascunho: 'Rascunho',
  publicado: 'Publicado',
  arquivado: 'Arquivado',
};

type StatusFilter = 'todos' | ProductStatus;

const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'publicado', label: 'Publicados' },
  { value: 'rascunho', label: 'Rascunhos' },
  { value: 'arquivado', label: 'Arquivados' },
];

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-BR');
}

export function AdminProductsPage() {
  const [products, setProducts] = useState<ProductRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ProductRecord | null>(null);
  const [filter, setFilter] = useState<StatusFilter>('todos');
  const [query, setQuery] = useState('');
  const cancelRef = useRef<HTMLButtonElement>(null);

  const loadProducts = useCallback(async () => {
    try {
      const list = await adminListProducts();
      setProducts(list);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Erro ao carregar produtos.');
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (confirmDelete) cancelRef.current?.focus();
  }, [confirmDelete]);

  async function runAction(action: RowAction, product: ProductRecord) {
    setActionError(null);
    setBusyId(product.id);
    try {
      if (action === 'publicar') await adminPublish(product.id);
      if (action === 'despublicar') await adminUnpublish(product.id);
      if (action === 'arquivar') await adminArchive(product.id);
      if (action === 'excluir') await adminDelete(product.id);
      await loadProducts();
    } catch (reason) {
      setActionError(
        reason instanceof Error ? reason.message : 'Não foi possível concluir a ação.',
      );
    } finally {
      setBusyId(null);
      setConfirmDelete(null);
    }
  }

  const counts = useMemo(() => {
    const base: Record<ProductStatus, number> = { rascunho: 0, publicado: 0, arquivado: 0 };
    for (const product of products ?? []) base[product.status] += 1;
    return base;
  }, [products]);

  const visible = useMemo(() => {
    const term = normalize(query);
    return (products ?? []).filter((product) => {
      if (filter !== 'todos' && product.status !== filter) return false;
      if (!term) return true;
      return normalize(product.nome).includes(term);
    });
  }, [products, filter, query]);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Produtos</h1>
          <p className="mt-1 text-sm text-muted">
            Cadastre, publique e acompanhe os materiais da loja.
          </p>
        </div>
        <Link
          to="/admin/produtos/novo"
          className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-paper hover:bg-terracotta"
        >
          Novo material
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3">
        {(['publicado', 'rascunho', 'arquivado'] as const).map((status) => (
          <div key={status} className="rounded-2xl border border-line bg-white/70 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
              {FILTERS.find((item) => item.value === status)?.label}
            </p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink">{counts[status]}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setFilter(item.value)}
              aria-pressed={filter === item.value}
              className={`rounded-full px-4 py-2 text-sm font-semibold ${
                filter === item.value
                  ? 'bg-ink text-paper'
                  : 'border border-line bg-white/60 text-ink hover:border-terracotta'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="ml-auto">
          <label htmlFor="admin-search" className="sr-only">
            Buscar por nome
          </label>
          <input
            id="admin-search"
            type="search"
            placeholder="Buscar por nome"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-64 rounded-full border border-line bg-white px-4 py-2 text-sm text-ink focus:border-terracotta focus:outline-none"
          />
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {actionError ? (
        <p role="alert" className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {actionError}
        </p>
      ) : null}

      {products === null && !error ? (
        <p className="mt-8 text-sm text-muted">Carregando produtos…</p>
      ) : null}

      {products !== null && visible.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-line bg-white/60 p-10 text-center">
          <p className="font-display text-xl text-ink">Nenhum produto neste filtro</p>
          <p className="mt-2 text-sm text-muted">Ajuste a busca ou crie um novo material.</p>
        </div>
      ) : null}

      {visible.length > 0 ? (
        <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-white/70">
          <table className="hidden w-full text-left text-sm md:table">
            <thead className="border-b border-line bg-paper/60 text-xs uppercase tracking-[0.12em] text-muted">
              <tr>
                <th className="px-4 py-3">Material</th>
                <th className="px-4 py-3">Matéria / ano</th>
                <th className="px-4 py-3">Preço</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Atualizado</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((product) => (
                <tr key={product.id} className="border-b border-line/70 last:border-0 align-middle">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <ProductThumb product={product} />
                      <div>
                        <p className="font-semibold text-ink">{product.nome}</p>
                        <p className="text-xs text-muted">{product.slug}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {SUBJECT_LABELS[product.materia]} · {YEAR_LABELS[product.anoEscolar]}
                  </td>
                  <td className="px-4 py-3 text-ink">{formatPrice(product)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={product.status} />
                  </td>
                  <td className="px-4 py-3 text-muted">{formatDate(product.atualizadoEm)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <RowActions
                        product={product}
                        busy={busyId === product.id}
                        onAction={runAction}
                        onAskDelete={setConfirmDelete}
                      />
                      <Link
                        to={`/admin/produtos/${product.id}`}
                        className="font-semibold text-terracotta hover:underline"
                      >
                        Editar
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="divide-y divide-line/70 md:hidden">
            {visible.map((product) => (
              <li key={product.id} className="p-4">
                <div className="flex gap-3">
                  <ProductThumb product={product} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{product.nome}</p>
                    <p className="mt-1 text-xs text-muted">
                      {SUBJECT_LABELS[product.materia]} · {YEAR_LABELS[product.anoEscolar]}
                    </p>
                    <p className="mt-2 text-sm text-ink">{formatPrice(product)}</p>
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <StatusBadge status={product.status} />
                      <Link
                        to={`/admin/produtos/${product.id}`}
                        className="text-sm font-semibold text-terracotta hover:underline"
                      >
                        Editar
                      </Link>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <RowActions
                        product={product}
                        busy={busyId === product.id}
                        onAction={runAction}
                        onAskDelete={setConfirmDelete}
                      />
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {confirmDelete ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-title"
          aria-describedby="confirm-delete-description"
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-paper p-6 shadow-xl">
            <h2 id="confirm-delete-title" className="font-display text-xl font-semibold text-ink">
              Excluir material?
            </h2>
            <p id="confirm-delete-description" className="mt-2 text-sm text-muted">
              Esta ação não pode ser desfeita. Se o material já foi vendido, arquive em vez de excluir.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                ref={cancelRef}
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void runAction('excluir', confirmDelete)}
                disabled={busyId === confirmDelete.id}
                className="rounded-full bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                Confirmar exclusão
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function RowActions({
  product,
  busy,
  onAction,
  onAskDelete,
}: {
  product: ProductRecord;
  busy: boolean;
  onAction: (action: RowAction, product: ProductRecord) => Promise<void>;
  onAskDelete: (product: ProductRecord) => void;
}) {
  return (
    <>
      {product.status === 'rascunho' ? (
        <ActionButton onClick={() => void onAction('publicar', product)} disabled={busy}>
          Publicar
        </ActionButton>
      ) : null}
      {product.status === 'publicado' ? (
        <ActionButton onClick={() => void onAction('despublicar', product)} disabled={busy}>
          Despublicar
        </ActionButton>
      ) : null}
      {product.status !== 'arquivado' ? (
        <ActionButton onClick={() => void onAction('arquivar', product)} disabled={busy}>
          Arquivar
        </ActionButton>
      ) : null}
      {product.status === 'arquivado' ? (
        <ActionButton onClick={() => onAskDelete(product)} disabled={busy}>
          Excluir
        </ActionButton>
      ) : null}
    </>
  );
}

function ActionButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="min-h-[44px] rounded-full border border-line bg-white px-3 py-2 text-xs font-semibold text-ink hover:border-terracotta hover:text-terracotta disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function ProductThumb({ product }: { product: ProductRecord }) {
  if (!product.imagem) {
    return (
      <div
        aria-hidden="true"
        className="h-14 w-11 shrink-0 rounded-md border border-line bg-paper"
      />
    );
  }
  return (
    <img
      src={product.imagem}
      alt=""
      loading="lazy"
      className="h-14 w-11 shrink-0 rounded-md border border-line bg-paper object-cover"
    />
  );
}

function StatusBadge({ status }: { status: ProductStatus }) {
  const palette: Record<ProductStatus, string> = {
    publicado: 'bg-forest/10 text-forest',
    rascunho: 'bg-amber-100 text-amber-800',
    arquivado: 'bg-stone-200 text-stone-700',
  };
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${palette[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

function formatPrice(product: ProductRecord): string {
  return product.precoCentavos > 0 ? formatBRL(product.precoCentavos) : 'Sem preço';
}
