import { Link, NavLink } from 'react-router-dom';
import { useCart } from '../context/CartContext';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'bg-line/60 font-semibold text-ink' : 'text-muted hover:text-ink'
  }`;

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

        <nav aria-label="Navegação principal" className="flex items-center gap-1 sm:gap-2">
          <NavLink to="/" end className={navLinkClass}>
            Catálogo
          </NavLink>
          <NavLink to="/membros" className={navLinkClass}>
            Área de membros
          </NavLink>
          <NavLink
            to="/carrinho"
            className={({ isActive }) =>
              `relative inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                isActive
                  ? 'border-terracotta text-terracotta'
                  : 'border-line text-ink hover:border-terracotta hover:text-terracotta'
              }`
            }
            aria-label={`Carrinho, ${count} ${count === 1 ? 'item' : 'itens'}`}
          >
            Carrinho
            <span
              aria-hidden="true"
              className="inline-flex min-w-6 items-center justify-center rounded-full bg-terracotta px-1.5 text-xs font-bold text-white"
            >
              {count}
            </span>
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
