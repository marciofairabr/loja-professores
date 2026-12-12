import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { consentSnapshot, getPendingConversions, lookupPurchaseEmail, memberLibrary, memberLogin, memberLogout, memberSetPassword, reportConversionSent, type LibraryProduct, type Member } from '../lib/api';
import { loadLastOrder } from '../lib/lastOrder';
import { formatBRL } from '../lib/money';
import { SUBJECT_LABELS, YEAR_LABELS } from '../lib/catalog';
import { trackPurchaseConversion } from '../lib/tracking';
import { useCatalog } from '../context/CatalogContext';
import { useConsent } from '../context/ConsentContext';
import { useTracking } from '../context/TrackingContext';
import { useDocumentTitle } from '../lib/useDocumentTitle';
import { MemberDownloadDialog } from '../components/MemberDownloadDialog';

type Mode = 'login' | 'activate';

export function MembersPage() {
  useDocumentTitle('Área de membros');
  const location = useLocation();
  const navigate = useNavigate();
  const { products: catalogProducts } = useCatalog();
  const { trackPurchase, ready } = useTracking();
  const { consent } = useConsent();
  const params = new URLSearchParams(location.search);
  const initialMode: Mode = params.get('ativar') === '1' ? 'activate' : 'login';

  const [mode, setMode] = useState<Mode>(initialMode);
  const [member, setMember] = useState<Member | null>(null);
  const [products, setProducts] = useState<LibraryProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [downloadProduct, setDownloadProduct] = useState<LibraryProduct | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orderId, setOrderId] = useState(() => params.get('pedido') ?? loadLastOrder() ?? '');
  const [emailTouched, setEmailTouched] = useState(false);
  const [lookupHint, setLookupHint] = useState(false);
  // Espelha emailTouched para a resposta assíncrona não sobrescrever digitação feita durante a consulta.
  const emailTouchedRef = useRef(false);
  const switchedFor = useRef<Set<string>>(new Set());
  // Uma busca+disparo por membro+consentimento: aceitar o banner aqui muda a chave e dispara as restantes.
  const pendingFiredFor = useRef<string | null>(null);

  async function refreshLibrary() {
    const data = await memberLibrary();
    setMember(data.member);
    setProducts(data.products);
  }

  useEffect(() => {
    let active = true;
    memberLibrary()
      .then((data) => {
        if (!active) return;
        setMember(data.member);
        setProducts(data.products);
      })
      .catch(() => {
        // not logged in
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const memberId = member?.id ?? null;

  useEffect(() => {
    if (!memberId || !ready) return;
    const key = `${memberId}|${consent ? `${consent.analise}:${consent.marketing}` : 'undecided'}`;
    if (pendingFiredFor.current === key) return;
    pendingFiredFor.current = key;
    getPendingConversions()
      .then((data) => {
        for (const item of data.orders) {
          trackPurchaseConversion(trackPurchase, item.order, {
            only: item.platforms,
            onPlatformSent: (platform) => {
              reportConversionSent({
                orderId: item.order.id,
                platform,
                consent: consentSnapshot(consent),
              }).catch(() => {});
            },
          });
        }
      })
      .catch(() => {
        // Falha silenciosa: as pendências seguem no servidor para a próxima entrada.
      });
  }, [memberId, trackPurchase, ready, consent]);

  useEffect(() => {
    const trimmed = orderId.trim();
    if (!trimmed) return;
    const timer = setTimeout(() => {
      lookupPurchaseEmail(trimmed)
        .then((res) => {
          if (!emailTouched && !emailTouchedRef.current) {
            setEmail(res.email);
            setLookupHint(true);
          }
          if (!res.firstAccess && mode === 'activate' && !switchedFor.current.has(trimmed)) {
            switchedFor.current.add(trimmed);
            setMode('login');
            setNotice('Este acesso já foi ativado. Entre com a sua senha.');
            setError(null);
          }
        })
        .catch(() => {
          // Falha na consulta: silêncio, o formulário manual continua como hoje.
        });
    }, 400);
    return () => clearTimeout(timer);
  }, [orderId, mode]);

  async function onLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await memberLogin(email, password);
      setMember(res.member);
      await refreshLibrary();
      setNotice('Login realizado com sucesso.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha no login');
    } finally {
      setBusy(false);
    }
  }

  async function onActivate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await memberSetPassword({ email, orderId, password });
      setMember(res.member);
      await refreshLibrary();
      setNotice('Acesso ativado. Bem-vindo(a) à área de membros!');
      navigate('/membros', { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível ativar o acesso');
    } finally {
      setBusy(false);
    }
  }

  async function onLogout() {
    setBusy(true);
    try {
      await memberLogout();
    } catch {
      // ignore
    } finally {
      setMember(null);
      setProducts([]);
      setError(null);
      setNotice('Você saiu da área de membros.');
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-20 text-center text-muted sm:px-6">
        Carregando área de membros...
      </main>
    );
  }

  if (!member) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="grid gap-8 lg:grid-cols-[1fr_420px]">
          <section className="rounded-3xl border border-line bg-white/70 p-8">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-terracotta">Área de membros</p>
            <h1 className="mt-3 font-display text-4xl font-semibold leading-tight text-ink">
              Seus infoprodutos e ebooks, em um só lugar.
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
              Quem comprou pela Kiwify, Hotmart ou Teste Novo Provedor recebe acesso automático aqui após a confirmação do pagamento. No primeiro acesso, crie sua senha com o e-mail da compra.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-ink">
              <li className="flex gap-3">
                <span className="font-bold text-forest">✓</span>Download/liberação dos produtos comprados
              </li>
              <li className="flex gap-3">
                <span className="font-bold text-forest">✓</span>Acesso por e-mail e senha
              </li>
              <li className="flex gap-3">
                <span className="font-bold text-forest">✓</span>Funciona com compras confirmadas via webhook (Kiwify, Hotmart e Teste Novo Provedor)
              </li>
            </ul>
            <div className="mt-8 rounded-2xl bg-paper p-4 text-sm text-muted">
              <p className="font-semibold text-ink">Dica (modo demo)</p>
              <p className="mt-1">
                Faça uma compra de teste, clique em "Pagar (demo)" e depois use "Primeiro acesso" com o mesmo e-mail e o código do pedido.
              </p>
            </div>
          </section>

          <section className="rounded-3xl border border-line bg-white/85 p-6 shadow-sm">
            <div className="flex gap-2 rounded-full bg-paper p-1 text-sm">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 rounded-full px-4 py-2 font-semibold ${mode === 'login' ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('activate');
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 rounded-full px-4 py-2 font-semibold ${mode === 'activate' ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}
              >
                Primeiro acesso
              </button>
            </div>

            <form className="mt-6 space-y-4" onSubmit={mode === 'login' ? onLogin : onActivate}>
              <div>
                <label className="mb-1 block text-sm font-medium text-ink" htmlFor="email">
                  E-mail da compra
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    emailTouchedRef.current = true;
                    setEmailTouched(true);
                    setLookupHint(false);
                    setEmail(e.target.value);
                  }}
                  className="w-full rounded-xl border border-line bg-paper px-4 py-3 text-ink outline-none focus:border-terracotta"
                  placeholder="voce@exemplo.com"
                />
                {lookupHint ? (
                  <p className="mt-1 text-xs text-forest">E-mail da compra localizado a partir do código do pedido.</p>
                ) : null}
              </div>

              {mode === 'activate' ? (
                <div>
                  <label className="mb-1 block text-sm font-medium text-ink" htmlFor="orderId">
                    Código do pedido
                  </label>
                  <input
                    id="orderId"
                    type="text"
                    required
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                    className="w-full rounded-xl border border-line bg-paper px-4 py-3 text-ink outline-none focus:border-terracotta"
                    placeholder="cole o código do pedido"
                  />
                  <p className="mt-1 text-xs text-muted">Você encontra o código na página de confirmação após a compra.</p>
                </div>
              ) : null}

              <div>
                <label className="mb-1 block text-sm font-medium text-ink" htmlFor="password">
                  {mode === 'activate' ? 'Crie uma senha' : 'Senha'}
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-line bg-paper px-4 py-3 text-ink outline-none focus:border-terracotta"
                  placeholder={mode === 'activate' ? 'mínimo 8 caracteres' : 'sua senha'}
                />
              </div>

              {error ? <p className="rounded-xl bg-terracotta/10 px-3 py-2 text-sm text-terracotta">{error}</p> : null}
              {notice ? <p className="rounded-xl bg-forest/10 px-3 py-2 text-sm text-forest">{notice}</p> : null}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-full bg-terracotta px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark disabled:opacity-60"
              >
                {busy ? 'Aguarde...' : mode === 'activate' ? 'Ativar meu acesso' : 'Entrar na área de membros'}
              </button>
            </form>

            <p className="mt-4 text-center text-xs leading-relaxed text-muted">
              O acesso é liberado automaticamente quando o pagamento é confirmado pela plataforma (webhook).
            </p>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-terracotta">Área de membros</p>
          <h1 className="mt-3 font-display text-4xl font-semibold text-ink">
            Olá{member.name ? `, ${member.name.split(' ')[0]}` : ''}!
          </h1>
          <p className="mt-2 text-muted">
            Aqui estão seus ebooks e infoprodutos liberados para este e-mail ({member.email}).
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          disabled={busy}
          className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta disabled:opacity-60"
        >
          Sair
        </button>
      </div>

      {notice ? <p className="mt-6 rounded-xl bg-forest/10 px-4 py-3 text-sm text-forest">{notice}</p> : null}

      {products.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-line bg-white/60 p-10 text-center">
          <h2 className="font-display text-2xl font-semibold text-ink">Nenhum produto liberado ainda</h2>
          <p className="mt-3 text-muted">
            Quando o pagamento for confirmado pela Kiwify, Hotmart ou Teste Novo Provedor, seus produtos aparecem aqui automaticamente.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex rounded-full bg-ink px-6 py-3 text-sm font-semibold text-paper hover:bg-terracotta"
          >
            Ver catálogo
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => {
            const catalog = catalogProducts.find((p) => p.id === product.id);
            return (
              <article key={product.id} className="overflow-hidden rounded-2xl border border-line bg-white/80 shadow-sm">
                <img src={product.imagem} alt={product.nome} className="aspect-[4/3] w-full bg-paper object-cover" loading="lazy" />
                <div className="p-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                    {(SUBJECT_LABELS as Record<string, string>)[product.materia] ?? product.materia} •{' '}
                    {(YEAR_LABELS as Record<string, string>)[product.anoEscolar] ?? product.anoEscolar}
                  </p>
                  <h2 className="mt-2 font-display text-xl font-semibold text-ink">{product.nome}</h2>
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{product.descricao}</p>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <span className="rounded-full bg-paper px-3 py-1 text-xs font-semibold text-muted">
                      {product.formatoConteudo}
                    </span>
                    {catalog ? <span className="text-sm text-muted">{formatBRL(catalog.precoCentavos)}</span> : null}
                  </div>
                  {product.acessoStatus === 'pendente' ? (
                    <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      Acesso vinculado. Liberação total em{' '}
                      {product.liberaEm
                        ? new Date(product.liberaEm).toLocaleString('pt-BR')
                        : 'até 7 dias após a compra'}
                      .
                    </p>
                  ) : null}
                  <div className="mt-5 flex gap-2">
                    {product.temArquivo && product.acessoStatus !== 'pendente' ? (
                      <button
                        type="button"
                        onClick={() => setDownloadProduct(product)}
                        className="inline-flex flex-1 items-center justify-center rounded-full bg-terracotta px-4 py-2.5 text-sm font-semibold text-white hover:bg-terracotta-dark"
                      >
                        Baixar / Acessar
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="inline-flex flex-1 items-center justify-center rounded-full bg-line px-4 py-2.5 text-sm font-semibold text-muted"
                        title={
                          product.acessoStatus === 'pendente'
                            ? 'Acesso liberado após o prazo de 7 dias'
                            : 'Arquivo ainda não enviado'
                        }
                      >
                        {product.acessoStatus === 'pendente' ? 'Aguardando liberação' : 'Em breve'}
                      </button>
                    )}
                    <Link
                      to={`/produto/${product.slug}`}
                      className="inline-flex items-center justify-center rounded-full border border-line px-4 py-2.5 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
                    >
                      Ver
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {downloadProduct ? (
        <MemberDownloadDialog
          product={downloadProduct}
          onClose={() => setDownloadProduct(null)}
        />
      ) : null}
    </main>
  );
}

