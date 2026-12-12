# Members Purchase-Email Prefill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Na ativação da Área de Membros, buscar o e-mail da compra a partir do código do pedido e pré-preenchê-lo, para o usuário só criar a senha (ou entrar, se o acesso já foi ativado).

**Architecture:** Novo endpoint somente-leitura `GET /api/members/purchase-email?orderId=` que retorna `{ email, firstAccess }` apenas para pedido com compra paga; `MembersPage` consulta esse endpoint quando há código (URL, último pedido ou digitação em modo ativação) e preenche o campo de e-mail sem sobrescrever digitação manual. Fluxo atual de checkout/obrigado/ativação permanece intacto.

**Tech Stack:** React + Vite + TypeScript (web), Express + SQLite (server), Vitest + supertest (API) e Testing Library (UI).

**Spec:** `docs/superpowers/specs/2026-12-11-members-purchase-email-prefill-design.md`

## Global Constraints

- Só retornar e-mail para pedido existente **com ao menos uma compra `pago`** e e-mail conhecido; demais casos → `404 { error: 'pedido não encontrado para ativação' }` (mesmo corpo para inexistente/não pago/sem e-mail).
- E-mail editável na tela; validação final continua sendo a do `POST /api/members/set-password` (não muda).
- Falha na consulta na tela = silêncio total (formulário manual atual, sem banner de erro).
- Copy nova em pt-BR no tom existente; preservar UTF-8/acentos.
- Execução aprovada: **subagente por tarefa**, com revisão do controlador entre tarefas.

## Review Focus

1. **Pedido não pago ou inexistente** → 404 e a página segue no preenchimento manual, sem assustar o usuário (Tasks 1 e 2).
2. **Acesso já ativado** chegando pelo link `?ativar=1` → troca uma única vez para o modo Entrar, sem brigar se o usuário clicar manualmente em "Primeiro acesso" (Task 2).
3. **Usuário digita um e-mail diferente do da compra** → o pré-preenchimento nunca sobrescreve o que ele digitou; a ativação é validada no servidor como hoje (Task 2).
4. **Código colado manualmente** no campo do modo ativação (sem vir da URL) → a consulta dispara após pausa de digitação e preenche o e-mail (Task 2).
5. **Pedido pago sem e-mail em `orders` nem em `purchases`** (webhook sem comprador) → 404 limpo, sem exceção de `normalizeEmail("")` (Task 1).

---

### Task 1: Endpoint de consulta do e-mail da compra

**Files:**
- Modify: `server/routes/members.ts` (registrar a rota dentro de `registerMemberRoutes`, perto de `set-password` ~l.189)
- Test: `tests/members-purchase-email.test.ts` (novo)

**Interfaces:**
- Produces: `GET /api/members/purchase-email?orderId=<id>` → `200 { email: string, firstAccess: boolean }` ou `404 { error: 'pedido não encontrado para ativação' }`.
- Consumes: helpers já usados no arquivo — `findMemberByEmail`, `normalizeEmail` (lança em e-mail vazio/inválido: proteger com try/guard antes de chamá-lo).

Lógica:
1. `orderId` vazio/ausente → 404.
2. Buscar `orders.buyer_email`; sem pedido → 404.
3. Buscar compra paga mais recente do pedido (`purchases WHERE order_id=? AND status='pago' ORDER BY created_at DESC LIMIT 1`, campo `buyer_email`); sem compra paga → 404.
4. `rawEmail = orders.buyer_email || purchases.buyer_email`; vazio/inválido (guard + try em `normalizeEmail`) → 404.
5. `firstAccess = !member || member.password_hash.startsWith('locked$')`, com `member = findMemberByEmail(db, email)`.

- [ ] **Step 1: Write the failing test** — usando `createTestApp()` de `tests/helpers/app` + supertest (padrão de `tests/members-view.test.ts`): criar pedido via `createOrder(db, { productIds: ['matematica-8ano-funcoes'] })`, marcar pago e `buyer_email` via SQL direto (`UPDATE orders/purchases SET ...`), membro com `upsertMemberFromPurchase(db, { email })` (senha placeholder `locked$...`) de `server/members`. Casos: (a) pago+placeholder → 200 `{email, firstAccess:true}`; (b) pago + `setMemberPassword(...)` → `firstAccess:false`; (c) pedido pendente (sem pagar) → 404; (d) id inexistente → 404; (e) pago mas `orders.buyer_email` nulo e `purchases.buyer_email` presente → 200 com esse e-mail.
- [ ] **Step 2: Run test to verify it fails** — `npx vitest run tests/members-purchase-email.test.ts` → FAIL (404/rota inexistente em todos).
- [ ] **Step 3: Implement** a rota conforme a lógica acima, no mesmo estilo das rotas vizinhas (respostas JSON, mensagens existentes).
- [ ] **Step 4: Run test to verify it passes** — testes novos PASS + `npx tsc --noEmit` limpo.
- [ ] **Step 5: Commit** — `feat: add purchase email lookup for member activation`

### Task 2: Tela de membros pré-preenchida + atalho no checkout

