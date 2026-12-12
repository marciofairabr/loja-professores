# Purchase Tracking Records Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gravar no servidor, por pedido, primeira compra, consentimento e funil de rastreamento; disparar a conversão de compra **por plataforma** (Meta/GA4/Google Ads) pendente ao entrar na área de membros — sempre somente com o consentimento correspondente dado.

**Architecture:** Tabela nova `purchase_tracking` + módulo `server/purchaseTracking.ts` (funil/consentimento reportados pelo cliente, conclusão no pagamento via `processEvent`, pendentes e ack por plataforma, visão do admin). Cliente: log de funil em memória, envio seletivo por plataforma e disparo nos membros sobre as pendências do servidor.

**Tech Stack:** Express + SQLite (server), React + Vite + TypeScript (web), Vitest + supertest (API), Testing Library (UI).

**Spec:** `docs/superpowers/specs/2026-12-11-purchase-tracking-records-design.md`

## Global Constraints

- Sem consentimento, **nada dispara** (nem carrega pixel): marketing → Meta/Google Ads; análise → GA4. Plataforma sem configuração (Meta sem `metaPixelId`, GA4 sem `ga4Id`, Ads sem `id`+`rotulo`) nunca fica pendente — é derivada como não configurada na leitura, usando a **mesma fonte** das settings públicas (`GET /api/tracking`).
- Conversão só vale para pedido **totalmente pago** no momento do disparo/ack (status derivado atual), com valor/itens do pedido inteiro.
- O cliente **nunca envia e-mail** ao servidor nestes fluxos: quem grava `buyer_email` é o pagamento (`processEvent`). Relatórios tardios nunca sobrescrevem e-mail, `first_purchase` ou status de plataforma.
- `first_purchase` é calculado **somente na criação** do registro (congelar depois; uma compra irmã do mesmo pedido não conta).
- Copy/erros em pt-BR no padrão existente; eventos de funil válidos são só os de `TrackingEventName`.
- Execução aprovada: **subagente por tarefa** com revisão do controlador entre tarefas.

## Review Focus

1. Pedido parcialmente pago (1 de 2 etapas) → registro pode existir com e-mail/primeira-compra, mas **nenhuma** plataforma dispara nem faz ack até o pedido estar totalmente pago (Task 1).
2. Relatório de funil duplicado/atrasado (redirect ao provedor, polling) → mescla por união sem duplicar e sem apagar eventos já gravados (Task 1).
3. Consentimento parcial → só a plataforma aceita envia e marca; aceite posterior do outro grupo completa **só** as pendentes dele, sem repetir a já enviada (Tasks 1–3).
4. Pagamento sem relatório prévio de funil → registro criado no pagamento, invisível a ninguém: `listPendingConversions` e o admin o enxergam pelo e-mail (Task 1).
5. Reembolso/recusa após pago, com pendências → plataformas pendentes viram `cancelada`, já enviadas permanecem; nunca dispara depois disso (Task 1).

---

### Task 1: Servidor — tabela, módulo, hooks de pagamento e endpoints

**Files:**
- Create: `server/purchaseTracking.ts`
- Modify: `server/db.ts` (CREATE TABLE da nova tabela em `migrate()`)
- Modify: `server/webhooks/process.ts` (hooks pós-atualização de status)
- Create: `server/routes/tracking.ts` (POST funnel + POST conversion-sent); registrar em `server/app.ts` seguindo o padrão das outras rotas
- Modify: `server/routes/members.ts` (GET pending-conversions)
- Modify: `server/routes/admin.ts` (GET /members/:id/tracking, mesma guarda do GET de entitlements)
- Test: `tests/purchase-tracking-api.test.ts` (novo)

