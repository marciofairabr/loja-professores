import { Link } from 'react-router-dom';
import { ConsentPreferencesButton } from './ConsentPreferencesButton';

export function Footer() {
  return (
    <footer className="mt-20 border-t border-giz/15 bg-board text-giz/80">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-5">
        <div>
          <p className="font-display text-lg font-semibold text-giz">Aula Pronta</p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-giz/75">
            Planos de aula e materiais digitais por matéria e ano, alinhados à BNCC.
          </p>
        </div>
        <div className="text-sm text-giz/75">
          <p className="mb-2 font-semibold text-giz">Navegar</p>
          <ul className="space-y-1">
            <li>
              <Link className="hover:text-chalk" to="/">
                Catálogo
              </Link>
            </li>
            <li>
              <Link className="hover:text-chalk" to="/membros">
                Área de membros
              </Link>
            </li>
            <li>
              <Link className="hover:text-chalk" to="/carrinho">
                Carrinho
              </Link>
            </li>
          </ul>
        </div>
        <div className="text-sm text-giz/75 sm:border-l sm:border-giz/15 sm:pl-6 lg:border-x lg:px-5">
          <p className="mb-2 font-semibold text-giz">Compra protegida</p>
          <div className="flex items-start gap-3">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="mt-0.5 h-7 w-7 shrink-0 text-chalk"
            >
              <path d="M12 3l7 3v5c0 4.2-2.8 7.6-7 9-4.2-1.4-7-4.8-7-9V6l7-3z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
            <p className="leading-relaxed">
              Seus dados de acesso ficam na sua conta da área de membros, com e-mail e senha.
            </p>
          </div>
        </div>
        <div className="text-sm text-giz/75">
          <p className="mb-2 font-semibold text-giz">Legal</p>
          <ul className="space-y-1">
            <li>
              <Link className="hover:text-chalk" to="/privacidade">
                Termos de privacidade
              </Link>
            </li>
            <li>
              <Link className="hover:text-chalk" to="/termos-de-uso">
                Termos de uso
              </Link>
            </li>
            <li>
              <ConsentPreferencesButton className="hover:text-chalk" />
            </li>
          </ul>
        </div>
        <div className="text-sm text-giz/75">
          <p className="mb-2 font-semibold text-giz">Pagamento</p>
          <p className="leading-relaxed">
            Pagamento na Kiwify, Hotmart ou Teste Novo Provedor. Depois da confirmação, o material
            aparece na sua área de membros.
          </p>
        </div>
      </div>
      <div className="border-t border-giz/15 px-4 py-4 text-center text-xs text-giz/75">
        © {new Date().getFullYear()} Aula Pronta. Todos os direitos reservados.
      </div>
    </footer>
  );
}
