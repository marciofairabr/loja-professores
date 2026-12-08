import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { InformationTab } from './ProductForm/InformationTab';
import { PriceTab } from './ProductForm/PriceTab';
import { ImagesTab } from './ProductForm/ImagesTab';
import { ContentTab } from './ProductForm/ContentTab';
import { PreviewTab } from './ProductForm/PreviewTab';
import { useProductForm } from './ProductForm/useProductForm';
import type { ProductFormApi } from './ProductForm/types';

type TabKey = 'informacoes' | 'imagens' | 'conteudo' | 'preco' | 'previa';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'informacoes', label: 'Informações' },
  { key: 'imagens', label: 'Imagens' },
  { key: 'conteudo', label: 'Conteúdo' },
  { key: 'preco', label: 'Preço' },
  { key: 'previa', label: 'Prévia' },
];

const STATUS_LABELS: Record<ProductFormApi['status'], string> = {
  rascunho: 'Rascunho',
  publicado: 'Publicado',
  arquivado: 'Arquivado',
};

export function ProductFormPage() {
  const { id } = useParams();
  const form = useProductForm(id);
  const [tab, setTab] = useState<TabKey>('informacoes');
  const summaryRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Partial<Record<TabKey, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (form.issueList.length > 0) summaryRef.current?.focus();
  }, [form.issueList]);

  if (form.loading) {
    return <p className="text-sm text-muted">Carregando material…</p>;
  }

  if (form.loadError) {
    return (
      <div className="rounded-2xl border border-line bg-white/70 p-8">
        <p role="alert" className="text-sm text-red-700">
          {form.loadError}
        </p>
        <Link to="/admin" className="mt-4 inline-block font-semibold text-terracotta hover:underline">
          Voltar para a lista
        </Link>
      </div>
    );
  }

  const saveLabel = form.status === 'publicado' ? 'Salvar alterações (mantém publicado)' : 'Salvar rascunho';

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = TABS[nextIndex].key;
    setTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  }

  return (
    <div className="pb-28">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/admin" className="text-sm font-semibold text-muted hover:text-terracotta">
            ← Produtos
          </Link>
          <h1 className="mt-2 font-display text-3xl font-semibold text-ink">
            {form.savedId ? form.values.nome || 'Editar material' : 'Novo material'}
          </h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted">
            <span className="inline-flex rounded-full bg-paper px-3 py-1 text-xs font-semibold text-ink">
              {STATUS_LABELS[form.status]}
            </span>
            {form.isDirty ? 'Alterações não salvas' : 'Tudo salvo'}
          </p>
        </div>
      </div>

      {form.errorMessage ? (
        <div
          ref={summaryRef}
          role="alert"
          tabIndex={-1}
          className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <p className="font-semibold">{form.errorMessage}</p>
          {form.issueList.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {form.issueList.map((issue, index) => (
                <li key={`${issue.path}-${index}`}>
                  {issue.path ? (
                    <a href={`#field-${issue.path}`} className="underline">
                      {issue.message}
                    </a>
                  ) : (
                    issue.message
                  )}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {form.notice ? (
        <p
          aria-live="polite"
          className="mt-6 rounded-xl border border-forest/30 bg-forest/10 px-4 py-3 text-sm text-forest"
        >
          {form.notice}
        </p>
      ) : null}

      <div role="tablist" aria-label="Seções do material" className="mt-6 flex flex-wrap gap-2 border-b border-line">
        {TABS.map((item, index) => (
          <button
            key={item.key}
            ref={(element) => {
              tabRefs.current[item.key] = element;
            }}
            role="tab"
            type="button"
            id={`tab-${item.key}`}
            aria-selected={tab === item.key}
            aria-controls={`panel-${item.key}`}
            tabIndex={tab === item.key ? 0 : -1}
            onClick={() => setTab(item.key)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
            className={`-mb-px rounded-t-xl px-4 py-2.5 text-sm font-semibold ${
              tab === item.key
                ? 'border-b-2 border-terracotta text-terracotta'
                : 'text-muted hover:text-ink'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`panel-${tab}`}
        aria-labelledby={`tab-${tab}`}
        className="mt-6 rounded-2xl border border-line bg-white/60 p-6"
      >
        {tab === 'informacoes' ? <InformationTab form={form} /> : null}
        {tab === 'imagens' ? <ImagesTab form={form} /> : null}
        {tab === 'conteudo' ? <ContentTab form={form} /> : null}
        {tab === 'preco' ? <PriceTab form={form} /> : null}
        {tab === 'previa' ? <PreviewTab form={form} /> : null}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-end gap-3 px-4 py-3 sm:px-6">
          {form.savedId ? (
            <Link
              to={`/produto/${form.values.slug}`}
              className="mr-auto text-sm font-semibold text-muted hover:text-terracotta"
            >
              Ver na loja
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => void form.save()}
            disabled={form.saving}
            className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta disabled:opacity-60"
          >
            {saveLabel}
          </button>
          <button
            type="button"
            onClick={() => void form.publish()}
            disabled={form.saving}
            className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper hover:bg-terracotta disabled:opacity-60"
          >
            Publicar
          </button>
        </div>
      </div>
    </div>
  );
}