**Interfaces (produz):**
- `PurchasePlatform = 'meta' | 'ga4' | 'ads'`; `ConsentSnapshotInput { decided: boolean; analise: boolean | null; marketing: boolean | null }`; `FunnelEventInput { event: TrackingEventName; at: string }`
- `recordFunnelForOrder(db, { orderId, events, consent, now? })` — upsert só de funil (união por `event+at`, ordenado por `at`, teto 50) e consentimento (só grava `analise/marketing` 0/1 se `decided`; `NULL` na criação quando não decidido; nunca limpa conhecimento prévio com `NULL`). Pedido inexistente → no-op.
- `completeTrackingOnPaid(db, { orderId, buyerEmail, now? })` — cria o registro se faltar (statuses `pendente`, timestamps); preenche `buyer_email` normalizado (se houver e-mail válido); define `first_purchase` **apenas na criação** (0 se existir outro pedido do mesmo e-mail atualmente pago, excluindo este pedido; 1 caso contrário). Replay idempotente.
- `cancelTrackingOnRefund(db, { orderId })` — plataformas `pendente` → `cancelada`.
- `listPendingConversions(db, email, configured: Record<PurchasePlatform, boolean>)` → `{ order: OrderView; platforms: PurchasePlatform[] }[]` somente pedidos totalmente pagos agora (status derivado via `getOrderView`), status da plataforma `pendente` **e** configurada.
- `markConversionSent(db, { orderId, platform, consent, now? }): boolean` — só se pedido totalmente pago **agora** e plataforma `pendente`: `enviada` + `conv_<platform>_sent_at` + snapshot se `decided`. Retorna se mudou.
- `trackingForMember(db, memberId)` → linhas dos pedidos daquele membro (resolve o e-mail por `findMemberById`): `{ orderId, orderStatus, firstPurchase, consentAnalise, consentMarketing, funnelEvents, platforms: { meta: {status, sentAt}, ga4: {...}, ads: {...} }, createdAt }`.
- Endpoints:
  - `POST /api/tracking/funnel` `{ orderId, events, consent }` → valida (zod: `orderId` string não-vazia, `events` máx. 50 com `event` ∈ união, `at` string, `consent.decided` boolean + `analise/marketing` boolean|null coerentes) → sempre `204` após o upsert/no-op (best-effort; pedido inexistente também 204).
  - `POST /api/tracking/conversion-sent` `{ orderId, platform, consent }` → `200 { ok: true, changed }`; payload inválido → `400 { error: 'dados inválidos' }`.
  - `GET /api/members/pending-conversions` → sessão obrigatória (`getSessionMember` como em `/me`); `configured` derivado das settings de rastreamento do servidor; `{ orders: [{ order: OrderView, platforms }] }`.
  - `GET /api/admin/members/:id/tracking` → `{ tracking: [...] }` de `trackingForMember`.
- Hooks em `processEvent` (após gravar status da compra e `orders.buyer_email`): se evento `pago` → `completeTrackingOnPaid(orderId da compra, buyerEmail do evento)`; se `reembolsado|recusado` → `cancelTrackingOnRefund(orderId)`. Somente o caminho de webhook/demo (grants manuais ficam fora).

- [ ] **Step 1: Write the failing test** (`tests/purchase-tracking-api.test.ts`, harness `createTestApp()`):
  casos — (a) funnel report cria registro, segundo report mescla sem duplicar e consentimento `decided:false` não apaga `analise=1` anterior; (b) pagamento via `processEvent` (evento demo/`buildDemoEvent` de `server/demo.ts`) cria registro com e-mail + `firstPurchase:true`; segundo pedido pago do mesmo e-mail → `firstPurchase:false` e o primeiro registro continua `true`; (c) `listPending`/endpoint pending com sessão só retorna o pedido totalmente pago e só plataformas configuradas (semear settings com meta+ga4, ads sem rótulo → ads fora); parcial (1 de 2 pago) → fora; (d) ack `ga4` marca só o GA4, replay `changed:false`, Meta segue pendente; (e) reembolso via `processEvent` cancela pendentes e preserva a enviada; (f) funnel tardio após `enviada` não muda status/e-mail/`first_purchase`; (g) admin tracking retorna os registros do membro e `401` sem sessão admin.
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement** tabela/módulo/hooks/endpoints acima, reusando `getOrderView`, `findMemberById` e a fonte de settings de `GET /api/tracking`.
- [ ] **Step 4: Run test to verify it passes** + `npx tsc --noEmit`
- [ ] **Step 5: Commit** — `feat: add server purchase tracking records and endpoints`

### Task 2: Cliente — log de funil, envio seletivo e acks

