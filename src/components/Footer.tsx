import { Link } from 'react-router-dom';
import { ConsentPreferencesButton } from './ConsentPreferencesButton';

export function Footer() {
  return (
    <footer className="mt-20 border-t border-line bg-white/40">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div>
          <p className="font-display text-lg font-semibold text-ink">Aula Pronta</p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted">
            Materiais digitais prontos para usar, feitos por professores para professores.
          </p>
        </div>
        <div className="text-sm text-muted">
          <p className="mb-2 font-semibold text-ink">Navegar</p>
          <ul className="space-y-1">
            <li>
              <Link className="hover:text-terracotta" to="/">
                Catálogo
              </Link>
            </li>
            <li>
              <Link className="hover:text-terracotta" to="/membros">
                Área de membros
              </Link>
            </li>
            <li>
              <Link className="hover:text-terracotta" to="/carrinho">
                Carrinho
              </Link>
            </li>
          </ul>
        </div>
        <div className="text-sm text-muted">
          <p className="mb-2 font-semibold text-ink">Legal</p>
          <ul className="space-y-1">
            <li>
              <Link className="hover:text-terracotta" to="/privacidade">
                Termos de privacidade
              </Link>
            </li>
            <li>
              <Link className="hover:text-terracotta" to="/termos-de-uso">
                Termos de uso
              </Link>
            </li>
            <li>
              <ConsentPreferencesButton />
            </li>
          </ul>
        </div>
        <div className="text-sm text-muted">
          <p className="mb-2 font-semibold text-ink">Pagamento</p>
          <p className="leading-relaxed">
            Compra processada com segurança pela Kiwify e pela Hotmart. O acesso ao material chega por
            e-mail após a confirmação.
          </p>
        </div>
      </div>
      <div className="border-t border-line px-4 py-4 text-center text-xs text-muted">
        © {new Date().getFullYear()} Aula Pronta. Todos os direitos reservados.
      </div>
    </footer>
  );
}
