import { useState } from 'react';
import type { ProductDraft } from '../../../../shared/catalog/schema';
import { slugify } from '../../../../shared/slug';
import { SUBJECT_LABELS, SUBJECTS, YEAR_LABELS, YEARS } from '../../../lib/catalog';
import type { TabProps } from './types';

const TIPO_LABELS: Record<ProductDraft['tipo'], string> = {
  material: 'Material',
  ebook: 'E-book',
  infoproduto: 'Infoproduto',
};

export function InformationTab({ form }: TabProps) {
  const { values, setField, errors } = form;
  const [slugEditable, setSlugEditable] = useState(false);
  const [novoItem, setNovoItem] = useState('');

  function addItem() {
    const item = novoItem.trim();
    if (!item) return;
    setField('inclui', [...values.inclui, item]);
    setNovoItem('');
  }

  function removeItem(index: number) {
    setField(
      'inclui',
      values.inclui.filter((_, i) => i !== index),
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Nome" htmlFor="field-nome" error={errors.nome} className="sm:col-span-2">
          <input
            id="field-nome"
            type="text"
            value={values.nome}
            onChange={(event) => {
              setField('nome', event.target.value);
              if (!slugEditable && !values.id) {
                setField('slug', slugify(event.target.value));
              }
            }}
            className={inputClass}
            placeholder="Ex.: Frações na prática"
          />
        </Field>

        <Field label="Slug" htmlFor="field-slug" error={errors.slug} className="sm:col-span-2">
          <div className="flex gap-2">
            <input
              id="field-slug"
              type="text"
              value={values.slug}
              readOnly={!slugEditable}
              onChange={(event) => setField('slug', event.target.value)}
              className={`${inputClass} ${slugEditable ? '' : 'bg-paper/70 text-muted'}`}
            />
            <button
              type="button"
              onClick={() => setSlugEditable((current) => !current)}
              className="shrink-0 rounded-xl border border-line px-4 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
            >
              {slugEditable ? 'Concluir' : 'Editar'}
            </button>
          </div>
        </Field>

        <Field label="Matéria" htmlFor="field-materia" error={errors.materia}>
          <select
            id="field-materia"
            value={values.materia}
            onChange={(event) => setField('materia', event.target.value as ProductDraft['materia'])}
            className={inputClass}
          >
            {SUBJECTS.map((subject) => (
              <option key={subject} value={subject}>
                {SUBJECT_LABELS[subject]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Ano escolar" htmlFor="field-anoEscolar" error={errors.anoEscolar}>
          <select
            id="field-anoEscolar"
            value={values.anoEscolar}
            onChange={(event) =>
              setField('anoEscolar', event.target.value as ProductDraft['anoEscolar'])
            }
            className={inputClass}
          >
            {YEARS.map((year) => (
              <option key={year} value={year}>
                {YEAR_LABELS[year]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Tipo" htmlFor="field-tipo" error={errors.tipo}>
          <select
            id="field-tipo"
            value={values.tipo}
            onChange={(event) => setField('tipo', event.target.value as ProductDraft['tipo'])}
            className={inputClass}
          >
            {(Object.keys(TIPO_LABELS) as ProductDraft['tipo'][]).map((tipo) => (
              <option key={tipo} value={tipo}>
                {TIPO_LABELS[tipo]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Descrição" htmlFor="field-descricao" error={errors.descricao}>
        <textarea
          id="field-descricao"
          rows={5}
          value={values.descricao}
          onChange={(event) => setField('descricao', event.target.value)}
          className={inputClass}
          placeholder="O que o material entrega, para quem e como usar em sala."
        />
      </Field>

      <Field label="Resumo" htmlFor="field-resumo" error={errors.resumo}>
        <textarea
          id="field-resumo"
          rows={3}
          maxLength={600}
          value={values.resumo}
          onChange={(event) => setField('resumo', event.target.value)}
          className={inputClass}
          placeholder="Resumo curto exibido na prévia do material."
        />
        <p className="mt-1 text-right text-xs text-muted">{values.resumo.length}/600</p>
      </Field>

      <div>
        <p className="text-sm font-semibold text-ink">Itens inclusos</p>
        {errors.inclui ? <p className="mt-1 text-sm text-red-600">{errors.inclui}</p> : null}
        {values.inclui.length > 0 ? (
          <ul className="mt-2 space-y-2">
            {values.inclui.map((item, index) => (
              <li
                key={`${item}-${index}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-2 text-sm"
              >
                <span className="text-ink">{item}</span>
                <button
                  type="button"
                  onClick={() => removeItem(index)}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  Remover
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted">Nenhum item adicionado.</p>
        )}
        <div className="mt-2 flex gap-2">
          <label htmlFor="field-novo-item" className="sr-only">
            Novo item incluso
          </label>
          <input
            id="field-novo-item"
            type="text"
            value={novoItem}
            onChange={(event) => setNovoItem(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addItem();
              }
            }}
            className={inputClass}
            placeholder="Ex.: 20 páginas de atividades"
          />
          <button
            type="button"
            onClick={addItem}
            className="shrink-0 rounded-xl border border-line px-4 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
          >
            Adicionar
          </button>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="BNCC (opcional)" htmlFor="field-bncc" error={errors.bncc}>
          <input
            id="field-bncc"
            type="text"
            value={values.bncc ?? ''}
            onChange={(event) => setField('bncc', event.target.value || undefined)}
            className={inputClass}
            placeholder="EF06MA01"
          />
        </Field>

        <Field label="Selo (opcional)" htmlFor="field-selo" error={errors.selo}>
          <input
            id="field-selo"
            type="text"
            value={values.selo ?? ''}
            onChange={(event) => setField('selo', event.target.value || undefined)}
            className={inputClass}
            placeholder="Mais vendido"
          />
        </Field>

        <Field label="Nota" htmlFor="field-nota" error={errors.nota}>
          <input
            id="field-nota"
            type="number"
            min={0}
            max={5}
            step={0.1}
            value={values.nota}
            onChange={(event) => setField('nota', Number(event.target.value))}
            className={inputClass}
          />
        </Field>

        <Field label="Avaliações" htmlFor="field-avaliacoes" error={errors.avaliacoes}>
          <input
            id="field-avaliacoes"
            type="number"
            min={0}
            value={values.avaliacoes}
            onChange={(event) => setField('avaliacoes', Number(event.target.value))}
            className={inputClass}
          />
        </Field>
      </div>
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-line bg-white px-4 py-2.5 text-sm text-ink focus:border-terracotta focus:outline-none';

function Field({
  label,
  htmlFor,
  error,
  children,
  className = '',
}: {
  label: string;
  htmlFor: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="text-sm font-semibold text-ink">
        {label}
      </label>
      <div className="mt-1.5">{children}</div>
      {error ? <p className="mt-1 text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
