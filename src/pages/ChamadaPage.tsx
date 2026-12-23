import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  BookOpenText,
  Calendar,
  Check,
  Copy,
  Lock,
  MessageCircle,
  Save,
  Send,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  buildWhatsAppUrl,
  createId,
  formatDataBR,
  isNotDeleted,
} from '../domain/business.ts';
import {
  MOTIVOS_JUSTIFICATIVA,
  calcularRelatorioDominical,
  criarPessoa,
  detectarAlertasEvasao,
  detectarVisitantesParaConversao,
  gerarMensagemEvasao,
  gerarTextoRelatorioDominical,
  getDomingoAtualISO,
  getRevistasPendentesParaPessoa,
  upsertChamada,
} from '../domain/attendance.ts';
import { exportarMicroPacoteDomingo } from '../domain/sync.ts';
import {
  copyTextToClipboard,
  exportOrShareJson,
  openExternalUrl,
} from '../utils/platform.ts';
import { useApp } from '../context/AppContext.tsx';
import { vibrar } from '../utils/vibrar.ts';
import type { AppRoute } from '../components/AppShell.tsx';
import type { PerfilAcesso } from './WelcomeProfilePage.tsx';

function getHojeLocalISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getLabelPapelChamada(papel: string): string {
  switch (papel) {
    case 'professor':
      return 'Professor(a)';
    case 'visitante':
      return 'Visitante';
    case 'nao_matriculado':
      return 'Não matriculado';
    default:
      return 'Aluno';
  }
}

