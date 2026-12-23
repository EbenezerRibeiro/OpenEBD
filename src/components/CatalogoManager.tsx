import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Pencil,
  Plus,
  PlusCircle,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  criarCatalogoItem,
  formatBRL,
  gerarCatalogoPadrao,
  isCatalogoAtivo,
  isNotDeleted,
} from '../domain/business.ts';
import { EDICOES_SUGERIDAS, type CatalogoItem, type EdicaoRevista } from '../domain/types.ts';
import { useApp } from '../context/AppContext.tsx';

const EDICOES_PILLS = ['Aluno', 'Mestre', 'Gigante Aluno', 'Visual'] as const;

export function CatalogoManager() {
  const { state, trimestreAtivo: trimestreGlobal, updateState } = useApp();

  const trimestresDisponiveis = useMemo(
    () =>
      state.trimestres
        .filter(isNotDeleted)
        .sort((a, b) => b.ano - a.ano || b.numero - a.numero),
    [state.trimestres],
  );

  const [trimestreCatId, setTrimestreCatId] = useState<string>('');
  const trimestreAtivo = useMemo(() => {
    if (trimestreCatId) {
      const encontrado = trimestresDisponiveis.find((t) => t.id === trimestreCatId);
      if (encontrado) return encontrado;
    }
    return trimestreGlobal ?? trimestresDisponiveis[0];
  }, [trimestreCatId, trimestresDisponiveis, trimestreGlobal]);

  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'ativos' | 'inativos'>('todos');
  const [showMobileForm, setShowMobileForm] = useState(false);
  const [syncTurmasOk, setSyncTurmasOk] = useState(false);

  // Formulário Adicionar Revista
  const [classe, setClasse] = useState('');
  const [edicao, setEdicao] = useState<EdicaoRevista>('Aluno');
  const [precoCusto, setPrecoCusto] = useState('11.99');
  const [precoVenda, setPrecoVenda] = useState('11.99');

  // Edição inline via botão Lápis (fiel ao Stitch)
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editEdicao, setEditEdicao] = useState('');
  const [editCusto, setEditCusto] = useState('');
  const [editVenda, setEditVenda] = useState('');

  const catalogoTrimestre = useMemo(
    () =>
      trimestreAtivo
        ? state.catalogo.filter((c) => c.trimestreId === trimestreAtivo.id && isNotDeleted(c))
        : [],
    [state.catalogo, trimestreAtivo],
  );

  const classesSugeridas = useMemo(
    () => state.classes.filter(isNotDeleted).map((c) => c.nome),
    [state.classes],
  );

  const grupos = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const filtrados = catalogoTrimestre.filter((c) => {
      const ativo = isCatalogoAtivo(c);
      if (filtroStatus === 'ativos' && !ativo) return false;
      if (filtroStatus === 'inativos' && ativo) return false;
      if (!q) return true;
      return c.classe.toLowerCase().includes(q) || c.edicao.toLowerCase().includes(q);
    });

    const mapa = new Map<string, CatalogoItem[]>();
    for (const item of filtrados) {
      const lista = mapa.get(item.classe) ?? [];
      lista.push(item);
      mapa.set(item.classe, lista);
    }
    return Array.from(mapa.entries());
  }, [catalogoTrimestre, busca, filtroStatus]);

  const turmasAtivasQtd = useMemo(
    () => state.classes.filter((c) => isNotDeleted(c) && c.ativo).length,
    [state.classes],
  );

  if (!trimestreAtivo) {
    return (
      <div className="rounded-xl bg-surface-container-lowest border border-outline-variant p-8 text-center font-body text-body-md text-on-surface-variant">
        Crie ou ative um trimestre na aba <strong>Trimestres</strong> para gerenciar o catálogo de revistas.
      </div>
    );
  }

  const totalAtivas = catalogoTrimestre.filter((c) => isCatalogoAtivo(c)).length;

  const importarPadrao = async () => {
    await updateState((prev) => {
      const novos = gerarCatalogoPadrao(trimestreAtivo.id, prev.catalogo);
      if (novos.length === 0) return prev;
      return { ...prev, catalogo: [...prev.catalogo, ...novos] };
    });
  };

  const clonarCatalogoDoEmAula = async () => {
    if (!trimestreGlobal || trimestreGlobal.id === trimestreAtivo.id) return;
    await updateState((prev) => {
      const origem = prev.catalogo.filter(
        (c) => c.trimestreId === trimestreGlobal.id && isCatalogoAtivo(c),
      );
      if (origem.length === 0) return prev;
      const existentes = new Set(
        prev.catalogo
          .filter((c) => c.trimestreId === trimestreAtivo.id && isNotDeleted(c))
          .map((c) => `${c.classe.toLowerCase()}::${c.edicao.toLowerCase()}`),
      );
      const novos = origem
        .filter((c) => !existentes.has(`${c.classe.toLowerCase()}::${c.edicao.toLowerCase()}`))
        .map((c) =>
          criarCatalogoItem({
            trimestreId: trimestreAtivo.id,
            classe: c.classe,
            edicao: c.edicao,
            precoCusto: c.precoCusto,
            precoVenda: c.precoVenda,
            ativo: true,
          }),
        );
      if (novos.length === 0) return prev;
      return { ...prev, catalogo: [...prev.catalogo, ...novos] };
    });
  };

  const adicionarItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classe.trim()) return;
    const item = criarCatalogoItem({
      trimestreId: trimestreAtivo.id,
      classe,
      edicao: edicao.trim() || 'Aluno',
      precoCusto: Number(precoCusto.replace(',', '.')) || 0,
      precoVenda: Number(precoVenda.replace(',', '.')) || 0,
      ativo: true,
    });
    await updateState((prev) => ({
      ...prev,
      catalogo: [...prev.catalogo, item],
    }));
    setClasse('');
    setShowMobileForm(false);
  };

  const iniciarEdicao = (item: CatalogoItem) => {
    setEditandoId(item.id);
    setEditEdicao(item.edicao);
    setEditCusto(item.precoCusto.toFixed(2));
    setEditVenda(item.precoVenda.toFixed(2));
  };

  const salvarEdicao = (id: string) => {
    const custoNum = Number(editCusto.replace(',', '.'));
    const vendaNum = Number(editVenda.replace(',', '.'));
    void updateState((prev) => ({
      ...prev,
      catalogo: prev.catalogo.map((c) =>
        c.id === id
          ? {
              ...c,
              edicao: editEdicao.trim() || c.edicao,
              precoCusto: Number.isFinite(custoNum) && custoNum >= 0 ? custoNum : c.precoCusto,
              precoVenda: Number.isFinite(vendaNum) && vendaNum >= 0 ? vendaNum : c.precoVenda,
              updatedAt: new Date().toISOString(),
            }
          : c,
      ),
    }));
    setEditandoId(null);
  };

  const normalizarNome = (s: string) =>
    s
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  const sincronizarTurmaComCatalogo = (
    classes: typeof state.classes,
    catalogoAtualizado: typeof state.catalogo,
    nomeClasseAlvo: string,
  ) => {
    const normAlvo = normalizarNome(nomeClasseAlvo);
    const temAlgumaAtiva = catalogoAtualizado.some(
      (c) =>
        c.trimestreId === trimestreAtivo.id &&
        isCatalogoAtivo(c) &&
        normalizarNome(c.classe) === normAlvo,
    );
    const agora = new Date().toISOString();
    return classes.map((cls) =>
      isNotDeleted(cls) && normalizarNome(cls.nome) === normAlvo
        ? { ...cls, ativo: temAlgumaAtiva, updatedAt: agora }
        : cls,
    );
  };

  const toggleAtivo = (id: string) => {
    void updateState((prev) => {
      const alvo = prev.catalogo.find((c) => c.id === id);
      const novoCatalogo = prev.catalogo.map((c) =>
        c.id === id
          ? { ...c, ativo: !isCatalogoAtivo(c), updatedAt: new Date().toISOString() }
          : c,
      );
      return {
        ...prev,
        catalogo: novoCatalogo,
        classes: alvo
          ? sincronizarTurmaComCatalogo(prev.classes, novoCatalogo, alvo.classe)
          : prev.classes,
      };
    });
  };

  const toggleGrupoTurma = (nomeGrupo: string, ativar: boolean) => {
    const normAlvo = normalizarNome(nomeGrupo);
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      catalogo: prev.catalogo.map((c) =>
        c.trimestreId === trimestreAtivo.id && normalizarNome(c.classe) === normAlvo
          ? { ...c, ativo: ativar, updatedAt: agora }
          : c,
      ),
      classes: prev.classes.map((cls) =>
        isNotDeleted(cls) && normalizarNome(cls.nome) === normAlvo
          ? { ...cls, ativo: ativar, updatedAt: agora }
          : cls,
      ),
    }));
  };

  const sincronizarTodasTurmasComCatalogo = async () => {
    const classesComRevistaAtiva = new Set(
      catalogoTrimestre
        .filter((c) => isCatalogoAtivo(c))
        .map((c) => normalizarNome(c.classe)),
    );
    const agora = new Date().toISOString();
    await updateState((prev) => ({
      ...prev,
      classes: prev.classes.map((cls) =>
        isNotDeleted(cls)
          ? {
              ...cls,
              ativo: classesComRevistaAtiva.has(normalizarNome(cls.nome)),
              updatedAt: agora,
            }
          : cls,
      ),
    }));
    setSyncTurmasOk(true);
    setTimeout(() => setSyncTurmasOk(false), 2500);
  };

  const removerItem = (id: string) => {
    void updateState((prev) => {
      const alvo = prev.catalogo.find((c) => c.id === id);
      // Marca como excluído em vez de remover, senão a sincronização traria o item de volta.
      const agora = new Date().toISOString();
      const novoCatalogo = prev.catalogo.map((c) =>
        c.id === id ? { ...c, deletedAt: agora, updatedAt: agora } : c,
      );
      return {
        ...prev,
        catalogo: novoCatalogo,
        classes: alvo
          ? sincronizarTurmaComCatalogo(prev.classes, novoCatalogo, alvo.classe)
          : prev.classes,
      };
    });
  };

  const renderFormNovaRevista = (compactoMobile = false) => (
    <form onSubmit={(e) => void adicionarItem(e)} className="space-y-4">
      <div>
        <label className="block font-label text-label-md text-on-surface-variant mb-1.5">
          Classe / Revista *
        </label>
        <input
          type="text"
          required
          list="classes-catalogo-sugeridas"
          value={classe}
          onChange={(e) => setClasse(e.target.value)}
          placeholder="Ex.: Adultos, Jovens, Primário..."
          className="w-full min-h-10 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
        />
        <datalist id="classes-catalogo-sugeridas">
          {classesSugeridas.map((nome) => (
            <option key={nome} value={nome} />
          ))}
        </datalist>
      </div>

      {/* Edição (Pills 2x2 fiel ao Stitch + opção personalizada) */}
      <div>
        <span className="block font-label text-label-md text-on-surface-variant mb-1.5">
          Edição
        </span>
        <div className="grid grid-cols-2 gap-2 mb-2">
          {EDICOES_PILLS.map((pill) => {
            const selecionada = edicao === pill;
            return (
              <button
                key={pill}
                type="button"
                onClick={() => setEdicao(pill)}
                className={`px-3 py-2 rounded-lg border font-label text-label-md text-center transition-all ${
                  selecionada
                    ? 'border-primary bg-primary-container/40 text-primary font-semibold'
                    : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                {pill === 'Gigante Aluno' ? 'Gigante' : pill}
              </button>
            );
          })}
        </div>
        <input
          type="text"
          list="edicoes-sugeridas"
          value={edicao}
          onChange={(e) => setEdicao(e.target.value)}
          placeholder="Ou digite outra edição..."
          className="w-full min-h-9 px-3 rounded-lg border border-outline-variant bg-surface-container-low/50 font-body text-body-sm text-on-surface"
        />
        <datalist id="edicoes-sugeridas">
          {EDICOES_SUGERIDAS.map((ed) => (
            <option key={ed} value={ed} />
          ))}
        </datalist>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block font-label text-label-md text-on-surface-variant mb-1.5">
            Preço de Custo (R$)
          </label>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={precoCusto}
            onChange={(e) => setPrecoCusto(e.target.value)}
            className="w-full min-h-10 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest font-mono text-body-md text-on-surface tabular-nums"
          />
        </div>
        <div>
          <label className="block font-label text-label-md text-on-surface-variant mb-1.5">
            Preço de Venda (R$)
          </label>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={precoVenda}
            onChange={(e) => setPrecoVenda(e.target.value)}
            className="w-full min-h-10 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest font-mono text-body-md text-on-surface tabular-nums"
          />
        </div>
      </div>

      <div className={compactoMobile ? 'flex items-center justify-end gap-2 pt-1' : ''}>
        {compactoMobile && (
          <button
            type="button"
            onClick={() => setShowMobileForm(false)}
            className="min-h-10 px-4 rounded-lg border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          className={`${
            compactoMobile ? 'min-h-10 px-5' : 'w-full min-h-10 px-4'
          } rounded-lg bg-primary text-on-primary font-label text-label-lg inline-flex items-center justify-center gap-1.5 hover:opacity-95 active:scale-[0.99] transition-all`}
        >
          <Plus className="w-4 h-4" /> Adicionar ao Catálogo
        </button>
      </div>
    </form>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Coluna Esquerda Desktop (4 cols, sticky): Card Adicionar Revista + Ações Rápidas (fiel ao Stitch) */}
      <aside className="hidden lg:flex lg:flex-col gap-4 lg:col-span-4 lg:sticky lg:top-8">
        <section className="bg-surface-container-lowest rounded-xl border border-outline-variant p-5">
          <div className="flex items-center gap-2 mb-4">
            <PlusCircle className="w-5 h-5 text-primary shrink-0" />
            <h2 className="font-title text-title-md text-on-surface">
              Adicionar Revista
            </h2>
          </div>
          {renderFormNovaRevista(false)}
        </section>

        <section className="bg-surface-container-lowest rounded-xl border border-outline-variant p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="font-label text-[11px] text-on-surface-variant uppercase tracking-wider">
              Ações Rápidas
            </h3>
            <span className="font-label text-[11px] text-on-surface-variant tabular-nums">
              {totalAtivas} ativas · {turmasAtivasQtd} turmas
            </span>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => void importarPadrao()}
              className="w-full py-2 px-3 rounded-lg bg-surface-container-low hover:bg-surface-container border border-outline-variant text-on-surface font-label text-label-md flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4 text-primary" />
              <span>Importar Padrão CBAD</span>
            </button>

            {catalogoTrimestre.length > 0 && (
              <button
                type="button"
                onClick={() => void sincronizarTodasTurmasComCatalogo()}
                className="w-full py-2 px-3 rounded-lg bg-surface-container-low hover:bg-surface-container border border-outline-variant text-on-surface font-label text-label-md flex items-center justify-center gap-2 transition-colors"
              >
                {syncTurmasOk ? (
                  <Check className="w-4 h-4 text-success" />
                ) : (
                  <RefreshCw className="w-4 h-4 text-primary" />
                )}
                <span>
                  {syncTurmasOk ? 'Turmas sincronizadas ✓' : 'Sincronizar turmas na Chamada'}
                </span>
              </button>
            )}
          </div>
        </section>
      </aside>

      {/* Coluna Direita (8 cols Desktop / Full Mobile) */}
      <div className="lg:col-span-8 space-y-4">
        {/* Card Mobile de Ações Rápidas */}
        <section className="lg:hidden rounded-xl bg-surface-container-lowest border border-outline-variant p-4 space-y-3">
          <span className="block font-label text-label-sm text-on-surface-variant tabular-nums">
            {totalAtivas} revistas ativas · {turmasAtivasQtd} turmas na Chamada
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMobileForm((v) => !v)}
              className="min-h-9 px-4 rounded-full bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1.5 active:scale-95 transition-transform"
            >
              {showMobileForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              Nova Revista
            </button>

            <button
              type="button"
              onClick={() => void importarPadrao()}
              className="min-h-9 px-3.5 rounded-full border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-sm inline-flex items-center gap-1.5 active:scale-95 transition-transform"
            >
              <Download className="w-3.5 h-3.5 text-primary" /> Padrão CBAD
            </button>

            {catalogoTrimestre.length > 0 && (
              <button
                type="button"
                onClick={() => void sincronizarTodasTurmasComCatalogo()}
                className="min-h-9 px-3.5 rounded-full border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-sm inline-flex items-center gap-1.5 active:scale-95 transition-transform"
              >
                {syncTurmasOk ? (
                  <Check className="w-3.5 h-3.5 text-success" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 text-primary" />
                )}
                {syncTurmasOk ? 'Sincronizado ✓' : 'Sincronizar turmas'}
              </button>
            )}
          </div>

          {showMobileForm && (
            <div className="pt-3 border-t border-outline-variant">
              {renderFormNovaRevista(true)}
            </div>
          )}
        </section>

        {/* Card Único Branco com Busca + Lista Agrupada por Classe (100% fiel ao Stitch Desktop) */}
        <section className="bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden">
          {/* Barra de Busca Rápida + Seletor de Trimestre + Filtro discreto */}
          <div className="p-4 border-b border-outline-variant/60 flex flex-col gap-3">
            {trimestresDisponiveis.length > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-outline-variant/40">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-label text-label-sm text-on-surface-variant shrink-0">
                    Tabela de preços de:
                  </span>
                  <select
                    aria-label="Selecionar trimestre do catálogo"
                    value={trimestreAtivo.id}
                    onChange={(e) => {
                      setTrimestreCatId(e.target.value);
                      setEditandoId(null);
                    }}
                    className="min-h-8 px-2.5 rounded-lg border border-outline-variant bg-surface-container-low font-label text-label-md text-on-surface focus:border-primary focus:outline-none"
                  >
                    {trimestresDisponiveis.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome}
                        {t.ativo ? ' (Em aula)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {trimestreGlobal &&
                  trimestreGlobal.id !== trimestreAtivo.id &&
                  catalogoTrimestre.length === 0 && (
                    <button
                      type="button"
                      onClick={() => void clonarCatalogoDoEmAula()}
                      className="px-3 py-1 rounded-lg bg-primary-container/40 text-primary font-label text-label-sm hover:bg-primary-container/60 transition-colors"
                    >
                      Clonar de {trimestreGlobal.nome}
                    </button>
                  )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  enterKeyHint="search"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar revista ou classe..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low/60 text-on-surface font-body text-body-md placeholder:text-on-surface-variant/70 focus:bg-surface-container-lowest focus:border-primary focus:outline-none transition-colors"
                />
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {(
                  [
                    { id: 'todos', label: 'Todas' },
                    { id: 'ativos', label: 'Ativas' },
                    { id: 'inativos', label: 'Inativas' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltroStatus(f.id)}
                    className={`px-3 py-1.5 rounded-lg font-label text-label-sm transition-colors ${
                      filtroStatus === f.id
                        ? 'bg-primary-container/50 text-primary font-semibold'
                        : 'text-on-surface-variant hover:bg-surface-container-low'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Lista Agrupada por Classe */}
          {grupos.length === 0 ? (
            <div className="p-8 text-center text-on-surface-variant font-body text-body-md">
              {catalogoTrimestre.length === 0
                ? 'Nenhuma revista cadastrada ainda. Use "Importar Padrão CBAD" ou adicione uma revista.'
                : 'Nenhum item encontrado para este filtro.'}
            </div>
          ) : (
            <div className="divide-y divide-outline-variant/60">
              {grupos.map(([nomeGrupo, itens]) => {
                const grupoTemAtiva = itens.some((i) => isCatalogoAtivo(i));
                return (
                  <div key={nomeGrupo} className="p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <h3 className="font-title text-title-md text-on-surface truncate">
                          {nomeGrupo}
                        </h3>
                        <span className="font-label text-label-sm text-on-surface-variant tabular-nums shrink-0">
                          {itens.length} {itens.length === 1 ? 'edição' : 'edições'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleGrupoTurma(nomeGrupo, !grupoTemAtiva)}
                        className={`px-2.5 py-0.5 rounded-full font-label text-[11px] transition-all active:scale-95 shrink-0 ${
                          grupoTemAtiva
                            ? 'bg-success-container/70 text-on-success-container hover:opacity-90'
                            : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        {grupoTemAtiva ? 'Turma ativa' : 'Turma inativa'}
                      </button>
                    </div>

                    <div className="rounded-xl border border-outline-variant/60 divide-y divide-outline-variant/50 bg-surface-container-low/30">
                      {itens.map((item) => {
                        const ativo = isCatalogoAtivo(item);
                        const editando = editandoId === item.id;
                        const margem = item.precoVenda - item.precoCusto;
                        const margemPct =
                          item.precoCusto > 0
                            ? Math.round((margem / item.precoCusto) * 100)
                            : 0;

                        if (editando) {
                          return (
                            <div
                              key={item.id}
                              className="px-4 py-3 bg-surface-container-lowest space-y-2.5"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <div>
                                  <label className="block font-label text-[11px] text-on-surface-variant mb-1">
                                    Edição
                                  </label>
                                  <input
                                    type="text"
                                    value={editEdicao}
                                    onChange={(e) => setEditEdicao(e.target.value)}
                                    className="w-full min-h-9 px-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
                                  />
                                </div>
                                <div>
                                  <label className="block font-label text-[11px] text-on-surface-variant mb-1">
                                    Custo (R$)
                                  </label>
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    step="0.01"
                                    min="0"
                                    value={editCusto}
                                    onChange={(e) => setEditCusto(e.target.value)}
                                    className="w-full min-h-9 px-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest font-mono text-body-sm text-on-surface tabular-nums"
                                  />
                                </div>
                                <div>
                                  <label className="block font-label text-[11px] text-on-surface-variant mb-1">
                                    Venda (R$)
                                  </label>
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    step="0.01"
                                    min="0"
                                    value={editVenda}
                                    onChange={(e) => setEditVenda(e.target.value)}
                                    className="w-full min-h-9 px-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest font-mono text-body-sm text-on-surface tabular-nums"
                                  />
                                </div>
                              </div>
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditandoId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-outline-variant font-label text-label-sm text-on-surface-variant"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => salvarEdicao(item.id)}
                                  className="px-3.5 py-1.5 rounded-lg bg-primary text-on-primary font-label text-label-sm inline-flex items-center gap-1"
                                >
                                  <Check className="w-3.5 h-3.5" /> Salvar
                                </button>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={item.id}
                            className={`flex items-center justify-between px-4 py-3 gap-3 transition-opacity ${
                              !ativo ? 'opacity-55' : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="font-title text-body-md text-on-surface truncate">
                                {item.edicao}
                              </p>
                              <p className="font-body text-label-sm text-on-surface-variant mt-0.5 tabular-nums">
                                Custo {formatBRL(item.precoCusto)} · Venda {formatBRL(item.precoVenda)}
                                {margem > 0.009 && (
                                  <span className="text-success font-medium">
                                    {' · '}Margem +{formatBRL(margem)} ({margemPct}%)
                                  </span>
                                )}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {/* Toggle Switch iOS (igual ao Stitch) */}
                              <button
                                type="button"
                                role="switch"
                                aria-checked={ativo}
                                aria-label={ativo ? `Desativar ${item.edicao}` : `Ativar ${item.edicao}`}
                                onClick={() => toggleAtivo(item.id)}
                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                  ativo ? 'bg-primary' : 'bg-surface-container-highest'
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                    ativo ? 'translate-x-6' : 'translate-x-1'
                                  }`}
                                />
                              </button>

                              <button
                                type="button"
                                onClick={() => iniciarEdicao(item)}
                                title="Editar preços e edição"
                                aria-label={`Editar ${item.classe} ${item.edicao}`}
                                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => removerItem(item.id)}
                                title="Excluir revista"
                                aria-label={`Excluir ${item.classe} ${item.edicao}`}
                                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-error-container/60 hover:text-error transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
