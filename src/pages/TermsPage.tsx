import { LegalDocument, type LegalSection } from '../components/LegalDocument';
import { useDocumentTitle } from '../lib/useDocumentTitle';

const TERMS_SECTIONS: LegalSection[] = [
  {
    title: 'Objeto e aceitação',
    paragraphs: [
      'Estes Termos de Uso regulam o acesso à loja Aula Pronta e a aquisição dos materiais digitais educacionais oferecidos no catálogo, incluindo planos de aula, apresentações editáveis, bancos de questões e ebooks.',
      'Ao navegar pela loja, adicionar itens ao carrinho ou concluir uma compra, você concorda com as regras descritas nesta página.',
    ],
  },
  {
    title: 'Licença de uso dos materiais',
    paragraphs: [
      'Cada material adquirido concede uma licença de uso pessoal e intransferível para um(a) professor(a).',
    ],
    items: [
      'Você pode baixar, imprimir, editar e adaptar o conteúdo para utilizar com suas próprias turmas em sala de aula.',
      'Não é permitido revender, sublicenciar, distribuir gratuitamente, publicar em repositórios públicos ou compartilhar os arquivos com terceiros sem autorização.',
    ],
  },
  {
    title: 'Pagamento e liberação do acesso',
    paragraphs: [
      'Os pagamentos são processados externamente pela Kiwify ou pela Hotmart, conforme o provedor indicado em cada item do catálogo. Quando o carrinho reúne materiais de ambas as plataformas, o checkout conduz o pagamento em etapas separadas.',
      'Após a confirmação do pagamento pela plataforma processadora, o acesso ao material é liberado pelo e-mail utilizado na compra e também fica disponível na Área de Membros da Aula Pronta.',
    ],
  },
  {
    title: 'Cancelamento e reembolso',
    paragraphs: [
      'Solicitações de cancelamento ou reembolso seguem o prazo legal aplicável e o fluxo de garantia da plataforma em que o pagamento foi efetuado (Kiwify ou Hotmart). Em caso de reembolso confirmado, o acesso ao respectivo material na Área de Membros é revogado automaticamente.',
    ],
  },
  {
    title: 'Propriedade intelectual e alterações',
    paragraphs: [
      'Todo o conteúdo disponibilizado — textos, estruturas didáticas, ilustrações, capas e código da plataforma — permanece protegido pela legislação de direitos autorais.',
      'A Aula Pronta pode atualizar o catálogo, preços e estes Termos de Uso a qualquer momento, mantendo a versão vigente sempre acessível nesta página.',
    ],
  },
];

export function TermsPage() {
  useDocumentTitle('Termos de uso');

  return (
    <LegalDocument
      eyebrow="Condições de compra e licença"
      title="Termos de uso"
      intro="Regras claras sobre pagamento, entrega e como você pode usar os materiais da Aula Pronta com as suas turmas."
      updatedAt="7 de dezembro de 2026"
      sections={TERMS_SECTIONS}
      relatedLink={{ to: '/privacidade', label: 'Ler Termos de privacidade' }}
    />
  );
}
