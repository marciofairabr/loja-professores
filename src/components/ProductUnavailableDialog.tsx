import { useEffect, useRef } from 'react';

export function ProductUnavailableDialog({
  open,
  onClose,
  onSeeOptions,
}: {
  open: boolean;
  onClose: () => void;
  onSeeOptions: () => void;
}) {
  const primaryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    primaryRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="produto-indisponivel-titulo"
        className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar aviso"
          className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full text-lg leading-none text-muted transition-colors hover:bg-paper hover:text-ink"
        >
          <span aria-hidden="true">×</span>
        </button>
        <h2
          id="produto-indisponivel-titulo"
          className="font-display text-2xl font-semibold leading-snug text-ink"
        >
          Este produto não está mais disponível
        </h2>
        <p className="mt-3 leading-relaxed text-muted">
          Ele pode ter sido removido do catálogo ou o endereço está incorreto. Veja outras opções
          abaixo.
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-terracotta"
          >
            Fechar
          </button>
          <button
            ref={primaryRef}
            type="button"
            onClick={onSeeOptions}
            className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper transition-colors hover:bg-terracotta"
          >
            Ver outras opções
          </button>
        </div>
      </div>
    </div>
  );
}
