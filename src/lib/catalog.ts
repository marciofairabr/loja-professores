import type { Product } from '../../shared/catalog/schema';
import type { SchoolYear, Subject } from '../../shared/types';

export const SUBJECT_LABELS: Record<Subject, string> = {
  matematica: 'Matemática',
  portugues: 'Português',
  ciencias: 'Ciências',
  historia: 'História',
  geografia: 'Geografia',
  ingles: 'Inglês',
};

export const SUBJECT_COLORS: Record<Subject, string> = {
  matematica: '#1D4ED8',
  portugues: '#15803D',
  ciencias: '#0F766E',
  historia: '#B45309',
  geografia: '#0369A1',
  ingles: '#7C3AED',
};

export const YEAR_LABELS: Record<SchoolYear, string> = {
  '1ano': '1º ano',
  '2ano': '2º ano',
  '3ano': '3º ano',
  '4ano': '4º ano',
  '5ano': '5º ano',
  '6ano': '6º ano',
  '7ano': '7º ano',
  '8ano': '8º ano',
  '9ano': '9º ano',
  medio: 'Ensino Médio',
};

export const SUBJECTS = Object.keys(SUBJECT_LABELS) as Subject[];
export const YEARS = Object.keys(YEAR_LABELS) as SchoolYear[];

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export function getProductBySlug(products: Product[], slug: string): Product | undefined {
  return products.find((product) => product.slug === slug);
}

export function filterProducts(
  list: Product[],
  filters: { materia?: Subject; ano?: SchoolYear; q?: string },
): Product[] {
  const query = filters.q ? normalize(filters.q) : '';
  return list.filter((product) => {
    if (filters.materia && product.materia !== filters.materia) return false;
    if (filters.ano && product.anoEscolar !== filters.ano) return false;
    if (query) {
      const haystack = normalize(
        `${product.nome} ${product.descricao} ${SUBJECT_LABELS[product.materia]} ${YEAR_LABELS[product.anoEscolar]} ${product.bncc ?? ''} ${product.inclui.join(' ')}`,
      );
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

export type SortOption = 'relevancia' | 'preco-asc' | 'preco-desc';

export function sortProducts(list: Product[], sort: SortOption): Product[] {
  if (sort === 'relevancia') return list;
  const copy = [...list];
  copy.sort((a, b) =>
    sort === 'preco-asc' ? a.precoCentavos - b.precoCentavos : b.precoCentavos - a.precoCentavos,
  );
  return copy;
}
