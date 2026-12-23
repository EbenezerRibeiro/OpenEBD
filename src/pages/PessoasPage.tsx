import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  GraduationCap,
  ListFilter,
  ListPlus,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  buildWhatsAppUrl,
  formatTelefoneBR,
  isNotDeleted,
  limparTelefone,
} from '../domain/business.ts';
import {
  criarClasse,
  criarPessoa,
  gerarClassesPadrao,
  getDependentes,
} from '../domain/attendance.ts';
import type { PapelPessoa, Pessoa } from '../domain/types.ts';
import { copyTextToClipboard, openExternalUrl } from '../utils/platform.ts';
import { useSwipeToClose } from '../utils/useSwipeToClose.ts';
import { useApp } from '../context/AppContext.tsx';
import { NovoPedidoModal } from '../components/NovoPedidoModal.tsx';

function getLabelPapel(papel: PapelPessoa): string {
  switch (papel) {
    case 'professor':
      return 'Professor';
    case 'visitante':
      return 'Visitante';
    case 'nao_matriculado':
      return 'Não matriculado';
    default:
      return 'Aluno';
  }
}

function getBadgePapelClass(papel: PapelPessoa): string {
  switch (papel) {
    case 'professor':
      return 'bg-primary-container text-primary';
    case 'visitante':
      return 'bg-warning-container text-on-warning-container';
    case 'nao_matriculado':
      return 'bg-primary-container/45 text-primary';
    default:
      return 'bg-surface-container text-on-surface-variant';
  }
}

