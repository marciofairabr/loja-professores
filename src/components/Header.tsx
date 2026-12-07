import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';

export function Header() {
  const { count } = useCart();

  return (
    <header className="border-b border-line bg-paper/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Link to="/" className="group flex items-baseline gap-2" aria-label="Aula Pronta, ir ao catálogo">
          <span className="font-display text-2xl font-semibold tracking-tight text-ink">Aula Pronta</span>
          <span className="hidden text-xs uppercase tracking-[0.18em] text-muted sm:inline">
            para professores
          </span>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          <Link
            to="/"
            className="rounded-full px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-ink"
          >
            Catálogo
          </Link>
          <Link
            to="/carrinho"
            className="relative inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-semibold text-ink transition-colors hover:border-terracotta hover:text-terracotta"
            aria-label={`Carrinho, ${count} ${count === 1 ? 'item' : 'itens'}`}
          >
            Carrinho
            <span
              aria-hidden="true"
              className="inline-flex min-w-6 items-center justify-center rounded-full bg-terracotta px-1.5 text-xs font-bold text-white"
            >
              {count}
            </span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
