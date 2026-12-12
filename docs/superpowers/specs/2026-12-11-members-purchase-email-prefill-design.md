# E-mail da compra pré-preenchido na ativação da Área de Membros — desenho

Data: 2026-12-11
Status: aguardando aprovação

## Intenção

Depois do "tudo pago" no checkout, a tela de confirmação já mostra **"Acesso liberado na Área de Membros"** com o código do pedido e o botão para `/membros?ativar=1&pedido=<id>`. Falta, nessa página, **buscar o e-mail da compra a partir do código do pedido e preenchê-lo** no formulário de primeiro acesso — o usuário só cria a senha, ativando o acesso.

## Como funciona hoje (base)

- `ThankYouPage` (pedido pago): card "Acesso liberado na Área de Membros" + link `/membros?ativar=1&pedido=<orderId>` + código exibido.
- `MembersPage`: abre em modo `activate` com o código vindo da URL (ou do último pedido salvo), mas o **e-mail precisa ser digitado manualmente**.
- Ativação (`POST /api/members/set-password`): valida e-mail + código contra compra paga, cria/atualiza o membro, grava a senha e libera os acessos (regra de 7 dias por produto).
- `OrderView` público **não** expõe o e-mail do comprador (de propósito).
- O e-mail da compra mora em `orders.buyer_email`, preenchido pelos webhooks/demo (ex.: `demo@exemplo.com` no demo).

## Desenho (mudança pequena e localizada)

### 1. Novo endpoint de consulta (somente leitura)
`GET /api/members/purchase-email?orderId=<id>`

- Retorna `{ email, firstAccess }` **apenas se o pedido existir, tiver ao menos uma compra `pago` e um e-mail conhecido**; nos demais casos, `404` genérico ("pedido não encontrado para ativação") — sem vazar se o pedido existe mas não foi pago.
- E-mail: `orders.buyer_email`; se vazio, `purchases.buyer_email` da compra paga mais recente daquele pedido.
- `firstAccess`: `true` se ainda não há membro com esse e-mail **ou** a senha dele ainda é o placeholder (`locked$...`); `false` se já ativou (tem senha real).
- O código do pedido (UUID exibido só ao comprador) é a prova de posse — mesmo conjunto usado hoje na ativação.

### 2. MembersPage consome a consulta
- Ao abrir com código (URL `?pedido=`, último pedido salvo, ou código colado manualmente no modo ativação — com debounce ao digitar), chama a consulta.
- Com e-mail retornado: **preenche o campo "E-mail da compra"** (editável; digitação manual do usuário nunca é sobrescrita) e mostra a dica "E-mail da compra localizado a partir do código do pedido."
- Se `firstAccess === false`: troca para o modo **Entrar** (com o e-mail preenchido) + aviso "Este acesso já foi ativado. Entre com a sua senha." — uma única vez por código, sem brigar com a troca manual de aba.
- Falha/404 na consulta: silêncio — formulário manual atual continua funcionando igual.

### 3. Atalho no checkout (menor)
No card "Tudo pago!" do checkout, ao lado de "Ver confirmação", adicionar link direto **"Acessar área de membros"** → `/membros?ativar=1&pedido=<orderId>`.

### 4. Copy
Atualizar os textos da MembersPage que citam só "Kiwify ou Hotmart" para incluir o Teste Novo Provedor.

## Fora de escopo

- Fluxo de login atual, webhooks, liberação em 7 dias e `set-password` (nada muda neles).
- Tornar o e-mail somente-leitura (fica editável; a ativação continua validando e-mail+código no servidor).
- Rate-limit novo / prova adicional além do código do pedido.

## Arquivos previstos

- `server/routes/members.ts` — endpoint `GET /api/members/purchase-email`.
- `src/lib/api.ts` — cliente `lookupPurchaseEmail(orderId)`.
- `src/pages/MembersPage.tsx` — consulta + preenchimento + troca p/ login se já ativado + copy.
- `src/pages/CheckoutPage.tsx` — link direto no card "Tudo pago!".
- Testes: API (pago→e-mail+firstAccess, já ativado→firstAccess false, não pago/inexistente→404) e tela (pré-preenche; já ativado→modo Entrar).

## Critérios de verificação

- `npx tsc --noEmit`, `npm run build` e suíte sem regressões novas.
- Manual em modo demo: comprar → "Tudo pago" → confirmação → "Acessar área de membros" → e-mail preenchido (`demo@...`) → criar senha → biblioteca liberada → logout → entrar com e-mail+senha.
