# Upsell e Downsell no carrinho — desenho

Data: 2026-12-11
Status: aguardando aprovação

## Intenção

Na tela do carrinho, o cliente vê ofertas opcionais cadastradas pelo administrador vinculadas aos produtos que ele já escolheu: primeiro um **upsell** (produto complementar ou de maior valor); se ele recusar, aparece um **downsell** (alternativa mais barata). Aceitar adiciona a oferta ao pedido, que segue para o provedor de pagamento (Kiwify, Hotmart ou Teste Novo Provedor) como qualquer outro item.

## Como funciona hoje (base para o desenho)

- Cada produto tem preço, provedor, ID na plataforma e `checkoutUrl` próprios.
- O carrinho (`CartContext`) guarda apenas IDs de produtos no `localStorage`.
- O checkout cria **um pedido** no servidor com uma compra por produto; o pagamento acontece etapa por etapa, redirecionando para o `checkoutUrl` de cada provedor.
- Logo, oferta aceita = item normal do carrinho/pedido. Nenhum checkout novo é necessário.

## Abordagens consideradas

- **A) No carrinho, vinculado por produto (escolhida).** O admin vincula upsell/downsell a cada produto; o carrinho resolve as ofertas a partir dos itens presentes. Contextual, reutiliza todo o fluxo de pedido/provedor, e é o que foi pedido (“na tela de carrinho … enviar para provedor”).
- **B) Lista global de ofertas (rejeitada).** Produtos marcados como “oferta extra” apareceriam para qualquer carrinho. Mais simples no admin, mas sem relação com a compra e mistura upsell/downsell.
- **C) Funil pós-pagamento (rejeitada).** Oferta após pagar o principal, dentro do checkout. É o funil clássico, mas altera a máquina de etapas do checkout no meio do pagamento — mais complexo e arriscado.

## Desenho (abordagem A)

### 1. Cadastro no produto (admin)
- Novos campos no produto: `upsellProductId` e `downsellProductId` (IDs de outros produtos, vazios = sem oferta).
- No formulário do produto, aba **Preço e pagamento**, dois seletores “Produto de upsell” e “Produto de downsell”, populados com os produtos existentes (via `adminListProducts()`), exibindo nome, provedor e preço; o próprio produto não aparece nas listas.
- Validação leve: upsell/downsell não podem ser o próprio produto nem iguais entre si (checagem no schema e/ou no formulário); referência quebrada (produto excluído/arquivado) apenas faz a oferta não aparecer — sem erro para o cliente.

### 2. Persistência
- Colunas `upsell_product_id` / `downsell_product_id` (`TEXT NOT NULL DEFAULT ''`) na tabela `products`, com migração `ensureColumn` para bancos existentes (mesmo padrão de `modo_liberacao`).
- Mapeamento linha↔registro em `server/products.ts` e campos no schema compartilhado (`shared/catalog/schema.ts`, com default `''` para seeds/antigos).

### 3. Carrinho (cliente)
- Nova seção na página do carrinho (“Complete sua compra”), derivada dos itens atuais:
  - Para cada item com upsell configurado (e upsell fora do carrinho): card com capa, nome, provedor, preço e botão **Adicionar**; botão discreto **“Não, obrigado”**.
  - Ao recusar um upsell com downsell configurado (e fora do carrinho): surge o card do downsell (“Uma opção mais econômica”), também com **Adicionar**/**Dispensar**.
  - Lógica de resolução extraída para uma função pura/testável (ex.: `resolveCartOffers(items, byId)`) que filtra: oferta inexistente/não publicada, já no carrinho, igual ao item de origem.
  - Estado de “recusado” fica apenas na tela (não persiste no `localStorage`).

### 4. Checkout/provedor (sem mudança)
- Ofertas aceitas entram no carrinho como produtos comuns: `createOrder` cria as compras, cada uma paga no seu provedor (`checkoutUrl` + `?ref=`), e os webhooks liberam o acesso normalmente (incluindo a regra de 7 dias de cada produto ofertado).

## Fora de escopo (decisões desta versão)

- **Sem preço promocional especial da oferta**: upsell/downsell são produtos existentes, vendidos pelo preço de catálogo deles. (Preço de funil por oferta pode vir depois, se pedido.)
- Sem oferta pós-pagamento (abordagem C) e sem ordem de exibição configurável além da ordem dos itens do carrinho.
- Sem tracking novo: eventos atuais de analytics continuam valendo para os itens adicionados.

## Arquivos previstos

- `shared/catalog/schema.ts` — campos novos no produto.
- `server/db.ts` — colunas + migração.
- `server/products.ts` — mapeamento das colunas.
- `src/pages/admin/ProductForm/PriceTab.tsx` — seletores de upsell/downsell.
- `src/lib/checkout.ts` (ou módulo novo de ofertas) — `resolveCartOffers`.
- `src/pages/CartPage.tsx` — seção de ofertas com aceitar/recusar.
- Testes: resolução de ofertas (unidade) e fluxo aceitar→downsell na tela do carrinho.

## Critérios de verificação

- `npx tsc --noEmit` e `npm run build` limpos.
- Testes novos de ofertas passando; suíte sem regressões novas.
- Manual no navegador: publicar dois produtos vinculados, adicionar o principal ao carrinho, ver o upsell, recusar → ver o downsell, aceitar → item no resumo e no pedido do checkout.
