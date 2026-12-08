import type { ChangeEvent } from 'react';
import type { TabProps } from './types';

function fileName(path: string | null | undefined): string {
  if (!path) return '';
  return path.split('/').pop() ?? path;
}

export function ContentTab({ form }: TabProps) {
  const { values, setField, upload, uploading, errors } = form;

  async function handlePdf(
    event: ChangeEvent<HTMLInputElement>,
    kind: 'pdfs' | 'amostras',
    field: 'arquivoConteudo' | 'amostraConteudo',
  ) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const result = await upload(kind, file);
      setField(field, result.path);
    } catch {
      // erro exibido pelo formulário
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <h3 className="font-display text-lg font-semibold text-ink">PDF do material</h3>
        <p className="mt-1 text-sm text-muted">
          Arquivo completo entregue na área de membros. Fica privado e só é liberado para quem comprou.
        </p>
        {errors.arquivoConteudo ? (
          <p className="mt-2 text-sm text-red-600">{errors.arquivoConteudo}</p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label
            htmlFor="field-arquivoConteudo"
            className="inline-flex cursor-pointer rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
          >
            {uploading === 'pdfs' ? 'Enviando…' : 'Enviar PDF do material'}
          </label>
          <input
            id="field-arquivoConteudo"
            type="file"
            accept="application/pdf"
            onChange={(event) => void handlePdf(event, 'pdfs', 'arquivoConteudo')}
            className="sr-only"
          />
          {values.arquivoConteudo ? (
            <span className="flex items-center gap-2 text-sm text-muted">
              <span className="max-w-[18rem] truncate">{fileName(values.arquivoConteudo)}</span>
              <button
                type="button"
                onClick={() => setField('arquivoConteudo', null)}
                className="text-sm font-semibold text-red-600 hover:underline"
              >
                Remover
              </button>
            </span>
          ) : (
            <span className="text-sm text-muted">Nenhum PDF enviado.</span>
          )}
        </div>
        <p className="mt-2 text-xs text-muted">PDF até 60 MB.</p>
      </section>

      <section className="border-t border-line pt-6">
        <h3 className="font-display text-lg font-semibold text-ink">PDF de amostra</h3>
        <p className="mt-1 text-sm text-muted">
          Prévia pública com as primeiras páginas. Recomendado: gere uma amostra separada, sem o material completo.
        </p>
        {errors.amostraConteudo ? (
          <p className="mt-2 text-sm text-red-600">{errors.amostraConteudo}</p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label
            htmlFor="field-amostraConteudo"
            className="inline-flex cursor-pointer rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
          >
            {uploading === 'amostras' ? 'Enviando…' : 'Enviar PDF de amostra'}
          </label>
          <input
            id="field-amostraConteudo"
            type="file"
            accept="application/pdf"
            onChange={(event) => void handlePdf(event, 'amostras', 'amostraConteudo')}
            className="sr-only"
          />
          {values.amostraConteudo ? (
            <span className="flex items-center gap-2 text-sm text-muted">
              <span className="max-w-[18rem] truncate">{fileName(values.amostraConteudo)}</span>
              <button
                type="button"
                onClick={() => setField('amostraConteudo', null)}
                className="text-sm font-semibold text-red-600 hover:underline"
              >
                Remover
              </button>
            </span>
          ) : (
            <span className="text-sm text-muted">Nenhuma amostra enviada.</span>
          )}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="field-paginasPreview" className="text-sm font-semibold text-ink">
              Páginas exibidas na prévia
            </label>
            <input
              id="field-paginasPreview"
              type="number"
              min={1}
              max={10}
              value={values.paginasPreview}
              onChange={(event) =>
                setField('paginasPreview', Math.min(10, Math.max(1, Number(event.target.value))))
              }
              className="mt-1.5 w-32 rounded-xl border border-line bg-white px-4 py-2.5 text-sm text-ink focus:border-terracotta focus:outline-none"
            />
            {errors.paginasPreview ? (
              <p className="mt-1 text-sm text-red-600">{errors.paginasPreview}</p>
            ) : null}
          </div>
        </div>

        <div className="mt-5">
          <label className="flex items-start gap-3 text-sm text-ink">
            <input
              type="checkbox"
              checked={values.previaArquivoCompleto}
              onChange={(event) => setField('previaArquivoCompleto', event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-line text-terracotta focus:ring-terracotta"
            />
            <span>Usar o PDF completo na prévia</span>
          </label>
          {values.previaArquivoCompleto ? (
            <p
              role="note"
              className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            >
              Atenção: o PDF completo ficará acessível a quem abrir a prévia. Só use se o arquivo puder
              ser público.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