**Files:**
- Modify: `src/lib/tracking.ts` (log de funil, `sendPurchaseConversion`, dedupe por plataforma, rework de `trackPurchaseConversion`)
- Modify: `src/context/TrackingContext.tsx` (método `trackPurchase`)
- Modify: `src/lib/api.ts` (`reportFunnel`, `reportConversionSent`, `getPendingConversions` + tipos)
- Modify: `src/pages/CheckoutPage.tsx` (reportar funil no InitiateCheckout; ack por plataforma ao converter)
- Modify: `src/pages/ThankYouPage.tsx` (ack por plataforma ao converter)
- Test: estender `tests/tracking.test.tsx`

**Interfaces:**
- Consumes (Task 1): endpoints acima; tipos `PurchasePlatform`, `ConsentSnapshot { decided, analise: boolean|null, marketing: boolean|null }` (exportar de `src/lib/api.ts`).
- Produces:
  - `getFunnelEvents(): { event: TrackingEventName; at: string }[]` — log em memória (teto 50) alimentado dentro dos envios **bem-sucedidos** (`sendTrackingEvent` e `sendPurchaseConversion`), uma entrada por chamada enviada.
  - `sendPurchaseConversion(payload, settings, permissions, only?: PurchasePlatform[]): { meta, ga4, ads }` — dispara `Purchase` (Meta com `eventID`, GA4 `purchase`, Ads `conversion` com rótulo) só nas plataformas pedidas **e** com consentimento+configuração; idêntico ao ramo `Purchase` atual do `sendTrackingEvent`.
  - `wasPlatformTracked(orderId, platform, storage?)` / `markPlatformTracked(orderId, platform, storage?)` — chaves `...:<orderId>:<platform>`; funções legadas sem plataforma intactas.
  - Contexto: `trackPurchase(payload, only?)` → mesma trava settings/consentimento do `track()`; sem settings/consentimento retorna tudo `false`.
  - `trackPurchaseConversion(trackPurchase, order, { only?, onPlatformSent? })` (nova assinatura; adaptar os testes existentes dela): calcula pendentes locais (`only` ∩ não marcadas), chama o envio uma vez com elas, marca+`onPlatformSent(p)` para cada enviada **e** para cada plataforma pedida já marcada localmente (cura o servidor); retorna o mapa do que enviou **nesta** chamada.
  - Checkout: após a tentativa de `InitiateCheckout`, `reportFunnel({ orderId, events: getFunnelEvents(), consent: snapshotFrom(useConsent) })` best-effort. Pago: `trackPurchaseConversion(trackPurchase, order, { onPlatformSent: (p) => reportConversionSent({ orderId: order.id, platform: p, consent: snapshot }) })`.
  - ThankYou: idem no efeito de pago (sem o report de funil, que já foi feito no checkout; o ack carrega o funil atual junto quando aplicável — manter simples: ack usa o mesmo payload de `reportConversionSent`; se o funil do retorno do provedor tiver evento novo de Purchase, o evento já foi gravado no report do checkout + o ack não regrava funil).

- [ ] **Step 1: Write the failing test** — em `tests/tracking.test.tsx`: (a) `sendPurchaseConversion` com `only:['ga4']` envia só GA4 (dataLayer sem Meta track/Ads conversion, `fbq.queue` sem Purchase); (b) `getFunnelEvents` registra evento enviado e **não** registra envio negado (sem consentimento); (c) `trackPurchaseConversion` novo: 1ª chamada envia meta+ga4, `onPlatformSent` ×2; 2ª chamada com `only:['ads']` envia só ads; 3ª chamada não envia nada mas ainda chama `onPlatformSent` para as já marcadas (cura do servidor).
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement** conforme Interfaces (atualizar os testes antigos de `trackPurchaseConversion` para a nova assinatura).
- [ ] **Step 4: Run test to verify it passes** (`tracking.test.tsx` + `checkout-page`/`thank-you`) + `npx tsc --noEmit`
- [ ] **Step 5: Commit** — `feat: add per-platform purchase sending and funnel reporting`

### Task 3: Membros dispara pendentes + admin vê o rastreamento

