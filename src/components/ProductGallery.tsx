import { useState } from 'react';

interface ProductGalleryProps {
  images: string[];
  altPrefix: string;
}

export function ProductGallery({ images, altPrefix }: ProductGalleryProps) {
  const [openImage, setOpenImage] = useState<string | null>(null);

  return (
    <div>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {images.map((src, index) => (
          <li key={`${src}-${index}`}>
            <button
              type="button"
              onClick={() => setOpenImage(src)}
              className="block w-full overflow-hidden rounded-xl border border-line bg-white/60 transition-transform hover:scale-[1.02] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
            >
              <img
                src={src}
                alt={`${altPrefix} ${index + 1}`}
                loading="lazy"
                className="aspect-[4/3] w-full object-cover"
              />
            </button>
          </li>
        ))}
      </ul>

      {openImage ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Imagem ampliada"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-ink/90 p-4"
          onClick={() => setOpenImage(null)}
        >
          <img
            src={openImage}
            alt={`${altPrefix} ampliada`}
            className="max-h-[80vh] max-w-full rounded-xl bg-white object-contain"
          />
          <button
            type="button"
            onClick={() => setOpenImage(null)}
            className="rounded-full bg-paper px-5 py-2 text-sm font-semibold text-ink"
          >
            Fechar
          </button>
        </div>
      ) : null}
    </div>
  );
}
