import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { SchoolYear, Subject } from '../../shared/types';
import {
  SUBJECTS,
  SUBJECT_COLORS,
  SUBJECT_LABELS,
  YEARS,
  YEAR_LABELS,
  type SortOption,
} from '../lib/catalog';

export function SubjectPills() {
  const [params, setParams] = useSearchParams();
  const materia = params.get('materia') as Subject | null;

  function update(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  function toggleSubject(subject: Subject) {
    update('materia', materia === subject ? null : subject);
  }

  return (
    <div className="mt-8 flex flex-wrap gap-2">
      <button
        type="button"
        aria-pressed={!materia}
        onClick={() => update('materia', null)}
        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors ${
          !materia
            ? 'border-transparent bg-giz font-semibold text-board'
            : 'border-giz/30 font-medium text-giz/85 hover:border-chalk hover:text-white'
        }`}
      >
        Todas as matérias
      </button>
      {SUBJECTS.map((subject) => (
        <button
          key={subject}
          type="button"
          aria-pressed={materia === subject}
          onClick={() => toggleSubject(subject)}
          className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors ${
            materia === subject
              ? 'border-transparent bg-giz font-semibold text-board'
              : 'border-giz/30 font-medium text-giz/85 hover:border-chalk hover:text-white'
          }`}
        >
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: SUBJECT_COLORS[subject] }}
          />
          {SUBJECT_LABELS[subject]}
        </button>
      ))}
    </div>
  );
}

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'relevancia', label: 'Relevância' },
  { value: 'preco-asc', label: 'Menor preço' },
  { value: 'preco-desc', label: 'Maior preço' },
];

export function FilterBar() {
  const [params, setParams] = useSearchParams();
  const materia = params.get('materia') as Subject | null;
  const ano = params.get('ano') as SchoolYear | null;
  const ordem = (params.get('ordem') as SortOption | null) ?? 'relevancia';
  const q = params.get('q') ?? '';
  const [search, setSearch] = useState(q);

  useEffect(() => {
    setSearch(q);
  }, [q]);

  function update(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  function commitSearch(value: string) {
    setSearch(value);
    update('q', value.trim() || null);
  }

  const hasFilters = Boolean(materia || ano || q || (ordem && ordem !== 'relevancia'));

  return (
    <section aria-label="Filtros do catálogo" className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto]">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="busca" className="text-xs font-semibold uppercase tracking-wide text-muted">
            Buscar material
          </label>
          <input
            id="busca"
            type="search"
            value={search}
            onChange={(event) => commitSearch(event.target.value)}
            placeholder="Ex.: funções, redação, ecossistemas"
            className="rounded-xl border border-line bg-white/80 px-4 py-2.5 text-sm text-ink outline-none transition-colors focus:border-terracotta"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="ano" className="text-xs font-semibold uppercase tracking-wide text-muted">
            Ano escolar
          </label>
          <select
            id="ano"
            value={ano ?? ''}
            onChange={(event) => update('ano', event.target.value || null)}
            className="rounded-xl border border-line bg-white/80 px-3 py-2.5 text-sm text-ink outline-none focus:border-terracotta"
          >
            <option value="">Todos os anos</option>
            {YEARS.map((year) => (
              <option key={year} value={year}>
                {YEAR_LABELS[year]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="ordem" className="text-xs font-semibold uppercase tracking-wide text-muted">
            Ordenar por
          </label>
          <select
            id="ordem"
            value={ordem}
            onChange={(event) => update('ordem', event.target.value)}
            className="rounded-xl border border-line bg-white/80 px-3 py-2.5 text-sm text-ink outline-none focus:border-terracotta"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setParams(new URLSearchParams(), { replace: true });
            }}
            disabled={!hasFilters}
            className="w-full rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-muted transition-colors enabled:hover:border-terracotta enabled:hover:text-terracotta disabled:cursor-not-allowed disabled:opacity-40"
          >
            Limpar filtros
          </button>
        </div>
      </div>
    </section>
  );
}
