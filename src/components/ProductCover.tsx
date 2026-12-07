import type { Product } from '../../shared/catalog/schema';

interface ProductCoverProps {
  product: Product;
  className?: string;
}

export function ProductCover({ product, className }: ProductCoverProps) {
  return (
    <img
      src={product.imagem}
      alt={`Capa do material ${product.nome}`}
      loading="lazy"
      className={className ?? 'aspect-[4/5] w-full rounded-xl object-cover shadow-sm'}
    />
  );
}
