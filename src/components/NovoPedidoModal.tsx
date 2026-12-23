import React, { useEffect, useMemo, useState } from 'react';
import { History, Minus, Plus, Search, ShoppingBag, X } from 'lucide-react';
import {
  criarCatalogoItem,
  criarPedido,
  formatBRL,
  formatTelefoneBR,
  gerarCatalogoPadrao,
  isCatalogoAtivo,
  isNotDeleted,
} from '../domain/business.ts';
import {
  aplicarMatriculasDePedidos,
  encontrarPendenciasMatriculaDoPedido,
  getDependentes,
} from '../domain/attendance.ts';
import type { FormaPagamento, Pedido, Pessoa, StatusPagamento } from '../domain/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { useSwipeToClose } from '../utils/useSwipeToClose.ts';

type PagamentoInicial = 'pendente' | 'pix' | 'dinheiro' | 'subsidiado';

interface SelecaoRevista {
  quantidade: number;
  paraQuem: string;
  pessoaId?: string;
}

export function NovoPedidoModal({
  open,
  onClose,
  preselectedPessoaId,
  trimestreIdInicial,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  preselectedPessoaId?: string | null;
  trimestreIdInicial?: string;
  onSuccess?: (pedidoId: string) => void;
}) {
  const { state, trimestreAtivo, updateState } = useApp();
  const { dragHandlers, sheetRef, fechar } = useSwipeToClose(onClose, open);

  const trimestresDisponiveis = useMemo(
    () =>
      state.trimestres
        .filter(isNotDeleted)
        .sort((a, b) => b.ano - a.ano || b.numero - a.numero),
    [state.trimestres],
  );

  const [trimestreSelecionadoId, setTrimestreSelecionadoId] = useState<string>(
    () => trimestreIdInicial || trimestreAtivo?.id || '',
  );

  const trimestreAlvo = useMemo(
    () =>
      trimestresDisponiveis.find((t) => t.id === trimestreSelecionadoId) ??
      trimestreAtivo ??
      trimestresDisponiveis[0],
    [trimestresDisponiveis, trimestreSelecionadoId, trimestreAtivo],
  );

  const catalogoTrimestre = useMemo(
    () =>
      trimestreAlvo
        ? state.catalogo.filter((c) => c.trimestreId === trimestreAlvo.id && isCatalogoAtivo(c))
        : [],
    [state.catalogo, trimestreAlvo],
  );

  const pessoasAtivas = useMemo(
    () => state.pessoas.filter((p) => isNotDeleted(p) && p.ativo).sort((a, b) => a.nome.localeCompare(b.nome)),
    [state.pessoas],
  );

  const responsaveisConhecidos = useMemo(() => {
    const mapa = new Map<string, Pedido>();
    const ordenados = [...state.pedidos]
      .filter(isNotDeleted)
      .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
    for (const p of ordenados) {
      const chave = p.responsavelNome.trim().toLowerCase();
      if (chave && !mapa.has(chave)) {
        mapa.set(chave, p);
      }
    }
    return mapa;
  }, [state.pedidos]);

  const [responsavelId, setResponsavelId] = useState<string | undefined>(undefined);
  const [responsavelNome, setResponsavelNome] = useState('');
  const [responsavelWhatsapp, setResponsavelWhatsapp] = useState('');
  const [trocandoPessoa, setTrocandoPessoa] = useState(true);
  const [buscaPessoa, setBuscaPessoa] = useState('');
  const [pagamentoInicial, setPagamentoInicial] = useState<PagamentoInicial>('pendente');
  const [matricularAutomaticamente, setMatricularAutomaticamente] = useState(true);
  const [observacao, setObservacao] = useState('');
  const [selecoes, setSelecoes] = useState<Record<string, SelecaoRevista>>({});
  const [revistaParaAdicionarId, setRevistaParaAdicionarId] = useState('');
  const [avisoHistorico, setAvisoHistorico] = useState('');
  const [erro, setErro] = useState('');

  const aplicarPedidoAnterior = (anterior: Pedido, pessoaCadastrada?: Pessoa) => {
    setResponsavelId(pessoaCadastrada?.id ?? anterior.responsavelId);
    setResponsavelNome(pessoaCadastrada?.nome ?? anterior.responsavelNome);
    setResponsavelWhatsapp(pessoaCadastrada?.whatsapp || anterior.responsavelWhatsapp || '');
    setTrocandoPessoa(false);
    setBuscaPessoa('');
    setErro('');

    if (anterior.statusPagamento === 'Subsidiado') setPagamentoInicial('subsidiado');
    const mapaInicial: Record<string, SelecaoRevista> = {};
    for (const itemAnt of anterior.itens) {
      const catAtual = catalogoTrimestre.find(
        (c) =>
          c.classe.toLowerCase() === itemAnt.classe.toLowerCase() &&
          c.edicao.toLowerCase() === itemAnt.edicao.toLowerCase(),
      );
      if (catAtual) {
        const existente = mapaInicial[catAtual.id];
        mapaInicial[catAtual.id] = {
          quantidade: (existente?.quantidade ?? 0) + itemAnt.quantidade,
          paraQuem: existente?.paraQuem || itemAnt.paraQuem || '',
          pessoaId: itemAnt.pessoaId ?? pessoaCadastrada?.id,
        };
      }
    }
    setSelecoes(mapaInicial);
    setAvisoHistorico(
      Object.keys(mapaInicial).length > 0
        ? `Preenchido com base no último pedido de ${anterior.responsavelNome} (preços de ${trimestreAlvo?.nome ?? 'atual'}).`
        : `Pedido anterior encontrado, mas o catálogo de ${trimestreAlvo?.nome ?? 'este trimestre'} ainda não possui essas revistas.`,
    );
  };

  const aplicarSugestoesPessoa = (pessoa: Pessoa) => {
    setResponsavelId(pessoa.id);
    setResponsavelNome(pessoa.nome);
    setResponsavelWhatsapp(pessoa.whatsapp || '');
    setTrocandoPessoa(false);
    setBuscaPessoa('');
    setErro('');

    const mapaInicial: Record<string, SelecaoRevista> = {};

    // 1. Prioriza último pedido do responsável
    const anterior = responsaveisConhecidos.get(pessoa.nome.trim().toLowerCase());
    if (anterior) {
      aplicarPedidoAnterior(anterior, pessoa);
      return;
    }

    // 2. Sugere pela classe da pessoa + dependentes (para professores, prioriza a turma que lecionam)
    const familia = [pessoa, ...getDependentes(pessoasAtivas, pessoa.id)];
    for (const membro of familia) {
      const turmaEfetivaId =
        membro.papel === 'professor' && membro.classeLecionaId
          ? membro.classeLecionaId
          : membro.classeId;
      const clsNome = state.classes.find((c) => c.id === turmaEfetivaId)?.nome ?? '';
      const edicaoAlvo = membro.papel === 'professor' ? 'Mestre' : 'Aluno';
      const cat =
        catalogoTrimestre.find(
          (c) =>
            c.classe.toLowerCase() === clsNome.toLowerCase() &&
            c.edicao.toLowerCase() === edicaoAlvo.toLowerCase(),
        ) ?? catalogoTrimestre.find((c) => c.classe.toLowerCase() === clsNome.toLowerCase());
      if (cat) {
        const existente = mapaInicial[cat.id];
        mapaInicial[cat.id] = {
          quantidade: (existente?.quantidade ?? 0) + 1,
          paraQuem: existente?.paraQuem ? `${existente.paraQuem}, ${membro.nome}` : membro.nome,
          pessoaId: membro.id,
        };
      }
    }

    setSelecoes(mapaInicial);
    if (Object.keys(mapaInicial).length > 0) {
      setAvisoHistorico(
        `Sugestão automática para ${pessoa.nome}${familia.length > 1 ? ` + ${familia.length - 1} dependente(s)` : ''}.`,
      );
    } else {
      setAvisoHistorico('');
    }
  };

  useEffect(() => {
    if (!open) return;
    setErro('');
    setAvisoHistorico('');
    setObservacao('');
    setPagamentoInicial('pendente');
    setMatricularAutomaticamente(true);
    setBuscaPessoa('');
    setTrimestreSelecionadoId(trimestreIdInicial || trimestreAtivo?.id || '');

    if (preselectedPessoaId) {
      const p = pessoasAtivas.find((x) => x.id === preselectedPessoaId);
      if (p) {
        aplicarSugestoesPessoa(p);
        return;
      }
    }

    setResponsavelId(undefined);
    setResponsavelNome('');
    setResponsavelWhatsapp('');
    setTrocandoPessoa(true);
    setSelecoes({});
  }, [open, preselectedPessoaId, trimestreIdInicial, trimestreAtivo?.id]);

  const sugestoesResponsaveis = useMemo(() => {
    const q = buscaPessoa.trim().toLowerCase();
    if (!q) return [];
    const resultados: Array<{
      chave: string;
      nome: string;
      subtitulo: string;
      pessoa?: Pessoa;
      pedidoAnterior?: Pedido;
    }> = [];
    const nomesVistos = new Set<string>();

    for (const p of pessoasAtivas) {
      if (p.nome.toLowerCase().includes(q) || p.whatsapp.includes(q)) {
        const norm = p.nome.trim().toLowerCase();
        nomesVistos.add(norm);
        const cls = state.classes.find((c) => c.id === p.classeId)?.nome;
        const ant = responsaveisConhecidos.get(norm);
        resultados.push({
          chave: `pes-${p.id}`,
          nome: p.nome,
          subtitulo: ant
            ? `${cls ? `${cls} · ` : ''}Último pedido (${ant.itens.reduce((a, i) => a + i.quantidade, 0)} rev.)`
            : cls ?? 'Cadastrado',
          pessoa: p,
          pedidoAnterior: ant,
        });
      }
    }

    for (const [norm, ped] of responsaveisConhecidos.entries()) {
      if (nomesVistos.has(norm)) continue;
      if (ped.responsavelNome.toLowerCase().includes(q) || ped.responsavelWhatsapp.includes(q)) {
        const qtd = ped.itens.reduce((a, i) => a + i.quantidade, 0);
        resultados.push({
          chave: `ped-${ped.id}`,
          nome: ped.responsavelNome,
          subtitulo: `Pedido anterior (${qtd} ${qtd === 1 ? 'rev.' : 'rev.'})`,
          pedidoAnterior: ped,
        });
      }
    }

    return resultados.slice(0, 6);
  }, [pessoasAtivas, buscaPessoa, state.classes, responsaveisConhecidos]);

  const pedidoAnteriorDoNomeAtual = useMemo(() => {
    const nome = (responsavelNome || buscaPessoa).trim().toLowerCase();
    if (!nome) return undefined;
    return responsaveisConhecidos.get(nome);
  }, [responsavelNome, buscaPessoa, responsaveisConhecidos]);

  const catalogoAgrupado = useMemo(() => {
    const mapa = new Map<string, typeof catalogoTrimestre>();
    for (const cat of catalogoTrimestre) {
      const lista = mapa.get(cat.classe) ?? [];
      lista.push(cat);
      mapa.set(cat.classe, lista);
    }
    return Array.from(mapa.entries());
  }, [catalogoTrimestre]);

  const itensSelecionados = useMemo(() => {
    return catalogoTrimestre
      .map((cat) => {
        const sel = selecoes[cat.id];
        if (!sel || sel.quantidade <= 0) return null;
        return {
          cat,
          quantidade: sel.quantidade,
          paraQuem: sel.paraQuem,
          pessoaId: sel.pessoaId,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [catalogoTrimestre, selecoes]);

  const totalRevistas = itensSelecionados.reduce((acc, i) => acc + i.quantidade, 0);
  const totalValor = itensSelecionados.reduce(
    (acc, i) => acc + i.quantidade * i.cat.precoVenda,
    0,
  );

  if (!open || !trimestreAlvo) return null;

  const clonarOuGerarCatalogoParaAlvo = async () => {
    await updateState((prev) => {
      const origem =
        trimestreAtivo && trimestreAtivo.id !== trimestreAlvo.id
          ? prev.catalogo.filter((c) => c.trimestreId === trimestreAtivo.id && isCatalogoAtivo(c))
          : [];
      const novos =
        origem.length > 0
          ? origem.map((c) =>
              criarCatalogoItem({
                trimestreId: trimestreAlvo.id,
                classe: c.classe,
                edicao: c.edicao,
                precoCusto: c.precoCusto,
                precoVenda: c.precoVenda,
                ativo: true,
              }),
            )
          : gerarCatalogoPadrao(trimestreAlvo.id, prev.catalogo);
      if (novos.length === 0) return prev;
      return { ...prev, catalogo: [...prev.catalogo, ...novos] };
    });
  };

  const alterarQuantidade = (catId: string, delta: number) => {
    setSelecoes((prev) => {
      const atual = prev[catId] ?? { quantidade: 0, paraQuem: '' };
      const prox = Math.max(0, Math.min(50, atual.quantidade + delta));
      if (prox === 0) {
        const copia = { ...prev };
        delete copia[catId];
        return copia;
      }
      return { ...prev, [catId]: { ...atual, quantidade: prox } };
    });
  };

  const alterarParaQuem = (catId: string, valor: string, pessoaId?: string) => {
    setSelecoes((prev) => {
      const atual = prev[catId];
      if (!atual) return prev;
      return {
        ...prev,
        [catId]: {
          ...atual,
          paraQuem: valor,
          pessoaId,
        },
      };
    });
  };

  const getSugestoesParaQuem = (classeNome: string, termo: string): Pessoa[] => {
    const q = termo.trim().toLowerCase();
    if (!q) return [];
    const clsNorm = classeNome.trim().toLowerCase();
    return pessoasAtivas
      .filter((p) => p.nome.toLowerCase().includes(q))
      .sort((a, b) => {
        const cA = state.classes.find((c) => c.id === a.classeId)?.nome.trim().toLowerCase() ?? '';
        const cB = state.classes.find((c) => c.id === b.classeId)?.nome.trim().toLowerCase() ?? '';
        const aMesma = cA === clsNorm || cA.includes(clsNorm) || clsNorm.includes(cA) ? 0 : 1;
        const bMesma = cB === clsNorm || cB.includes(clsNorm) || clsNorm.includes(cB) ? 0 : 1;
        return aMesma - bMesma || a.nome.localeCompare(b.nome);
      })
      .slice(0, 6);
  };

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');

    const nomeFinal = responsavelNome.trim() || buscaPessoa.trim();
    if (!nomeFinal) {
      setErro('Informe ou selecione o responsável pelo pedido.');
      return;
    }
    if (itensSelecionados.length === 0) {
      setErro('Escolha pelo menos 1 revista usando o botão "+".');
      return;
    }

    const formaPagamento: FormaPagamento =
      pagamentoInicial === 'dinheiro'
        ? 'Dinheiro'
        : pagamentoInicial === 'subsidiado'
          ? 'Subsidiado'
          : 'PIX';
    const statusPagamento: StatusPagamento =
      pagamentoInicial === 'subsidiado'
        ? 'Subsidiado'
        : pagamentoInicial === 'pix' || pagamentoInicial === 'dinheiro'
          ? 'Pago'
          : 'Pendente';

    const novoPedido = criarPedido({
      trimestre: trimestreAlvo,
      responsavelId,
      responsavelNome: nomeFinal,
      responsavelWhatsapp,
      formaPagamento,
      statusPagamento,
      observacao,
      itens: itensSelecionados.map((i) => ({
        catalogo: i.cat,
        quantidade: i.quantidade,
        pessoaId: i.pessoaId,
        paraQuem: i.paraQuem || undefined,
      })),
    });

    await updateState((prev) => {
      const comPedido = {
        ...prev,
        pedidos: [novoPedido, ...prev.pedidos],
      };
      if (!matricularAutomaticamente) return comPedido;
      const pendencias = encontrarPendenciasMatriculaDoPedido(comPedido, novoPedido);
      return pendencias.length > 0
        ? aplicarMatriculasDePedidos(comPedido, pendencias)
        : comPedido;
    });

    onSuccess?.(novoPedido.id);
    onClose();
  };

  const classeResponsavel = responsavelId
    ? state.classes.find(
        (c) => c.id === pessoasAtivas.find((p) => p.id === responsavelId)?.classeId,
      )?.nome
    : undefined;

  return (
    <div
      className="janela-fundo fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 backdrop-blur-[2px] sm:p-4"
      onClick={fechar}
    >
      <form
        onSubmit={(e) => void handleSalvar(e)}
        onClick={(e) => e.stopPropagation()}
        ref={sheetRef}
        className="janela-folha w-full sm:max-w-lg max-h-[92dvh] bg-surface-container-lowest rounded-t-3xl sm:rounded-2xl border border-outline-variant shadow-xl flex flex-col overflow-hidden"
      >
        {/* Drag handle Mobile */}
        <div
          {...dragHandlers}
          onClick={fechar}
          className="sm:hidden flex justify-center pt-3 pb-1.5 cursor-grab active:cursor-grabbing touch-none"
          aria-label="Arraste ou toque para fechar"
        >
          <span className="w-11 h-1.5 rounded-full bg-outline-variant" />
        </div>

        {/* Header */}
        <header
          {...dragHandlers}
          className="px-5 py-3.5 sm:py-4 border-b border-outline-variant flex items-center justify-between gap-3 touch-pan-x"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="hidden sm:flex w-9 h-9 rounded-xl bg-primary-container text-primary items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-headline text-headline-sm text-on-surface truncate">
                Novo Pedido de Revista
              </h2>
              {trimestresDisponiveis.length > 1 ? (
                <select
                  aria-label="Trimestre do pedido"
                  value={trimestreAlvo.id}
                  onChange={(e) => {
                    setTrimestreSelecionadoId(e.target.value);
                    setSelecoes({});
                    setAvisoHistorico('');
                  }}
                  className="mt-0.5 text-label-sm font-label text-primary bg-primary-container/30 border border-primary/25 rounded-lg px-2 py-0.5 focus:outline-none"
                >
                  {trimestresDisponiveis.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                      {t.ativo ? ' (Em aula)' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="font-label text-label-sm text-on-surface-variant">
                  {trimestreAlvo.nome}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={fechar}
            aria-label="Fechar"
            className="hidden sm:flex w-8 h-8 rounded-full bg-surface-container text-on-surface-variant hover:text-on-surface items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* 1. Responsável */}
          <section className="space-y-2.5">
            <label className="block font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
              Responsável
            </label>

            {!trocandoPessoa && responsavelNome ? (
              <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-title text-title-md text-on-surface truncate">
                      {responsavelNome}
                    </span>
                    {classeResponsavel && (
                      <span className="px-2 py-0.5 rounded-full bg-primary-container/60 text-primary font-label text-label-sm">
                        {classeResponsavel}
                      </span>
                    )}
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    {responsavelWhatsapp
                      ? formatTelefoneBR(responsavelWhatsapp)
                      : 'Sem WhatsApp cadastrado'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTrocandoPessoa(true)}
                  className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest font-label text-label-md text-primary hover:bg-surface-container shrink-0"
                >
                  Trocar
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Buscar pessoa cadastrada ou digitar novo nome..."
                    value={buscaPessoa || responsavelNome}
                    onChange={(e) => {
                      setBuscaPessoa(e.target.value);
                      setResponsavelNome(e.target.value);
                      setResponsavelId(undefined);
                    }}
                    className="w-full min-h-11 pl-9 pr-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
                  />
                </div>

                {sugestoesResponsaveis.length > 0 && (
                  <div className="rounded-xl border border-outline-variant bg-surface-container-lowest divide-y divide-outline-variant overflow-hidden shadow-sm">
                    {sugestoesResponsaveis.map((sug) => (
                      <button
                        key={sug.chave}
                        type="button"
                        onClick={() => {
                          if (sug.pessoa) {
                            aplicarSugestoesPessoa(sug.pessoa);
                          } else if (sug.pedidoAnterior) {
                            aplicarPedidoAnterior(sug.pedidoAnterior);
                          }
                        }}
                        className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-surface-container-low transition-colors"
                      >
                        <span className="font-body text-body-sm font-medium text-on-surface truncate">
                          {sug.nome}
                        </span>
                        <span className="font-label text-[11px] text-primary shrink-0">
                          {sug.subtitulo}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <input
                  type="tel"
                  placeholder="WhatsApp com DDD (opcional)"
                  value={responsavelWhatsapp}
                  onChange={(e) => setResponsavelWhatsapp(e.target.value)}
                  className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
                />
              </div>
            )}

            {pedidoAnteriorDoNomeAtual && totalRevistas === 0 && catalogoTrimestre.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  aplicarPedidoAnterior(
                    pedidoAnteriorDoNomeAtual,
                    responsavelId ? pessoasAtivas.find((p) => p.id === responsavelId) : undefined,
                  )
                }
                className="w-full px-3.5 py-2 rounded-xl border border-primary/30 bg-primary-container/25 text-primary font-label text-label-sm inline-flex items-center justify-center gap-1.5 hover:bg-primary-container/40 active:scale-[0.99] transition-all"
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Puxar último pedido de {pedidoAnteriorDoNomeAtual.responsavelNome} (
                  {pedidoAnteriorDoNomeAtual.itens.reduce((a, i) => a + i.quantidade, 0)} rev.)
                </span>
              </button>
            )}

            {avisoHistorico && (
              <p className="inline-flex items-center gap-1.5 font-body text-label-sm text-primary">
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>{avisoHistorico}</span>
              </p>
            )}
          </section>

          {/* 2. Escolher Revistas (Seleção sob demanda — sem listar 33 itens abertos) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                Revistas do Pedido
              </span>
              <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                {totalRevistas} selecionada(s)
              </span>
            </div>

            {catalogoTrimestre.length === 0 ? (
              <div className="rounded-xl border border-outline-variant bg-surface-container-low/50 p-4 text-center space-y-2.5">
                <p className="font-body text-body-sm text-on-surface-variant">
                  Nenhuma revista cadastrada no catálogo de <strong>{trimestreAlvo.nome}</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => void clonarOuGerarCatalogoParaAlvo()}
                  className="min-h-9 px-4 rounded-xl bg-primary text-on-primary font-label text-label-sm hover:opacity-95 active:scale-95 transition-all"
                >
                  {trimestreAtivo && trimestreAtivo.id !== trimestreAlvo.id
                    ? `Clonar catálogo de ${trimestreAtivo.nome}`
                    : 'Carregar Catálogo Padrão CBAD'}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Seletor compacto para adicionar revistas sob demanda */}
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Selecionar revista para adicionar"
                    value={revistaParaAdicionarId}
                    onChange={(e) => {
                      const id = e.target.value;
                      if (!id) return;
                      alterarQuantidade(id, 1);
                      setRevistaParaAdicionarId('');
                    }}
                    className="flex-1 min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value="">+ Selecionar revista para adicionar...</option>
                    {catalogoAgrupado.map(([nomeCls, lista]) => (
                      <optgroup key={nomeCls} label={nomeCls}>
                        {lista.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.classe} ({cat.edicao}) — {formatBRL(cat.precoVenda)}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                {/* Lista apenas das revistas adicionadas ao pedido */}
                {itensSelecionados.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-outline-variant bg-surface-container-low/40 p-4 text-center font-body text-body-sm text-on-surface-variant">
                    Escolha uma revista acima ou selecione o responsável para preencher pelo pedido anterior.
                  </p>
                ) : (
                  <div className="rounded-2xl border border-outline-variant divide-y divide-outline-variant overflow-hidden">
                    {itensSelecionados.map(({ cat, quantidade: qtd }) => {
                      const sel = selecoes[cat.id];
                      return (
                        <div
                          key={cat.id}
                          className="p-3.5 bg-primary-container/10 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-title text-title-md text-on-surface truncate">
                                {cat.classe}{' '}
                                <span className="font-body text-body-sm text-on-surface-variant">
                                  ({cat.edicao})
                                </span>
                              </p>
                              <p className="font-body text-label-md text-on-surface-variant tabular-nums">
                                {formatBRL(cat.precoVenda)} cada ·{' '}
                                <strong className="text-on-surface">
                                  {formatBRL(cat.precoVenda * qtd)}
                                </strong>
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <div className="inline-flex items-center rounded-lg border border-outline-variant bg-surface-container-lowest p-0.5">
                                <button
                                  type="button"
                                  aria-label={`Diminuir ${cat.classe}`}
                                  onClick={() => alterarQuantidade(cat.id, -1)}
                                  className="w-8 h-8 rounded-md flex items-center justify-center text-on-surface hover:bg-surface-container"
                                >
                                  <Minus className="w-4 h-4" />
                                </button>
                                <span className="w-7 text-center font-title text-title-md tabular-nums text-on-surface">
                                  {qtd}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Aumentar ${cat.classe}`}
                                  onClick={() => alterarQuantidade(cat.id, 1)}
                                  className="w-8 h-8 rounded-md flex items-center justify-center text-primary hover:bg-primary-container/40"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => alterarQuantidade(cat.id, -qtd)}
                                aria-label={`Remover ${cat.classe}`}
                                title="Remover revista"
                                className="w-8 h-8 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/50 flex items-center justify-center"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {(() => {
                            const pessoaVinculada = sel?.pessoaId
                              ? pessoasAtivas.find((p) => p.id === sel.pessoaId)
                              : undefined;
                            const sugestoes = pessoaVinculada
                              ? []
                              : getSugestoesParaQuem(cat.classe, sel?.paraQuem ?? '');

                            return (
                              <div className="mt-2.5 space-y-1.5">
                                {pessoaVinculada ? (
                                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-success-container/45 border border-success/30">
                                    <span className="font-label text-label-sm text-on-success-container truncate">
                                      Para: <strong>{pessoaVinculada.nome}</strong> · Vinculado ✓
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => alterarParaQuem(cat.id, '', undefined)}
                                      className="text-on-success-container hover:opacity-75 shrink-0"
                                      aria-label="Desvincular aluno"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <div className="relative">
                                      <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                      <input
                                        type="text"
                                        value={sel?.paraQuem ?? ''}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          const exata = pessoasAtivas.find(
                                            (p) => p.nome.trim().toLowerCase() === val.trim().toLowerCase(),
                                          );
                                          alterarParaQuem(cat.id, val, exata?.id);
                                        }}
                                        placeholder="Para quem? Buscar aluno matriculado ou digitar nome..."
                                        className="w-full min-h-9 pl-8 pr-3 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
                                      />
                                    </div>
                                    {sugestoes.length > 0 && (
                                      <div className="rounded-lg border border-outline-variant bg-surface-container-lowest divide-y divide-outline-variant overflow-hidden shadow-sm">
                                        {sugestoes.map((p) => {
                                          const cls = state.classes.find((c) => c.id === p.classeId)?.nome;
                                          return (
                                            <button
                                              key={p.id}
                                              type="button"
                                              onClick={() => alterarParaQuem(cat.id, p.nome, p.id)}
                                              className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-surface-container-low transition-colors"
                                            >
                                              <span className="font-body text-body-sm text-on-surface truncate">
                                                {p.nome}
                                              </span>
                                              {cls && (
                                                <span className="font-label text-[11px] text-on-surface-variant shrink-0">
                                                  {cls}
                                                </span>
                                              )}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 3. Pagamento Inicial */}
          <section className="space-y-2">
            <span className="block font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
              Pagamento inicial
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'pendente', label: 'Pendente' },
                  { id: 'pix', label: 'Pago PIX' },
                  { id: 'dinheiro', label: 'Dinheiro' },
                  { id: 'subsidiado', label: 'Subsidiado' },
                ] as const
              ).map((opt) => {
                const ativo = pagamentoInicial === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPagamentoInicial(opt.id)}
                    className={`min-h-10 px-2.5 rounded-xl border font-label text-label-md transition-colors ${
                      ativo
                        ? opt.id === 'pix' || opt.id === 'dinheiro'
                          ? 'bg-success-container border-success text-on-success-container'
                          : opt.id === 'subsidiado'
                            ? 'bg-primary-container border-primary text-primary'
                            : 'bg-warning-container border-warning text-on-warning-container'
                        : 'bg-surface-container-low border-outline-variant text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Observação (opcional)"
              className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-low font-body text-body-sm text-on-surface"
            />

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-primary-container/20 border border-primary/20 cursor-pointer">
              <input
                type="checkbox"
                checked={matricularAutomaticamente}
                onChange={(e) => setMatricularAutomaticamente(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary"
              />
              <span className="font-body text-body-sm text-on-surface">
                <strong className="font-semibold">Matricular na chamada da turma</strong>
                <span className="block text-label-sm text-on-surface-variant">
                  Se ainda não for aluno matriculado, adiciona automaticamente na turma da revista escolhida.
                </span>
              </span>
            </label>
          </section>

          {erro && (
            <p className="rounded-xl bg-error-container text-on-error-container px-3.5 py-2.5 font-label text-label-md">
              {erro}
            </p>
          )}
        </div>

        {/* Fixed Footer */}
        <footer className="px-5 py-3.5 border-t border-outline-variant bg-surface-container-lowest flex items-center justify-between gap-3 safe-bottom">
          <div>
            <p className="font-label text-label-sm text-on-surface-variant tabular-nums">
              {totalRevistas} {totalRevistas === 1 ? 'revista' : 'revistas'}
            </p>
            <p className="font-headline text-headline-sm text-on-surface tabular-nums">
              {formatBRL(totalValor)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fechar}
              className="hidden sm:inline-flex min-h-11 px-4 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md items-center justify-center hover:bg-surface-container"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-11 px-5 rounded-full sm:rounded-xl bg-primary text-on-primary font-label text-label-lg hover:opacity-95 active:scale-95 transition-all"
            >
              Salvar Pedido
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
