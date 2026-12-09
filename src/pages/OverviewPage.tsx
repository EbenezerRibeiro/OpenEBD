import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  ClipboardCheck,
  MessageCircle,
  Package,
  Plus,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  buildWhatsAppUrl,
  calcularTotais,
  formatBRL,
  isNotDeleted,
  isPedidoTotalmenteEntregue,
} from '../domain/business.ts';
import {
  calcularTermometroClasse,
  detectarAlertasEvasao,
  detectarVisitantesParaConversao,
  gerarMensagemEvasao,
} from '../domain/attendance.ts';
import { openExternalUrl } from '../utils/platform.ts';
import { useApp } from '../context/AppContext.tsx';
import type { AppRoute } from '../components/AppShell.tsx';

function getSaudacao(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function OverviewPage({ onNavigate }: { onNavigate: (r: AppRoute) => void }) {
  const { state, trimestreAtivo, updateState } = useApp();

  const totais = useMemo(
    () => calcularTotais(state, trimestreAtivo?.id),
    [state, trimestreAtivo?.id],
  );

  const classesAtivas = useMemo(
    () => state.classes.filter((c) => isNotDeleted(c) && c.ativo),
    [state.classes],
  );

  const pessoasAtivas = useMemo(
    () => state.pessoas.filter((p) => isNotDeleted(p) && p.ativo),
    [state.pessoas],
  );

  const totalAlunos = pessoasAtivas.filter((p) => p.papel === 'aluno').length;
  const totalVisitantes = pessoasAtivas.filter((p) => p.papel === 'visitante').length;

  const alertasEvasao = useMemo(
    () => detectarAlertasEvasao(state, trimestreAtivo?.id, 3),
    [state, trimestreAtivo?.id],
  );

  const visitantesConversao = useMemo(
    () => detectarVisitantesParaConversao(state, 2),
    [state],
  );

  const pedidosPendentesPagamento = useMemo(() => {
    if (!trimestreAtivo) return 0;
    return state.pedidos.filter(
      (p) =>
        p.trimestreId === trimestreAtivo.id &&
        isNotDeleted(p) &&
        (p.statusPagamento === 'Pendente' || p.statusPagamento === 'Parcial'),
    ).length;
  }, [state.pedidos, trimestreAtivo]);

  const pedidosNaoEntregues = useMemo(() => {
    if (!trimestreAtivo) return 0;
    return state.pedidos.filter(
      (p) =>
        p.trimestreId === trimestreAtivo.id &&
        isNotDeleted(p) &&
        p.statusPagamento !== 'Cancelado' &&
        !isPedidoTotalmenteEntregue(p),
    ).length;
  }, [state.pedidos, trimestreAtivo]);

  const termometros = useMemo(() => {
    return classesAtivas
      .map((c) => ({
        id: c.id,
        ...calcularTermometroClasse(state, c.id, trimestreAtivo?.id),
      }))
      .filter((t) => t.matriculados > 0 || t.domingosRegistrados > 0);
  }, [classesAtivas, state, trimestreAtivo?.id]);

  const presencaMediaGeralPct = useMemo(() => {
    const somaMat = termometros.reduce((acc, t) => acc + t.matriculados, 0);
    const somaMed = termometros.reduce((acc, t) => acc + t.mediaPresenca, 0);
    if (somaMat <= 0) return 0;
    return Math.min(100, Math.round((somaMed / somaMat) * 100));
  }, [termometros]);

  const pctEntregue =
    totais.totalRevistas > 0 ? Math.round((totais.entregues / totais.totalRevistas) * 100) : 0;

  const converterVisitante = (pessoaId: string) => {
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      pessoas: prev.pessoas.map((p) =>
        p.id === pessoaId ? { ...p, papel: 'aluno', updatedAt: agora } : p,
      ),
    }));
  };

  const temAlertas =
    alertasEvasao.length > 0 ||
    visitantesConversao.length > 0 ||
    pedidosPendentesPagamento > 0 ||
    pedidosNaoEntregues > 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Saudação & Ações Rápidas */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="font-label text-label-md text-on-surface-variant">
            {getSaudacao()} • {state.igreja.nome || 'Escola Bíblica Dominical'}
          </p>
          <h1 className="font-display text-display-md-mobile md:text-display-lg text-on-surface">
            Visão Geral
          </h1>
        </div>

        <div className="grid grid-cols-2 sm:flex gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('chamada')}
            className="min-h-11 px-4 rounded-full bg-primary text-on-primary font-label text-label-md inline-flex items-center justify-center gap-1.5 hover:bg-on-primary-container active:scale-95 transition-all"
          >
            <ClipboardCheck className="w-4 h-4 shrink-0" /> Fazer chamada
          </button>
          <button
            type="button"
            onClick={() => onNavigate('novo-pedido')}
            className="min-h-11 px-4 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md inline-flex items-center justify-center gap-1.5 hover:bg-surface-container active:scale-95 transition-all"
          >
            <Plus className="w-4 h-4 text-primary shrink-0" /> Novo pedido
          </button>
        </div>
      </header>

      {/* 4 KPIs Executivos da EBD (2x2 no Mobile, 4 cols no Desktop) */}
      <section aria-label="Indicadores da EBD" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col justify-between gap-1.5">
          <span className="font-label text-label-md text-on-surface-variant">Presença média</span>
          <div>
            <span className="font-headline text-headline-md sm:text-headline-lg text-on-surface tabular-nums block">
              {presencaMediaGeralPct}%
            </span>
            <span className="font-body text-label-sm text-on-surface-variant tabular-nums">
              {classesAtivas.length} classes
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col justify-between gap-1.5">
          <span className="font-label text-label-md text-on-surface-variant">Alunos & Visitantes</span>
          <div>
            <span className="font-headline text-headline-md sm:text-headline-lg text-on-surface tabular-nums block">
              {totalAlunos}
            </span>
            <span className="font-label text-label-sm text-success tabular-nums">
              +{totalVisitantes} vis.
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col justify-between gap-1.5">
          <span className="font-label text-label-md text-on-surface-variant">Revistas entregues</span>
          <div>
            <span className="font-headline text-headline-md sm:text-headline-lg text-on-surface tabular-nums block">
              {totais.entregues}/{totais.totalRevistas}
            </span>
            <span className="font-body text-label-sm text-on-surface-variant tabular-nums">
              {pctEntregue}%
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('financeiro')}
          className="text-left rounded-2xl bg-surface-container-lowest border border-outline-variant hover:border-primary/50 px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col justify-between gap-1.5 transition-colors active:scale-[0.98]"
        >
          <span className="font-label text-label-md text-on-surface-variant">Caixa Consolidado</span>
          <div>
            <span
              className={`font-headline text-headline-md sm:text-headline-lg tabular-nums block ${
                totais.saldoTotalConsolidado >= 0 ? 'text-on-surface' : 'text-error'
              }`}
            >
              {formatBRL(totais.saldoTotalConsolidado)}
            </span>
            <span className="font-body text-[11px] leading-tight text-on-surface-variant tabular-nums block mt-0.5">
              Rev. {formatBRL(totais.saldoCaixaRevistas)} · Ger. {formatBRL(totais.saldoCaixaGeral)}
            </span>
          </div>
        </button>
      </section>

      {/* 2 Colunas no Desktop (estilo Stitch): Atenção Pastoral à esquerda + Frequência & Atalhos à direita */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Coluna Esquerda: Central de Atenção Pastoral */}
        <div className="space-y-3">
          <h2 className="font-label text-label-md text-on-surface-variant uppercase tracking-wider px-1">
            Atenção agora (Cuidado Pastoral & Operação)
          </h2>

          {!temAlertas ? (
            <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant p-6 text-center font-body text-body-md text-on-surface-variant">
              Tudo em dia! Nenhuma pendência de evasão, visitante ou entrega no momento.
            </div>
          ) : (
            <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant divide-y divide-outline-variant overflow-hidden">
              {/* Pendências de Pedidos */}
              {(pedidosPendentesPagamento > 0 || pedidosNaoEntregues > 0) && (
                <div className="px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-xl bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                      <Package className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="font-title text-title-md text-on-surface">
                        Pendências de Revistas
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {pedidosPendentesPagamento} aguardando pagamento ({formatBRL(totais.pendente)}) ·{' '}
                        {pedidosNaoEntregues} com entrega em aberto
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('dashboard')}
                    className="min-h-9 px-4 rounded-full border border-outline-variant font-label text-label-md text-primary hover:bg-primary-container/50 inline-flex items-center gap-1 self-start sm:self-auto shrink-0"
                  >
                    Ver pedidos <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Visitantes para acolher/converter */}
              {visitantesConversao.map((v) => (
                <div
                  key={v.pessoa.id}
                  className="px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="font-title text-title-md text-on-surface">
                        Visitante recorrente: {v.pessoa.nome}
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Classe {v.classeNome} • {v.presencas} domingos presentes — pronto para matricular
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => converterVisitante(v.pessoa.id)}
                    className="min-h-9 px-4 rounded-full bg-success text-on-success font-label text-label-md self-start sm:self-auto shrink-0"
                  >
                    Converter
                  </button>
                </div>
              ))}

              {/* Alerta de Evasão (3+ faltas) */}
              {alertasEvasao.map((a) => (
                <div
                  key={a.pessoa.id}
                  className="px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-xl bg-error-container text-on-error-container flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="font-title text-title-md text-on-surface">
                        Acompanhar ausência: {a.pessoa.nome}
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {a.classeNome} • {a.faltasConsecutivas} faltas seguidas sem justificativa
                        {a.responsavelNome ? ` (Resp.: ${a.responsavelNome})` : ''}
                      </p>
                    </div>
                  </div>
                  {a.whatsappEfetivo && (
                    <button
                      type="button"
                      onClick={() =>
                        void openExternalUrl(
                          buildWhatsAppUrl(
                            a.whatsappEfetivo,
                            gerarMensagemEvasao(a.pessoa.nome, state.igreja.nome),
                          ),
                        )
                      }
                      className="min-h-9 px-4 rounded-full bg-success text-on-success font-label text-label-md inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0"
                    >
                      <MessageCircle className="w-4 h-4" /> Carinho WhatsApp
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Coluna Direita: Frequência por Classe + Atalhos */}
        <div className="space-y-4">
          <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-on-surface">
                Frequência por Classe
              </h2>
              <span className="font-label text-label-sm text-on-surface-variant">
                Média de presença
              </span>
            </div>

            {termometros.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant py-4">
                Cadastre alunos e faça a primeira chamada para ver o termômetro por classe.
              </p>
            ) : (
              <div className="space-y-3">
                {termometros.map((t) => {
                  const pct =
                    t.matriculados > 0
                      ? Math.min(100, Math.round((t.mediaPresenca / t.matriculados) * 100))
                      : 0;
                  return (
                    <div key={t.id} className="space-y-1">
                      <div className="flex items-center justify-between text-body-sm">
                        <span className="font-label text-on-surface">{t.classeNome}</span>
                        <span className="font-mono text-label-md text-on-surface-variant tabular-nums">
                          {t.mediaPresenca}/{t.matriculados} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-surface-container overflow-hidden">
                        <div
                          className="h-full rounded-full bg-apple-blue transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onNavigate('pessoas')}
              className="min-h-11 px-3 rounded-xl bg-surface-container-low hover:bg-surface-container border border-outline-variant flex items-center justify-between gap-2 font-label text-label-sm text-on-surface transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <UserPlus className="w-4 h-4 text-primary shrink-0" /> Cadastrar
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-outline shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('financeiro')}
              className="min-h-11 px-3 rounded-xl bg-surface-container-low hover:bg-surface-container border border-outline-variant flex items-center justify-between gap-2 font-label text-label-sm text-on-surface transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Calculator className="w-4 h-4 text-primary shrink-0" /> Finanças
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-outline shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('backup')}
              className="min-h-11 px-3 rounded-xl bg-surface-container-low hover:bg-surface-container border border-outline-variant flex items-center justify-between gap-2 font-label text-label-sm text-on-surface transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Users className="w-4 h-4 text-primary shrink-0" /> Equipe
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-outline shrink-0" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
