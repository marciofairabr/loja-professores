# Cart Upsell/Downsell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No carrinho, oferecer ao cliente um upsell vinculado ao produto escolhido (recusa revela um downsell mais barato), cadastrado pelo admin no formulário do produto; ofertas aceitas entram no pedido e são pagas pelos provedores existentes.

**Architecture:** Dois campos novos no produto (`upsellProductId`, `downsellProductId`) persistidos como colunas com migração `ensureColumn` e mapeamento em `server/products.ts`. A página do carrinho resolve ofertas dos itens presentes com uma função pura (`resolveCartOffers`); aceitar = `add()` normal do carrinho, então pedido/checkout/provedores/webhooks não mudam.

**Tech Stack:** React + Vite + TypeScript (web), Express + SQLite (`node:sqlite`) (server), Zod (schema compartilhado), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-11-cart-upsell-downsell-design.md`

## Global Constraints

- Provedores válidos continuam exatamente: `'kiwify' | 'hotmart' | 'testenovoprovedor'`.
- Campos novos com default `''` (vazio = sem oferta); seeds e bancos existentes devem continuar parseando/migrando sem intervenção manual.
- Sem preço promocional especial da oferta nesta versão: a oferta é um produto do catálogo, vendido pelo `precoCentavos` dele.
- Nenhuma mudança em `CheckoutPage`, `createOrder`, webhooks ou na liberação de acesso (7 dias/imediato é por produto ofertado).
- Copy nova em pt-BR, no mesmo tom da interface atual; seguir os padrões existentes (`ensureColumn`, lista `COLUMNS`, `Field` do PriceTab).

## Review Focus

Inputs que mais provavelmente quebram o comportamento esperado (cada um tem teste na tarefa dona do código):

1. **Oferta já está no carrinho** (inclusive recém-adicionada) → o card nunca é exibido para ela (Task 2 e 4).
2. **Referência quebrada**: produto de upsell/downsell excluído, arquivado ou não publicado → oferta some silenciosamente; carrinho segue normal (Task 2).
3. **Auto-vínculo** (`upsellProductId` = o próprio produto, ou upsell = downsell) cadastrado via admin/API → publicação bloqueada por validação; resolver também ignora (Tasks 1 e 2).
4. **Mesmo upsell vinculado a dois itens do carrinho** → exibido uma única vez (Task 2).
5. **Vínculo circular** (A→upsell B, B→upsell A) → resolução sempre em 1 nível a partir dos itens; adicionar B faz a oferta de A sumir sozinha, sem loop (Task 2).

---

### Task 1: Persistência — schema, colunas e mapeamento

**Files:**
- Modify: `shared/catalog/schema.ts` (`baseProductFields`, ~l.27-53; refine em `productPublishedSchema`, ~l.83-120)
- Modify: `server/db.ts` (CREATE TABLE ~l.119; `ensureColumn` ~l.139-140)
- Modify: `server/products.ts` (`COLUMNS` ~l.107, `ProductRow` ~l.142, `rowToRecord` ~l.201, `toColumnValues` ~l.236)
- Test: `tests/cart-offers-schema.test.ts` (novo) ou estender teste de schema existente

**Interfaces:**
- Produces: `ProductDraft.upsellProductId: string` e `downsellProductId: string` (default `''`) em `Product`, `ProductDraft` e `ProductRecord`; colunas `products.upsell_product_id` / `downsell_product_id` (`TEXT NOT NULL DEFAULT ''`).

- [ ] **Step 1: Write the failing test** — `productDraftSchema.parse({...produto mínimo válido...})` resulta `upsellProductId === ''` e `downsellProductId === ''`; e `productPublishedSchema` rejeita `upsellProductId === id` com issue em `['upsellProductId']`.
- [ ] **Step 2: Run test to verify it fails** — `npx vitest run tests/cart-offers-schema.test.ts` → FAIL (campos `undefined`; sem validação de auto-vínculo).
- [ ] **Step 3: Implement**
  - `baseProductFields`: `upsellProductId: z.string().default('')`, `downsellProductId: z.string().default('')`.
  - `productPublishedSchema` superRefine: se não-vazio e igual ao `id` → issue no campo correspondente; se ambos não-vazios e iguais entre si → issue em `['downsellProductId']`.
  - `db.ts`: colunas no CREATE TABLE após `modo_liberacao`; duas linhas `ensureColumn(db, 'products', 'upsell_product_id', "TEXT NOT NULL DEFAULT ''")` (idem downsell).
  - `products.ts`: `'upsell_product_id'`, `'downsell_product_id'` em `COLUMNS` e `ProductRow` (`string | null`); `rowToRecord`: `upsellProductId: row.upsell_product_id ?? ''` (idem downsell); `toColumnValues`: `upsell_product_id: record.upsellProductId` (idem downsell).
- [ ] **Step 4: Run test to verify it passes** — teste novo + `npx tsc --noEmit` → PASS/sem erros.
- [ ] **Step 5: Commit** — `feat: add upsell/downsell product fields and migration`

### Task 2: Resolver de ofertas do carrinho

**Files:**
- Modify: `src/lib/checkout.ts` (adicionar ao final)
- Test: `tests/cart-offers.test.ts` (novo)

**Interfaces:**
- Consumes: campos da Task 1 em `Product` (`upsellProductId`, `downsellProductId`).
- Produces: `interface CartOffer { source: Product; upsell: Product; downsell: Product | null }` e `resolveCartOffers(items: Product[], byId: ReadonlyMap<string, Product>): CartOffer[]`.

Regras da resolução (1 nível, sem recursão):
- Para cada item, se `upsellProductId` resolve em `byId`, é diferente do item, e **não está no carrinho**, emitir oferta.
- Deduplicar por `upsell.id` (primeira ocorrência vence) — cobre Review Focus #4 e #5.
- `downsell`: idem a partir de `downsellProductId`; `null` se vazio, ausente do mapa, igual ao item/upsell já no carrinho.
- Ordem = ordem dos itens do carrinho.

- [ ] **Step 1: Write the failing test** — casos: (a) upsell presente; (b) upsell já no carrinho → sem oferta; (c) upsell inexistente no mapa → sem oferta; (d) mesmo upsell em dois itens → 1 oferta; (e) circular A↔B com B no carrinho → sem oferta; (f) downsell resolvido/ausente-quebrado → `Product | null`.
- [ ] **Step 2: Run test to verify it fails** — `npx vitest run tests/cart-offers.test.ts` → FAIL (`resolveCartOffers` não existe).
- [ ] **Step 3: Implement** `resolveCartOffers` em `src/lib/checkout.ts` seguindo as regras acima; uso típico: `new Set(items.map(i => i.id))` para exclusão e `byId.get(...)` para resolução.
- [ ] **Step 4: Run test to verify it passes** — PASS (todos os casos).
- [ ] **Step 5: Commit** — `feat: add cart offer resolution for upsell/downsell`

### Task 3: Admin — seletores no formulário do produto

**Files:**
- Modify: `src/pages/admin/ProductForm/PriceTab.tsx`
- Modify: `src/pages/admin/ProductForm/useProductForm.ts` (defaults dos campos novos, seguindo o padrão de `modoLiberacao`)
- Consumes: `adminListProducts(): Promise<ProductRecord[]>` já existente em `src/lib/adminApi.ts`.

**Interfaces:**
- Produces: formulário salva `upsellProductId`/`downsellProductId` como `''` quando “Nenhum” selecionado.

- [ ] **Step 1: Write the failing check** — `npx tsc --noEmit` deve falhar ao referenciar os campos sem os defaults no form (ou teste existente de admin-form cobrindo render dos novos selects). Rodar `npx vitest run tests/admin-form.test.tsx` como baseline (2 falhas pré-existentes conhecidas — não aumentar).
- [ ] **Step 2: Implement**
  - `useProductForm`: defaults `upsellProductId: ''`, `downsellProductId: ''` no objeto de produto vazio/novo produto.
  - `PriceTab`: `useEffect` buscando `adminListProducts()` (falha → lista vazia, selects só com “Nenhum”); dois `Field`/`select` (“Produto de upsell (opcional)”, “Produto de downsell (opcional)”) com opções = produtos exceto `values.id`, label `${nome} · ${provedor ?? 'sem provedor'} · ${formatBRL(precoCentavos)}`; ajuda: “Aparece como oferta no carrinho de quem adicionar este produto.” / downsell: “Aparece se o cliente recusar o upsell.”
- [ ] **Step 3: Verify** — `npx tsc --noEmit` limpo; `npx vitest run tests/admin-form.test.tsx` sem falhas novas vs baseline.
- [ ] **Step 4: Commit** — `feat: add upsell/downsell selectors to product form`

### Task 4: Cliente — seção de ofertas na página do carrinho

**Files:**
- Modify: `src/pages/CartPage.tsx`
- Test: `tests/cart-offers.test.tsx` (novo; renderizar `CartPage` com contextos mockados OU estender `tests/cart-page.test.tsx` se o helper permitir injetar catálogo — o plumbing do mock é escolha do implementador, asserções são as dos passos 1–3)

**Interfaces:**
- Consumes: `resolveCartOffers(items, byId)` (Task 2), `useCart().add(productId)`, catálogo público via `useCatalog()` para montar `byId` (mesmo padrão de `CartContext`).

**Comportamento:**
- Seção “Complete sua compra” abaixo da lista de itens (acima do resumo em telas largas é aceitável manter abaixo da lista), uma por oferta resolvida.
- Card de upsell: capa (`ProductCover`), nome, provedor, preço; botões **Adicionar** (chama `add(upsell.id)`) e **“Não, obrigado”** (revela o downsell daquela oferta; some o card do upsell).
- Card de downsell (após recusa, se `downsell` não-nulo): rótulo “Uma opção mais econômica”, botões **Adicionar**/**Dispensar** (oculta de vez aquela oferta).
- Recusas vivem em `useState<Set<string>>` (ids do produto de origem); adicionar remove a oferta da lista automaticamente pela Task 2 (Review Focus #1).

- [ ] **Step 1: Write the failing test** — carrinho com produto que tem upsell/downsell configurados: card do upsell visível; clicar “Não, obrigado” → downsell visível e upsell some; clicar Adicionar no downsell → item entra no carrinho (resumo passa a listá-lo).
- [ ] **Step 2: Run test to verify it fails** — `npx vitest run tests/cart-offers.test.tsx` → FAIL (seção inexistente).
- [ ] **Step 3: Implement** a seção em `CartPage.tsx` conforme acima, reusando classes/estilo dos cards atuais e `formatBRL`.
- [ ] **Step 4: Run test to verify it passes** — PASS; `npx tsc --noEmit` limpo.
- [ ] **Step 5: Commit** — `feat: show upsell/downsell offers on cart page`

### Task 5: Verificação ponta a ponta

**Files:** nenhum novo (correções pontuais, se houver, nos arquivos das Tasks 1–4).

- [ ] **Step 1:** `npx tsc --noEmit` e `npm run build` → limpos.
- [ ] **Step 2:** `npm test` → sem falhas novas (baseline conhecida: 3 falhas pré-existentes em `admin-form.test.tsx` ×2 e `cart-page.test.tsx` ×1; registrar qualquer divergência).
- [ ] **Step 3: Fluxo manual no navegador** (dev server já rodando): admin vincula upsell/downsell entre dois produtos publicados → cliente adiciona o principal → upsell aparece → recusa → downsell aparece → aceita → total do resumo atualiza → checkout cria pedido incluindo a oferta → pagamento demo conclui.
- [ ] **Step 4:** Commit final se houve ajustes (`fix: ...`) com mensagem do que mudou.

## Self-review

- **Cobertura do spec:** cadastro admin (T3), persistência/migração (T1), seção no carrinho com recusar→downsell (T2+T4), checkout/provedor inalterado (declaração explícita + T5), critérios de verificação (T5). Nada do spec ficou sem tarefa.
- **Review Focus:** os 5 itens têm teste na Task 2 (resolução) e o #1 também na Task 4 (UI).
- **Consistência de tipos:** `CartOffer {source, upsell, downsell: Product | null}` e `resolveCartOffers(items, byId)` usados iguais nas Tasks 2 e 4; campos `upsellProductId/downsellProductId` iguais em schema, banco, `products.ts` e form.
- **Proporção:** plano mais curto que o código estimado; sem corpos de função transcritos além de assinaturas e regras.
