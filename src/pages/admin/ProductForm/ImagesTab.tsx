import type { ChangeEvent } from 'react';
import type { TabProps } from './types';

const MAX_GALLERY = 8;

export function ImagesTab({ form }: TabProps) {
  const { values, setField, upload, uploading, errors } = form;

  async function handleCapa(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const result = await upload('capas', file);
      const url = result.url ?? result.path;
      setField('imagem', url);
    } catch {
      // erro exibido pelo formulário
    }
  }

  async function handleGaleria(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (values.imagensPreview.length >= MAX_GALLERY) return;
    try {
      const result = await upload('galeria', file);
      const url = result.url ?? result.path;
      setField('imagensPreview', [...values.imagensPreview, url]);
    } catch {
      // erro exibido pelo formulário
    }
  }

  function move(index: number, direction: -1 | 1) {
    const next = [...values.imagensPreview];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setField('imagensPreview', next);
  }

  function remove(index: number) {
    setField(
      'imagensPreview',
      values.imagensPreview.filter((_, i) => i !== index),
    );
  }

  return (
    <div className="space-y-8">
      <section>
        <h3 className="font-display text-lg font-semibold text-ink">Capa</h3>
        <p className="mt-1 text-sm text-muted">Imagem principal exibida no catálogo e na página do material.</p>
        {errors.imagem ? <p className="mt-2 text-sm text-red-600">{errors.imagem}</p> : null}

        <div className="mt-3 flex flex-wrap items-start gap-4">
          {values.imagem ? (
            <div className="w-40">
              <img
                src={values.imagem}
                alt="Capa do material"
                className="aspect-[4/5] w-full rounded-xl border border-line bg-paper object-cover"
              />
              <button
                type="button"
                onClick={() => setField('imagem', '')}
                className="mt-2 text-sm font-semibold text-red-600 hover:underline"
              >
                Remover capa
              </button>
            </div>
          ) : (
            <div className="flex aspect-[4/5] w-40 items-center justify-center rounded-xl border border-dashed border-line bg-paper/60 text-center text-xs text-muted">
              Sem capa
            </div>
          )}

          <div>
            <label
              htmlFor="field-capa"
              className="inline-flex cursor-pointer rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
            >
              {uploading === 'capas' ? 'Enviando…' : 'Enviar capa'}
            </label>
            <input
              id="field-capa"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif"
              onChange={(event) => void handleCapa(event)}
              className="sr-only"
            />
            <p className="mt-2 max-w-xs text-xs text-muted">PNG, JPEG, WEBP ou AVIF até 5 MB.</p>
          </div>
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold text-ink">Galeria de amostras</h3>
            <p className="mt-1 text-sm text-muted">
              Até {MAX_GALLERY} imagens. A ordem aqui é a ordem exibida na prévia.
            </p>
          </div>
          <span className="text-sm text-muted">
            {values.imagensPreview.length}/{MAX_GALLERY}
          </span>
        </div>

        {values.imagensPreview.length > 0 ? (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {values.imagensPreview.map((src, index) => (
              <li key={`${src}-${index}`} className="rounded-xl border border-line bg-white p-3">
                <img
                  src={src}
                  alt={`Amostra ${index + 1}`}
                  className="aspect-[4/3] w-full rounded-lg bg-paper object-cover"
                />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={index === 0}
                      aria-label="Mover para a esquerda"
                      className="rounded-lg border border-line px-2 py-1 text-xs font-semibold text-ink disabled:opacity-40"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={index === values.imagensPreview.length - 1}
                      aria-label="Mover para a direita"
                      className="rounded-lg border border-line px-2 py-1 text-xs font-semibold text-ink disabled:opacity-40"
                    >
                      →
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    aria-label={`Remover imagem ${index + 1}`}
                    className="text-xs font-semibold text-red-600 hover:underline"
                  >
                    Remover
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-line bg-paper/40 p-6 text-sm text-muted">
            Nenhuma imagem de amostra adicionada.
          </p>
        )}

        <div className="mt-4">
          <label
            htmlFor="field-galeria"
            className={`inline-flex rounded-full border border-line px-5 py-2.5 text-sm font-semibold ${
              values.imagensPreview.length >= MAX_GALLERY
                ? 'cursor-not-allowed opacity-50'
                : 'cursor-pointer text-ink hover:border-terracotta hover:text-terracotta'
            }`}
          >
            {uploading === 'galeria' ? 'Enviando…' : 'Adicionar imagem'}
          </label>
          <input
            id="field-galeria"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/avif"
            onChange={(event) => void handleGaleria(event)}
            disabled={values.imagensPreview.length >= MAX_GALLERY}
            className="sr-only"
          />
        </div>
      </section>
    </div>
  );
}
