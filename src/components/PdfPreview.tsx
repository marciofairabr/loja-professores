import { useEffect, useRef, useState } from 'react';

interface PdfPreviewProps {
  url: string;
  paginas: number;
}

export function PdfPreview({ url, paginas }: PdfPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [documentProxy, setDocumentProxy] = useState<{
    numPages: number;
    getPage: (page: number) => Promise<{
      getViewport: (options: { scale: number }) => { width: number; height: number };
      render: (options: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => {
        promise: Promise<void>;
      };
    }>;
    destroy?: () => Promise<void> | void;
  } | null>(null);
  const [page, setPage] = useState(1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let loaded: typeof documentProxy = null;

    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        const next = (await pdfjs.getDocument({ url }).promise) as unknown as typeof documentProxy;
        if (!active) {
          void next?.destroy?.();
          return;
        }
        loaded = next;
        setDocumentProxy(next);
      } catch {
        if (active) setFailed(true);
      }
    })();

    return () => {
      active = false;
      void loaded?.destroy?.();
    };
  }, [url]);

  useEffect(() => {
    if (!documentProxy) return;
    let cancelled = false;

    (async () => {
      try {
        const pdfPage = await documentProxy.getPage(page);
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const context = canvas.getContext('2d');
        if (!context) return;

        const viewport = pdfPage.getViewport({ scale: 1 });
        const ratio = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = '100%';
        await pdfPage.render({ canvasContext: context, viewport }).promise;
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [documentProxy, page]);

  const totalPages = documentProxy
    ? Math.min(Math.max(paginas, 1), documentProxy.numPages)
    : Math.max(paginas, 1);

  if (failed) {
    return (
      <div className="mt-4 rounded-xl border border-dashed border-line bg-white/60 p-4 text-sm text-muted">
        <p>Não foi possível exibir a prévia do PDF aqui.</p>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-block font-semibold text-terracotta hover:underline"
        >
          Abrir amostra em nova aba
        </a>
      </div>
    );
  }

  return (
    <div className="mt-4">
      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <canvas ref={canvasRef} aria-label={`Página ${page} da amostra`} className="block h-auto w-full" />
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setPage((value) => Math.max(1, value - 1))}
          disabled={page <= 1}
          className="rounded-full border border-line px-4 py-2 text-sm font-semibold text-ink disabled:opacity-40"
        >
          Anterior
        </button>
        <p className="text-sm text-muted" aria-live="polite">
          Página {page} de {totalPages}
        </p>
        <button
          type="button"
          onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
          disabled={page >= totalPages}
          className="rounded-full border border-line px-4 py-2 text-sm font-semibold text-ink disabled:opacity-40"
        >
          Próxima
        </button>
      </div>
    </div>
  );
}
