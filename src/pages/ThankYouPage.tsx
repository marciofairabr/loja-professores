import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { HealthView, OrderStatus, OrderView, PurchaseStatus } from '../../shared/types';
import { useCart } from '../context/CartContext';
import { useConsent } from '../context/ConsentContext';
import { useTracking } from '../context/TrackingContext';
import { consentSnapshot, getHealth, getOrder, demoPay, reportConversionSent } from '../lib/api';
import { appendRefs } from '../lib/checkout';
import { loadLastOrder, saveLastOrder } from '../lib/lastOrder';
import { formatBRL } from '../lib/money';
import { redirectTo } from '../lib/navigation';
import { trackPurchaseConversion } from '../lib/tracking';
import { useDocumentTitle } from '../lib/useDocumentTitle';

const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pendente: 'Pendente',
  parcial: 'Parcial',
  pago: 'Pago',
  recusado: 'Recusado',
  reembolsado: 'Reembolsado',
  abandonado: 'Abandonado',
};

const PURCHASE_STATUS_LABEL: Record<PurchaseStatus, string> = {
  pendente: 'Pendente',
  pago: 'Pago',
  recusado: 'Recusado',
  reembolsado: 'Reembolsado',
};

const STATUS_CLASS: Record<PurchaseStatus, string> = {
  pago: 'bg-forest/10 text-forest',
  pendente: 'bg-terracotta/10 text-terracotta',
  recusado: 'bg-ink/10 text-ink',
  reembolsado: 'bg-ink/10 text-ink',
};

export function ThankYouPage() {
  useDocumentTitle('Confirmação do pedido');
  const { orderId } = useParams();
  const { clear } = useCart();
  const { trackPurchase } = useTracking();
  const { consent } = useConsent();
  const [order, setOrder] = useState<OrderView | null>(null);
  const [health, setHealth] = useState<HealthView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [id] = useState<string | null>(() => orderId ?? loadLastOrder());

  useEffect(() => {
    if (!id) return;
    let active = true;
    getOrder(id)
      .then((view) => {
        if (active) setOrder(view);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Pedido não encontrado');
      });
    getHealth()
      .then((view) => {
        if (active) setHealth(view);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id]);

  const hasPending = order?.purchases.some((purchase) => purchase.status === 'pendente') ?? false;

  useEffect(() => {
    if (order?.status === 'pago') {
      clear();
    }
  }, [order?.status, clear]);

  useEffect(() => {
    if (!order || order.status !== 'pago') return;

    trackPurchaseConversion(trackPurchase, order, {
      onPlatformSent: (platform) =>
        reportConversionSent({
          orderId: order.id,
          platform,
          consent: consentSnapshot(consent),
        }).catch(() => {}),
    });
  }, [order, trackPurchase, consent]);

  useEffect(() => {
    if (!id || !hasPending) return;
    const timer = window.setInterval(() => {
      getOrder(id)
        .then(setOrder)
        .catch(() => {});
    }, 5000);
    return () => window.clearInterval(timer);
  }, [id, hasPending]);

  if (!id) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6">
        <h1 className="font-display text-4xl font-semibold text-ink">Nenhum pedido para mostrar</h1>
        <p className="mt-4 text-lg text-muted">
          Volte ao catálogo e escolha um material. Se você acabou de comprar, abra o link de
          confirmação enviado pela plataforma.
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

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6">
        <h1 className="font-display text-4xl font-semibold text-ink">Não encontramos esse pedido</h1>
        <p className="mt-4 text-lg text-muted">{error}</p>
        <Link
          to="/"
          className="mt-8 inline-flex rounded-full bg-ink px-6 py-3 text-sm font-semibold text-paper transition-colors hover:bg-terracotta"
        >
          Voltar ao catálogo
        </Link>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-24 text-center sm:px-6">
        <p className="text-muted" role="status">
          Consultando o seu pedido...
        </p>
      </main>
    );
  }

  const current = order.purchases.find((purchase) => purchase.status === 'pendente') ?? null;
  const allPaid = order.purchases.every((purchase) => purchase.status === 'pago');

  async function continuePayment() {
    if (!current) return;
    setBusy(true);
    saveLastOrder(order!.id);
    try {
      if (health?.mode === 'live') {
        redirectTo(appendRefs(current.checkoutUrl, 'ref', `${order!.id}.${current.id}`));
      } else {
        const updated = await demoPay(order!.id, current.id);
        setOrder(updated);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao continuar o pagamento');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-terracotta">
        {allPaid ? 'Obrigado pela compra' : 'Pedido recebido'}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-4xl font-semibold text-ink sm:text-5xl">
          {allPaid ? 'Tudo pronto para a sua aula' : 'Acompanhe o seu pedido'}
        </h1>
        <span className="rounded-full bg-ink px-3 py-1 text-sm font-semibold text-paper">
          {ORDER_STATUS_LABEL[order.status]}
        </span>
      </div>
      <p className="mt-4 max-w-2xl leading-relaxed text-muted">
        {allPaid
          ? 'O acesso aos materiais foi confirmado. Você também pode acessar seus infoprodutos e ebooks na Área de Membros usando o e-mail da compra.'
          : 'Algumas etapas ainda não foram concluídas. Você pode continuar de onde parou — o pedido fica salvo neste navegador.'}
      </p>

      {allPaid ? (
        <div className="mt-6 rounded-2xl border border-forest/20 bg-forest/5 p-5">
          <p className="font-semibold text-ink">Acesso liberado na Área de Membros</p>
          <p className="mt-1 text-sm text-muted">
            No primeiro acesso, crie sua senha com o e-mail da compra e este código do pedido.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              to={`/membros?ativar=1&pedido=${encodeURIComponent(order.id)}`}
              className="inline-flex rounded-full bg-terracotta px-5 py-2.5 text-sm font-semibold text-white hover:bg-terracotta-dark"
            >
              Acessar área de membros
            </Link>
            <code className="inline-flex items-center rounded-xl border border-line bg-white/80 px-3 py-2 text-xs text-muted">
              Pedido: {order.id}
            </code>
          </div>
        </div>
      ) : null}

      <section aria-label="Compras do pedido" className="mt-8 space-y-3">
        {order.purchases.map((purchase) => (
          <div
            key={purchase.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/70 p-5"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                {purchase.provider === 'kiwify' ? 'Kiwify' : 'Hotmart'}
              </p>
              <h2 className="mt-1 font-display text-lg font-semibold text-ink">{purchase.title}</h2>
              <p className="mt-1 text-sm text-muted">{formatBRL(purchase.amountCents)}</p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-sm font-semibold ${STATUS_CLASS[purchase.status]}`}
            >
              {PURCHASE_STATUS_LABEL[purchase.status]}
            </span>
          </div>
        ))}
      </section>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        {current ? (
          <button
            type="button"
            onClick={continuePayment}
            disabled={busy}
            className="rounded-full bg-terracotta px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark disabled:opacity-60"
          >
            {busy ? 'Continuando...' : 'Continuar etapa pendente'}
          </button>
        ) : null}
        <Link
          to="/"
          className="rounded-full border border-line px-6 py-3 text-sm font-semibold text-ink transition-colors hover:border-terracotta hover:text-terracotta"
        >
          Continuar comprando
        </Link>
      </div>

      <p className="mt-6 text-xs leading-relaxed text-muted">
        Pedido {order.id} — criado em {new Date(order.createdAt).toLocaleString('pt-BR')} — total{' '}
        {formatBRL(order.totalCents)}
      </p>
    </main>
  );
}