**Files:**
- Modify: `src/lib/api.ts` (nova função após `memberSetPassword`, ~l.115, mesmo padrão `request()` dos vizinhos)
- Modify: `src/pages/MembersPage.tsx` (efeito de consulta, dica sob o e-mail, troca de modo, copy)
- Modify: `src/pages/CheckoutPage.tsx` (link direto no card "Tudo pago!", ~l.201-211)
- Test: `tests/members-purchase-email.test.tsx` (novo)

**Interfaces:**
- Consumes (Task 1): `lookupPurchaseEmail(orderId: string): Promise<{ email: string; firstAccess: boolean }>` — implementar em `api.ts` como `GET /api/members/purchase-email?orderId=${encodeURIComponent(orderId)}` e exportar também o tipo se o padrão do arquivo exportar tipos vizinhos.

**Comportamento na MembersPage:**
- Estado novo: `emailTouched` (usuário digitou manualmente — setar no `onChange` do campo de e-mail) e `lookupHint` (bool). Refs: `switchedFor` (`Set<string>` de orderIds já trocados de modo).
- Efeito sobre `orderId` (+ `mode`): se vazio → nada. Debounce de 400ms (`setTimeout` + cleanup). Chama `lookupPurchaseEmail(orderId.trim())`:
  - Sucesso: se `!emailTouched` → `setEmail(res.email)` e `lookupHint=true` (ao digitar manualmente, `emailTouched=true` e `lookupHint=false`). Se `!res.firstAccess && mode==='activate' && !switchedFor.has(orderId)` → `switchedFor.add(orderId)`, `setMode('login')`, `setNotice('Este acesso já foi ativado. Entre com a sua senha.')` e limpar erro.
  - Falha (404/rede): silêncio (sem `setError`).
- Dica sob o campo de e-mail quando `lookupHint`: `E-mail da compra localizado a partir do código do pedido.` (classe `mt-1 text-xs text-forest`).
- Copy: linha do parágrafo inicial e do item de lista que citam webhooks passam a incluir "Teste Novo Provedor" (ex.: "Quem comprou pela Kiwify, Hotmart ou Teste Novo Provedor recebe acesso automático aqui...").

**CheckoutPage:** no card `order.status === 'pago'`, adicionar segundo link `Acessar área de membros` → `/membros?ativar=1&pedido=${order.id}` (estilo secundário, ao lado de "Ver confirmação").

- [ ] **Step 1: Write the failing test** — renderizar `MembersPage` em `/membros?ativar=1&pedido=PEDIDO1` com o fetch stubado (helper `tests/helpers/render-app.tsx` ou mock dos módulos de contexto + `lib/api` — escolha do implementador): (a) lookup resolve `{email:'demo@exemplo.com', firstAccess:true}` → campo "E-mail da compra" exibe o valor e a dica aparece; (b) lookup resolve `firstAccess:false` → modo Entrar visível ("Entrar na área de membros") com e-mail preenchido e o aviso de já ativado; (c) lookup rejeita → formulário manual normal (campo vazio editável, sem mensagem de erro da consulta).
- [ ] **Step 2: Run test to verify it fails** — `npx vitest run tests/members-purchase-email.test.tsx` → FAIL (campo vazio/modo errado).
- [ ] **Step 3: Implement** conforme Interfaces/Comportamento acima.
- [ ] **Step 4: Run test to verify it passes** — testes novos PASS + `npx tsc --noEmit` limpo.
- [ ] **Step 5: Commit** — `feat: prefill purchase email on member activation`

### Task 3: Verificação ponta a ponta (demo)

**Files:** nenhum novo (correções pontuais, se houver, nos arquivos das Tasks 1–2).

- [ ] **Step 1:** `npx tsc --noEmit`, `npm run build` e `npm test` → limpos/sem regressões novas (baseline atual: suíte 213/213 antes desta feature).
- [ ] **Step 2: Fluxo real no navegador** (origem `http://localhost:5173`): limpar carrinho → adicionar um produto → checkout → pagar etapa(s) demo → card "Tudo pago!" → tela de confirmação → **Acessar área de membros** → e-mail `demo@exemplo.com` **pré-preenchido** com a dica → criar senha (mín. 8) → **Ativar meu acesso** → biblioteca mostra o produto comprado → sair → entrar com e-mail+senha → entra na biblioteca.
- [ ] **Step 3:** Commit final apenas se houve ajustes (`fix: ...`).

## Self-review

- **Cobertura do spec:** endpoint com as três barreiras (pago/e-mail/firstAccess) → Task 1; preenchimento sem sobrescrever digitação + troca p/ Entrar uma única vez → Task 2; atalho no checkout e copy → Task 2; verificação demo completa → Task 3.
- **Review Focus:** #1 e #5 testados na Task 1 (404s) e no silêncio da Task 2; #2 e #3 na Task 2 (troca única via ref de conjunto; `emailTouched`); #4 no debounce da Task 2 (teste (a) cobre via URL; digitação manual usa o mesmo efeito).
- **Consistência:** contrato `{email, firstAccess}` idêntico nas Tasks 1, 2 e 3; mensagem 404 idêntica à do spec.
- **Proporção:** 3 tarefas para uma mudança pequena; sem código transcrito além de assinaturas/regras.
