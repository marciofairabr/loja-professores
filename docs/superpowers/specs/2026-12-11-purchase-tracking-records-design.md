# Registro de rastreamento da compra e conversão nos membros — desenho

Data: 2026-12-11
Status: aguardando aprovação

## Intenção

Gravar no servidor, de forma segura, o histórico de rastreamento de cada compra — se foi a **primeira compra** do cliente, a **preferência de consentimento** registrada e os **eventos do funil** (página inicial → checkout) — visível no admin. Se no checkout o cliente ainda **não aceitou o consentimento**, a conversão fica **pendente**; ao **entrar na área de membros**, ela é disparada **imediatamente** assim que o consentimento permite (o banner de cookies também aparece nos membros).

Nada muda no comportamento sem consentimento: **sem aceite, nenhum pixel dispara** (LGPD) — a conversão apenas fica pendente no servidor.

## Como funciona hoje (base)

- Pixels (Meta/GA4/Google Ads) só carregam e disparam com consentimento salvo (`TrackingContext`/`sendTrackingEvent`); sem decisão ou com recusa, `track()` retorna `false`.
- Eventos do funil já existem no cliente: `PageView`, `ViewContent`, `AddToCart`, `InitiateCheckout` e `Purchase` (este último via `trackPurchaseConversion`, uma vez por pedido via `localStorage`).
- Pagamentos são confirmados no servidor por webhook/demo (`processEvent` grava `orders.buyer_email` e o status `pago` da compra).
- O `localStorage` é por navegador/aparelho: hoje não há verdade central de "conversão já enviada" nem registro do funil/consentimento da compra.

## Abordagens consideradas

- **A) Registro no servidor + disparo ao entrar nos membros, mantendo o portão de consentimento (escolhida).** Tabela nova por pedido; funil reportado pelo cliente na criação do pedido; pagamento completa o registro (e-mail + primeira compra); entrada nos membros busca conversões pendentes do e-mail logado e dispara — somente com consentimento; servidor marca `enviada` para não duplicar em outro aparelho. Admin vê os dados no detalhe do membro.
- **B) Só no navegador (rejeitada).** Pendência em `localStorage`: simples, mas perde ao trocar de aparelho/navegador, sem registro de primeira compra/consentimento e sem visão no admin — não atende ao pedido.
- **C) Disparar nos membros ignorando o consentimento (rejeitada).** Exigiria carregar pixels antes do aceite: risco LGPD e eventos descartáveis pelas plataformas.

## Desenho (abordagem A)

### 1. Tabela `purchase_tracking` (uma linha por pedido)
- `order_id` (PK, FK pedidos), `buyer_email` (normalizado; nulo até o pagamento ser confirmado), `first_purchase` (0/1), `consent_analise`/`consent_marketing` (0/1 ou `NULL` = não decidido no último registro), `funnel_events_json` (`[{event, at}]`), `conversion_status` (`pendente`|`enviada`|`cancelada`), `conversion_sent_at`, `created_at`, `updated_at`.
- `cancelada`: aplicada quando um pedido pago é depois reembolsado/recusado **antes** da conversão disparar (a conversão nunca dispara para pedido que deixou de estar totalmente pago). Se já estava `enviada`, permanece `enviada`.
- Criada em `migrate()` com `CREATE TABLE IF NOT EXISTS` (bancos existentes ganham a tabela vazia, sem backfill).

### 2. Módulo de servidor (`server/purchaseTracking.ts`)
- `recordFunnelForOrder(db, { orderId, events, consent })` — upsert **somente** de funil+consentimento (mescla por união `evento+instante`, teto de 50; nunca sobrescreve e-mail, `first_purchase` ou status; não sobrescreve consentimento conhecido por `NULL`; ignora pedido inexistente).
- `completeTrackingOnPaid(db, { orderId, buyerEmail })` — chamado de `processEvent` quando uma compra vira `pago`: **cria o registro se não existir** (mesmo sem funil prévio), grava o e-mail e calcula `first_purchase` (nenhum **outro** pedido do mesmo e-mail atualmente pago; compras irmãs do mesmo pedido não contam). Idempotente em replays de webhook; depois de `enviada`, `first_purchase` congela.
- `cancelTrackingOnRefund(db, { orderId })` — se o pedido deixar de ser totalmente pago e a conversão está `pendente`, marca `cancelada`.
- `listPendingConversions(db, email)` — pedidos **totalmente pagos** do e-mail com status `pendente` (conferindo o status atual derivado, não um retrato do passado; retorna `OrderView` via `getOrderView` existente).
- `markConversionSent(db, { orderId, consent })` — `pendente → enviada` (+ timestamp e snapshot de consentimento), somente se o pedido está totalmente pago agora; idempotente.
- `trackingForMember(db, memberId|email)` — registros dos pedidos do membro (para o admin).

