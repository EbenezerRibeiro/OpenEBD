import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Download,
  FileText,
  MessageCircle,
  Package,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  buildWhatsAppUrl,
  createId,
  formatBRL,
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
import type { AppRoute } from '../components/AppShell.tsx';

export function ChamadaPage({
  onNavigate,
  lockedClasseId,
}: {
  onNavigate: (r: AppRoute) => void;
  lockedClasseId?: string | null;
}) {
  const { state, trimestreAtivo, updateState } = useApp();
  const [dataDomingo, setDataDomingo] = useState(() => getDomingoAtualISO());
  const classesAtivas = useMemo(
    () => state.classes.filter((c) => isNotDeleted(c) && c.ativo),
    [state.classes],
  );
  const [classeId, setClasseId] = useState<string>(
    () => lockedClasseId || classesAtivas[0]?.id || '',
  );

  // Visitante rápido
  const [visNome, setVisNome] = useState('');
  const [visWhatsapp, setVisWhatsapp] = useState('');
  const [copiadoResumo, setCopiadoResumo] = useState(false);
  const [pacoteFeedback, setPacoteFeedback] = useState('');

  useEffect(() => {
    if (lockedClasseId) {
      setClasseId(lockedClasseId);
    } else if (!classeId && classesAtivas[0]) {
      setClasseId(classesAtivas[0].id);
    }
  }, [lockedClasseId, classeId, classesAtivas]);

  const pessoasDaClasse = useMemo(() => {
    if (!classeId) return [];
    return state.pessoas
      .filter((p) => isNotDeleted(p) && p.ativo && p.classeId === classeId)
      .sort((a, b) => {
        const ordem = { professor: 0, aluno: 1, visitante: 2 };
        return ordem[a.papel] - ordem[b.papel] || a.nome.localeCompare(b.nome);
      });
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
          className="min-h-11 px-6 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container transition-colors"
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
          Nenhuma classe cadastrada ainda. Cadastre as classes e alunos no Cadastro Único.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('pessoas')}
          className="min-h-11 px-6 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container transition-colors"
        >
          Ir para Membros & Classes
        </button>
      </div>
    );
  }

  const getRegistro = (pessoaId: string) =>
    state.chamadas.find(
      (c) =>
        isNotDeleted(c) &&
        c.trimestreId === trimestreAtivo.id &&
        c.dataDomingo === dataDomingo &&
        c.classeId === classeId &&
        c.pessoaId === pessoaId,
    );

  const toggleCampo = (
    pessoaId: string,
    campo: 'presente' | 'trouxeBiblia' | 'trouxeRevista',
  ) => {
    const atual = getRegistro(pessoaId);
    const nextPresente =
      campo === 'presente' ? !(atual?.presente ?? false) : (atual?.presente ?? true);
    const nextBiblia =
      campo === 'trouxeBiblia'
        ? !(atual?.trouxeBiblia ?? false)
        : nextPresente
          ? (atual?.trouxeBiblia ?? false)
          : false;
    const nextRevista =
      campo === 'trouxeRevista'
        ? !(atual?.trouxeRevista ?? false)
        : nextPresente
          ? (atual?.trouxeRevista ?? false)
          : false;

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
        justificado: nextPresente ? false : (atual?.justificado ?? false),
        justificativa: nextPresente ? undefined : atual?.justificativa,
      }),
    }));
  };

  const toggleJustificado = (pessoaId: string) => {
    const atual = getRegistro(pessoaId);
    const nextJustificado = !(atual?.justificado ?? false);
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
        justificado: nextJustificado,
        justificativa: nextJustificado ? (atual?.justificativa || 'Doente') : undefined,
      }),
    }));
  };

  const setMotivoJustificativa = (pessoaId: string, motivo: string) => {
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

  const adicionarVisitante = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visNome.trim() || !classeId) return;
    const novo = criarPessoa({
      nome: visNome,
      whatsapp: visWhatsapp,
      classeId,
      papel: 'visitante',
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

  const converterVisitanteEmAluno = (pessoaId: string) => {
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      pessoas: prev.pessoas.map((p) =>
        p.id === pessoaId ? { ...p, papel: 'aluno', updatedAt: agora } : p,
      ),
    }));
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
    <div className="flex flex-col gap-6">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="font-display text-display-md-mobile md:text-display-lg text-on-surface">
          Chamada
        </h1>
        <button
          type="button"
          onClick={() => void baixarMicroPacote()}
          className="min-h-10 px-4 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md inline-flex items-center gap-2 hover:bg-surface-container transition-colors self-start sm:self-auto"
        >
          <Download className="w-4 h-4 text-primary" />
          {pacoteFeedback || 'Exportar pacote (.json)'}
        </button>
      </header>

      {/* Controles de Domingo e Classe */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <label className="block font-label text-label-md text-on-surface-variant mb-1">
            Domingo da Chamada
          </label>
          <input
            type="date"
            value={dataDomingo}
            onChange={(e) => setDataDomingo(e.target.value)}
            className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-mono text-mono-md"
          />
        </div>

        <div>
          <label className="block font-label text-label-md text-on-surface-variant mb-1">
            Classe / Turma
          </label>
          {lockedClasseId ? (
            <div className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container flex items-center font-label text-label-lg text-on-surface">
              {classesAtivas.find((c) => c.id === lockedClasseId)?.nome ?? 'Minha Classe'}
            </div>
          ) : (
            <select
              value={classeId}
              onChange={(e) => setClasseId(e.target.value)}
              className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md"
            >
              {classesAtivas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <label className="block font-label text-label-md text-on-surface-variant mb-1">
            Oferta da Turma (R$)
          </label>
          <input
            key={`${dataDomingo}-${classeId}`}
            type="number"
            step="0.01"
            min="0"
            defaultValue={ofertaAtual > 0 ? ofertaAtual.toFixed(2) : ''}
            placeholder="0,00"
            onBlur={(e) => salvarOferta(e.target.value)}
            className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-mono text-mono-md tabular-nums"
          />
        </div>
      </section>

      {/* Lista de Chamada em 1 Toque + Cruzamento de Revista */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-outline-variant flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Lista de Chamada
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Toque rápido: Presente, Bíblia, Revista, Justificar e baixa imediata de revista pendente.
            </p>
          </div>
        </div>

        {pessoasDaClasse.length === 0 ? (
          <div className="p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
            Nenhuma pessoa cadastrada nesta classe ainda. Adicione visitantes abaixo ou cadastre alunos em <strong>Membros & Classes</strong>.
          </div>
        ) : (
          <div className="divide-y divide-outline-variant">
            {pessoasDaClasse.map((pessoa) => {
              const reg = getRegistro(pessoa.id);
              const presente = reg?.presente ?? false;
              const biblia = reg?.trouxeBiblia ?? false;
              const revista = reg?.trouxeRevista ?? false;
              const justificado = !presente && (reg?.justificado ?? false);
              const pendentes = getRevistasPendentesParaPessoa(
                state,
                trimestreAtivo.id,
                pessoa.id,
              );

              return (
                <div
                  key={pessoa.id}
                  className="p-gutter-md md:px-gutter-lg flex flex-col gap-gutter-sm"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
                    <div className="min-w-0">
                      <div className="flex items-center gap-gutter-xs flex-wrap">
                        <span className="font-title text-title-md text-on-surface">
                          {pessoa.nome}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                            pessoa.papel === 'professor'
                              ? 'bg-primary-container text-on-primary-container'
                              : pessoa.papel === 'visitante'
                                ? 'bg-warning-container text-on-warning-container'
                                : 'bg-surface-container text-on-surface-variant'
                          }`}
                        >
                          {pessoa.papel === 'professor'
                            ? 'Professor(a)'
                            : pessoa.papel === 'visitante'
                              ? 'Visitante'
                              : 'Aluno'}
                        </span>
                      </div>
                    </div>

                    {/* Toggles de 1 toque */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-xs sm:w-auto">
                      <button
                        type="button"
                        onClick={() => toggleCampo(pessoa.id, 'presente')}
                        className={`min-h-11 px-3 rounded border font-label text-label-sm inline-flex items-center justify-center gap-1 transition-colors ${
                          presente
                            ? 'bg-success text-white border-success'
                            : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                        }`}
                      >
                        <Check className="w-4 h-4" /> Presente
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleCampo(pessoa.id, 'trouxeBiblia')}
                        className={`min-h-11 px-3 rounded border font-label text-label-sm inline-flex items-center justify-center gap-1 transition-colors ${
                          biblia
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                        }`}
                      >
                        <BookOpen className="w-4 h-4" /> Bíblia
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleCampo(pessoa.id, 'trouxeRevista')}
                        className={`min-h-11 px-3 rounded border font-label text-label-sm inline-flex items-center justify-center gap-1 transition-colors ${
                          revista
                            ? 'bg-secondary text-on-secondary border-secondary'
                            : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                        }`}
                      >
                        <Package className="w-4 h-4" /> Revista
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleJustificado(pessoa.id)}
                        className={`min-h-11 px-3 rounded border font-label text-label-sm inline-flex items-center justify-center gap-1 transition-colors ${
                          justificado
                            ? 'bg-warning-container text-on-warning-container border-warning'
                            : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                        }`}
                      >
                        <FileText className="w-4 h-4" /> Justificar
                      </button>
                    </div>
                  </div>

                  {/* Seleção rápida do motivo de justificativa */}
                  {justificado && (
                    <div className="flex flex-wrap items-center gap-gutter-xs p-gutter-xs px-gutter-sm rounded bg-warning-container/40 border border-warning/30">
                      <span className="font-label text-label-sm text-on-warning-container mr-1">
                        Motivo:
                      </span>
                      {MOTIVOS_JUSTIFICATIVA.map((motivo) => (
                        <button
                          key={motivo}
                          type="button"
                          onClick={() => setMotivoJustificativa(pessoa.id, motivo)}
                          className={`min-h-8 px-2.5 rounded-full font-label text-label-sm border transition-colors ${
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

                  {/* Cruzamento Inteligente: Revista pendente de entrega */}
                  {pendentes.length > 0 && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-xs p-gutter-sm rounded bg-warning-container text-on-warning-container border border-warning/40">
                      <span className="font-label text-label-sm flex items-center gap-1.5">
                        <Package className="w-4 h-4 shrink-0" />
                        Entregar revista pendente:{' '}
                        {pendentes
                          .map((p) => `${p.quantidade}x ${p.classe} (${p.edicao})`)
                          .join(', ')}
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {pendentes.map((p) => (
                          <button
                            key={p.itemId}
                            type="button"
                            onClick={() => entregarRevistaNaChamada(p.pedidoId, p.itemId)}
                            className="min-h-9 px-3 rounded bg-success text-white font-label text-label-sm inline-flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" /> Marcar Entregue
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Cadastro Rápido de Visitante */}
        <form
          onSubmit={adicionarVisitante}
          className="p-gutter-md md:px-gutter-lg bg-surface-container-low border-t border-outline-variant grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-end"
        >
          <div className="sm:col-span-5">
            <label className="block font-label text-label-sm text-on-surface-variant mb-1">
              Registrar Visitante Hoje *
            </label>
            <input
              type="text"
              required
              value={visNome}
              onChange={(e) => setVisNome(e.target.value)}
              placeholder="Nome do visitante"
              className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block font-label text-label-sm text-on-surface-variant mb-1">
              WhatsApp (opcional)
            </label>
            <input
              type="tel"
              value={visWhatsapp}
              onChange={(e) => setVisWhatsapp(e.target.value)}
              placeholder="(11) 99999-0000"
              className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              className="w-full min-h-11 px-gutter-md rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center justify-center gap-1"
            >
              <UserPlus className="w-4 h-4" /> + Visitante Presente
            </button>
          </div>
        </form>
      </section>

      {/* Inteligência: Visitantes Recorrentes + Alertas de Evasão */}
      {(visitantesConversao.length > 0 || alertasEvasao.length > 0) && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
          {visitantesConversao.length > 0 && (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
              <div className="flex items-center gap-gutter-xs text-primary">
                <UserCheck className="w-5 h-5" />
                <h3 className="font-headline text-headline-md text-on-surface">
                  Visitantes Prontos p/ Matrícula
                </h3>
              </div>
              <p className="font-body text-label-md text-on-surface-variant">
                Vieram 2 ou mais domingos e podem entrar no próximo pedido de revistas:
              </p>
              <div className="divide-y divide-outline-variant border border-outline-variant rounded">
                {visitantesConversao.map((v) => (
                  <div
                    key={v.pessoa.id}
                    className="p-gutter-sm flex items-center justify-between gap-gutter-sm"
                  >
                    <div>
                      <p className="font-title text-title-md text-on-surface">{v.pessoa.nome}</p>
                      <p className="font-label text-label-sm text-on-surface-variant">
                        {v.classeNome} • {v.presencas} presenças
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => converterVisitanteEmAluno(v.pessoa.id)}
                      className="min-h-10 px-3 rounded bg-success text-white font-label text-label-sm shrink-0"
                    >
                      Converter em Aluno
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {alertasEvasao.length > 0 && (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
              <div className="flex items-center gap-gutter-xs text-warning">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="font-headline text-headline-md text-on-surface">
                  Alerta de Evasão (3+ faltas seguidas)
                </h3>
              </div>
              <div className="divide-y divide-outline-variant border border-outline-variant rounded">
                {alertasEvasao.map((a) => (
                  <div
                    key={a.pessoa.id}
                    className="p-gutter-sm flex items-center justify-between gap-gutter-sm"
                  >
                    <div>
                      <p className="font-title text-title-md text-on-surface">{a.pessoa.nome}</p>
                      <p className="font-label text-label-sm text-on-surface-variant">
                        {a.classeNome} • {a.faltasConsecutivas} faltas seguidas
                        {a.responsavelNome ? ` (Resp.: ${a.responsavelNome})` : ''}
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
                        className="min-h-10 px-3 rounded bg-success text-white font-label text-label-sm inline-flex items-center gap-1 shrink-0"
                      >
                        <MessageCircle className="w-4 h-4" /> Chamar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Relatório Dominical Consolidado (Superintendente) */}
      {relatorio && (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-xs">
              <Users className="w-5 h-5 text-primary" />
              <h2 className="font-headline text-headline-md text-on-surface">
                Relatório Dominical Consolidado (Superintendente)
              </h2>
            </div>
            <button
              type="button"
              onClick={copiarResumoWhatsApp}
              className="min-h-11 px-gutter-md rounded bg-success text-white font-label text-label-md inline-flex items-center justify-center gap-gutter-xs"
            >
              {copiadoResumo ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiadoResumo ? 'Resumo Copiado!' : 'Copiar Resumo p/ WhatsApp'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-gutter-sm">
            <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant">
              <span className="font-label text-label-sm text-on-surface-variant">Matriculados</span>
              <p className="font-headline text-headline-md tabular-nums">{relatorio.totalMatriculados}</p>
            </div>
            <div className="p-gutter-sm rounded bg-success-container/40 border border-success/40">
              <span className="font-label text-label-sm text-on-success-container">Presentes</span>
              <p className="font-headline text-headline-md text-on-success-container tabular-nums">
                {relatorio.presentes} ({relatorio.percentualPresenca}%)
              </p>
            </div>
            <div className="p-gutter-sm rounded bg-warning-container/40 border border-warning/40">
              <span className="font-label text-label-sm text-on-warning-container">Justificados</span>
              <p className="font-headline text-headline-md text-on-warning-container tabular-nums">
                {relatorio.justificados}
              </p>
            </div>
            <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant">
              <span className="font-label text-label-sm text-on-surface-variant">Ausentes</span>
              <p className="font-headline text-headline-md tabular-nums">{relatorio.ausentes}</p>
            </div>
            <div className="p-gutter-sm rounded bg-warning-container/50 border border-warning/40">
              <span className="font-label text-label-sm text-on-warning-container">Visitantes</span>
              <p className="font-headline text-headline-md text-on-warning-container tabular-nums">
                {relatorio.visitantesPresentes}
              </p>
            </div>
            <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant">
              <span className="font-label text-label-sm text-on-surface-variant">Bíblias</span>
              <p className="font-headline text-headline-md tabular-nums">{relatorio.biblias}</p>
            </div>
            <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant">
              <span className="font-label text-label-sm text-on-surface-variant">Revistas</span>
              <p className="font-headline text-headline-md tabular-nums">{relatorio.revistas}</p>
            </div>
            <div className="p-gutter-sm rounded bg-primary-container/50 border border-primary/40">
              <span className="font-label text-label-sm text-on-primary-container">Oferta Total</span>
              <p className="font-headline text-headline-md text-on-primary-container tabular-nums">
                {formatBRL(relatorio.ofertasTotal)}
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
