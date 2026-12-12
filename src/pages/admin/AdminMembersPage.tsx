import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  type AdminEntitlement,
  type AdminOverview,
  type AdminOverviewMember,
  type MemberHistoryEntry,
  type MemberTrackingSummary,
  adminGrantEntitlement,
  adminMemberEntitlements,
  adminOverview,
  adminReleaseEntitlement,
  adminRevokeEntitlement,
  getMemberTracking,
} from '../../lib/adminApi';
import type { PurchasePlatform } from '../../../shared/types';
import { formatBRL } from '../../lib/money';

type ReleaseMode = 'imediato' | '7dias';

const RELEASE_MODE_LABEL: Record<ReleaseMode, string> = {
  imediato: 'Liberar acesso total agora',
  '7dias': 'Vincular agora e liberar total após 7 dias',
};

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-BR');
}

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('pt-BR');
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

const ORDER_STATUS_LABELS: Record<string, string> = {
  pendente: 'Pendente',
  parcial: 'Parcial',
  pago: 'Pago',
  recusado: 'Recusado',
  reembolsado: 'Reembolsado',
  abandonado: 'Abandonado',
};

const PLATFORM_LABELS: Record<PurchasePlatform, string> = {
  meta: 'Meta',
  ga4: 'GA4',
  ads: 'Ads',
};

const PLATFORMS: PurchasePlatform[] = ['meta', 'ga4', 'ads'];

const HISTORY_KIND_LABELS: Record<string, string> = {
  funil: 'Funil',
  pagamento: 'Pagamento',
  conversao: 'Conversão',
  cancelamento: 'Cancelamento',
};

function consentLabel(value: boolean | null): string {
  if (value === null) return 'Não decidido';
  return value ? 'Aceito' : 'Recusado';
}

function platformStatusLabel(
  platform: PurchasePlatform,
  configured: Record<PurchasePlatform, boolean>,
  info: { status: string; sentAt: string | null },
): string {
  if (!configured[platform]) return 'Não configurada';
  if (info.status === 'enviada') return `Enviada em ${formatDateTime(info.sentAt)}`;
  if (info.status === 'pendente') return 'Pendente';
  if (info.status === 'cancelada') return 'Cancelada';
  return info.status;
}

