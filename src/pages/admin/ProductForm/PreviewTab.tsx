import { useEffect, useState } from 'react';
import type { ProductPreviewView } from '../../../../shared/types';
import { PreviewSection } from '../../../components/PreviewSection';
import { adminGetProductPreview } from '../../../lib/adminApi';
import type { TabProps } from './types';

export function PreviewTab({ form }: TabProps) {
  const [remote, setRemote] = useState<ProductPreviewView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!form.savedId) {
      setRemote(null);
      return;
    }
    let active = true;
    adminGetProductPreview(form.savedId)
      .then((value) => {
        if (active) setRemote(value);
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : 'Não foi possível carregar a prévia.');
        }
      });
    return () => {
      active = false;
    };
  }, [form.savedId]);

  const pdf = remote?.pdf ?? null;

  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-display text-lg font-semibold text-ink">Prévia do ebook</h3>
        <p className="mt-1 text-sm text-muted">
          É assim que a prévia aparece na página do material. Texto e imagens vêm do que está no formulário.
        </p>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <PreviewSection
        resumo={form.values.resumo}
        imagens={form.values.imagensPreview}
        pdf={pdf}
        compact
      />

      {!form.savedId ? (
        <p className="rounded-xl border border-dashed border-line bg-paper/40 px-4 py-3 text-sm text-muted">
          Salve o rascunho para gerar a prévia do PDF.
        </p>
      ) : !pdf ? (
        <p className="rounded-xl border border-dashed border-line bg-paper/40 px-4 py-3 text-sm text-muted">
          Envie um PDF de amostra na aba Conteúdo para gerar a prévia.
        </p>
      ) : null}
    </div>
  );
}
