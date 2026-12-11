import { useEffect, useRef } from 'react';
import type { MemberFile } from '../lib/api';

const KIND_LABEL: Record<MemberFile['tipo'], string> = {
  video: 'Vídeo',
  pdf: 'PDF',
  image: 'Imagem',
  document: 'Documento',
  spreadsheet: 'Planilha',
  text: 'Texto',
  unsupported: 'Arquivo',
};

export function MemberMediaViewer({
  file,
  onClose,
}: {
  file: MemberFile;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isConverted =
    file.tipo === 'document' || file.tipo === 'spreadsheet' || file.tipo === 'text';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/70 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-viewer-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex h-full max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-terracotta">
              {KIND_LABEL[file.tipo]}
            </p>
            <h2
              id="member-viewer-title"
              className="mt-1 truncate font-display text-xl font-semibold text-ink"
              title={file.nome}
            >
              {file.nome}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href={file.downloadUrl}
              className="rounded-full border border-line px-4 py-1.5 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
            >
              Baixar
            </a>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="rounded-full border border-line px-4 py-1.5 text-sm font-semibold text-muted hover:border-terracotta hover:text-terracotta"
            >
              Fechar
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 bg-white">
          {file.tipo === 'video' ? (
            <video
              key={file.viewUrl}
              controls
              autoPlay
              playsInline
              preload="metadata"
              className="h-full max-h-[78vh] w-full bg-black"
            >
              <source src={file.viewUrl} type={file.mime} />
              Seu navegador não consegue reproduzir este vídeo.{' '}
              <a href={file.downloadUrl}>Baixe o arquivo</a>.
            </video>
          ) : null}

          {file.tipo === 'image' ? (
            <div className="flex h-full items-center justify-center overflow-auto bg-paper/60 p-4">
              <img
                src={file.viewUrl}
                alt={file.nome}
                className="max-h-[76vh] max-w-full object-contain"
              />
            </div>
          ) : null}

          {file.tipo === 'pdf' ? (
            <iframe
              key={file.viewUrl}
              src={file.viewUrl}
              title={file.nome}
              className="h-[76vh] w-full"
            />
          ) : null}

          {isConverted ? (
            <iframe
              key={file.viewUrl}
              src={file.viewUrl}
              title={file.nome}
              sandbox=""
              referrerPolicy="no-referrer"
              className="h-[76vh] w-full"
            />
          ) : null}

          {file.tipo === 'unsupported' ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="text-sm text-muted">
                Este formato não pode ser visualizado aqui, mas você pode baixar o arquivo.
              </p>
              <a
                href={file.downloadUrl}
                className="rounded-full bg-terracotta px-5 py-2.5 text-sm font-semibold text-white hover:bg-terracotta-dark"
              >
                Baixar arquivo
              </a>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
