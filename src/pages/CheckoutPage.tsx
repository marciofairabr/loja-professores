import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { HealthView, OrderView, Provider } from '../../shared/types';
import { useCart } from '../context/CartContext';
import { useConsent } from '../context/ConsentContext';
import { useTracking } from '../context/TrackingContext';
import {
  consentSnapshot,
  createOrder,
  demoPay,
  getHealth,
  reportConversionSent,
  reportFunnel,
} from '../lib/api';
import { appendRefs } from '../lib/checkout';
import { saveLastOrder } from '../lib/lastOrder';
import { formatBRL } from '../lib/money';
import { redirectTo } from '../lib/navigation';
import { useDocumentTitle } from '../lib/useDocumentTitle';
import { getFunnelEvents, getFunnelSessionId, trackPurchaseConversion } from '../lib/tracking';

const PROVIDER_LABEL: Record<Provider, string> = { kiwify: 'Kiwify', hotmart: 'Hotmart', testenovoprovedor: 'Teste Novo Provedor' };

export function CheckoutPage() {
  useDocumentTitle('Checkout');
  const { items, state, clear } = useCart();
  const { track, trackPurchase } = useTracking();
  const { consent } = useConsent();
  const [order, setOrder] = useState<OrderView | null>(null);
  const [health, setHealth] = useState<HealthView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const creating = useRef(false);
  const checkoutTracked = useRef<string | null>(null);
  const funnelReported = useRef(new Set<string>());

  const [searchParams] = useSearchParams();
  const rastreamentoOrigem = searchParams.get('origem') || 'landing_page';
  const rastreamentoCampanha = searchParams.get('campanha') || 'sem_campanha';
  const rastreamentoPlataforma = searchParams.get('plataforma') || 'kiwify';

  useEffect(() => {
    if (creating.current || state.items.length === 0) return;
    creating.current = true;

    // Não cancelamos o resultado no cleanup: o StrictMode monta o efeito duas vezes
    // e o pedido criado na primeira execução precisa continuar valendo.
    Promise.all([getHealth(), createOrder(state.items.map((item) => item.productId))])
      .then(([healthView, created]) => {
        setHealth(healthView);
        setOrder(created);
        saveLastOrder(created.id);
      })
      .catch((cause: unknown) => {
        creating.current = false;
        setError(cause instanceof Error ? cause.message : 'Não foi possível criar o pedido');
      });
  }, [state.items, attempt]);

  useEffect(() => {
    if (order?.status === 'pago') {
      clear();
    }
  }, [order?.status, clear]);

  // Pedido todo pago = conversão: enviar o Purchase aos pixels já aqui,
  // para não depender de o cliente passar pela tela de confirmação.
  useEffect(() => {
    if (order?.status === 'pago') {
      trackPurchaseConversion(trackPurchase, order, {
        onPlatformSent: (platform) =>
          reportConversionSent({
            orderId: order.id,
            platform,
            consent: consentSnapshot(consent),
          }).catch(() => {}),
      });
    }
  }, [order, trackPurchase, consent]);

  useEffect(() => {
    if (!order) return;

    if (checkoutTracked.current !== order.id) {
      const sent = track('InitiateCheckout', {
        orderId: order.id,
        valueCents: order.totalCents,
        items: order.purchases.map((purchase) => ({
          id: purchase.productId,
          nome: purchase.title,
          precoCentavos: purchase.amountCents,
        })),
        // Parâmetros de rastreamento vindo da página de origem
        metadata: {
          origem: rastreamentoOrigem,
          campanha: rastreamentoCampanha,
          plataforma: rastreamentoPlataforma,
        },
      });

      if (sent) checkoutTracked.current = order.id;
    }

    if (!funnelReported.current.has(order.id)) {
      funnelReported.current.add(order.id);
      reportFunnel({
        orderId: order.id,
        sessionId: getFunnelSessionId(),
        events: getFunnelEvents(),
        consent: consentSnapshot(consent),
      }).catch(() => {});
    }
  }, [order, track, consent]);

  if (items.length === 0 && !order) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6">
        <h1 className="font-display text-4xl font-semibold text-ink">
          Seu carrinho está vazio
        </h1>
        <p className="mt-4 text-lg text-muted">Adicione um material antes de ir para o checkout.</p>
        <Link
          to="/"
          className="mt-8 inline-flex rounded-full bg-ink px-6 py-3 text-sm font-semibold text-paper transition-colors hover:bg-terracotta"
        >
          Ver materiais
        </Link>
      </main>
    );
  }

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
        <h1 className="font-display text-3xl font-semibold text-ink">Não foi possível abrir o checkout</h1>
        <p className="mt-3 text-muted">{error}</p>
        <button
          type="button"
          onClick={() => {
            setError(null);
            creating.current = false;
            setAttempt((value) => value + 1);
          }}
          className="mt-6 rounded-full bg-ink px-6 py-3 text-sm font-semibold text-paper transition-colors hover:bg-terracotta"
        >
          Tentar de novo
        </button>
      </main>
    );
  }

  if (!order || !health) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-24 text-center sm:px-6">
        <p className="text-muted" role="status">
          Preparando o seu pedido…
        </p>
      </main>
    );
  }

  const pendingIndex = order.purchases.findIndex((purchase) => purchase.status === 'pendente');
  const current = pendingIndex >= 0 ? order.purchases[pendingIndex] : null;
  const done = order.purchases.filter((purchase) => purchase.status === 'pago').length;
  const step = current ? done + 1 : order.purchases.length;

  async function handlePay() {
    if (!current) return;
    setBusy(true);
    setError(null);
    try {
      saveLastOrder(order!.id);
      if (health!.mode === 'demo') {
        const updated = await demoPay(order!.id, current.id);
        setOrder(updated);
        if (updated.status === 'pago') {
          clear();
        }
      } else {
        redirectTo(appendRefs(current.checkoutUrl, 'ref', `${order!.id}.${current.id}`));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao iniciar o pagamento');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <p className="text-sm font-semibold text-terracotta">Checkout</p>
      <h1 className="mt-3 font-display text-4xl font-semibold text-ink">Falta pouco para a sua aula</h1>
      <p className="mt-3 max-w-2xl leading-relaxed text-muted">
        Cada material é finalizado no site da plataforma que o vende. Pode haver mais de uma etapa
        quando o carrinho mistura Kiwify e Hotmart.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
        <section aria-label="Etapas do pagamento" className="space-y-4">
          {order.purchases.map((purchase, index) => {
            const isCurrent = purchase.id === current?.id;
            return (
              <div
                key={purchase.id}
                className={`rounded-2xl border p-5 ${
                  isCurrent ? 'border-terracotta bg-white/85 shadow-sm' : 'border-line bg-white/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                    Etapa {index + 1} · {PROVIDER_LABEL[purchase.provider]}
                  </p>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      purchase.status === 'pago'
                        ? 'bg-forest/10 text-forest'
                        : purchase.status === 'pendente'
                          ? 'bg-terracotta/10 text-terracotta'
                          : 'bg-ink/10 text-ink'
                    }`}
                  >
                    {purchase.status}
                  </span>
                </div>
                <h2 className="mt-2 font-display text-lg font-semibold text-ink">{purchase.title}</h2>
                <p className="mt-1 font-semibold text-ink">{formatBRL(purchase.amountCents)}</p>
                {isCurrent ? (
                  <button
                    type="button"
                    onClick={handlePay}
                    disabled={busy}
                    className="mt-4 w-full rounded-full bg-terracotta px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark disabled:opacity-60"
                  >
                    {busy
                      ? 'Abrindo pagamento…'
                      : health.mode === 'demo'
                        ? `Pagar etapa ${index + 1} (demo)`
                        : `Pagar etapa ${index + 1} na ${PROVIDER_LABEL[purchase.provider]}`}
                  </button>
                ) : (
                  <p className="mt-3 text-sm text-muted">
                    {purchase.status === 'pago' ? 'Concluído.' : 'Aguardando as etapas anteriores.'}
                  </p>
                )}
              </div>
            );
          })}

          {order.status === 'pago' ? (
            <div className="rounded-2xl border border-forest/30 bg-forest/5 p-5">
              <p className="font-semibold text-forest">Tudo pago! Confira o status completo.</p>
              <Link
                to={`/obrigado/${order.id}`}
                className="mt-3 inline-flex rounded-full bg-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest/90"
              >
                Ver confirmação
              </Link>
              <Link
                to={`/membros?ativar=1&pedido=${order.id}`}
                className="mt-3 ml-2 inline-flex rounded-full border border-forest/40 bg-white/60 px-5 py-2.5 text-sm font-semibold text-forest hover:bg-forest/10"
              >
                Acessar área de membros
              </Link>
            </div>
          ) : null}
        </section>

        <aside className="h-fit rounded-2xl border border-line bg-white/80 p-6">
          <p className="text-sm font-semibold uppercase tracking-wide text-muted">
            Etapa {step} de {order.purchases.length}
          </p>
          <p className="mt-4 text-sm text-muted">
            {order.purchases.length}{' '}
            {order.purchases.length === 1 ? 'compra neste pedido' : 'compras neste pedido'}
          </p>
          <div className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
            <span className="font-semibold text-ink">Total</span>
            <span className="font-display text-2xl font-semibold text-ink">
              {formatBRL(order.totalCents)}
            </span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            {health.mode === 'demo'
              ? 'Modo demonstração: o botão simula a confirmação do pagamento sem cobrar nada.'
              : 'Você será redirecionado para a plataforma de pagamento. O acesso chega por e-mail.'}
          </p>
          <Link
            to="/carrinho"
            className="mt-4 block text-center text-sm font-medium text-muted hover:text-terracotta"
          >
            Voltar ao carrinho
          </Link>
        </aside>
      </div>
    </main>
  );
}

