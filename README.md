# Aula Pronta — loja de materiais digitais para professores

Loja online de materiais escolares digitais (planos de aula, slides e bancos de questões) para
professores do Ensino Fundamental e Médio. Catálogo com busca e filtros por matéria e ano, carrinho
persistente e checkout sequencial que envia cada item para a plataforma que o vende — **Kiwify** ou
**Hotmart** — sem processar cartão na própria loja.

O pagamento é hospedado: a loja cria um pedido local, redireciona o comprador para o checkout da
plataforma e confirma o status pelos webhooks assinados de cada provedor.

## Requisitos

- Node.js 22 ou superior (usa `node:sqlite` nativo)
- npm 10 ou superior

## Instalação

```bash
cd loja-professores
npm install
cp .env.example .env
```

O `cp` acima funciona em macOS/Linux. No Windows (PowerShell):

```powershell
Copy-Item .env.example .env
```

## Rodando em desenvolvimento

```bash
npm run dev
```

Isso sobe a interface Vite em <http://localhost:5173> e a API Express em
<http://localhost:3001>. O Vite faz proxy de `/api` para a API.

Outros comandos:

```bash
npm test          # suíte completa (vitest)
npm run test:watch
npm run build     # checagem de tipos + build de produção
npm start         # sobe apenas a API (modo produção com NODE_ENV=production)
```

## Modo demonstração

O padrão é `PAYMENT_MODE=demo`. Nesse modo:

- nenhuma cobrança real acontece;
- o botão de pagamento do checkout chama `POST /api/demo/orders/:orderId/purchases/:purchaseId/pay`;
- a rota monta um evento normalizado, assina e processa pelo mesmo caminho dos webhooks reais;
- o banner terracota no topo da loja avisa que o ambiente é de demonstração.

O teste de fumaça cobre assinatura inválida, duplicata idempotente e a transição parcial → pago.

## Configurando a Kiwify

1. Em `shared/catalog/products.json`, ajuste `checkoutUrl` e `plataformaProdutoId` de cada material
   vendido na Kiwify. O preço do catálogo (`precoCentavos`) **precisa espelhar** a oferta da
   plataforma — divergência é erro de configuração.
2. Copie o token de webhook da Kiwify para `KIWIFY_WEBHOOK_SECRET` no `.env`.
3. Cadastre a URL de webhook na Kiwify:

   ```
   https://seu-dominio.com/api/webhooks/kiwify
   ```

   A Kiwify envia `?signature=<hmac-sha1-hex>` calculado sobre o corpo bruto com o segredo. A loja
   valida a assinatura em tempo constante antes de processar.

O checkout da loja acrescenta `?ref=<orderId>.<purchaseId>` à URL de pagamento (configurável por
`CHECKOUT_REF_PARAM`). Na Kiwify, esse valor volta no campo `order_ref`. Se ele se perder, a loja
tenta casar pelo id externo e, por último, por produto + e-mail do comprador nas últimas 72 h.

## Configurando a Hotmart

1. Ajuste `checkoutUrl` e `plataformaProdutoId` dos materiais vendidos na Hotmart.
2. Copie o `hottok` do painel da Hotmart para `HOTMART_HOTTOK`.
3. Cadastre a URL de webhook:

   ```
   https://seu-dominio.com/api/webhooks/hotmart
   ```

   A Hotmart envia o segredo no header `x-hotmart-hottok`. A loja compara em tempo constante.

A referência do pedido vai em `external_reference` (`<orderId>.<purchaseId>`). Eventos sem mudança
de status respondem `200` sem alterar nada; eventos sem compra correspondente ficam em
`unmatched_events` e respondem `202` para reenvio.

## Modo live

Defina `PAYMENT_MODE=live` apenas quando os dois segredos estiverem configurados:

```env
PAYMENT_MODE=live
KIWIFY_WEBHOOK_SECRET=...
HOTMART_HOTTOK=...
```

O servidor **recusa subir** em modo live sem os dois segredos. A rota de pagamento demo deixa de
existir (responde `404`).

Webhooks exigem uma URL pública. Em desenvolvimento, use um túnel (por exemplo
`ngrok http 3001`) e cadastre a URL gerada nas plataformas.

## Variáveis de ambiente

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `PORT` | `3001` | Porta da API |
| `PAYMENT_MODE` | `demo` | `demo` ou `live` |
| `CORS_ORIGIN` | `http://localhost:5173` | Origem liberada para o front |
| `DATABASE_PATH` | `./server/data/loja.db` | Arquivo SQLite |
| `DEMO_SECRET` | `segredo-demo` | Segredo do modo demo |
| `CHECKOUT_REF_PARAM` | `ref` | Parâmetro de referência na URL de checkout |
| `KIWIFY_WEBHOOK_SECRET` | vazio | Segredo HMAC da Kiwify |
| `HOTMART_HOTTOK` | vazio | Token de webhook da Hotmart |

## Como o pedido funciona

- Um pedido agrupa de 1 a 20 materiais; cada material vira uma **compra** no provedor dono dele.
- As compras são criadas todas de uma vez, com snapshot de preço e URL de checkout.
- O checkout mostra uma etapa por compra, agrupando a ordem por provedor (Kiwify, depois Hotmart).
- O status do pedido é derivado: `pendente`, `parcial`, `pago`, `recusado`, `reembolsado` ou
  `abandonado` (pendente por mais de 24 h).
- A página `/obrigado` retoma o último pedido salvo no navegador (`loja:ultimo-pedido`) quando a URL
  perde a referência, e consulta o status a cada 5 s enquanto houver etapa pendente.
- O carrinho usa `localStorage` (`loja:carrinho`, versão 1), ignora itens que saíram do catálogo e
  tolera JSON corrompido.

## Estrutura

```
shared/            tipos e catálogo (usados pelo front e pela API)
server/            Express, SQLite, pedidos, adaptadores e webhooks
src/               React + Vite + Tailwind
  components/      cabeçalho, rodapé, filtros, cards, capas
  pages/           catálogo, produto, carrinho, checkout, obrigado
  lib/             moeda, catálogo, carrinho, checkout, API
tests/             vitest (unidade, API com supertest e páginas com jsdom)
public/covers/     capas SVG dos materiais
```

## Testes e build

```bash
npm test
npm run build
```

O build falha se houver erro de tipo. Os testes de página rodam em jsdom; os de API usam SQLite em
memória via `supertest`.

## Deploy

1. `npm ci && npm run build`
2. Configure as variáveis de ambiente no host (nunca comite o `.env`).
3. Rode `NODE_ENV=production npm start` com um volume persistente para `DATABASE_PATH`.
4. Aponte o proxy para a porta da API; em produção o Express também serve o `dist/`.
5. Cadastre as URLs de webhook da Kiwify e da Hotmart no domínio final.

## Aviso sobre preços

O catálogo exibe o preço para o professor, mas quem cobra é a Kiwify ou a Hotmart. Sempre que mudar
uma oferta na plataforma, atualize `precoCentavos` em `shared/catalog/products.json` no mesmo
commit. Preço divergente não é corrigido automaticamente: é um erro de configuração.
