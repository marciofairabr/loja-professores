import type { ProductPreviewView } from '../../shared/types';
import { PdfPreview } from './PdfPreview';
import { ProductGallery } from './ProductGallery';

type PreviewSectionProps = Partial<ProductPreviewView> & { compact?: boolean };

export function PreviewSection({
  resumo = '',
  imagens = [],
  pdf = null,
  compact = false,
}: PreviewSectionProps) {
  if (!resumo.trim() && imagens.length === 0 && !pdf) return null;

  return (
    <section
      className={`rounded-2xl border border-line bg-white/40 p-6 ${compact ? '' : 'mt-8'}`}
    >
      <h2 className="font-display text-xl font-semibold text-ink">Prévia do material</h2>
      {resumo.trim() ? <p className="mt-3 text-sm leading-relaxed text-muted">{resumo}</p> : null}
      {imagens.length > 0 ? <ProductGallery images={imagens} altPrefix="Amostra" /> : null}
      {pdf ? <PdfPreview url={pdf.url} paginas={pdf.paginas} /> : null}
    </section>
  );
}