**Files:**
- Modify: `src/pages/MembersPage.tsx` (efeito de pendentes quando logado)
- Modify: `src/lib/adminApi.ts` (`getMemberTracking` + tipos)
- Modify: `src/pages/admin/AdminMembersPage.tsx` (seção Rastreamento no detalhe do membro)
- Test: `tests/members-pending-conversions.test.tsx` (novo; plumbing análogo ao de `tests/members-purchase-email.test.tsx`)

**Interfaces:**
- Consumes (Tasks 1–2): `getPendingConversions()` → `{ orders: { order: OrderView; platforms: PurchasePlatform[] }[] }`; `trackPurchaseConversion(trackPurchase, order, { only: platforms, onPlatformSent })`; endpoint admin da Task 1.
- Comportamento `MembersPage`: quando `member` carrega, buscar pendentes uma vez por sessão de membro (ref guard) e disparar cada uma; o efeito depende também de `trackPurchase` (identidade muda com consentimento/settings), então aceitar o banner já nos membros dispara as restantes na hora. Falhas são silenciosas. Sem pendentes/sem consentimento → nada visível muda.

- [ ] **Step 1: Write the failing test** — app em `/membros` logado (stubs: library com membro, pending retorna 1 pedido com `platforms:['ga4','meta']`), consentimento pré-gravado só análise (`localStorage` via helper de consentimento dos testes de tracking), settings com meta+ga4: após renderizar, GA4 recebe `purchase` e Meta **não**; com marketing também aceito, Meta recebe e GA4 não repete (contar eventos). Sem consentimento: nenhum envio.
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement** efeito nos membros + `getMemberTracking` + seção Rastreamento (carrega com o membro selecionado, mesmo padrão de `loadEntitlements`; vazio → texto "Nenhum registro de rastreamento para este membro."; chips por plataforma com os rótulos do spec).
- [ ] **Step 4: Run test to verify it passes** + `npx tsc --noEmit`
- [ ] **Step 5: Commit** — `feat: fire pending purchase conversions in members area and show tracking in admin`

### Task 4: Verificação ponta a ponta

**Files:** nenhum novo (ajustes pontuais, se houver, nos arquivos das Tasks 1–3).

- [ ] **Step 1:** `npx tsc --noEmit`, `npm run build`, `npm test` → limpos/sem regressões (baseline: 223/223).
- [ ] **Step 2: Demo no navegador** (`http://localhost:5173`, pixels fictícios configurados no admin de rastreamento: Meta `123456789012345`, GA4 `G-TESTE1234`, Ads `AW-111`/`rotulo` de teste): limpar storage → comprar 1 produto **sem** aceitar cookies → pagar demo → admin (detalhe do membro demo) mostra registro pendente nas 3 plataformas; entrar nos membros (login demo) → segue pendente; gravar consentimento **só análise** e recarregar membros → GA4 enviada (admin), Meta/Ads pendentes; gravar **marketing também** e recarregar → Meta/Ads enviadas, GA4 sem repetir (conferir `dataLayer`/`fbq.queue` via evaluate); reentrar → nada novo dispara.
- [ ] **Step 3:** Commit final apenas se houve ajustes.

## Self-review

- **Cobertura do spec:** tabela/módulo/hooks (T1), funil+consentimento no cliente e acks (T2), disparo nos membros + admin (T3), verificação com consentimento parcial (T4). Itens do builder-check incorporados: pedido totalmente pago (#1), ciclo de vida do funil com mescla e dois pontos de report (#2), status por plataforma (#3, ajuste do usuário), criação no pagamento + invariantes do report tardio (#4), `cancelada` no reembolso (#5).
- **Review Focus:** cada item tem teste nomeado na tarefa do código correspondente.
- **Consistência:** `platform ∈ {meta, ga4, ads}` e os contratos `{email, firstAccess}` (feature anterior) / `{order, platforms}` idênticos entre servidor, `api.ts` e telas; `trackPurchaseConversion` com a nova assinatura em todos os chamadores (Checkout, ThankYou, Members).
- **Proporção:** 4 tarefas proporcionais a uma feature que toca banco, servidor, funil do cliente e admin; sem transcrição de corpos além de contratos e regras.