export function AdminMembersPage() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<AdminOverviewMember | null>(null);
  const [entitlements, setEntitlements] = useState<AdminEntitlement[] | null>(null);
  const [entitlementsError, setEntitlementsError] = useState<string | null>(null);
  const [trackingRecords, setTrackingRecords] = useState<MemberTrackingSummary[] | null>(null);
  const [trackingHistory, setTrackingHistory] = useState<MemberHistoryEntry[] | null>(null);
  const [trackingConfigured, setTrackingConfigured] = useState<Record<PurchasePlatform, boolean> | null>(null);
  const [grantProductId, setGrantProductId] = useState('');
  const [grantMode, setGrantMode] = useState<ReleaseMode>('imediato');
  const [emailToGrant, setEmailToGrant] = useState('');
  const [emailProductId, setEmailProductId] = useState('');
  const [emailGrantMode, setEmailGrantMode] = useState<ReleaseMode>('7dias');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function handleCopy(orderId: string) {
    try {
      await navigator.clipboard.writeText(orderId);
      setCopied(orderId);
      return;
    } catch {
      // clipboard pode estar bloqueada em http:// ou sem permissão; usa o fallback
    }
    const area = document.createElement('textarea');
    area.value = orderId;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(area);
    setCopied(ok ? orderId : null);
  }

  const loadOverview = useCallback(async () => {
    try {
      const data = await adminOverview();
      setOverview(data);
      setError(null);
      return data;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Erro ao carregar o painel.');
      return null;
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const loadEntitlements = useCallback(async (memberId: string) => {
    try {
      const data = await adminMemberEntitlements(memberId);
      setEntitlements(data.entitlements);
      setEntitlementsError(null);
    } catch (reason) {
      setEntitlementsError(reason instanceof Error ? reason.message : 'Erro ao carregar os acessos.');
      setEntitlements([]);
    }
  }, []);

  useEffect(() => {
    if (!selected) {
      setEntitlements(null);
      return;
    }
    setGrantProductId((current) => current || overview?.products[0]?.id || '');
    void loadEntitlements(selected.id);
  }, [selected, loadEntitlements, overview]);

  useEffect(() => {
    if (!emailProductId && overview?.products.length) {
      setEmailProductId(overview.products[0].id);
    }
  }, [overview, emailProductId]);

  const loadTracking = useCallback(async (memberId: string) => {
    try {
      const data = await getMemberTracking(memberId);
      setTrackingRecords(data.tracking ?? []);
      setTrackingHistory(data.history ?? []);
      setTrackingConfigured(data.configured ?? { meta: false, ga4: false, ads: false });
    } catch {
      // Falha ao carregar o rastreamento: mostra o estado vazio, sem quebrar o painel.
      setTrackingRecords([]);
      setTrackingHistory([]);
      setTrackingConfigured({ meta: false, ga4: false, ads: false });
    }
  }, []);

  useEffect(() => {
    if (!selected) {
      setTrackingRecords(null);
      setTrackingHistory(null);
      setTrackingConfigured(null);
      return;
    }
    void loadTracking(selected.id);
  }, [selected, loadTracking]);

  const stats = useMemo(() => {
    const members = overview?.members ?? [];
    const orders = overview?.orders ?? [];
    return {
      members: members.length,
      entitlements: members.reduce((total, member) => total + member.entitlementsCount, 0),
      orders: orders.length,
      paid: orders.reduce((total, order) => total + order.paidCount, 0),
    };
  }, [overview]);

  const visibleMembers = useMemo(() => {
    const term = normalize(query);
    const members = overview?.members ?? [];
    if (!term) return members;
    return members.filter(
      (member) =>
        normalize(member.email).includes(term) || normalize(member.name ?? '').includes(term),
    );
  }, [overview, query]);

  function grantLabel(result: { status?: 'pendente' | 'liberado'; granted: boolean }): string {
    if (result.status === 'pendente') {
      return 'Acesso vinculado. Liberação total programada para 7 dias.';
    }
    return result.granted ? 'Acesso total liberado.' : 'Este membro já tinha acesso a esse produto.';
  }

  async function handleGrant(memberId: string, productId: string) {
    if (!productId) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await adminGrantEntitlement({
        memberId,
        productId,
        releaseNow: grantMode === 'imediato',
        releaseInDays: grantMode === '7dias' ? 7 : 0,
      });
      setNotice(grantLabel(result));
      await loadOverview();
      await loadEntitlements(memberId);
    } catch (reason) {
      setEntitlementsError(reason instanceof Error ? reason.message : 'Não foi possível liberar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGrantByEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = emailToGrant.trim();
    if (!email || !emailProductId) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const result = await adminGrantEntitlement({
        email,
        productId: emailProductId,
        releaseNow: emailGrantMode === 'imediato',
        releaseInDays: emailGrantMode === '7dias' ? 7 : 0,
      });
      setNotice(
        result.status === 'pendente'
          ? `Acesso vinculado para ${email}. Liberação total em 7 dias.`
          : result.granted
            ? `Acesso total liberado para ${email}.`
            : `${email} já tinha acesso a esse produto.`,
      );
      setEmailToGrant('');
      const data = await loadOverview();
      if (data) {
        const normalized = email.toLowerCase();
        const member = data.members.find((item) => item.email === normalized);
        if (member) setSelected(member);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível liberar o acesso.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReleaseNow(productId: string) {
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    try {
      await adminReleaseEntitlement({ memberId: selected.id, productId });
      setNotice('Acesso total liberado agora.');
      await loadOverview();
      await loadEntitlements(selected.id);
    } catch (reason) {
      setEntitlementsError(reason instanceof Error ? reason.message : 'Não foi possível liberar agora.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(productId: string) {
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    try {
      await adminRevokeEntitlement({ memberId: selected.id, productId });
      setNotice('Acesso revogado.');
      await loadOverview();
      await loadEntitlements(selected.id);
    } catch (reason) {
      setEntitlementsError(reason instanceof Error ? reason.message : 'Não foi possível revogar.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Membros</h1>
          <p className="mt-1 text-sm text-muted">
            Acompanhe quem comprou e libere ou revogue acessos à área de membros.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="rounded-full border border-line px-4 py-2 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
        >
          Atualizar
        </button>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      ) : null}

      {notice ? (
        <p
          role="status"
          className="mt-6 rounded-2xl border border-line bg-white px-4 py-3 text-sm text-ink"
        >
          {notice}
        </p>
      ) : null}

      <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Resumo">
        {[
          { label: 'Membros', value: stats.members },
          { label: 'Acessos liberados', value: stats.entitlements },
          { label: 'Pedidos recentes', value: stats.orders },
          { label: 'Compras pagas', value: stats.paid },
        ].map((item) => (
          <article key={item.label} className="rounded-2xl border border-line bg-white px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{item.label}</p>
            <p className="mt-1 font-display text-3xl font-semibold text-ink">{item.value}</p>
          </article>
        ))}
      </section>

      <section className="mt-8" aria-labelledby="lista-membros">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="lista-membros" className="font-display text-xl font-semibold text-ink">
            Membros cadastrados
          </h2>
          <label className="flex items-center gap-2 text-sm text-muted">
            <span className="sr-only sm:not-sr-only">Buscar membro</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="E-mail ou nome"
              className="w-56 rounded-full border border-line bg-white px-4 py-2 text-sm text-ink"
            />
          </label>
        </div>

        <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="px-5 py-3 font-semibold">E-mail</th>
                <th scope="col" className="px-5 py-3 font-semibold">Nome</th>
                <th scope="col" className="px-5 py-3 font-semibold">Acessos</th>
                <th scope="col" className="px-5 py-3 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {visibleMembers.map((member) => (
                <tr key={member.id} className="border-b border-line last:border-b-0">
                  <td className="px-5 py-3 font-medium text-ink">{member.email}</td>
                  <td className="px-5 py-3 text-muted">{member.name ?? '—'}</td>
                  <td className="px-5 py-3 text-ink">{member.entitlementsCount}</td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelected(member)}
                      className="rounded-full border border-line px-4 py-1.5 text-xs font-semibold text-ink hover:border-terracotta hover:text-terracotta"
                    >
                      Gerenciar
                    </button>
                  </td>
                </tr>
              ))}
              {visibleMembers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-6 text-center text-sm text-muted">
                    Nenhum membro encontrado.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {selected ? (
        <section className="mt-8 rounded-2xl border border-line bg-white p-5" aria-labelledby="acessos">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="acessos" className="font-display text-xl font-semibold text-ink">
                Acessos de {selected.email}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {entitlements?.length ?? 0} produto(s) vinculado(s). Envie o e-mail e o código do
                pedido para o membro fazer o primeiro acesso.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-sm font-semibold text-muted hover:text-terracotta"
            >
              Fechar
            </button>
          </div>

          {entitlementsError ? (
            <p role="alert" className="mt-4 text-sm text-red-700">
              {entitlementsError}
            </p>
          ) : null}

          <ul className="mt-4 divide-y divide-line">
            {(entitlements ?? []).map((entitlement) => {
              const isPending = entitlement.status === 'pendente';
              return (
                <li
                  key={entitlement.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-ink">{entitlement.productName}</p>
                    <p className="text-xs text-muted">
                      {isPending ? (
                        <>
                          Acesso vinculado (pendente). Liberação total em{' '}
                          {formatDateTime(entitlement.release_at)}.
                        </>
                      ) : (
                        <>
                          Acesso total liberado em{' '}
                          {formatDateTime(entitlement.released_at ?? entitlement.granted_at)}.
                        </>
                      )}
                    </p>
                    <p className="mt-1 flex items-center gap-2 text-xs text-muted">
                      <span className="font-mono text-[11px]">{entitlement.order_id}</span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(entitlement.order_id)}
                        className="rounded-full border border-line px-2.5 py-0.5 font-semibold text-ink hover:border-terracotta hover:text-terracotta"
                      >
                        {copied === entitlement.order_id ? 'Copiado!' : 'Copiar código'}
                      </button>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {isPending ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReleaseNow(entitlement.product_id)}
                        className="rounded-full border border-forest/30 bg-forest/5 px-4 py-1.5 text-xs font-semibold text-forest hover:bg-forest/10 disabled:opacity-60"
                      >
                        Liberar agora
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRevoke(entitlement.product_id)}
                      className="rounded-full border border-line px-4 py-1.5 text-xs font-semibold text-ink hover:border-red-300 hover:text-red-700 disabled:opacity-60"
                    >
                      Revogar
                    </button>
                  </div>
                </li>
              );
            })}
            {(entitlements ?? []).length === 0 ? (
              <li className="py-3 text-sm text-muted">Nenhum acesso vinculado ainda.</li>
            ) : null}
          </ul>

          <section className="mt-6 border-t border-line pt-5" aria-labelledby="rastreamento">
            <h3 id="rastreamento" className="font-display text-lg font-semibold text-ink">
              Rastreamento
            </h3>
            {(trackingRecords ?? []).length > 0 ? (
              <ul className="mt-3 space-y-3">
                {(trackingRecords ?? []).map((record) => (
                  <li
                    key={record.orderId}
                    className="rounded-2xl border border-line bg-paper/60 px-4 py-3"
                  >
                    <p className="font-mono text-xs text-muted" title={record.orderId}>
                      {record.orderId.slice(0, 8)}
                    </p>
                    <div className="mt-2 space-y-1 text-sm text-muted">
                      <p>
                        Pedido:{' '}
                        {record.orderStatus
                          ? (ORDER_STATUS_LABELS[record.orderStatus] ?? record.orderStatus)
                          : '—'}
                      </p>
                      <p>
                        Primeira compra:{' '}
                        {record.firstPurchase === null ? '—' : record.firstPurchase ? 'Sim' : 'Não'}
                      </p>
                      <p>
                        Consentimento: Análise: {consentLabel(record.consentAnalise)} · Marketing:{' '}
                        {consentLabel(record.consentMarketing)}
                      </p>
                      <p>
                        Funil:{' '}
                        {record.funnelEvents.length > 0
                          ? record.funnelEvents.map((event) => event.event).join(' → ')
                          : 'Sem eventos registrados'}
                      </p>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {PLATFORMS.map((platform) => (
                        <span
                          key={platform}
                          className="rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-ink"
                        >
                          {PLATFORM_LABELS[platform]}:{' '}
                          {platformStatusLabel(
                            platform,
                            trackingConfigured ?? { meta: false, ga4: false, ads: false },
                            record.platforms[platform],
                          )}
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (trackingHistory ?? []).length === 0 ? (
              <p className="mt-2 text-sm text-muted">
                Nenhum registro de rastreamento para este membro.
              </p>
            ) : null}

            {(trackingHistory ?? []).length > 0 ? (
              <div className="mt-5">
                <h4 className="text-sm font-semibold text-ink">Histórico</h4>
                <ul className="mt-2 space-y-2">
                  {(trackingHistory ?? []).map((entry) => (
                    <li key={entry.id} className="text-sm text-muted">
                      <span className="font-medium text-ink">
                        {formatDateTime(entry.createdAt)}
                      </span>
                      {` · ${HISTORY_KIND_LABELS[entry.kind] ?? entry.kind}`}
                      {entry.platform
                        ? ` · ${PLATFORM_LABELS[entry.platform as PurchasePlatform] ?? entry.platform}`
                        : ''}
                      {entry.providers.length > 0 ? ` · ${entry.providers.join(', ')}` : ''}
                      {entry.funnelEvents.length > 0
                        ? ` · Funil: ${entry.funnelEvents.map((event) => event.event).join(' → ')}`
                        : ''}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-line pt-5">
            <label className="text-sm text-muted">
              <span className="mb-1 block font-semibold text-ink">Liberar produto</span>
              <select
                value={grantProductId}
                onChange={(event) => setGrantProductId(event.target.value)}
                className="w-72 rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink"
              >
                {(overview?.products ?? []).map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.nome} ({product.status})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm text-muted">
              <span className="mb-1 block font-semibold text-ink">Tipo de liberação</span>
              <select
                value={grantMode}
                onChange={(event) => setGrantMode(event.target.value as ReleaseMode)}
                className="w-72 rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink"
              >
                {(['imediato', '7dias'] as ReleaseMode[]).map((mode) => (
                  <option key={mode} value={mode}>
                    {RELEASE_MODE_LABEL[mode]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={busy || !grantProductId}
              onClick={() => void handleGrant(selected.id, grantProductId)}
              className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper hover:bg-terracotta disabled:opacity-60"
            >
              Confirmar acesso
            </button>
          </div>
        </section>
      ) : null}

      <section className="mt-8 rounded-2xl border border-line bg-white p-5" aria-labelledby="liberar-email">
        <h2 id="liberar-email" className="font-display text-xl font-semibold text-ink">
          Liberar acesso por e-mail
        </h2>
        <p className="mt-1 text-sm text-muted">Cria o membro automaticamente se ainda não existir.</p>
        <form onSubmit={handleGrantByEmail} className="mt-4 flex flex-wrap items-end gap-3">
          <label className="text-sm text-muted">
            <span className="mb-1 block font-semibold text-ink">E-mail</span>
            <input
              type="email"
              required
              value={emailToGrant}
              onChange={(event) => setEmailToGrant(event.target.value)}
              placeholder="cliente@exemplo.com"
              className="w-64 rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink"
            />
          </label>
          <label className="text-sm text-muted">
            <span className="mb-1 block font-semibold text-ink">Produto</span>
            <select
              value={emailProductId}
              onChange={(event) => setEmailProductId(event.target.value)}
              className="w-64 rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink"
            >
              {(overview?.products ?? []).map((product) => (
                <option key={product.id} value={product.id}>
                  {product.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-muted">
            <span className="mb-1 block font-semibold text-ink">Tipo de liberação</span>
            <select
              value={emailGrantMode}
              onChange={(event) => setEmailGrantMode(event.target.value as ReleaseMode)}
              className="w-64 rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink"
            >
              {(['imediato', '7dias'] as ReleaseMode[]).map((mode) => (
                <option key={mode} value={mode}>
                  {RELEASE_MODE_LABEL[mode]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper hover:bg-terracotta disabled:opacity-60"
          >
            Confirmar
          </button>
        </form>
      </section>

      <section className="mt-8" aria-labelledby="pedidos">
        <h2 id="pedidos" className="font-display text-xl font-semibold text-ink">
          Pedidos recentes
        </h2>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="px-5 py-3 font-semibold">Pedido</th>
                <th scope="col" className="px-5 py-3 font-semibold">Comprador</th>
                <th scope="col" className="px-5 py-3 font-semibold">Situação</th>
                <th scope="col" className="px-5 py-3 font-semibold">Total</th>
                <th scope="col" className="px-5 py-3 font-semibold">Data</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.orders ?? []).slice(0, 20).map((order) => (
                <tr key={order.id} className="border-b border-line last:border-b-0">
                  <td className="px-5 py-3 font-mono text-xs text-muted">{order.id.slice(0, 8)}</td>
                  <td className="px-5 py-3 text-ink">{order.buyerName ?? order.buyerEmail ?? '—'}</td>
                  <td className="px-5 py-3 text-ink">
                    {ORDER_STATUS_LABELS[order.status] ?? order.status}
                  </td>
                  <td className="px-5 py-3 text-ink">{formatBRL(order.totalCents)}</td>
                  <td className="px-5 py-3 text-muted">{formatDate(order.createdAt)}</td>
                </tr>
              ))}
              {(overview?.orders ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-sm text-muted">
                    Nenhum pedido registrado.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
