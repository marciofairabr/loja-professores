import { Link, useNavigate, useLocation } from 'react-router-dom';
import type { Product } from '../../shared/catalog/schema';
import { SUBJECT_COLORS, SUBJECT_LABELS, YEAR_LABELS } from '../lib/catalog';
import { formatBRL } from '../lib/money';

export function Produto3anoPortugues() {
  const navigate = useNavigate();
  const location = useLocation();

  // Extrai parâmetros de rastreamento da URL (origem, campanha, plataforma)
  const urlParams = new URLSearchParams(location.search);
  const rastreamento = {
    origem: urlParams.get('origem') || 'landing_page',
    campanha: urlParams.get('campanha') || 'sem_campanha',
    plataforma: urlParams.get('plataforma') || 'kiwify',
  };

  // Dados do produto de exemplo para 3º ano - Português / Leitura e Escrita
  // Em um projeto real, estes viriam do backend/BD
  const product: Product = {
    id: 'portugues-3ano-leitura-escrita',
    slug: 'portugues-3ano-leitura-escrita',
    nome: 'Leitura e Escrita: 3º Ano',
    materia: 'portugues',
    anoEscolar: '3ano',
    descricao: 'Material completo de leitura e escrita para o 3º ano do ensino fundamental, alinhado à BNCC com exercícios progressivos de compreensão de texto, produção textual e vocabulário.',
    resumo: 'Exercícios de leitura e escrita para 3º ano, planejamento de aula e atividades prontas para a sala de aula.',
    inclui: [
      '10 planos de aula completos',
      '20 fichas de exercícios de leitura',
      '15 atividades de produção textual',
      'Cartões de vocabulário ilustrados',
      'Gabarito comentado para o professor',
      'Acesso área de membros',
    ],
    bncc: 'EF03LP01 - Produzir e interpretar textos diversos',
    precoCentavos: 1990,
    precoDeCentavos: 2990,
    provedor: 'kiwify',
    plataformaProdutoId: 'kiwify-portugues-3ano-leitura-escrita',
    checkoutUrl: 'https://pay.kiwify.com.br/portugues-3ano-leitura-escrita',
    imagem: '/covers/portugues-3ano-leitura-escrita.svg',
    nota: 4.8,
    avaliacoes: 42,
    selo: 'Novo',
    tipo: 'material',
    formatoConteudo: 'PDF digital',
    paginasPreview: 5,
    previaArquivoCompleto: true,
    imagensPreview: [],
    status: 'publicado',
    modoLiberacao: 'apos_7_dias',
    upsellProductId: '',
    downsellProductId: '',
    temArquivo: true,
    temPreviewPdf: true,
  };

  return (
    <section className="max-w-4xl mx-auto">
      {/* Header / Topo */}
      <header className="border-b border-line bg-white px-4 py-3 sm:px-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="font-display font-bold text-giz text-lg">
            Loja de Materiais para Professores
          </Link>
          <div className="flex items-center gap-3">
            <a
              href="/membros"
              className="rounded-full border border-giz/40 px-4 py-2 text-sm font-semibold text-giz transition-colors hover:border-chalk"
            >
              Área de Membros
            </a>
            <a
              href="/carrinho"
              className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-paper transition-colors"
            >
              Carrinho
            </a>
          </div>
        </div>
      </header>

      {/* Hero / Destaque Principal */}
      <div
        className="mt-0 rounded-3xl bg-board-deep p-0 sm:p-0 lg:p-6 relative overflow-hidden"
        style={{ marginBottom: '0' }}
      >
        <div
          className="absolute inset-0 rounded-3xl bg-gradient-to-br from-black/80 via-black/50 to-black/30"
        />
        <img
          src={product.imagem}
          alt={product.nome}
          className="absolute inset-0 w-full h-[420px] object-cover rotate-3 transform rotate-[-2deg] opacity-95 blur-[1px]"
        />
        <div className="relative z-10 inset-0 flex flex-col h-full">
          <p
            className="inline-flex items-center gap-2 rounded-full bg-chalk px-3 py-1 text-xs font-semibold text-board-deep uppercase tracking-wider"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-giz" />
            Português · 3º ano
          </p>
          <h1
            className="mt-3 text-5xl font-display font-extrabold leading-[1.05] tracking-tight text-white sm:text-6xl sm:mt-5"
          >
            Leitura e Escrita <span className="block text-chalk/80">para o 3º Ano</span>
          </h1>
          {/* Reduzido texto acima da dobra - apenas a descrição resumida */}
          <p
            className="mt-3 text-base text-white/80 sm:text-lg leading-relaxed"
          >
            Material completo e alinhado à BNCC para desenvolver habilidades de
            leitura e produção textual na educação fundamental.
          </p>
          <div
            className="mt-5 sm:mt-6 flex sm:flex-nowrap gap-2 transform sm:translate-y-0 sm:translateZ-0"
          >
            <a
              href={`/checkout?origem=${rastreamento.origem}&campanha=${rastreamento.campanha}&plataforma=${rastreamento.plataforma}`}
              className="rounded-full bg-chalk px-6 py-3 text-sm font-bold text-board-deek transition-colors hover:bg-giz"
            >
              Comprar agora
            </a>
            <a
              href="/membros"
              className="rounded-full border border-chalk/40 px-6 py-3 text-sm font-semibold text-giz transition-colors hover:border-chalk"
            >
              Ver mais materiais
            </a>
          </div>
        </div>
      </div>

      {/* Benefícios / What You Get */}
      <main className="mt-6 space-y-6">
        <h2
          className="font-display text-2xl font-bold text-giz sm:text-2xl sm:mb-6"
        >
          Por que este material?
        </h2>

        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          {/* Benefício 1 - card comparado */}
          <div
            className="rounded-2xl bg-white border border-giz/20 p-5 hover:border-giz transition-colors transform hover:shadow-sm"
          >
            <div className="h-10 flex items-center justify-center rounded-md bg-giz/5 mb-3">
              <svg
                className="h-5 w-5 text-giz/60"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M12 3l6.96 5.89L2 12l5.94-1.58L12 3zM2 12l4.59 7.05L12 20l7.41-3.95L2 12z" />
              </svg>
            </div>
            <h3 className="font-display font-semibold text-giz mb-2">Planos de aula prontos</h3>
            <p className="text-giz/60 text-sm leading-relaxed">
              10 planos de aula completos com objetivos, etapas e atividades
              prontas para usar na sala de aula.
            </p>
          </div>

          {/* Benefício 2 - card comparado */}
          <div
            className="rounded-2xl bg-white border border-giz/20 p-5 hover:border-giz transition-colors transform hover:shadow-sm"
          >
            <div className="h-10 flex items-center justify-center rounded-md bg-giz/5 mb-3">
              <svg
                className="h-5 w-5 text-giz/60"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M12 3l6.96 5.89L2 12l5.94-1.58L12 3zM2 12l4.59 7.05L12 20l7.41-3.95L2 12z" />
              </svg>
            </div>
            <h3 className="font-display font-semibold text-giz mb-2">Exercícios graduados</h3>
            <p className="text-giz/60 text-sm leading-relaxed">
              20 fichas de exercícios de leitura com níveis de dificuldade
              progressiva para diferentes habilidades.
            </p>
          </div>

          {/* Benefício 3 - card comparado */}
          <div
            className="rounded-2xl bg-white border border-giz/20 p-5 hover:border-giz transition-colors transform hover:shadow-sm"
          >
            <div className="h-10 flex items-center justify-center rounded-md bg-giz/5 mb-3">
              <svg
                className="h-5 w-5 text-giz/60"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M12 3l6.96 5.89L2 12l5.94-1.58L12 3zM2 12l4.59 7.05L12 20l7.41-3.95L2 12z" />
              </svg>
            </div>
            <h3 className="font-display font-semibold text-giz mb-2">Gabarito comentado</h3>
            <p className="text-giz/60 text-sm leading-relaxed">
              Gabarito detalhado com sugestões de aplicação e discussão em
              sala, facilitando a preparação do professor.
            </p>
          </div>
        </div>

        {/* Características - melhor contraste */}
        <div className="mt-6 rounded-3xl bg-board p-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="font-semibold text-giz mb-1">Alinhado à BNCC</p>
              <p className="text-giz/60 text-sm">
                Conteúdo planejado conforme as diretrizes oficiais do MEC.
              </p>
            </div>
            <div>
              <p className="font-semibold text-giz mb-1">Formato Digital</p>
              <p className="text-giz/60 text-sm">
                Arquivos PDF para download imediato e uso em sala ou remoto.
              </p>
            </div>
            <div>
              <p className="font-semibold text-giz mb-1">7 dias de garantia</p>
              <p className="text-giz/60 text-sm">
                Se não gostar, devolvemos seu dinheiro dentro dos primeiros 7 dias.
              </p>
            </div>
            <div>
              <p className="font-semibold text-giz mb-1">Área de Membros</p>
              <p className="text-giz/60 text-sm">
                Acesso vitalício ao material após a confirmação do pagamento.
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Depoimentos / Social Proof */}
      <section className="mt-6 border-t border-line bg-white p-6 sm:p-8">
        <h2
          className="font-display text-xl font-bold text-giz mb-5"
        >
          O que os professores dizem
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Depoimento 1 */}
          <article
            className="p-5 rounded-2xl bg-white border border-line hover:border-giz transition-colors"
          >
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 rounded-full bg-giz/5 p-2">
                <svg
                  className="h-4 w-4 text-giz/50"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M12 2L2 7l10 5 10-5-10-5zM2 7l5.09 4.91L12 17l6.91-5.09L2 7z" />
                </svg>
              </div>
              <div>
                <p className="font-semibold text-giz">Mariana S.</p>
                <p className="text-giz/50 text-sm">"Os planos de aula economizam meu tempo e os alunos adoram as atividades."</p>
              </div>
            </div>
          </article>

          {/* Depoimento 2 */}
          <article
            className="p-5 rounded-2xl bg-white border border-line hover:border-giz transition-colors"
          >
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 rounded-full bg-giz/5 p-2">
                <svg
                  className="h-4 w-4 text-giz/50"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M12 2L2 7l10 5 10-5-10-5zM2 7l5.09 4.91L12 17l6.91-5.09L2 7z" />
                </svg>
              </div>
              <div>
                <p className="font-semibold text-giz">João R.</p>
                <p className="text-giz/50 text-sm">"Material muito bem estruturado e alinhado à BNCC. Recomendo muito!"</p>
              </div>
            </div>
          </article>

          {/* Depoimento 3 */}
          <article
            className="p-5 rounded-2xl bg-white border border-line hover:border-giz transition-colors"
          >
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 rounded-full bg-giz/5 p-2">
                <svg
                  className="h-4 w-4 text-giz/50"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M12 2L2 7l10 5 10-5-10-5zM2 7l5.09 4.91L12 17l6.91-5.09L2 7z" />
                </svg>
              </div>
              <div>
                <p className="font-semibold text-giz">Patrícia T.</p>
                <p className="text-giz/50 text-sm">"Melhor material de leitura que já usei no 3º ano. Vale cada centavo."</p>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* Chamada final / CTA */}
      <footer className="mt-6 bg-board p-6 text-center">
        <h3
          className="font-display text-xl font-bold text-giz mb-3"
        >
          Pronto para transformar suas aulas?
        </h3>
        <p
          className="text-giz/60 mb-5 max-w-2xl mx-auto"
        >
          Mais de 500 professores já utilizam nossos materiais. Junte-se a
          comunidade e facilite seu planejamento de aula hoje mesmo.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <a
            href={product.checkoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-ink px-6 py-3 text-sm font-bold text-paper transition-colors"
          >
            Comprar por R$ 19,90
          </a>
          <a
            href="/membros"
            className="rounded-full border border-ink/30 px-6 py-3 text-sm font-semibold text-ink transition-colors"
          >
            Experimente grátis
          </a>
        </div>
        <p className="mt-3 text-giz/50 text-sm">
          Frete grátis para área de membros. Pagamento seguro via Kiwify.
        </p>
      </footer>
    </section>
  );
}