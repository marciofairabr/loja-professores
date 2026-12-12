import { useEffect, useState } from 'react';
import type { ProductDraft, ProductRecord } from '../../../../shared/catalog/schema';
import { adminListProducts } from '../../../lib/adminApi';
import { formatBRL } from '../../../lib/money';
import type { TabProps } from './types';

function centavosToInput(value: number | undefined): string {
  if (!value || value <= 0) return '';
  return (value / 100).toFixed(2).replace('.', ',');
}

function inputToCentavos(value: string): number {
  const clean = value.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
  const parsed = Number.parseFloat(clean);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100);
}

function providerLabel(provedor: ProductRecord['provedor']): string {
  switch (provedor) {
    case 'kiwify':
      return 'Kiwify';
    case 'hotmart':
      return 'Hotmart';
    case 'testenovoprovedor':
      return 'Teste Novo Provedor';
    default:
      return 'sem provedor';
  }
}

export function PriceTab({ form }: TabProps) {
  const { values, setField, errors } = form;
  const [products, setProducts] = useState<ProductRecord[]>([]);

  useEffect(() => {
    let active = true;
    adminListProducts()
      .then((list) => {
        if (active && Array.isArray(list)) setProducts(list);
      })
      .catch(() => {
        // Falha ao carregar: mantém lista vazia (selects só com “Nenhum”).
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Preço (R$)" htmlFor="field-precoCentavos" error={errors.precoCentavos}>
          <input
            id="field-precoCentavos"
            type="text"
            inputMode="decimal"
            value={centavosToInput(values.precoCentavos)}
            onChange={(event) => setField('precoCentavos', inputToCentavos(event.target.value))}
            className={inputClass}
            placeholder="29,90"
          />
          <p className="mt-1 text-xs text-muted">
            Valor exibido na loja: {values.precoCentavos > 0 ? formatBRL(values.precoCentavos) : 'sem preço'}
          </p>
        </Field>

        <Field label="Preço de (R$)" htmlFor="field-precoDeCentavos" error={errors.precoDeCentavos}>
          <input
            id="field-precoDeCentavos"
            type="text"
            inputMode="decimal"
            value={centavosToInput(values.precoDeCentavos)}
            onChange={(event) => {
              const centavos = inputToCentavos(event.target.value);
              setField('precoDeCentavos', centavos > 0 ? centavos : undefined);
            }}
            className={inputClass}
            placeholder="49,90"
          />
          <p className="mt-1 text-xs text-muted">Opcional. Deve ser maior que o preço atual.</p>
        </Field>

        <Field label="Plataforma de pagamento" htmlFor="field-provedor" error={errors.provedor}>
          <select
            id="field-provedor"
            value={values.provedor ?? ''}
            onChange={(event) =>
              setField('provedor', (event.target.value || null) as ProductDraft['provedor'])
            }
            className={inputClass}
          >
            <option value="">Escolha…</option>
            <option value="kiwify">Kiwify</option>
            <option value="hotmart">Hotmart</option>
            <option value="testenovoprovedor">Teste Novo Provedor</option>
          </select>
        </Field>

        <Field
          label="ID do produto na plataforma"
          htmlFor="field-plataformaProdutoId"
          error={errors.plataformaProdutoId}
        >
          <input
            id="field-plataformaProdutoId"
            type="text"
            value={values.plataformaProdutoId}
            onChange={(event) => setField('plataformaProdutoId', event.target.value)}
            className={inputClass}
            placeholder="Ex.: abc123"
          />
        </Field>

        <Field label="URL do checkout" htmlFor="field-checkoutUrl" error={errors.checkoutUrl} className="sm:col-span-2">
          <input
            id="field-checkoutUrl"
            type="url"
            value={values.checkoutUrl}
            onChange={(event) => setField('checkoutUrl', event.target.value)}
            className={inputClass}
            placeholder="https://pay.kiwify.com.br/..."
          />
        </Field>

        <Field
          label="Produto de upsell (opcional)"
          htmlFor="field-upsellProductId"
          error={errors.upsellProductId}
        >
          <select
            id="field-upsellProductId"
            value={values.upsellProductId ?? ''}
            onChange={(event) => setField('upsellProductId', event.target.value)}
            className={inputClass}
          >
            <option value="">Nenhum</option>
            {products
              .filter((p) => p.id !== values.id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {`${p.nome} · ${providerLabel(p.provedor)} · ${formatBRL(p.precoCentavos)}`}
                </option>
              ))}
          </select>
          <p className="mt-1 text-xs text-muted">
            Aparece como oferta no carrinho de quem adicionar este produto.
          </p>
        </Field>

        <Field
          label="Produto de downsell (opcional)"
          htmlFor="field-downsellProductId"
          error={errors.downsellProductId}
        >
          <select
            id="field-downsellProductId"
            value={values.downsellProductId ?? ''}
            onChange={(event) => setField('downsellProductId', event.target.value)}
            className={inputClass}
          >
            <option value="">Nenhum</option>
            {products
              .filter((p) => p.id !== values.id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {`${p.nome} · ${providerLabel(p.provedor)} · ${formatBRL(p.precoCentavos)}`}
                </option>
              ))}
          </select>
          <p className="mt-1 text-xs text-muted">Aparece se o cliente recusar o upsell.</p>
        </Field>

        <Field
          label="Liberação na área de membros"
          htmlFor="field-modoLiberacao"
          error={errors.modoLiberacao}
          className="sm:col-span-2"
        >
          <select
            id="field-modoLiberacao"
            value={values.modoLiberacao}
            onChange={(event) =>
              setField('modoLiberacao', event.target.value as ProductDraft['modoLiberacao'])
            }
            className={inputClass}
          >
            <option value="apos_7_dias">Vincular no ato da compra e liberar acesso total após 7 dias (padrão)</option>
            <option value="imediato">Liberar acesso total imediatamente no ato da compra</option>
          </select>
          <p className="mt-1 text-xs text-muted">
            “Parcial/total” pode ser controlado pelo admin: mantenha “após 7 dias” para liberar só alguns módulos manualmente antes do prazo.
          </p>
        </Field>
      </div>
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-line bg-white px-4 py-2.5 text-sm text-ink focus:border-terracotta focus:outline-none';

function Field({
  label,
  htmlFor,
  error,
  children,
  className = '',
}: {
  label: string;
  htmlFor: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="text-sm font-semibold text-ink">
        {label}
      </label>
      <div className="mt-1.5">{children}</div>
      {error ? <p className="mt-1 text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
