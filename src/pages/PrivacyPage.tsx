import { LegalDocument, type LegalSection } from '../components/LegalDocument';
import { ConsentPreferencesButton } from '../components/ConsentPreferencesButton';
import { useDocumentTitle } from '../lib/useDocumentTitle';

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    title: 'Quais dados coletamos',
    paragraphs: [
      'A Aula Pronta coleta apenas os dados estritamente necessários para identificar o seu pedido, liberar os materiais adquiridos e manter sua sessão ativa na Área de Membros.',
    ],
    items: [
      'Nome e endereço de e-mail do comprador, recebidos após a confirmação do pagamento pela Kiwify ou pela Hotmart.',
      'Histórico de pedidos, itens adquiridos e status de pagamento vinculados ao seu pedido.',
      'Credencial de acesso à Área de Membros (senha armazenada exclusivamente em formato criptografado/hash).',
    ],
  },
  {
    title: 'Dados de pagamento',
    paragraphs: [
      'Todas as transações financeiras são processadas diretamente nos ambientes seguros da Kiwify e da Hotmart. A Aula Pronta não solicita, não processa e não armazena números de cartão de crédito, códigos de segurança ou dados bancários.',
    ],
  },
  {
    title: 'Armazenamento local e cookies',
    paragraphs: [
      'Utilizamos o armazenamento local do navegador (localStorage) e cookies estritamente essenciais para o funcionamento da loja. Ferramentas de análise e publicidade de terceiros só são carregadas com a sua autorização.',
    ],
    items: [
      'Carrinho de compras (loja:carrinho): mantém os materiais selecionados enquanto você navega.',
      'Último pedido (loja:ultimo-pedido): permite retomar a página de confirmação após o pagamento.',
      'Cookie de sessão da Área de Membros: mantém seu acesso autenticado aos materiais liberados.',
      'Preferências de cookies (loja:consentimento): guarda a sua escolha para não perguntar a cada visita.',
    ],
  },
  {
    title: 'Compartilhamento com terceiros',
    paragraphs: [
      'Não vendemos nem cedemos seus dados a terceiros. As informações são compartilhadas apenas com a plataforma de pagamento escolhida no checkout (Kiwify ou Hotmart), conforme a política de privacidade da respectiva operadora, exclusivamente para processar sua compra e confirmar a entrega.',
    ],
  },
  {
    title: 'Consentimento de cookies',
    paragraphs: [
      'Na primeira visita, mostramos um banner para você escolher quais categorias de cookies e armazenamento podem ser usadas. A escolha fica salva no seu navegador e pode ser alterada ou revogada a qualquer momento em “Preferências de cookies”, no rodapé do site.',
    ],
    items: [
      'Essenciais (sempre ativos): carrinho de compras, último pedido e sessão da Área de Membros.',
      'Análise (opcional, desligado por padrão): métricas agregadas de uso para melhorar a loja.',
      'Marketing (opcional, desligado por padrão): medição de campanhas e conteúdo mais relevante.',
    ],
  },
  {
    title: 'Análise e publicidade (opcional)',
    paragraphs: [
      'Quando você aceita as categorias correspondentes, a loja pode carregar as seguintes ferramentas. Elas são desligadas por padrão e não recebem dados enquanto você não autorizar.',
    ],
    items: [
      'Google Analytics 4 (Análise): métricas agregadas de páginas vistas, produtos, carrinho e compras.',
      'Meta Pixel (Marketing): eventos de página, produto, carrinho e compra para medir campanhas no Facebook e Instagram.',
      'Google Ads (Marketing): envio da conversão de compra para medir anúncios, com identificador do pedido para evitar duplicidade.',
    ],
  },
  {
    title: 'Seus direitos (LGPD)',
    paragraphs: [
      'Nos termos da Lei Geral de Proteção de Dados (Lei nº 13.709/2018), você pode solicitar a confirmação da existência de tratamento, o acesso, a correção ou a exclusão dos seus dados mantidos para acesso aos materiais, bem como esclarecer dúvidas sobre esta política junto ao suporte da loja.',
    ],
  },
];

export function PrivacyPage() {
  useDocumentTitle('Termos de privacidade');

  return (
    <LegalDocument
      eyebrow="Privacidade e proteção de dados"
      title="Termos de privacidade"
      intro="Entenda de forma direta como a Aula Pronta trata suas informações ao navegar no catálogo, concluir pedidos e acessar seus materiais."
      updatedAt="7 de dezembro de 2026"
      sections={PRIVACY_SECTIONS}
      relatedLink={{ to: '/termos-de-uso', label: 'Ler Termos de uso' }}
      afterSections={
        <div className="rounded-2xl border border-line bg-white/75 p-6">
          <h2 className="font-display text-lg font-semibold text-ink">
            Alterar preferências de cookies
          </h2>
          <p className="mt-1 text-sm text-muted">
            Você pode revisar ou revogar o consentimento a qualquer momento.
          </p>
          <ConsentPreferencesButton
            label="Abrir preferências de cookies"
            className="mt-3 inline-flex min-h-[44px] items-center rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
          />
        </div>
      }
    />
  );
}
