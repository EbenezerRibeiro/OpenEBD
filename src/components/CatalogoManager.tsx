import React, { useMemo, useState } from 'react';
import { Check, ListPlus, Plus, Search, Tag, Trash2 } from 'lucide-react';
import {
  criarCatalogoItem,
  gerarCatalogoPadrao,
  isCatalogoAtivo,
} from '../domain/business.ts';
import { EDICOES_SUGERIDAS, type CatalogoItem, type EdicaoRevista } from '../domain/types.ts';
import { useApp } from '../context/AppContext.tsx';

export function CatalogoManager() {
  const { state, trimestreAtivo, updateState } = useApp();

  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'ativos' | 'inativos'>('todos');
  const [showNovoForm, setShowNovoForm] = useState(false);

  const [classe, setClasse] = useState('');
  const [edicao, setEdicao] = useState<EdicaoRevista>('Aluno');
  const [precoCusto, setPrecoCusto] = useState('11.99');
  const [precoVenda, setPrecoVenda] = useState('11.99');

  const catalogoTrimestre = useMemo(
    () =>
      trimestreAtivo
        ? state.catalogo.filter((c) => c.trimestreId === trimestreAtivo.id)
        : [],
    [state.catalogo, trimestreAtivo],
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

  if (!trimestreAtivo) return null;

  const totalAtivas = catalogoTrimestre.filter((c) => isCatalogoAtivo(c)).length;

  const importarPadrao = async () => {
    await updateState((prev) => {
      const novos = gerarCatalogoPadrao(trimestreAtivo.id, prev.catalogo);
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
    setShowNovoForm(false);
  };

  const atualizarPreco = (
    id: string,
    campo: 'precoCusto' | 'precoVenda',
    valorRaw: string,
  ) => {
    const num = Number(valorRaw.replace(',', '.'));
    if (!Number.isFinite(num) || num < 0) return;
    void updateState((prev) => ({
      ...prev,
      catalogo: prev.catalogo.map((c) => (c.id === id ? { ...c, [campo]: num } : c)),
    }));
  };

  const toggleAtivo = (id: string) => {
    void updateState((prev) => ({
      ...prev,
      catalogo: prev.catalogo.map((c) =>
        c.id === id ? { ...c, ativo: !isCatalogoAtivo(c) } : c,
      ),
    }));
  };

  const removerItem = (id: string) => {
    void updateState((prev) => ({
      ...prev,
      catalogo: prev.catalogo.filter((c) => c.id !== id),
    }));
  };

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Cabeçalho do Catálogo (estilo Stitch) */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <div className="w-11 h-11 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Tabela de Preços — {trimestreAtivo.nome}
              </h2>
              <p className="font-body text-label-md text-on-surface-variant">
                Gerencie custos, valores de repasse e desative edições sem apagar.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => void importarPadrao()}
              className="min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md inline-flex items-center gap-gutter-xs hover:bg-surface-container-low"
            >
              <ListPlus className="w-4 h-4" /> Carregar Padrão CBAD (33 itens)
            </button>
            <button
              type="button"
              onClick={() => setShowNovoForm((v) => !v)}
              className="min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg inline-flex items-center gap-gutter-xs hover:bg-on-primary-container"
            >
              <Plus className="w-4 h-4" /> Nova Revista
            </button>
          </div>
        </div>

        {/* Formulário de Nova Revista (colapsável) */}
        {showNovoForm && (
          <form
            onSubmit={adicionarItem}
            className="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end p-gutter-md rounded bg-surface-container-low border border-outline-variant"
          >
            <div className="md:col-span-4">
              <label className="block font-label text-label-sm mb-1">Revista / Classe *</label>
              <input
                type="text"
                required
                value={classe}
                onChange={(e) => setClasse(e.target.value)}
                placeholder="Ex.: Adultos, Juniores, Caderneta..."
                className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block font-label text-label-sm mb-1">Edição / Tipo</label>
              <input
                type="text"
                list="edicoes-sugeridas"
                value={edicao}
                onChange={(e) => setEdicao(e.target.value)}
                placeholder="Aluno, Mestre, Visual..."
                className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
              />
              <datalist id="edicoes-sugeridas">
                {EDICOES_SUGERIDAS.map((ed) => (
                  <option key={ed} value={ed} />
                ))}
              </datalist>
            </div>
            <div className="md:col-span-2">
              <label className="block font-label text-label-sm mb-1">Custo R$</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={precoCusto}
                onChange={(e) => setPrecoCusto(e.target.value)}
                className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest font-mono"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-label text-label-sm mb-1">Cobrado R$</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={precoVenda}
                onChange={(e) => setPrecoVenda(e.target.value)}
                className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest font-mono"
              />
            </div>
            <div className="md:col-span-1">
              <button
                type="submit"
                className="w-full min-h-11 rounded bg-primary text-on-primary font-label text-label-md flex items-center justify-center"
                aria-label="Salvar nova revista"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
          </form>
        )}

        {/* Busca, filtro e contador */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-variant/70">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar revista ou edição..."
              className="w-full min-h-10 pl-9 pr-3 rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md"
            />
          </div>

          <div className="flex items-center gap-gutter-xs flex-wrap">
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
                className={`min-h-10 px-3 rounded-full font-label text-label-sm border ${
                  filtroStatus === f.id
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                }`}
              >
                {f.label}
              </button>
            ))}

            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm tabular-nums ml-auto sm:ml-2">
              <Check className="w-3.5 h-3.5" /> {totalAtivas} ativas
            </span>
          </div>
        </div>
      </div>

      {/* Grupos por Classe (estilo Stitch) */}
      {grupos.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xl text-center text-on-surface-variant font-body text-body-md">
          {catalogoTrimestre.length === 0
            ? 'Nenhuma revista cadastrada ainda. Clique em "Carregar Padrão CBAD (33 itens)" ou "+ Nova Revista".'
            : 'Nenhum item encontrado para este filtro.'}
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {grupos.map(([nomeGrupo, itens]) => (
            <section
              key={nomeGrupo}
              aria-label={`Classe ${nomeGrupo}`}
              className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden shadow-sm"
            >
              <header className="bg-surface-container-low border-b border-outline-variant px-gutter-lg py-gutter-sm flex items-center justify-between gap-gutter-md">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-primary-container text-on-primary-container font-label text-label-md">
                  {nomeGrupo}
                </span>
                <span className="font-label text-label-md text-on-surface-variant tabular-nums">
                  {itens.length} {itens.length === 1 ? 'edição' : 'edições'}
                </span>
              </header>

              <div className="divide-y divide-outline-variant">
                {itens.map((item) => {
                  const ativo = isCatalogoAtivo(item);
                  return (
                    <div
                      key={item.id}
                      className={`p-gutter-md md:px-gutter-lg grid grid-cols-1 lg:grid-cols-[1fr_auto_auto] items-start lg:items-center gap-gutter-md ${
                        !ativo ? 'bg-surface-container-low/60 opacity-75' : ''
                      }`}
                    >
                      {/* Esquerda: Título + Edição */}
                      <div className="flex flex-wrap items-center gap-gutter-sm">
                        <span className="font-title text-title-md text-on-surface">
                          {item.classe}
                        </span>
                        <span className="inline-flex items-center px-2.5 py-1 rounded bg-surface-container text-on-surface-variant font-label text-label-md">
                          {item.edicao}
                        </span>
                      </div>

                      {/* Meio: Inputs lado a lado de Custo e Valor Cobrado */}
                      <div className="grid grid-cols-2 gap-gutter-sm w-full lg:w-auto">
                        <div className="flex flex-col gap-1">
                          <label
                            htmlFor={`cost-${item.id}`}
                            className="font-label text-label-sm text-on-surface-variant"
                          >
                            Preço de Custo R$
                          </label>
                          <input
                            id={`cost-${item.id}`}
                            type="number"
                            step="0.01"
                            min="0"
                            defaultValue={item.precoCusto.toFixed(2)}
                            onBlur={(e) => atualizarPreco(item.id, 'precoCusto', e.target.value)}
                            className="w-full lg:w-28 min-h-11 px-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label
                            htmlFor={`price-${item.id}`}
                            className="font-label text-label-sm text-on-surface-variant"
                          >
                            Valor Cobrado R$
                          </label>
                          <input
                            id={`price-${item.id}`}
                            type="number"
                            step="0.01"
                            min="0"
                            defaultValue={item.precoVenda.toFixed(2)}
                            onBlur={(e) => atualizarPreco(item.id, 'precoVenda', e.target.value)}
                            className="w-full lg:w-28 min-h-11 px-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Direita: Switch Pill Ativa/Inativa + Excluir */}
                      <div className="flex items-center justify-between lg:justify-end gap-gutter-sm w-full lg:w-auto">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={ativo}
                          onClick={() => toggleAtivo(item.id)}
                          className={`min-h-11 inline-flex items-center gap-gutter-sm py-1 rounded-full font-label text-label-md transition-colors ${
                            ativo
                              ? 'pl-4 pr-1.5 bg-success-container text-on-success-container'
                              : 'pl-1.5 pr-4 bg-surface-container-low text-on-surface-variant border border-outline-variant'
                          }`}
                        >
                          {ativo ? (
                            <>
                              <span>Ativa</span>
                              <span className="w-7 h-7 rounded-full bg-success text-on-success flex items-center justify-center">
                                <Check className="w-4 h-4" />
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="w-7 h-7 rounded-full bg-outline-variant" />
                              <span>Inativa</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => removerItem(item.id)}
                          aria-label={`Excluir ${item.classe} ${item.edicao}`}
                          title="Excluir permanentemente"
                          className="min-h-11 min-w-11 rounded flex items-center justify-center text-error hover:bg-error-container"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