### 3. Cliente — funil e consentimento
- `lib/tracking.ts`: log em memória dos eventos **efetivamente enviados** (nome + instante, teto de 50); exporta `getFunnelEvents()`. Evento sem consentimento/plataforma não entra — o log reflete o que as plataformas receberam.
- Ciclo de vida do relatório (sem `sessionStorage`): o cliente reporta o funil (a) no checkout, após a tentativa de `InitiateCheckout`, e (b) junto de cada envio de conversão (payload final). O servidor faz a **mescla por união**, então o redirecionamento ao provedor (que zera a memória) não perde o que já foi reportado — o que faltar antes do pagamento fica como estava, sem invenção retroativa.
- Snapshot de consentimento tipado (`{ decided, analise, marketing }`) a partir do `ConsentContext`, usado nos envios abaixo.
- `api.ts`: `reportFunnel({orderId, events, consent})` e `reportConversionSent({orderId, consent})` (best-effort, sem bloquear a experiência; erros ignorados).

### 4. Endpoints
- `POST /api/tracking/funnel` (público, chave = código do pedido): valida pedido existente, eventos (nomes da união de eventos, máx. 50) e consentimento; grava/atualiza o registro. **O cliente nunca envia o e-mail** — quem grava o e-mail é o servidor, no pagamento.
- `POST /api/tracking/conversion-sent` (público, chave = código do pedido): marca `enviada` somente se o registro existir, estiver pendente e o pedido tiver compra paga; atualiza o snapshot de consentimento.
- `GET /api/members/pending-conversions` (sessão de membro obrigatória): retorna os `OrderView` pendentes do e-mail da sessão.

### 5. Disparos
- **Checkout/Confirmação (como hoje):** `trackPurchaseConversion` dispara o `Purchase` quando permitido; ao enviar (ou detectar envio anterior neste navegador), chama `reportConversionSent` para o servidor marcar — inclusive "cura" pendências de outro aparelho.
- **Semântica de "enviada" (consentimento parcial):** mantida a atual — se **qualquer** plataforma configurada e consentida receber o `Purchase`, a conversão é dada como enviada (ex.: só análise → só GA4; Meta/Ads daquele pedido não recebem depois, mesmo se o marketing for aceito mais tarde). Status por plataforma fica fora desta versão.
- **Área de membros (novo):** com a biblioteca carregada, busca as pendentes e dispara cada uma imediatamente via `trackPurchaseConversion` (+ ack ao servidor). O efeito depende também do `track`/consentimento: se o cliente aceitar o banner ali nos membros, dispara na mesma hora; sem aceite, segue pendente para a próxima entrada.

### 6. Admin
- Novo endpoint admin `GET /api/admin/members/:id/tracking` (mesma guarda dos demais).
- Em *Admin → Membros*, no detalhe do membro selecionado: seção **Rastreamento** por pedido — primeira compra (Sim/Não), consentimento (Análise/Marketing: aceito/recusado/não decidido), funil (eventos em ordem) e conversão (Pendente/Enviada em data/Cancelada), junto do status atual do pedido (para um reembolso ser legível).

## Fora de escopo

- Disparar qualquer evento sem consentimento (inalterado).
- Backfill de pedidos antigos; registros de grants manuais do admin (sem funil/pagamento por webhook).
- Trocar o carregamento de pixels, o banner ou os IDs configurados em *Rastreamento*.

## Critérios de verificação

- `tsc`/`build`/suíte sem regressões novas; testes novos de API (funil→pagamento→pendente→enviada, primeira compra, consentimento nulo→decidido) e do disparo nos membros.
- Manual demo: sem aceitar cookies, comprar → conversão **pendente** no admin; aceitar cookies na área de membros → **enviada** sem sair da página; reentrar → não duplica.
