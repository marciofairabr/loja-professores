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

  async function handlePdfs(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const selected = Array.from(input.files ?? []);
    input.value = '';
    if (selected.length === 0) return;

    try {
      const added: { caminho: string; nome: string }[] = [];
      for (const file of selected) {
        const result = await upload('pdfs', file);
        added.push({ caminho: result.path, nome: result.name || file.name });
      }
      setField('arquivosConteudo', [...values.arquivosConteudo, ...added]);
    } catch {
      // erro exibido pelo formulário
    }
  }

  async function handleMedias(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const selected = Array.from(input.files ?? []);
    input.value = '';
    if (selected.length === 0) return;

    try {
      const added: { caminho: string; nome: string }[] = [];
      for (const file of selected) {
        const result = await upload('midias', file);
        added.push({ caminho: result.path, nome: result.name || file.name });
      }
      setField('arquivosConteudo', [...values.arquivosConteudo, ...added]);
    } catch {
      // erro exibido pelo formulário
    }
  }

  function removeFile(index: number) {
    setField(
      'arquivosConteudo',
      values.arquivosConteudo.filter((_, itemIndex) => itemIndex !== index),
    );
  }

  return (
    <div className="space-y-8">
      <section>
        <h3 className="font-display text-lg font-semibold text-ink">Arquivos do material</h3>
        <p className="mt-1 text-sm text-muted">
          Envie PDFs, vídeos, documentos ou planilhas. Todos ficam privados e são liberados juntos
          para quem comprou, na área de membros.
        </p>
        {errors.arquivosConteudo ? (
          <p className="mt-2 text-sm text-red-600">{errors.arquivosConteudo}</p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label
            htmlFor="field-arquivosConteudo"
            className="inline-flex cursor-pointer rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
          >
            {uploading === 'pdfs' ? 'Enviando…' : 'Enviar PDFs do material'}
          </label>
          <input
            id="field-arquivosConteudo"
            type="file"
            accept="application/pdf"
            multiple
            onChange={(event) => void handlePdfs(event)}
            className="sr-only"
          />
          <span className="text-sm text-muted">
            {values.arquivosConteudo.length === 0 && !values.arquivoConteudo
              ? 'Nenhum PDF enviado.'
              : `${values.arquivosConteudo.length + (values.arquivoConteudo ? 1 : 0)} arquivo(s) no material.`}
          </span>
        </div>
        <p className="mt-2 text-xs text-muted">PDF até 60 MB por arquivo.</p>

        {values.arquivoConteudo || values.arquivosConteudo.length > 0 ? (
          <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-white/60">
            {values.arquivoConteudo ? (
              <li className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0 truncate text-sm text-ink" title={fileName(values.arquivoConteudo)}>
                  {fileName(values.arquivoConteudo)}
                  <span className="ml-2 rounded-full bg-paper px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    arquivo antigo
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setField('arquivoConteudo', null)}
                  className="shrink-0 text-sm font-semibold text-red-600 hover:underline"
                >
                  Remover
                </button>
              </li>
            ) : null}
            {values.arquivosConteudo.map((file, index) => (
              <li key={`${file.caminho}-${index}`} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0 truncate text-sm text-ink" title={file.nome}>
                  {file.nome}
                </span>
                <button
                  type="button"
                  onClick={() => removeFile(index)}
                  className="shrink-0 text-sm font-semibold text-red-600 hover:underline"
                >
                  Remover
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-5 border-t border-line pt-5">
          <p className="text-sm font-semibold text-ink">Vídeos, documentos e planilhas</p>
          <p className="mt-1 text-sm text-muted">
            Envie vídeos (MP4, WebM), documentos (DOC, DOCX, ODT) ou planilhas (XLS, XLSX, ODS, CSV).
            Eles aparecem na área de membros com visualizador próprio.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label
              htmlFor="field-midias"
              className="inline-flex cursor-pointer rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
            >
              {uploading === 'midias' ? 'Enviando…' : 'Enviar vídeos, documentos ou planilhas'}
            </label>
            <input
              id="field-midias"
              type="file"
              accept=".mp4,.m4v,.mov,.webm,.ogv,.ogg,.avi,.doc,.docx,.odt,.xls,.xlsx,.ods,.csv,.txt,.md"
              multiple
              onChange={(event) => void handleMedias(event)}
              className="sr-only"
            />
            <span className="text-sm text-muted">Até 300 MB por arquivo.</span>
          </div>
        </div>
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