export function ChamadaPage({
  onNavigate,
  lockedClasseId,
  perfil = 'secretaria',
}: {
  onNavigate: (r: AppRoute) => void;
  lockedClasseId?: string | null;
  perfil?: PerfilAcesso;
}) {
  const { state, trimestreAtivo, updateState } = useApp();
  const hojeISO = getHojeLocalISO();
  const isProfessor = perfil === 'professor';
  const [dataDomingo, setDataDomingo] = useState(() =>
    perfil === 'professor' ? getHojeLocalISO() : getDomingoAtualISO(),
  );
  const somenteLeitura = isProfessor && dataDomingo !== hojeISO;
  const classesAtivas = useMemo(
    () => state.classes.filter((c) => isNotDeleted(c) && c.ativo),
    [state.classes],
  );
  const [classeId, setClasseId] = useState<string>(
    () => lockedClasseId || classesAtivas[0]?.id || '',
  );

  // Registro rápido: Visitante ou Não matriculado
  const [tipoRapido, setTipoRapido] = useState<'visitante' | 'nao_matriculado'>('visitante');
  const [visNome, setVisNome] = useState('');
  const [visWhatsapp, setVisWhatsapp] = useState('');
  const [chamadaSalva, setChamadaSalva] = useState(false);
  const [copiadoResumo, setCopiadoResumo] = useState(false);
  const [pacoteFeedback, setPacoteFeedback] = useState('');

  useEffect(() => {
    if (lockedClasseId) {
      setClasseId(lockedClasseId);
    } else if (
      classesAtivas.length > 0 &&
      (!classeId || !classesAtivas.some((c) => c.id === classeId))
    ) {
      setClasseId(classesAtivas[0]!.id);
    }
  }, [lockedClasseId, classeId, classesAtivas]);

  const pessoasDaClasse = useMemo(() => {
    if (!classeId) return [];
    const ordem: Record<string, number> = {
      professor: 0,
      aluno: 1,
      nao_matriculado: 2,
      visitante: 3,
    };
    return state.pessoas
      .filter((p) => {
        if (!isNotDeleted(p) || !p.ativo) return false;
        const turmaChamada =
          p.papel === 'professor' && p.classeLecionaId ? p.classeLecionaId : p.classeId;
        return turmaChamada === classeId;
      })
      .sort((a, b) => (ordem[a.papel] ?? 9) - (ordem[b.papel] ?? 9) || a.nome.localeCompare(b.nome));
  }, [state.pessoas, classeId]);

  const ofertaAtual = useMemo(() => {
    if (!trimestreAtivo || !classeId) return 0;
    return (
      state.ofertas.find(
        (o) =>
          isNotDeleted(o) &&
          o.trimestreId === trimestreAtivo.id &&
          o.dataDomingo === dataDomingo &&
          o.classeId === classeId,
      )?.valor ?? 0
    );
  }, [state.ofertas, trimestreAtivo, dataDomingo, classeId]);

  const relatorio = useMemo(() => {
    if (!trimestreAtivo) return null;
    return calcularRelatorioDominical(state, trimestreAtivo.id, dataDomingo);
  }, [state, trimestreAtivo, dataDomingo]);

  const resumoClasseAtual = useMemo(() => {
    return relatorio?.porClasse.find((c) => c.classeId === classeId) ?? null;
  }, [relatorio, classeId]);

  const datasComHistorico = useMemo(() => {
    if (!trimestreAtivo) return [];
    const datas = new Set<string>();
    for (const ch of state.chamadas) {
      if (
        isNotDeleted(ch) &&
        ch.trimestreId === trimestreAtivo.id &&
        (!classeId || ch.classeId === classeId)
      ) {
        datas.add(ch.dataDomingo);
      }
    }
    for (const ofr of state.ofertas) {
      if (
        isNotDeleted(ofr) &&
        ofr.trimestreId === trimestreAtivo.id &&
        (!classeId || ofr.classeId === classeId)
      ) {
        datas.add(ofr.dataDomingo);
      }
    }
    return Array.from(datas).sort((a, b) => b.localeCompare(a));
  }, [state.chamadas, state.ofertas, trimestreAtivo, classeId]);

  const alertasEvasao = useMemo(() => {
    const todos = detectarAlertasEvasao(state, trimestreAtivo?.id, 3);
    return lockedClasseId ? todos.filter((a) => a.pessoa.classeId === lockedClasseId) : todos;
  }, [state, trimestreAtivo?.id, lockedClasseId]);

  const visitantesConversao = useMemo(() => {
    const todos = detectarVisitantesParaConversao(state, 2);
    return lockedClasseId ? todos.filter((v) => v.pessoa.classeId === lockedClasseId) : todos;
  }, [state, lockedClasseId]);

  if (!trimestreAtivo) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-8 text-center">
        <p className="font-body text-body-md text-on-surface-variant mb-4">
          Ative um trimestre antes de registrar a chamada de domingo.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('configuracao')}
          className="min-h-11 px-6 rounded-full bg-primary text-on-primary font-label text-label-lg"
        >
          Configurar Trimestre
        </button>
      </div>
    );
  }

  if (classesAtivas.length === 0) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-8 text-center">
        <p className="font-body text-body-md text-on-surface-variant mb-4">
          Nenhuma classe cadastrada ainda. Cadastre as classes e alunos em Pessoas & Classes.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('pessoas')}
          className="min-h-11 px-6 rounded-full bg-primary text-on-primary font-label text-label-lg"
        >
          Ir para Pessoas & Classes
        </button>
      </div>
    );
  }

  const classeAtualNome =
    classesAtivas.find((c) => c.id === classeId)?.nome ?? 'Classe';

  const getRegistro = (pessoaId: string) =>
    state.chamadas.find(
      (c) =>
        isNotDeleted(c) &&
        c.trimestreId === trimestreAtivo.id &&
        c.dataDomingo === dataDomingo &&
        c.classeId === classeId &&
        c.pessoaId === pessoaId,
    );

  const setStatusPresenca = (pessoaId: string, status: 'presente' | 'falta' | 'justificado') => {
    if (somenteLeitura) return;
    vibrar();
    const atual = getRegistro(pessoaId);
    void updateState((prev) => ({
      ...prev,
      chamadas: upsertChamada(prev.chamadas, {
        trimestreId: trimestreAtivo.id,
        dataDomingo,
        classeId,
        pessoaId,
        presente: status === 'presente',
        trouxeBiblia: status === 'presente' ? (atual?.trouxeBiblia ?? false) : false,
        trouxeRevista: status === 'presente' ? (atual?.trouxeRevista ?? false) : false,
        justificado: status === 'justificado',
        justificativa: status === 'justificado' ? (atual?.justificativa || 'Doente') : undefined,
      }),
    }));
  };

  const alternarStatusMobile = (pessoaId: string, atual: 'presente' | 'falta' | 'justificado') => {
    const proximo =
      atual === 'presente' ? 'falta' : atual === 'falta' ? 'justificado' : 'presente';
    setStatusPresenca(pessoaId, proximo);
  };

  const toggleItem = (pessoaId: string, campo: 'trouxeBiblia' | 'trouxeRevista') => {
    if (somenteLeitura) return;
    vibrar();
    const atual = getRegistro(pessoaId);
    const nextPresente = atual?.presente ?? true;
    const nextBiblia =
      campo === 'trouxeBiblia' ? !(atual?.trouxeBiblia ?? false) : (atual?.trouxeBiblia ?? false);
    const nextRevista =
      campo === 'trouxeRevista'
        ? !(atual?.trouxeRevista ?? false)
        : (atual?.trouxeRevista ?? false);

    void updateState((prev) => ({
      ...prev,
      chamadas: upsertChamada(prev.chamadas, {
        trimestreId: trimestreAtivo.id,
        dataDomingo,
        classeId,
        pessoaId,
        presente: nextPresente,
        trouxeBiblia: nextBiblia,
        trouxeRevista: nextRevista,
        justificado: false,
        justificativa: undefined,
      }),
    }));
  };

  const setMotivoJustificativa = (pessoaId: string, motivo: string) => {
    if (somenteLeitura) return;
    void updateState((prev) => ({
      ...prev,
      chamadas: upsertChamada(prev.chamadas, {
        trimestreId: trimestreAtivo.id,
        dataDomingo,
        classeId,
        pessoaId,
        presente: false,
        trouxeBiblia: false,
        trouxeRevista: false,
        justificado: true,
        justificativa: motivo,
      }),
    }));
  };

  const salvarOferta = (valorStr: string) => {
    if (somenteLeitura) return;
    const valor = Math.max(0, Number(valorStr.replace(',', '.')) || 0);
    const agora = new Date().toISOString();
    void updateState((prev) => {
      const idx = prev.ofertas.findIndex(
        (o) =>
          isNotDeleted(o) &&
          o.trimestreId === trimestreAtivo.id &&
          o.dataDomingo === dataDomingo &&
          o.classeId === classeId,
      );
      if (idx >= 0) {
        return {
          ...prev,
          ofertas: prev.ofertas.map((o, i) =>
            i === idx ? { ...o, valor, updatedAt: agora } : o,
          ),
        };
      }
      return {
        ...prev,
        ofertas: [
          ...prev.ofertas,
          {
            id: createId(),
            trimestreId: trimestreAtivo.id,
            dataDomingo,
            classeId,
            valor,
            updatedAt: agora,
          },
        ],
      };
    });
  };

  const entregarRevistaNaChamada = (pedidoId: string, itemId: string) => {
    vibrar();
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      pedidos: prev.pedidos.map((ped) =>
        ped.id === pedidoId
          ? {
              ...ped,
              atualizadoEm: agora,
              itens: ped.itens.map((it) =>
                it.id === itemId ? { ...it, entregue: true } : it,
              ),
            }
          : ped,
      ),
    }));
  };

  const adicionarPessoaRapida = async (e: React.FormEvent) => {
    e.preventDefault();
    if (somenteLeitura || !classeId) return;
    const qtdExistenteMesmoTipo = pessoasDaClasse.filter((p) => p.papel === tipoRapido).length;
    const nomeFinal =
      visNome.trim() ||
      `${tipoRapido === 'visitante' ? 'Visitante' : 'Não matriculado'} ${qtdExistenteMesmoTipo + 1}`;
    const novo = criarPessoa({
      nome: nomeFinal,
      whatsapp: visWhatsapp,
      classeId,
      papel: tipoRapido,
    });
    await updateState((prev) => ({
      ...prev,
      pessoas: [...prev.pessoas, novo],
      chamadas: upsertChamada(prev.chamadas, {
        trimestreId: trimestreAtivo.id,
        dataDomingo,
        classeId,
        pessoaId: novo.id,
        presente: true,
        trouxeBiblia: false,
        trouxeRevista: false,
      }),
    }));
    setVisNome('');
    setVisWhatsapp('');
  };

  const converterEmAluno = (pessoaId: string) => {
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      pessoas: prev.pessoas.map((p) =>
        p.id === pessoaId ? { ...p, papel: 'aluno', updatedAt: agora } : p,
      ),
    }));
  };

  const handleConfirmarSalvamento = () => {
    vibrar('sucesso');
    setChamadaSalva(true);
    setTimeout(() => setChamadaSalva(false), 2200);
  };

  const copiarResumoWhatsApp = async () => {
    if (!relatorio) return;
    const texto = gerarTextoRelatorioDominical(
      relatorio,
      state.igreja.nome,
      trimestreAtivo.nome,
    );
    const ok = await copyTextToClipboard(texto);
    if (ok) {
      setCopiadoResumo(true);
      setTimeout(() => setCopiadoResumo(false), 2500);
    }
  };

  const baixarMicroPacote = async () => {
    const json = exportarMicroPacoteDomingo(
      state,
      trimestreAtivo.id,
      dataDomingo,
      classeId || undefined,
    );
    const modo = await exportOrShareJson(
      `chamada-${dataDomingo}.json`,
      json,
      `Chamada OpenEBD ${dataDomingo}`,
    );
    setPacoteFeedback(
      modo === 'shared'
        ? 'Compartilhado!'
        : modo === 'downloaded'
          ? 'Exportado!'
          : 'JSON copiado!',
    );
    setTimeout(() => setPacoteFeedback(''), 2500);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header limpo estilo Stitch */}
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="font-display text-display-lg text-on-surface">
            Chamada de Domingo
          </h1>
          <p className="hidden md:block font-body text-body-md text-on-surface-variant mt-0.5">
            Registro rápido de presença, bíblias, revistas e oferta por classe
          </p>
        </div>

        <div className="grid grid-cols-2 md:flex items-center gap-2.5">
          {!lockedClasseId && (
            <select
              aria-label="Selecionar classe"
              value={classeId}
              onChange={(e) => setClasseId(e.target.value)}
              className="min-h-11 md:min-h-10 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest font-label text-label-md md:text-label-lg text-on-surface truncate"
            >
              {classesAtivas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          )}

          <input
            type="date"
            aria-label="Data do domingo"
            value={dataDomingo}
            onChange={(e) => setDataDomingo(e.target.value)}
            className={`w-full md:w-auto min-h-11 md:min-h-10 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest font-label text-label-md text-on-surface tabular-nums ${
              lockedClasseId ? 'col-span-2 md:w-auto' : ''
            }`}
          />
        </div>
      </header>

      {/* Histórico rápido de chamadas feitas em outros dias */}
      {datasComHistorico.length > 0 && (
        <section
          aria-label="Histórico de datas com chamada"
          className="flex items-center gap-2 overflow-x-auto pb-0.5"
        >
          <span className="inline-flex items-center gap-1 font-label text-label-sm text-on-surface-variant shrink-0">
            <Calendar className="w-3.5 h-3.5" /> Histórico:
          </span>
          {isProfessor && dataDomingo !== hojeISO && (
            <button
              type="button"
              onClick={() => setDataDomingo(hojeISO)}
              className="min-h-11 md:min-h-0 px-3 py-1 rounded-full bg-primary-container text-primary font-label text-label-sm whitespace-nowrap shrink-0 hover:opacity-90"
            >
              Hoje ({formatDataBR(hojeISO).slice(0, 5)})
            </button>
          )}
          {datasComHistorico.slice(0, 12).map((dt) => {
            const selecionada = dt === dataDomingo;
            return (
              <button
                key={dt}
                type="button"
                onClick={() => setDataDomingo(dt)}
                className={`min-h-11 md:min-h-0 px-3.5 md:px-3 py-1 rounded-full font-label text-label-sm border whitespace-nowrap shrink-0 tabular-nums transition-colors ${
                  selecionada
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:bg-surface-container'
                }`}
              >
                {formatDataBR(dt).slice(0, 5)}
                {dt === hojeISO ? ' (Hoje)' : ''}
              </button>
            );
          })}
        </section>
      )}

      {/* Aviso de Somente Leitura para Professor em datas anteriores */}
      {somenteLeitura && (
        <div className="rounded-xl border border-warning/35 bg-warning-container/45 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 text-on-warning-container">
            <Lock className="w-4 h-4 shrink-0" />
            <p className="font-label text-label-md">
              Visualizando histórico de <strong>{formatDataBR(dataDomingo)}</strong> (somente leitura). Professores só podem alterar a chamada no próprio dia.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDataDomingo(hojeISO)}
            className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-on-surface shrink-0"
          >
            Voltar para hoje
          </button>
        </div>
      )}

      {/* Layout Principal 2 Colunas no Desktop (8 cols Lista | 4 cols Resumo + Ações) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        {/* Coluna Esquerda (8 cols): Lista de Chamada com cabeçalho de colunas (fiel ao Stitch) */}
        <section
          aria-label="Lista de Chamada"
          className="lg:col-span-8 bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden"
        >
          {/* Desktop Card Header */}
          <div className="hidden md:flex px-5 py-3.5 border-b border-outline-variant items-center justify-between bg-surface-container-low/40">
            <div className="flex items-center gap-2">
              <h2 className="font-title text-title-md text-on-surface">
                Lista de Chamada — {classeAtualNome}
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label text-label-sm tabular-nums">
                {pessoasDaClasse.length} {pessoasDaClasse.length === 1 ? 'registro' : 'registros'}
              </span>
            </div>
          </div>

          {/* Cabeçalho das colunas: Nome | Bíblia | Revista | Status (igual ao Stitch Mobile e Desktop!) */}
          {pessoasDaClasse.length > 0 && (
            <div className="px-3.5 md:px-5 py-2 border-b border-outline-variant/60 bg-surface-container-low/70 flex items-center justify-between gap-2 text-on-surface-variant font-label text-label-sm">
              <span>Nome</span>
              <div className="flex items-center gap-1.5 md:gap-2.5 shrink-0">
                <span className="w-11 md:w-8 text-center">Bíblia</span>
                <span className="w-11 md:w-8 text-center">Revista</span>
                <span className="w-20 md:w-[158px] text-center">Status</span>
              </div>
            </div>
          )}

          {pessoasDaClasse.length === 0 ? (
            <div className="p-8 text-center font-body text-body-md text-on-surface-variant">
              Nenhuma pessoa cadastrada nesta classe ainda. Registre visitantes ou não matriculados abaixo, ou cadastre alunos em <strong>Pessoas & Classes</strong>.
            </div>
          ) : (
            <div className="divide-y divide-outline-variant/60">
              {pessoasDaClasse.map((pessoa) => {
                const reg = getRegistro(pessoa.id);
                const presente = reg?.presente ?? false;
                const biblia = reg?.trouxeBiblia ?? false;
                const revista = reg?.trouxeRevista ?? false;
                const justificado = !presente && (reg?.justificado ?? false);
                const statusAtual: 'presente' | 'falta' | 'justificado' = presente
                  ? 'presente'
                  : justificado
                    ? 'justificado'
                    : 'falta';
                const pendentes = getRevistasPendentesParaPessoa(
                  state,
                  trimestreAtivo.id,
                  pessoa.id,
                );

                return (
                  <div
                    key={pessoa.id}
                    className="px-3.5 py-3 md:px-5 md:py-3.5 hover:bg-surface-container-low/30 transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 md:gap-4">
                      {/* Nome + Papel + Badge Entregar revista */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-title text-body-md md:text-title-md text-on-surface min-w-0 break-words md:truncate">
                            {pessoa.nome}
                          </span>
                          {pendentes.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                entregarRevistaNaChamada(
                                  pendentes[0]!.pedidoId,
                                  pendentes[0]!.itemId,
                                )
                              }
                              title="Toque para marcar revista como entregue"
                              className="inline-flex items-center gap-1 min-h-9 md:min-h-0 whitespace-nowrap px-2.5 md:px-2 py-0.5 rounded-full bg-primary-container/60 text-primary font-label text-label-sm hover:bg-primary-container active:scale-95 transition-all"
                            >
                              Entregar revista<span className="hidden md:inline"> ✓</span>
                            </button>
                          )}
                        </div>
                        <span className="font-body text-label-sm md:text-body-sm text-on-surface-variant block mt-0.5">
                          {getLabelPapelChamada(pessoa.papel)}
                          {pessoa.papel === 'professor' &&
                            pessoa.classeLecionaId &&
                            pessoa.classeLecionaId !== pessoa.classeId && (
                              <>
                                {' · '}
                                Membro de{' '}
                                {state.classes.find((c) => c.id === pessoa.classeId)?.nome ?? 'outra turma'}
                              </>
                            )}
                        </span>
                      </div>

                      {/* Controles: Bíblia + Revista + Status */}
                      <div
                        className={`flex items-center gap-1.5 md:gap-2.5 shrink-0 ${
                          somenteLeitura ? 'opacity-65 pointer-events-none' : ''
                        }`}
                      >
                        <button
                          type="button"
                          title="Trouxe Bíblia"
                          aria-label={`Bíblia - ${pessoa.nome}`}
                          onClick={() => toggleItem(pessoa.id, 'trouxeBiblia')}
                          className={`w-11 h-11 md:w-8 md:h-8 rounded-lg flex items-center justify-center transition-colors active:scale-95 ${
                            biblia
                              ? 'bg-primary-container/60 border border-primary/30 text-primary'
                              : 'bg-surface-container border border-outline-variant/60 text-on-surface-variant'
                          }`}
                        >
                          <BookOpen className="w-5 h-5 md:w-[18px] md:h-[18px]" />
                        </button>

                        <button
                          type="button"
                          title="Trouxe Revista"
                          aria-label={`Revista - ${pessoa.nome}`}
                          onClick={() => toggleItem(pessoa.id, 'trouxeRevista')}
                          className={`w-11 h-11 md:w-8 md:h-8 rounded-lg flex items-center justify-center transition-colors active:scale-95 ${
                            revista
                              ? 'bg-primary-container/60 border border-primary/30 text-primary'
                              : 'bg-surface-container border border-outline-variant/60 text-on-surface-variant'
                          }`}
                        >
                          <BookOpenText className="w-5 h-5 md:w-[18px] md:h-[18px]" />
                        </button>

                        {/* Mobile: 1 botão pill rotativo (Presente -> Falta -> Just.) igual ao Stitch Mobile! */}
                        <button
                          type="button"
                          onClick={() => alternarStatusMobile(pessoa.id, statusAtual)}
                          className={`md:hidden w-20 h-11 px-2 rounded-full font-label text-label-md text-center active:scale-95 transition-all ${
                            statusAtual === 'presente'
                              ? 'bg-success-container text-on-success-container font-semibold'
                              : statusAtual === 'justificado'
                                ? 'bg-warning-container text-on-warning-container font-semibold'
                                : 'bg-error-container text-on-error-container font-semibold'
                          }`}
                        >
                          {statusAtual === 'presente'
                            ? 'Presente'
                            : statusAtual === 'justificado'
                              ? 'Just.'
                              : 'Falta'}
                        </button>

                        {/* Desktop: Segmented 3 opções (Presente | Falta | Just.) igual ao Stitch Desktop! */}
                        <div className="hidden md:inline-flex rounded-lg bg-surface-container-low p-0.5 border border-outline-variant/60">
                          <button
                            type="button"
                            onClick={() => setStatusPresenca(pessoa.id, 'presente')}
                            className={`px-2.5 py-1 rounded-md font-label text-label-md transition-colors ${
                              statusAtual === 'presente'
                                ? 'bg-success-container text-on-success-container font-semibold'
                                : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            Presente
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatusPresenca(pessoa.id, 'falta')}
                            className={`px-2.5 py-1 rounded-md font-label text-label-md transition-colors ${
                              statusAtual === 'falta'
                                ? 'bg-error-container text-on-error-container font-semibold'
                                : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            Falta
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatusPresenca(pessoa.id, 'justificado')}
                            className={`px-2.5 py-1 rounded-md font-label text-label-md transition-colors ${
                              statusAtual === 'justificado'
                                ? 'bg-warning-container text-on-warning-container font-semibold'
                                : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            Just.
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Motivo da justificativa */}
                    {justificado && (
                      <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg bg-warning-container/35 border border-warning/30">
                        <span className="font-label text-label-sm text-on-warning-container mr-1">
                          Motivo:
                        </span>
                        {MOTIVOS_JUSTIFICATIVA.map((motivo) => (
                          <button
                            key={motivo}
                            type="button"
                            onClick={() => setMotivoJustificativa(pessoa.id, motivo)}
                            className={`min-h-11 md:min-h-7 px-3.5 md:px-2.5 rounded-full font-label text-label-sm border transition-colors ${
                              reg?.justificativa === motivo
                                ? 'bg-warning text-on-warning border-warning'
                                : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                            }`}
                          >
                            {motivo}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Coluna Direita (4 cols Desktop / Empilhado abaixo da Lista no Mobile — fiel ao Stitch) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-4">
          {/* Mobile: Resumo 5 colunas (Presentes | Visitantes | Não matric. | Bíblias | Revistas) + Card Oferta separado */}
          {resumoClasseAtual && (
            <>
              <section
                aria-label="Resumo do Domingo"
                className="lg:hidden bg-surface-container-lowest rounded-xl border border-outline-variant p-3"
              >
                <div className="grid grid-cols-5 divide-x divide-outline-variant/60 text-center">
                  <div className="px-1">
                    <p className="font-label text-label-sm text-on-surface-variant">Presentes</p>
                    <p className="font-title text-title-md text-on-surface mt-0.5 tabular-nums">
                      {resumoClasseAtual.presentes}/{resumoClasseAtual.matriculados}
                    </p>
                  </div>
                  <div className="px-1">
                    <p className="font-label text-label-sm text-on-surface-variant">Visitantes</p>
                    <p className="font-title text-title-md text-on-surface mt-0.5 tabular-nums">
                      {resumoClasseAtual.visitantes}
                    </p>
                  </div>
                  <div className="px-1">
                    <p className="font-label text-label-sm text-on-surface-variant truncate">
                      Não matric.
                    </p>
                    <p className="font-title text-title-md text-primary mt-0.5 tabular-nums">
                      {resumoClasseAtual.naoMatriculados}
                    </p>
                  </div>
                  <div className="px-1">
                    <p className="font-label text-label-sm text-on-surface-variant">Bíblias</p>
                    <p className="font-title text-title-md text-on-surface mt-0.5 tabular-nums">
                      {resumoClasseAtual.biblias}
                    </p>
                  </div>
                  <div className="px-1">
                    <p className="font-label text-label-sm text-on-surface-variant">Revistas</p>
                    <p className="font-title text-title-md text-on-surface mt-0.5 tabular-nums">
                      {resumoClasseAtual.revistas}
                    </p>
                  </div>
                </div>
              </section>

              <section
                aria-label="Oferta da Classe"
                className="lg:hidden bg-surface-container-lowest rounded-xl border border-outline-variant px-4 py-3 flex items-center justify-between gap-3"
              >
                <label
                  htmlFor="oferta-mobile"
                  className="font-label text-label-md text-on-surface-variant"
                >
                  Oferta da Classe (R$)
                </label>
                <input
                  id="oferta-mobile"
                  key={`mob-${dataDomingo}-${classeId}`}
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  disabled={somenteLeitura}
                  defaultValue={ofertaAtual > 0 ? ofertaAtual.toFixed(2) : ''}
                  placeholder="0,00"
                  onBlur={(e) => salvarOferta(e.target.value)}
                  className="w-28 text-right px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-container-low font-title text-title-md text-primary tabular-nums disabled:opacity-60"
                />
              </section>

              {/* Desktop: Card Resumo do Domingo com 2x2 + Não matriculados + Oferta */}
              <div className="hidden lg:block bg-surface-container-lowest rounded-xl border border-outline-variant p-4">
                <h2 className="font-title text-title-md text-on-surface mb-3">Resumo do Domingo</h2>
                <div className="grid grid-cols-2 gap-2.5 mb-4">
                  <div className="p-3 rounded-lg bg-surface-container-low/70 border border-outline-variant/40">
                    <span className="font-label text-label-md text-on-surface-variant block">
                      Presentes
                    </span>
                    <span className="font-headline text-headline-sm text-on-surface mt-0.5 block tabular-nums">
                      {resumoClasseAtual.presentes}/{resumoClasseAtual.matriculados}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low/70 border border-outline-variant/40">
                    <span className="font-label text-label-md text-on-surface-variant block">
                      Visitantes
                    </span>
                    <span className="font-headline text-headline-sm text-on-surface mt-0.5 block tabular-nums">
                      {resumoClasseAtual.visitantes}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low/70 border border-outline-variant/40">
                    <span className="font-label text-label-md text-on-surface-variant block">
                      Bíblias
                    </span>
                    <span className="font-headline text-headline-sm text-on-surface mt-0.5 block tabular-nums">
                      {resumoClasseAtual.biblias}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low/70 border border-outline-variant/40">
                    <span className="font-label text-label-md text-on-surface-variant block">
                      Revistas
                    </span>
                    <span className="font-headline text-headline-sm text-on-surface mt-0.5 block tabular-nums">
                      {resumoClasseAtual.revistas}
                    </span>
                  </div>
                  <div className="col-span-2 p-3 rounded-lg bg-surface-container-low/70 border border-outline-variant/40 flex items-center justify-between">
                    <span className="font-label text-label-md text-on-surface-variant">
                      Não matriculados
                    </span>
                    <span className="font-headline text-headline-sm text-primary tabular-nums">
                      {resumoClasseAtual.naoMatriculados}
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="oferta-desktop"
                    className="font-label text-label-md text-on-surface-variant block mb-1.5"
                  >
                    Oferta da Classe (R$)
                  </label>
                  <input
                    id="oferta-desktop"
                    key={`desk-${dataDomingo}-${classeId}`}
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    disabled={somenteLeitura}
                    defaultValue={ofertaAtual > 0 ? ofertaAtual.toFixed(2) : ''}
                    placeholder="0,00"
                    onBlur={(e) => salvarOferta(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 font-title text-title-md text-on-surface tabular-nums disabled:opacity-60"
                  />
                </div>
              </div>
            </>
          )}

          {/* Card: + Visitante ou Não matriculado (oculto em modo somente leitura) */}
          {!somenteLeitura && (
          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-4">
            <h3 className="font-title text-title-md text-on-surface mb-3">
              + Visitante ou Não matriculado
            </h3>
            <form onSubmit={(e) => void adicionarPessoaRapida(e)} className="space-y-2.5">
              <div className="grid grid-cols-2 rounded-lg bg-surface-container-low p-0.5 border border-outline-variant/60">
                <button
                  type="button"
                  onClick={() => setTipoRapido('visitante')}
                  className={`py-1.5 px-2.5 rounded-md font-label text-label-md transition-colors ${
                    tipoRapido === 'visitante'
                      ? 'bg-surface-container-lowest text-on-surface font-semibold shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Visitante
                </button>
                <button
                  type="button"
                  onClick={() => setTipoRapido('nao_matriculado')}
                  className={`py-1.5 px-2.5 rounded-md font-label text-label-md transition-colors ${
                    tipoRapido === 'nao_matriculado'
                      ? 'bg-surface-container-lowest text-on-surface font-semibold shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Não matriculado
                </button>
              </div>

              <input
                type="text"
                value={visNome}
                autoCapitalize="words"
                onChange={(e) => setVisNome(e.target.value)}
                placeholder={
                  tipoRapido === 'visitante'
                    ? 'Nome (opcional — vazio adiciona rápido)'
                    : 'Nome do membro (opcional)'
                }
                className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 font-body text-body-md text-on-surface"
              />
              <input
                type="tel"
                value={visWhatsapp}
                onChange={(e) => setVisWhatsapp(e.target.value)}
                placeholder="WhatsApp (opcional)"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 font-body text-body-md text-on-surface"
              />
              <button
                type="submit"
                className="w-full py-2 px-3 rounded-lg bg-surface-container-low hover:bg-surface-container border border-outline-variant font-label text-label-lg text-on-surface inline-flex items-center justify-center gap-1.5 transition-colors active:scale-95"
              >
                <UserPlus className="w-4 h-4 text-primary" />
                {visNome.trim()
                  ? 'Adicionar'
                  : tipoRapido === 'visitante'
                    ? '+1 Visitante'
                    : '+1 Não matriculado'}
              </button>
            </form>
          </div>
          )}

          {/* Card: Atenção Pastoral (Evasão e Conversão) */}
          {(alertasEvasao.length > 0 || visitantesConversao.length > 0) && (
            <div className="space-y-3">
              {alertasEvasao.slice(0, 3).map((a) => (
                <div
                  key={a.pessoa.id}
                  className="bg-warning-container/40 rounded-xl border border-warning/25 p-4 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <span className="font-label text-label-sm text-on-warning-container flex items-center gap-1 mb-0.5">
                      <AlertTriangle className="w-3.5 h-3.5" /> Atenção Pastoral
                    </span>
                    <p className="font-body text-body-md text-on-surface font-medium truncate">
                      {a.pessoa.nome} · {a.faltasConsecutivas} faltas seguidas
                    </p>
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
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant font-label text-label-md text-success hover:bg-success-container/30 transition-colors shrink-0"
                    >
                      <MessageCircle className="w-4 h-4" /> WhatsApp
                    </button>
                  )}
                </div>
              ))}

              {visitantesConversao.length > 0 && (
                <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-4 space-y-2">
                  <span className="font-label text-label-sm text-primary flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5" /> Prontos p/ Matrícula
                  </span>
                  <div className="divide-y divide-outline-variant/60">
                    {visitantesConversao.slice(0, 3).map((v) => (
                      <div
                        key={v.pessoa.id}
                        className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-label text-label-md text-on-surface truncate">
                            {v.pessoa.nome}
                          </p>
                          <p className="font-body text-label-sm text-on-surface-variant">
                            {v.presencas} presenças
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => converterEmAluno(v.pessoa.id)}
                          className="px-2.5 py-1 rounded-lg bg-primary text-on-primary font-label text-label-sm shrink-0"
                        >
                          Matricular
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Botões Finais estilo Stitch: Salvar Chamada | Copiar Resumo | Enviar Pacote */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={handleConfirmarSalvamento}
              className="w-full py-3 px-4 rounded-xl bg-primary hover:opacity-95 text-on-primary font-title text-title-md flex items-center justify-center gap-2 active:scale-95 transition-all"
            >
              {chamadaSalva ? <Check className="w-5 h-5" /> : <Save className="w-5 h-5" />}
              <span>{chamadaSalva ? 'Chamada Salva ✓' : 'Salvar Chamada'}</span>
            </button>

            <button
              type="button"
              onClick={() => void copiarResumoWhatsApp()}
              className="w-full py-3 px-4 rounded-full lg:rounded-xl bg-success hover:opacity-95 text-white font-title text-title-md flex items-center justify-center gap-2 active:scale-95 transition-all"
            >
              {copiadoResumo ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
              <span>{copiadoResumo ? 'Resumo Copiado!' : 'Copiar Resumo do Domingo'}</span>
            </button>

            <button
              type="button"
              onClick={() => void baixarMicroPacote()}
              className="w-full py-2.5 px-4 rounded-xl bg-surface-container-lowest hover:bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-lg flex items-center justify-center gap-2 transition-colors"
            >
              <Send className="w-[18px] h-[18px] text-primary" />
              <span>{pacoteFeedback || 'Enviar Pacote p/ Secretaria'}</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