export function PessoasPage({
  lockedClasseId,
}: {
  lockedClasseId?: string | null;
}) {
  const { state, updateState } = useApp();
  const [abaAtiva, setAbaAtiva] = useState<'pessoas' | 'classes'>('pessoas');

  // Classes
  const [novaClasseNome, setNovaClasseNome] = useState('');
  const [novaClasseProf, setNovaClasseProf] = useState('');

  // Filtros Pessoas
  const [busca, setBusca] = useState('');
  const [filtroClasseId, setFiltroClasseId] = useState(lockedClasseId || 'todas');
  const [filtroPapel, setFiltroPapel] = useState<'todos' | PapelPessoa>('todos');
  const [filtroSheetAberto, setFiltroSheetAberto] = useState(false);
  const swipeFiltro = useSwipeToClose(() => setFiltroSheetAberto(false), filtroSheetAberto);

  // Formulário lateral Desktop (Novo cadastro rápido)
  const [novoNome, setNovoNome] = useState('');
  const [novoWhatsapp, setNovoWhatsapp] = useState('');
  const [novoClasseId, setNovoClasseId] = useState(lockedClasseId || '');
  const [novoClasseLecionaId, setNovoClasseLecionaId] = useState('');
  const [novoPapel, setNovoPapel] = useState<PapelPessoa>('aluno');
  const [novoRespId, setNovoRespId] = useState('');

  // Popup 1: Ação Carrinho (Pedido de Revista)
  const [pedidoPessoaId, setPedidoPessoaId] = useState<string | null>(null);

  // Popup 2: Ação Mensagem (Enviar WhatsApp)
  const [msgPessoa, setMsgPessoa] = useState<Pessoa | null>(null);
  const [msgTexto, setMsgTexto] = useState('');
  const [msgCopiada, setMsgCopiada] = useState(false);
  const swipeMsg = useSwipeToClose(() => setMsgPessoa(null), msgPessoa !== null);

  // Popup 3: Ação Lápis / + Nova Pessoa Mobile (Editar ou Criar Pessoa)
  const [modalPessoaAberto, setModalPessoaAberto] = useState(false);
  const swipePessoa = useSwipeToClose(() => setModalPessoaAberto(false), modalPessoaAberto);
  const [editandoPessoa, setEditandoPessoa] = useState<Pessoa | null>(null);
  const [modalNome, setModalNome] = useState('');
  const [modalWhatsapp, setModalWhatsapp] = useState('');
  const [modalClasseId, setModalClasseId] = useState(lockedClasseId || '');
  const [modalClasseLecionaId, setModalClasseLecionaId] = useState('');
  const [modalPapel, setModalPapel] = useState<PapelPessoa>('aluno');
  const [modalRespId, setModalRespId] = useState('');
  const [confirmExcluirModal, setConfirmExcluirModal] = useState(false);

  const todasClasses = useMemo(
    () => state.classes.filter(isNotDeleted),
    [state.classes],
  );

  const classesAtivas = useMemo(
    () => todasClasses.filter((c) => c.ativo),
    [todasClasses],
  );

  const toggleClasseAtiva = (id: string) => {
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      classes: prev.classes.map((c) =>
        c.id === id ? { ...c, ativo: !c.ativo, updatedAt: agora } : c,
      ),
    }));
  };

  const pessoasAtivas = useMemo(
    () => state.pessoas.filter(isNotDeleted),
    [state.pessoas],
  );

  const classeTravadaNome = lockedClasseId
    ? classesAtivas.find((c) => c.id === lockedClasseId)?.nome
    : undefined;

  const pessoasFiltradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const classeEfetiva = lockedClasseId || filtroClasseId;
    return pessoasAtivas
      .filter((p) => {
        if (classeEfetiva !== 'todas') {
          const pertence = p.classeId === classeEfetiva;
          const leciona = p.papel === 'professor' && p.classeLecionaId === classeEfetiva;
          if (!pertence && !leciona) return false;
        }
        if (filtroPapel !== 'todos' && p.papel !== filtroPapel) return false;
        if (!q) return true;
        return p.nome.toLowerCase().includes(q) || p.whatsapp.includes(q);
      })
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }, [pessoasAtivas, busca, filtroClasseId, lockedClasseId, filtroPapel]);

  const carregarClassesPadrao = async () => {
    await updateState((prev) => {
      const novas = gerarClassesPadrao(prev.classes);
      if (novas.length === 0) return prev;
      return { ...prev, classes: [...prev.classes, ...novas] };
    });
  };

  const adicionarClasse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novaClasseNome.trim()) return;
    const cls = criarClasse({
      nome: novaClasseNome,
      professorResponsavel: novaClasseProf,
    });
    await updateState((prev) => ({
      ...prev,
      classes: [...prev.classes, cls],
    }));
    setNovaClasseNome('');
    setNovaClasseProf('');
  };

  const salvarNovaPessoaDesktop = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetClasseId = lockedClasseId || novoClasseId || classesAtivas[0]?.id || '';
    if (!novoNome.trim() || !targetClasseId) return;
    const nova = criarPessoa({
      nome: novoNome,
      whatsapp: novoWhatsapp,
      classeId: targetClasseId,
      classeLecionaId: novoPapel === 'professor' ? novoClasseLecionaId || undefined : undefined,
      papel: novoPapel,
      responsavelFinanceiroId: novoRespId || undefined,
    });
    await updateState((prev) => ({
      ...prev,
      pessoas: [...prev.pessoas, nova],
    }));
    setNovoNome('');
    setNovoWhatsapp('');
    setNovoClasseLecionaId('');
    setNovoPapel('aluno');
    setNovoRespId('');
  };

  const abrirModalNovaPessoa = () => {
    setEditandoPessoa(null);
    setModalNome('');
    setModalWhatsapp('');
    setModalClasseId(lockedClasseId || classesAtivas[0]?.id || '');
    setModalClasseLecionaId('');
    setModalPapel('aluno');
    setModalRespId('');
    setConfirmExcluirModal(false);
    setModalPessoaAberto(true);
  };

  const abrirModalEditarPessoa = (p: Pessoa) => {
    setEditandoPessoa(p);
    setModalNome(p.nome);
    setModalWhatsapp(p.whatsapp);
    setModalClasseId(p.classeId);
    setModalClasseLecionaId(p.classeLecionaId ?? '');
    setModalPapel(p.papel);
    setModalRespId(p.responsavelFinanceiroId ?? '');
    setConfirmExcluirModal(false);
    setModalPessoaAberto(true);
  };

  const salvarModalPessoa = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetClasseId = lockedClasseId || modalClasseId || classesAtivas[0]?.id || '';
    if (!modalNome.trim() || !targetClasseId) return;

    const classeLecionaLimpa =
      modalPapel === 'professor' &&
      modalClasseLecionaId &&
      modalClasseLecionaId !== targetClasseId
        ? modalClasseLecionaId
        : undefined;

    const agora = new Date().toISOString();
    if (editandoPessoa) {
      await updateState((prev) => ({
        ...prev,
        pessoas: prev.pessoas.map((p) =>
          p.id === editandoPessoa.id
            ? {
                ...p,
                nome: modalNome.trim(),
                whatsapp: limparTelefone(modalWhatsapp),
                classeId: targetClasseId,
                classeLecionaId: classeLecionaLimpa,
                papel: modalPapel,
                responsavelFinanceiroId: modalRespId || undefined,
                updatedAt: agora,
              }
            : p,
        ),
      }));
    } else {
      const nova = criarPessoa({
        nome: modalNome,
        whatsapp: modalWhatsapp,
        classeId: targetClasseId,
        classeLecionaId: classeLecionaLimpa,
        papel: modalPapel,
        responsavelFinanceiroId: modalRespId || undefined,
      });
      await updateState((prev) => ({
        ...prev,
        pessoas: [...prev.pessoas, nova],
      }));
    }
    setModalPessoaAberto(false);
  };

  const excluirPessoaModal = () => {
    if (!editandoPessoa) return;
    if (!confirmExcluirModal) {
      setConfirmExcluirModal(true);
      return;
    }
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      pessoas: prev.pessoas.map((p) =>
        p.id === editandoPessoa.id
          ? { ...p, ativo: false, deletedAt: agora, updatedAt: agora }
          : p,
      ),
    }));
    setModalPessoaAberto(false);
  };

  const abrirModalWhatsApp = (p: Pessoa) => {
    setMsgPessoa(p);
    setMsgCopiada(false);
    setMsgTexto(
      `Olá, ${p.nome}! Paz do Senhor! Tudo bem? Passando pela secretaria da EBD (${state.igreja.nome}) para lembrar que esperamos você no próximo domingo!`,
    );
  };

  const aplicarModeloWhatsApp = (tipo: 'domingo' | 'revista' | 'boasvindas') => {
    if (!msgPessoa) return;
    if (tipo === 'domingo') {
      setMsgTexto(
        `Olá, ${msgPessoa.nome}! Paz do Senhor! Esperamos você neste domingo na Escola Bíblica Dominical (${state.igreja.nome}). Será uma bênção ter você conosco!`,
      );
    } else if (tipo === 'revista') {
      setMsgTexto(
        `Olá, ${msgPessoa.nome}! Paz do Senhor! Passando para avisar sobre a sua revista da EBD (${state.igreja.nome}). Qualquer dúvida, pode me chamar por aqui!`,
      );
    } else {
      setMsgTexto(
        `Olá, ${msgPessoa.nome}! Paz do Senhor! Que alegria receber você na nossa Escola Bíblica Dominical (${state.igreja.nome}). Volte sempre!`,
      );
    }
  };

  const handleCopiarMsg = async () => {
    const ok = await copyTextToClipboard(msgTexto);
    if (ok) {
      setMsgCopiada(true);
      setTimeout(() => setMsgCopiada(false), 2200);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header + Segmented Control (Pessoas | Classes) */}
      <header className={`${classeTravadaNome ? 'hidden md:flex' : 'flex'} flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div className="hidden md:block">
          <h1 className="font-display text-display-lg text-on-surface">
            {classeTravadaNome ? `Pessoas · ${classeTravadaNome}` : 'Pessoas & Classes'}
          </h1>
          <p className="hidden sm:block font-body text-body-sm text-on-surface-variant mt-0.5">
            Cadastro de alunos, professores, visitantes, não matriculados e gestão das turmas
          </p>
        </div>

        {!lockedClasseId && (
          <div
            role="tablist"
            aria-label="Seções de Pessoas e Classes"
            className="grid grid-cols-2 sm:inline-flex rounded-xl bg-surface-container p-1 border border-outline-variant w-full sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={abaAtiva === 'pessoas'}
              onClick={() => setAbaAtiva('pessoas')}
              className={`px-4 py-1.5 rounded-lg font-label text-label-md transition-all active:scale-95 tabular-nums ${
                abaAtiva === 'pessoas'
                  ? 'bg-surface-container-lowest text-primary font-semibold border border-outline-variant/60 shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Pessoas ({pessoasAtivas.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={abaAtiva === 'classes'}
              onClick={() => setAbaAtiva('classes')}
              className={`px-4 py-1.5 rounded-lg font-label text-label-md transition-all active:scale-95 tabular-nums ${
                abaAtiva === 'classes'
                  ? 'bg-surface-container-lowest text-primary font-semibold border border-outline-variant/60 shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Classes ({classesAtivas.length}/{todasClasses.length})
            </button>
          </div>
        )}
      </header>

      {/* ABA 1: PESSOAS */}
      {(abaAtiva === 'pessoas' || lockedClasseId) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Coluna Esquerda Desktop (4 cols, sticky): Card Cadastrar Pessoa (fiel ao Stitch Desktop) */}
          <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-8">
            <section className="bg-surface-container-lowest rounded-2xl border border-outline-variant p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Cadastrar Pessoa
                </h2>
                <UserPlus className="w-5 h-5 text-primary shrink-0" />
              </div>

              <form onSubmit={(e) => void salvarNovaPessoaDesktop(e)} className="space-y-3.5">
                <div>
                  <label className="block font-label text-label-md text-on-surface-variant mb-1">
                    Nome Completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={novoNome}
                    autoCapitalize="words"
                    onChange={(e) => setNovoNome(e.target.value)}
                    placeholder="Ex.: Maria Aparecida"
                    className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
                  />
                </div>

                <div>
                  <label className="block font-label text-label-md text-on-surface-variant mb-1">
                    WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={novoWhatsapp}
                    onChange={(e) => setNovoWhatsapp(e.target.value)}
                    placeholder="(11) 99999-0000"
                    className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
                  />
                </div>

                <div>
                  <label className="block font-label text-label-md text-on-surface-variant mb-1">
                    Classe (como membro)
                  </label>
                  {lockedClasseId ? (
                    <div className="min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-low flex items-center font-label text-label-md text-on-surface truncate">
                      {classeTravadaNome ?? 'Minha Classe'}
                    </div>
                  ) : (
                    <select
                      value={novoClasseId || classesAtivas[0]?.id || ''}
                      onChange={(e) => setNovoClasseId(e.target.value)}
                      className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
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
                  <label className="block font-label text-label-md text-on-surface-variant mb-1.5">
                    Papel na EBD
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-container border border-outline-variant/60">
                    {(
                      [
                        { id: 'aluno', label: 'Aluno' },
                        { id: 'professor', label: 'Professor' },
                        { id: 'visitante', label: 'Visitante' },
                        { id: 'nao_matriculado', label: 'Não matric.' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setNovoPapel(opt.id)}
                        className={`min-h-8 px-2 rounded-lg font-label text-label-sm transition-all ${
                          novoPapel === opt.id
                            ? 'bg-surface-container-lowest text-primary font-semibold shadow-xs border border-outline-variant/60'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {novoPapel === 'professor' && !lockedClasseId && (
                  <div className="rounded-xl bg-primary-container/25 border border-primary/20 p-3 space-y-1.5">
                    <label className="flex items-center gap-1.5 font-label text-label-md text-primary">
                      <GraduationCap className="w-4 h-4 shrink-0" />
                      Turma que leciona
                    </label>
                    <select
                      value={novoClasseLecionaId}
                      onChange={(e) => setNovoClasseLecionaId(e.target.value)}
                      className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
                    >
                      <option value="">Mesma classe de membro</option>
                      {classesAtivas.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                    <p className="font-body text-[11px] text-on-surface-variant leading-snug">
                      Ex.: membro de Adultos que leciona no Primário. Aparecerá na chamada da turma escolhida.
                    </p>
                  </div>
                )}

                <div>
                  <label className="block font-label text-label-md text-on-surface-variant mb-1">
                    Responsável financeiro (opcional)
                  </label>
                  <select
                    value={novoRespId}
                    onChange={(e) => setNovoRespId(e.target.value)}
                    className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
                  >
                    <option value="">O próprio (independente)</option>
                    {pessoasAtivas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={classesAtivas.length === 0}
                  className="w-full min-h-11 px-4 rounded-xl bg-primary text-on-primary font-label text-label-lg inline-flex items-center justify-center gap-2 hover:opacity-95 active:scale-95 transition-all disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" /> Salvar Pessoa
                </button>
              </form>
            </section>
          </aside>

          {/* Coluna Direita (8 cols Desktop / Full Mobile): Card Busca+Filtros + Lista (fiel ao Stitch) */}
          <div className="lg:col-span-8 space-y-4">
            {/* Card unificado de Busca + Filtros */}
            <section className="rounded-2xl bg-surface-container-lowest border border-outline-variant p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="relative flex-1 flex items-center rounded-full bg-surface-container-low border border-outline-variant px-4 py-2 focus-within:border-apple-blue focus-within:ring-2 focus-within:ring-apple-blue/20 focus-within:bg-surface-container-lowest transition-colors">
                  <Search className="w-4 h-4 text-on-surface-variant mr-2.5 shrink-0" />
                  <input
                    type="search"
                    enterKeyHint="search"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar por nome ou WhatsApp..."
                    className="w-full bg-transparent border-none p-0 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={abrirModalNovaPessoa}
                  className="lg:hidden min-h-10 px-4 rounded-full bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
                >
                  <Plus className="w-4 h-4" /> Nova
                </button>
              </div>

              {/* Mobile: Chips rápidos + Botão Filtros (padrão Pedidos — sem barra de rolagem) */}
              <div className="flex sm:hidden items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      if (!lockedClasseId) setFiltroClasseId('todas');
                      setFiltroPapel('todos');
                    }}
                    className={`min-h-8 px-3.5 rounded-full font-label text-label-md border whitespace-nowrap shrink-0 transition-colors ${
                      (lockedClasseId || filtroClasseId === 'todas') && filtroPapel === 'todos'
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                    }`}
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFiltroPapel(filtroPapel === 'professor' ? 'todos' : 'professor')
                    }
                    className={`min-h-8 px-3.5 rounded-full font-label text-label-md border whitespace-nowrap shrink-0 transition-colors ${
                      filtroPapel === 'professor'
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                    }`}
                  >
                    Professores
                  </button>
                </div>

                {(() => {
                  const qtdFiltros =
                    (!lockedClasseId && filtroClasseId !== 'todas' ? 1 : 0) +
                    (filtroPapel !== 'todos' ? 1 : 0);
                  return (
                    <button
                      type="button"
                      onClick={() => setFiltroSheetAberto(true)}
                      className={`min-h-8 px-3.5 rounded-full font-label text-label-md border inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                        qtdFiltros > 0
                          ? 'bg-primary-container text-primary border-primary/30'
                          : 'bg-surface-container-lowest text-on-surface border-outline-variant'
                      }`}
                    >
                      <ListFilter className="w-3.5 h-3.5" />
                      Filtros
                      {qtdFiltros > 0 && (
                        <span className="w-4 h-4 rounded-full bg-primary text-on-primary text-[10px] font-bold inline-flex items-center justify-center">
                          {qtdFiltros}
                        </span>
                      )}
                    </button>
                  );
                })()}
              </div>

              {/* Resumo discreto quando há classe ou papel específico filtrado no mobile */}
              {((!lockedClasseId && filtroClasseId !== 'todas') ||
                (filtroPapel !== 'todos' && filtroPapel !== 'professor')) && (
                <div className="flex sm:hidden items-center justify-between gap-2 pt-0.5 text-label-sm">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {!lockedClasseId && filtroClasseId !== 'todas' && (
                      <span className="px-2.5 py-0.5 rounded-full bg-primary-container/70 text-primary font-label text-label-sm truncate">
                        {classesAtivas.find((c) => c.id === filtroClasseId)?.nome ?? 'Classe'}
                      </span>
                    )}
                    {filtroPapel !== 'todos' && filtroPapel !== 'professor' && (
                      <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface font-label text-label-sm">
                        {getLabelPapel(filtroPapel)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!lockedClasseId) setFiltroClasseId('todas');
                      setFiltroPapel('todos');
                    }}
                    className="font-label text-label-sm text-primary shrink-0"
                  >
                    Limpar
                  </button>
                </div>
              )}

              {/* Desktop: Chips de filtro por Classe (se não travado) + Papel com flex-wrap */}
              <div className="hidden sm:flex flex-col gap-2">
                {!lockedClasseId && classesAtivas.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFiltroClasseId('todas')}
                      className={`min-h-8 px-3 rounded-full font-label text-label-sm border whitespace-nowrap transition-colors ${
                        filtroClasseId === 'todas'
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
                      }`}
                    >
                      Todas as classes
                    </button>
                    {classesAtivas.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setFiltroClasseId(c.id)}
                        className={`min-h-8 px-3 rounded-full font-label text-label-sm border whitespace-nowrap transition-colors ${
                          filtroClasseId === c.id
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
                        }`}
                      >
                        {c.nome}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'todos', label: 'Todos' },
                      { id: 'aluno', label: 'Alunos' },
                      { id: 'professor', label: 'Professores' },
                      { id: 'visitante', label: 'Visitantes' },
                      { id: 'nao_matriculado', label: 'Não matric.' },
                    ] as const
                  ).map((fp) => (
                    <button
                      key={fp.id}
                      type="button"
                      onClick={() => setFiltroPapel(fp.id)}
                      className={`min-h-7 px-3 rounded-full font-label text-label-sm border whitespace-nowrap transition-colors ${
                        filtroPapel === fp.id
                          ? 'bg-surface-container-highest text-on-surface border-outline font-semibold'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:text-on-surface'
                      }`}
                    >
                      {fp.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Lista Agrupada de Pessoas */}
            <section className="rounded-2xl bg-surface-container-lowest border border-outline-variant overflow-hidden">
              {pessoasFiltradas.length === 0 ? (
                <div className="p-8 text-center font-body text-body-md text-on-surface-variant">
                  Nenhuma pessoa encontrada para este filtro.
                </div>
              ) : (
                <ul className="divide-y divide-outline-variant">
                  {pessoasFiltradas.map((p) => {
                    const clsNome =
                      todasClasses.find((c) => c.id === p.classeId)?.nome ?? 'Sem classe';
                    const clsLecionaNome =
                      p.papel === 'professor' &&
                      p.classeLecionaId &&
                      p.classeLecionaId !== p.classeId
                        ? todasClasses.find((c) => c.id === p.classeLecionaId)?.nome
                        : undefined;
                    const deps = getDependentes(pessoasAtivas, p.id);

                    return (
                      <li
                        key={p.id}
                        className="px-4 py-3.5 sm:px-5 flex items-center justify-between gap-3 hover:bg-surface-container-low/50 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-title text-title-md text-on-surface truncate">
                              {p.nome}
                            </p>
                            {p.papel !== 'aluno' && (
                              <span
                                className={`px-2 py-0.5 rounded-full font-label text-[11px] ${getBadgePapelClass(p.papel)}`}
                              >
                                {getLabelPapel(p.papel)}
                              </span>
                            )}
                            <span className="hidden sm:inline font-label text-label-md text-on-surface-variant">
                              • {clsNome}
                              {clsLecionaNome && (
                                <span className="text-primary font-medium">
                                  {' · '}Leciona em {clsLecionaNome}
                                </span>
                              )}
                            </span>
                          </div>
                          <p className="font-body text-body-sm text-on-surface-variant mt-0.5 truncate tabular-nums">
                            <span className="sm:hidden">
                              {clsNome}
                              {clsLecionaNome && (
                                <span className="text-primary font-medium">
                                  {' · '}Leciona em {clsLecionaNome}
                                </span>
                              )}
                              {p.whatsapp || deps.length > 0 ? ' · ' : ''}
                            </span>
                            {p.whatsapp ? formatTelefoneBR(p.whatsapp) : ''}
                            {deps.length > 0
                              ? `${p.whatsapp ? ' · ' : ''}${deps.length} dep.`
                              : ''}
                          </p>
                        </div>

                        {/* 3 Botões de Ação Rápida — Ordem e estilo ghost do Stitch: Carrinho, Editar, WhatsApp */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            title="Pedir revista"
                            aria-label={`Pedir revista para ${p.nome}`}
                            onClick={() => setPedidoPessoaId(p.id)}
                            className="w-9 h-9 rounded-lg text-primary hover:bg-primary-container/50 flex items-center justify-center active:scale-95 transition-all"
                          >
                            <ShoppingCart className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            title="Editar pessoa"
                            aria-label={`Editar ${p.nome}`}
                            onClick={() => abrirModalEditarPessoa(p)}
                            className="w-9 h-9 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container flex items-center justify-center active:scale-95 transition-all"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            title="Enviar WhatsApp"
                            aria-label={`Enviar WhatsApp para ${p.nome}`}
                            onClick={() => abrirModalWhatsApp(p)}
                            className="w-9 h-9 rounded-lg text-success hover:bg-success-container/60 flex items-center justify-center active:scale-95 transition-all"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ABA 2: CLASSES */}
      {abaAtiva === 'classes' && !lockedClasseId && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Esquerda (5 cols): Criar nova classe */}
          <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-sm text-on-surface">Nova Classe</h2>
              <button
                type="button"
                onClick={() => void carregarClassesPadrao()}
                className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-low font-label text-label-sm text-primary inline-flex items-center gap-1.5 hover:bg-surface-container"
              >
                <ListPlus className="w-3.5 h-3.5" /> Padrão CBAD
              </button>
            </div>

            <form onSubmit={(e) => void adicionarClasse(e)} className="space-y-3.5">
              <div>
                <label className="block font-label text-label-md text-on-surface-variant mb-1">
                  Nome da Classe *
                </label>
                <input
                  type="text"
                  required
                  value={novaClasseNome}
                  onChange={(e) => setNovaClasseNome(e.target.value)}
                  placeholder="Ex.: Adultos - Sala 01"
                  className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
                />
              </div>

              <div>
                <label className="block font-label text-label-md text-on-surface-variant mb-1">
                  Professor Responsável (opcional)
                </label>
                <input
                  type="text"
                  value={novaClasseProf}
                  onChange={(e) => setNovaClasseProf(e.target.value)}
                  placeholder="Ex.: Prof. Carlos"
                  className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-11 px-4 rounded-xl bg-primary text-on-primary font-label text-label-lg inline-flex items-center justify-center gap-1.5 hover:opacity-95 active:scale-95 transition-all"
              >
                <Plus className="w-4 h-4" /> Criar Classe
              </button>
            </form>
          </section>

          {/* Direita (7 cols): Lista de Classes com Toggle Ativa/Inativa */}
          <section className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-2">
              <h2 className="font-title text-title-md text-on-surface">
                Classes cadastradas ({classesAtivas.length} ativas de {todasClasses.length})
              </h2>
              <span className="font-body text-label-sm text-on-surface-variant hidden sm:inline">
                Desative turmas que não funcionam no momento
              </span>
            </div>

            {todasClasses.length === 0 ? (
              <div className="p-8 text-center font-body text-body-md text-on-surface-variant">
                Nenhuma classe cadastrada ainda. Crie uma ao lado ou toque em <strong>Padrão CBAD</strong>.
              </div>
            ) : (
              <ul className="divide-y divide-outline-variant">
                {todasClasses.map((c) => {
                  const alunosQtd = pessoasAtivas.filter(
                    (p) => p.classeId === c.id && p.papel === 'aluno',
                  ).length;
                  const profsVinculados = pessoasAtivas.filter(
                    (p) =>
                      p.papel === 'professor' &&
                      (p.classeLecionaId ? p.classeLecionaId === c.id : p.classeId === c.id),
                  );
                  const nomesProfs = Array.from(
                    new Set([
                      ...profsVinculados.map((p) => p.nome),
                      ...(c.professorResponsavel ? [c.professorResponsavel] : []),
                    ]),
                  );
                  return (
                    <li
                      key={c.id}
                      className={`px-5 py-4 flex items-center justify-between gap-3 transition-opacity ${
                        c.ativo ? '' : 'opacity-60 bg-surface-container-low/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-title text-title-md text-on-surface truncate">
                            {c.nome}
                          </p>
                          <span className="px-2 py-0.5 rounded-full bg-primary-container/50 text-primary font-label text-[11px] tabular-nums">
                            {alunosQtd} {alunosQtd === 1 ? 'aluno' : 'alunos'}
                          </span>
                          {profsVinculados.length > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label text-[11px] tabular-nums">
                              {profsVinculados.length} prof.
                            </span>
                          )}
                        </div>
                        <p className="font-body text-body-sm text-on-surface-variant mt-0.5 truncate">
                          {nomesProfs.length > 0
                            ? `Prof.: ${nomesProfs.join(', ')}`
                            : 'Sem professor vinculado'}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleClasseAtiva(c.id)}
                        aria-pressed={c.ativo}
                        className={`min-h-9 px-3.5 rounded-full font-label text-label-sm border transition-all active:scale-95 shrink-0 ${
                          c.ativo
                            ? 'bg-success-container text-on-success-container border-success/30 hover:opacity-90'
                            : 'bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface'
                        }`}
                      >
                        {c.ativo ? 'Ativa' : 'Inativa'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* POPUP 1 (UNIFICADO): Ação Carrinho — Pedido de Revista */}
      <NovoPedidoModal
        open={Boolean(pedidoPessoaId)}
        onClose={() => setPedidoPessoaId(null)}
        preselectedPessoaId={pedidoPessoaId}
      />

      {/* POPUP 2: Ação Mensagem — Enviar WhatsApp */}
      {msgPessoa && (
        <div
          className="janela-fundo fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 backdrop-blur-[2px] sm:p-4"
          onClick={swipeMsg.fechar}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            ref={swipeMsg.sheetRef}
            className="janela-folha w-full sm:max-w-md bg-surface-container-lowest rounded-t-3xl sm:rounded-2xl border border-outline-variant shadow-xl overflow-hidden"
          >
            <div
              {...swipeMsg.dragHandlers}
              onClick={swipeMsg.fechar}
              className="sm:hidden flex justify-center pt-3 pb-1.5 cursor-grab active:cursor-grabbing touch-none"
              aria-label="Arraste ou toque para fechar"
            >
              <span className="w-11 h-1.5 rounded-full bg-outline-variant" />
            </div>

            <header
              {...swipeMsg.dragHandlers}
              className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-3 touch-pan-x"
            >
              <div className="min-w-0">
                <h2 className="font-headline text-headline-sm text-on-surface truncate">
                  Enviar WhatsApp
                </h2>
                <p className="font-body text-label-md text-on-surface-variant truncate tabular-nums">
                  {msgPessoa.nome} ·{' '}
                  {msgPessoa.whatsapp ? formatTelefoneBR(msgPessoa.whatsapp) : 'Sem telefone cadastrado'}
                </p>
              </div>
              <button
                type="button"
                onClick={swipeMsg.fechar}
                aria-label="Fechar"
                className="hidden sm:flex w-8 h-8 rounded-full bg-surface-container text-on-surface-variant items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            <div className="p-5 space-y-4">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => aplicarModeloWhatsApp('domingo')}
                  className="px-3 py-1 rounded-full bg-surface-container-low border border-outline-variant font-label text-label-sm text-on-surface hover:border-primary/40"
                >
                  Lembrete Domingo
                </button>
                <button
                  type="button"
                  onClick={() => aplicarModeloWhatsApp('revista')}
                  className="px-3 py-1 rounded-full bg-surface-container-low border border-outline-variant font-label text-label-sm text-on-surface hover:border-primary/40"
                >
                  Sobre Revista
                </button>
                <button
                  type="button"
                  onClick={() => aplicarModeloWhatsApp('boasvindas')}
                  className="px-3 py-1 rounded-full bg-surface-container-low border border-outline-variant font-label text-label-sm text-on-surface hover:border-primary/40"
                >
                  Boas-vindas
                </button>
              </div>

              <textarea
                rows={4}
                value={msgTexto}
                onChange={(e) => setMsgTexto(e.target.value)}
                className="w-full rounded-xl border border-outline-variant bg-surface-container-low p-3.5 font-body text-body-sm text-on-surface"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 safe-bottom">
                <button
                  type="button"
                  disabled={!msgPessoa.whatsapp}
                  onClick={() => {
                    void openExternalUrl(buildWhatsAppUrl(msgPessoa.whatsapp, msgTexto));
                    setMsgPessoa(null);
                  }}
                  className="min-h-11 px-4 rounded-xl bg-success text-white font-label text-label-lg inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <MessageCircle className="w-4 h-4" /> Abrir WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopiarMsg()}
                  className="min-h-11 px-4 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md inline-flex items-center justify-center gap-2"
                >
                  {msgCopiada ? (
                    <Check className="w-4 h-4 text-success" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  {msgCopiada ? 'Copiada!' : 'Copiar texto'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* POPUP 3: Ação Lápis — Editar Pessoa (ou + Nova Pessoa no Mobile) */}
      {modalPessoaAberto && (
        <div
          className="janela-fundo fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 backdrop-blur-[2px] sm:p-4"
          onClick={swipePessoa.fechar}
        >
          <form
            onSubmit={(e) => void salvarModalPessoa(e)}
            onClick={(e) => e.stopPropagation()}
            ref={swipePessoa.sheetRef}
            className="janela-folha w-full sm:max-w-md bg-surface-container-lowest rounded-t-3xl sm:rounded-2xl border border-outline-variant shadow-xl overflow-hidden"
          >
            <div
              {...swipePessoa.dragHandlers}
              onClick={swipePessoa.fechar}
              className="sm:hidden flex justify-center pt-3 pb-1.5 cursor-grab active:cursor-grabbing touch-none"
              aria-label="Arraste ou toque para fechar"
            >
              <span className="w-11 h-1.5 rounded-full bg-outline-variant" />
            </div>

            <header
              {...swipePessoa.dragHandlers}
              className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-3 touch-pan-x"
            >
              <h2 className="font-headline text-headline-sm text-on-surface">
                {editandoPessoa ? 'Editar Pessoa' : 'Nova Pessoa'}
              </h2>
              <button
                type="button"
                onClick={swipePessoa.fechar}
                aria-label="Fechar"
                className="hidden sm:flex w-8 h-8 rounded-full bg-surface-container text-on-surface-variant items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            <div className="p-5 space-y-3.5">
              <div>
                <label className="block font-label text-label-md text-on-surface-variant mb-1">
                  Nome completo *
                </label>
                <input
                  type="text"
                  required
                  value={modalNome}
                  autoCapitalize="words"
                  onChange={(e) => setModalNome(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
                />
              </div>

              <div>
                <label className="block font-label text-label-md text-on-surface-variant mb-1">
                  WhatsApp
                </label>
                <input
                  type="tel"
                  value={modalWhatsapp}
                  onChange={(e) => setModalWhatsapp(e.target.value)}
                  placeholder="(11) 99999-0000"
                  className="w-full min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
                />
              </div>

              <div>
                <label className="block font-label text-label-md text-on-surface-variant mb-1">
                  Classe (como membro)
                </label>
                {lockedClasseId ? (
                  <div className="min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-low flex items-center font-label text-label-md text-on-surface truncate">
                    {classeTravadaNome ?? 'Minha Classe'}
                  </div>
                ) : (
                  <select
                    value={modalClasseId || classesAtivas[0]?.id || ''}
                    onChange={(e) => setModalClasseId(e.target.value)}
                    className="w-full min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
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
                <label className="block font-label text-label-md text-on-surface-variant mb-1.5">
                  Papel na EBD
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-container border border-outline-variant/60">
                  {(
                    [
                      { id: 'aluno', label: 'Aluno' },
                      { id: 'professor', label: 'Professor' },
                      { id: 'visitante', label: 'Visitante' },
                      { id: 'nao_matriculado', label: 'Não matric.' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setModalPapel(opt.id)}
                      className={`min-h-9 px-2 rounded-lg font-label text-label-sm transition-all ${
                        modalPapel === opt.id
                          ? 'bg-surface-container-lowest text-primary font-semibold shadow-xs border border-outline-variant/60'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {modalPapel === 'professor' && !lockedClasseId && (
                <div className="rounded-xl bg-primary-container/25 border border-primary/20 p-3 space-y-1.5">
                  <label className="flex items-center gap-1.5 font-label text-label-md text-primary">
                    <GraduationCap className="w-4 h-4 shrink-0" />
                    Turma que leciona
                  </label>
                  <select
                    value={modalClasseLecionaId}
                    onChange={(e) => setModalClasseLecionaId(e.target.value)}
                    className="w-full min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
                  >
                    <option value="">Mesma classe de membro</option>
                    {classesAtivas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                  <p className="font-body text-[11px] text-on-surface-variant leading-snug">
                    Ex.: membro de Adultos que leciona no Primário. Aparecerá na chamada e na revista Mestre da turma escolhida.
                  </p>
                </div>
              )}

              <div>
                <label className="block font-label text-label-md text-on-surface-variant mb-1">
                  Responsável financeiro (opcional)
                </label>
                <select
                  value={modalRespId}
                  onChange={(e) => setModalRespId(e.target.value)}
                  className="w-full min-h-11 px-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
                >
                  <option value="">O próprio (independente)</option>
                  {pessoasAtivas
                    .filter((x) => x.id !== editandoPessoa?.id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <footer className="px-5 py-3.5 border-t border-outline-variant bg-surface-container-lowest flex items-center justify-between gap-2 safe-bottom">
              {editandoPessoa ? (
                <button
                  type="button"
                  onClick={excluirPessoaModal}
                  className={`min-h-10 px-3 rounded-xl font-label text-label-md inline-flex items-center gap-1.5 transition-colors ${
                    confirmExcluirModal
                      ? 'bg-error text-on-error'
                      : 'text-error hover:bg-error-container/50'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  {confirmExcluirModal ? 'Confirmar exclusão?' : 'Excluir'}
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={swipePessoa.fechar}
                  className="min-h-10 px-4 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-10 px-5 rounded-xl bg-primary text-on-primary font-label text-label-md"
                >
                  Salvar
                </button>
              </div>
            </footer>
          </form>
        </div>
      )}

      {/* Bottom Sheet de Filtros (Mobile — padrão Pedidos) */}
      {filtroSheetAberto && (
        <div
          className="janela-fundo fixed inset-0 z-50 flex items-end justify-center bg-black/35 backdrop-blur-[2px]"
          onClick={swipeFiltro.fechar}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            ref={swipeFiltro.sheetRef}
            className="janela-folha w-full max-w-md max-h-[85dvh] bg-surface-container-lowest rounded-t-3xl border-t border-outline-variant shadow-xl px-5 pb-5 pt-2 safe-bottom flex flex-col gap-4 overflow-y-auto"
          >
            <button
              type="button"
              aria-label="Arraste ou toque para fechar"
              onClick={swipeFiltro.fechar}
              {...swipeFiltro.dragHandlers}
              className="w-full flex justify-center pt-1 pb-2 cursor-grab active:cursor-grabbing touch-none shrink-0"
            >
              <span className="w-10 h-1.5 rounded-full bg-outline-variant" />
            </button>

            <div className="flex items-center justify-between" {...swipeFiltro.dragHandlers}>
              <h2 className="font-title text-title-lg text-on-surface">Filtros</h2>
              <button
                type="button"
                aria-label="Fechar filtros"
                onClick={swipeFiltro.fechar}
                className="hidden sm:flex w-8 h-8 rounded-full bg-surface-container text-on-surface-variant items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {!lockedClasseId && classesAtivas.length > 0 && (
                <div className="space-y-2">
                  <span className="font-label text-label-md text-on-surface-variant block">
                    Classe
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setFiltroClasseId('todas')}
                      className={`px-3.5 py-1.5 rounded-full font-label text-label-md border transition-colors ${
                        filtroClasseId === 'todas'
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                      }`}
                    >
                      Todas as classes
                    </button>
                    {classesAtivas.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setFiltroClasseId(c.id)}
                        className={`px-3.5 py-1.5 rounded-full font-label text-label-md border transition-colors ${
                          filtroClasseId === c.id
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                        }`}
                      >
                        {c.nome}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <span className="font-label text-label-md text-on-surface-variant block">
                  Papel na EBD
                </span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'todos', label: 'Todos' },
                      { id: 'aluno', label: 'Alunos' },
                      { id: 'professor', label: 'Professores' },
                      { id: 'visitante', label: 'Visitantes' },
                      { id: 'nao_matriculado', label: 'Não matriculados' },
                    ] as const
                  ).map((fp) => (
                    <button
                      key={fp.id}
                      type="button"
                      onClick={() => setFiltroPapel(fp.id)}
                      className={`px-3.5 py-1.5 rounded-full font-label text-label-md border transition-colors ${
                        filtroPapel === fp.id
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                      }`}
                    >
                      {fp.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-2 border-t border-outline-variant">
              <button
                type="button"
                onClick={() => {
                  if (!lockedClasseId) setFiltroClasseId('todas');
                  setFiltroPapel('todos');
                  setFiltroSheetAberto(false);
                }}
                className="flex-1 h-11 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-lg"
              >
                Limpar
              </button>
              <button
                type="button"
                onClick={swipeFiltro.fechar}
                className="flex-1 h-11 rounded-xl bg-primary text-on-primary font-label text-label-lg"
              >
                Aplicar Filtros
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
