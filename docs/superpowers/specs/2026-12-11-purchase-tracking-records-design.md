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
- `order_id` (PK, FK pedidos), `buyer_email` (normalizado; nulo até o pagamento ser confirmado), `first_purchase` (0/1), `consent_analise`/`consent_marketing` (0/1 ou `NULL` = não decidido no último registro), `funnel_events_json` (`[{event, at}]`), `created_at`, `updated_at`.
- **Status da conversão por plataforma** (ajuste aprovado): `conv_meta_status`, `conv_ga4_status`, `conv_ads_status` (`pendente`|`enviada`|`cancelada`), cada um com seu `conv_*_sent_at`. "Não configurada" não é gravado — é derivado na leitura a partir das configurações de rastreamento (sem ID/rótulo, aquela plataforma simplesmente não existe para o pedido).
- `cancelada` (por plataforma): aplicada quando um pedido pago é depois reembolsado/recusado **antes** daquela plataforma disparar (nunca dispara para pedido que deixou de estar totalmente pago). Plataforma já `enviada` permanece `enviada`.
- **`purchase_tracking_history` (somente acréscimo, nunca apagar/sobrescrever):** cada mudança relevante grava uma **nova linha** — `order_id`, `buyer_email`, `kind` (`funil`|`pagamento`|`conversao`|`cancelamento`), `platform` (da conversão, quando aplicável), `providers_json` (provedores das compras do pedido), `funnel_events_json`, snapshot de consentimento/`first_purchase`, `detail_json` (retrato dos status por plataforma após a mudança) e `created_at`. Compras novas do mesmo e-mail **acrescentam** histórico; linhas anteriores permanecem intactas para sempre (o código não contém UPDATE/DELETE nesta tabela). É a trilha de auditoria exibida ao admin; o resumo por pedido continua sendo a fonte do estado atual.
- Criada em `migrate()` com `CREATE TABLE IF NOT EXISTS` (bancos existentes ganham a tabela vazia, sem backfill).

### 2. Módulo de servidor (`server/purchaseTracking.ts`)
- `recordFunnelForOrder(db, { orderId, events, consent })` — upsert **somente** de funil+consentimento (mescla por união `evento+instante`, teto de 50; nunca sobrescreve e-mail, `first_purchase` ou status; não sobrescreve consentimento conhecido por `NULL`; ignora pedido inexistente).
- `completeTrackingOnPaid(db, { orderId, buyerEmail })` — chamado de `processEvent` quando uma compra vira `pago`: **cria o registro se não existir** (mesmo sem funil prévio), grava o e-mail e calcula `first_purchase` (nenhum **outro** pedido do mesmo e-mail atualmente pago; compras irmãs do mesmo pedido não contam). Idempotente em replays de webhook; depois de `enviada`, `first_purchase` congela.
- `cancelTrackingOnRefund(db, { orderId })` — se o pedido deixar de ser totalmente pago, marca as plataformas ainda `pendente` como `cancelada`.
- `listPendingConversions(db, email)` — pedidos **totalmente pagos** do e-mail com **alguma** plataforma pendente (e configurada, conforme as settings de rastreamento do servidor), conferindo o status atual derivado do pedido; retorna para cada um o `OrderView` + a lista de plataformas pendentes.
- `markConversionSent(db, { orderId, platform, consent })` — `pendente → enviada` **daquela plataforma** (+ timestamp dela e snapshot de consentimento), somente se o pedido está totalmente pago agora; idempotente. Plataformas são `meta` | `ga4` | `ads`.
- `trackingForMember(db, memberId|email)` — registros dos pedidos do membro (para o admin), incluindo o **histórico append-only** daquele e-mail (mais recente primeiro).
- Toda mutação bem-sucedida nos itens acima **acrescenta** sua linha de histórico (funil reportado, pagamento concluído, conversão de uma plataforma, cancelamento) — replays sem mudança não duplicam entradas de conversão/cancelamento.

