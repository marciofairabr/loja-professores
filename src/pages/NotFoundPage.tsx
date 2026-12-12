import { Link, Navigate, useLocation } from 'react-router-dom';
import { useDocumentTitle } from '../lib/useDocumentTitle';

export function NotFoundPage() {
  useDocumentTitle('Página não encontrada');
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);

  // Endereço com um único segmento (ex.: slug de produto digitado errado):
  // volta ao catálogo com o aviso de indisponibilidade em vez do 404 genérico.
  if (segments.length === 1) {
    return (
      <Navigate to={`/?produto-indisponivel=${encodeURIComponent(segments[0])}`} replace />
    );
  }
  return (
    <main className="mx-auto flex max-w-2xl flex-col items-start px-4 py-24 sm:px-6">
      <p className="text-sm font-semibold text-terracotta">Erro 404</p>
      <h1 className="mt-4 font-display text-4xl font-semibold text-ink sm:text-5xl">
        Página não encontrada
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-muted">
        O endereço que você tentou abrir não existe ou o material saiu do catálogo.
      </p>
      <Link
        to="/"
        className="mt-8 inline-flex rounded-full bg-ink px-6 py-3 text-sm font-semibold text-paper transition-colors hover:bg-terracotta"
      >
        Voltar ao catálogo
      </Link>
    </main>
  );
}