### 3. Cliente — funil e consentimento
- `lib/tracking.ts`: log em memória dos eventos **efetivamente enviados** (nome + instante, teto de 50); exporta `getFunnelEvents()`. Evento sem consentimento/plataforma não entra — o log reflete o que as plataformas receberam.
- Ciclo de vida do relatório (sem `sessionStorage`): o cliente reporta o funil (a) no checkout, após a tentativa de `InitiateCheckout`, e (b) junto de cada envio de conversão (payload final). O servidor faz a **mescla por união**, então o redirecionamento ao provedor (que zera a memória) não perde o que já foi reportado — o que faltar antes do pagamento fica como estava, sem invenção retroativa.
- **Origem na página de venda:** o log nasce dentro da função de rastreamento existente (`sendTrackingEvent`), alimentada pelos disparos das páginas de venda — `PageView` global, `ViewContent`/`AddToCart` da página do produto e `AddToCart` dos cards. Um **ID de sessão do funil** (`sessionStorage`, criado na primeira coleta) acompanha esses eventos: já no `AddToCart` da página de venda o cliente reporta o funil da sessão ao servidor (best-effort), gerando linhas de histórico **anteriores ao pedido** (`order_id` nulo, `session_id` preenchido); no pedido, o registro guarda esse `funnel_session_id` e a timeline do admin inclui as linhas da sessão — o histórico pré-compra fica preservado e ligável ao e-mail depois do pagamento, sem nunca reescrever as linhas originais.
- Snapshot de consentimento tipado (`{ decided, analise, marketing }`) a partir do `ConsentContext`, usado nos envios abaixo.
- **Envio seletivo por plataforma:** novo `sendPurchaseConversion(payload, settings, permissions, only?)` ao lado do `sendTrackingEvent` atual — dispara o `Purchase` somente nas plataformas pedidas (`only`), respeitando consentimento+configuração de cada uma, e retorna `{ meta, ga4, ads }` do que realmente saiu. O `TrackingContext` expõe `trackPurchase(payload, only)` com a mesma regra de settings/consentimento do `track()` atual (os demais eventos não mudam).
- **Dedupe local por plataforma:** marcas separadas por plataforma (`loja:rastreamento:compra:<pedido>:<plataforma>`); as funções antigas sem plataforma ficam por compatibilidade, mas o fluxo novo usa as marcas por plataforma. Assim, aceitar o marketing depois dispara **só** Meta/Ads, sem repetir o GA4 já enviado.
- `api.ts`: `reportFunnel({orderId, events, consent})`, `reportConversionSent({orderId, platform, consent})` e `getPendingConversions()` (best-effort nos dois primeiros, sem bloquear a experiência; erros ignorados).

### 4. Endpoints
- `POST /api/tracking/funnel` (público, chave = código do pedido): valida pedido existente, eventos (nomes da união de eventos, máx. 50) e consentimento; grava/atualiza o registro. **O cliente nunca envia o e-mail** — quem grava o e-mail é o servidor, no pagamento.
- `POST /api/tracking/conversion-sent` (público, chave = código do pedido): marca **aquela plataforma** como `enviada` somente se o registro existir, ela estiver pendente e o pedido estiver totalmente pago; atualiza o snapshot de consentimento.
- `GET /api/members/pending-conversions` (sessão de membro obrigatória): retorna os pedidos pendentes do e-mail da sessão, cada um com seu `OrderView` e a lista de plataformas pendentes (sem as não configuradas).

### 5. Disparos
- **Checkout/Confirmação (como hoje):** `trackPurchaseConversion` dispara o `Purchase` quando permitido; ao enviar (ou detectar envio anterior neste navegador), chama `reportConversionSent` para o servidor marcar — inclusive "cura" pendências de outro aparelho.
- **Semântica por plataforma (ajuste aprovado):** cada plataforma configurada tem seu próprio ciclo `pendente → enviada`. Consentimento parcial dispara só o que foi aceito (ex.: só análise → GA4 `enviada`, Meta/Ads seguem pendentes) e o aceite posterior do marketing completa as pendentes — ao entrar nos membros ou na tela em que o aceite acontecer. Plataforma não configurada (sem ID/rótulo) nunca fica pendente: é derivada como inexistente na leitura.
- **Área de membros (novo):** com a biblioteca carregada, busca as pendentes e dispara cada uma imediatamente via `trackPurchaseConversion` (+ ack ao servidor). O efeito depende também do `track`/consentimento: se o cliente aceitar o banner ali nos membros, dispara na mesma hora; sem aceite, segue pendente para a próxima entrada.

### 6. Admin
- Novo endpoint admin `GET /api/admin/members/:id/tracking` (mesma guarda dos demais).
- Em *Admin → Membros*, no detalhe do membro selecionado: seção **Rastreamento** por pedido — primeira compra (Sim/Não), consentimento (Análise/Marketing: aceito/recusado/não decidido), funil (eventos em ordem) e conversão **por plataforma** (Meta/GA4/Ads: Pendente/Enviada em data/Cancelada/Não configurada), junto do status atual do pedido (para um reembolso ser legível). Abaixo, a **linha do tempo do histórico** daquele e-mail (data, tipo, plataforma/provedor, funil e retrato da conversão de cada registro) — somente leitura, nada se apaga.

## Fora de escopo

- Disparar qualquer evento sem consentimento (inalterado).
- Backfill de pedidos antigos; registros de grants manuais do admin (sem funil/pagamento por webhook).
- Trocar o carregamento de pixels, o banner ou os IDs configurados em *Rastreamento*.

## Critérios de verificação

- `tsc`/`build`/suíte sem regressões novas; testes novos de API (funil→pagamento→pendente→enviada, primeira compra, consentimento nulo→decidido) e do disparo nos membros.
- Manual demo: sem aceitar cookies, comprar → conversões **pendentes** no admin; aceitar só análise → **GA4 enviada**, Meta/Ads pendentes; aceitar marketing (inclusive já nos membros) → **Meta/Ads enviadas**, sem repetir o GA4; reentrar → não duplica.
