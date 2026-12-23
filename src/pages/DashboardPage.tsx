import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Library,
  ListFilter,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import {
  calcularTotais,
  calcularValorPedido,
  formatBRL,
  isNotDeleted,
  isPedidoTotalmenteEntregue,
} from '../domain/business.ts';
import {
  aplicarMatriculasDePedidos,
  encontrarPendenciasMatriculaTrimestre,
} from '../domain/attendance.ts';
import type { Pedido } from '../domain/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { OrderDrawer } from '../components/OrderDrawer.tsx';
import { NovoPedidoModal } from '../components/NovoPedidoModal.tsx';
import type { AppRoute } from '../components/AppShell.tsx';
import { useSwipeToClose } from '../utils/useSwipeToClose.ts';

type FiltroRapido = 'todos' | 'pendentes' | 'parciais' | 'pagos' | 'nao-entregues' | 'entregues' | 'tardios' | 'cancelados';

function getPagamentoBadgeClass(status: Pedido['statusPagamento']): string {
  switch (status) {
    case 'Pago':
      return 'bg-success-container text-on-success-container';
    case 'Subsidiado':
      return 'bg-secondary-container text-on-secondary-container';
    case 'Parcial':
      return 'bg-primary-container text-primary';
    case 'Cancelado':
      return 'bg-error-container text-on-error-container';
    default:
      return 'bg-warning-container text-on-warning-container';
  }
}

function getPagamentoLabel(p: Pedido): string {
  if (p.statusPagamento === 'Pago') return `Pago ${p.formaPagamento}`;
  if (p.statusPagamento === 'Parcial') return `Parcial · ${formatBRL(p.valorPago ?? 0)}`;
  return p.statusPagamento;
}

export function DashboardPage({ onNavigate }: { onNavigate: (r: AppRoute) => void }) {
  const { state, trimestreAtivo, carregarDadosExemplo, updateState } = useApp();
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroRapido>('todos');
  const [filtroSheetAberto, setFiltroSheetAberto] = useState(false);
  const [pedidoSelecionadoId, setPedidoSelecionadoId] = useState<string | null>(null);
  const [novoPedidoAberto, setNovoPedidoAberto] = useState(false);
  const [modalLoteAberto, setModalLoteAberto] = useState(false);
  const [chavesSelecionadas, setChavesSelecionadas] = useState<Record<string, boolean>>({});
  const [trimestrePedidosId, setTrimestrePedidosId] = useState<string>('');

  const filtroSwipe = useSwipeToClose(() => setFiltroSheetAberto(false), filtroSheetAberto);
  const loteSwipe = useSwipeToClose(() => setModalLoteAberto(false), modalLoteAberto);

  const trimestresDisponiveis = useMemo(
    () =>
      state.trimestres
        .filter(isNotDeleted)
        .sort((a, b) => b.ano - a.ano || b.numero - a.numero),
    [state.trimestres],
  );

  const trimestreSelecionado = useMemo(() => {
    if (trimestrePedidosId) {
      const encontrado = trimestresDisponiveis.find((t) => t.id === trimestrePedidosId);
      if (encontrado) return encontrado;
    }
    return trimestreAtivo ?? trimestresDisponiveis[0];
  }, [trimestrePedidosId, trimestresDisponiveis, trimestreAtivo]);

  const pedidosTrimestre = useMemo(() => {
    if (!trimestreSelecionado) return [];
    return state.pedidos.filter(
      (p) => p.trimestreId === trimestreSelecionado.id && isNotDeleted(p),
    );
  }, [state.pedidos, trimestreSelecionado]);

  const pedidosAtivos = useMemo(
    () => pedidosTrimestre.filter((p) => p.statusPagamento !== 'Cancelado'),
    [pedidosTrimestre],
  );

  const pedidosFiltrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return pedidosTrimestre.filter((p) => {
      if (filtro !== 'cancelados' && p.statusPagamento === 'Cancelado') return false;
      if (filtro === 'cancelados' && p.statusPagamento !== 'Cancelado') return false;
      if (filtro === 'pendentes' && p.statusPagamento !== 'Pendente') return false;
      if (filtro === 'parciais' && p.statusPagamento !== 'Parcial') return false;
      if (filtro === 'pagos' && p.statusPagamento !== 'Pago') return false;
      if (filtro === 'nao-entregues' && isPedidoTotalmenteEntregue(p)) return false;
      if (filtro === 'entregues' && !isPedidoTotalmenteEntregue(p)) return false;
      if (filtro === 'tardios' && !p.tardio) return false;
      if (!q) return true;
      const bateNome = p.responsavelNome.toLowerCase().includes(q);
      const bateClasse = p.itens.some(
        (i) =>
          i.classe.toLowerCase().includes(q) ||
          (i.paraQuem && i.paraQuem.toLowerCase().includes(q)),
      );
      return bateNome || bateClasse;
    });
  }, [pedidosTrimestre, busca, filtro]);

  const totais = useMemo(
    () => calcularTotais(state, trimestreSelecionado?.id),
    [state, trimestreSelecionado?.id],
  );

  const pctEntregue =
    totais.totalRevistas > 0 ? Math.round((totais.entregues / totais.totalRevistas) * 100) : 0;

  const pendenciasMatricula = useMemo(
    () => encontrarPendenciasMatriculaTrimestre(state, trimestreSelecionado?.id),
    [state, trimestreSelecionado?.id],
  );

  const abrirModalLote = () => {
    const inicial: Record<string, boolean> = {};
    for (const p of pendenciasMatricula) {
      inicial[p.chave] = true;
    }
    setChavesSelecionadas(inicial);
    setModalLoteAberto(true);
  };

  const confirmarMatriculaLote = async () => {
    const escolhidas = pendenciasMatricula.filter((p) => chavesSelecionadas[p.chave]);
    if (escolhidas.length === 0) return;
    await updateState((prev) => aplicarMatriculasDePedidos(prev, escolhidas));
    setModalLoteAberto(false);
  };

  const pedidoSelecionado: Pedido | null =
    pedidosTrimestre.find((p) => p.id === pedidoSelecionadoId) ?? null;

  if (!trimestreSelecionado) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-8 text-center max-w-xl mx-auto my-6">
        <div className="w-12 h-12 rounded-xl bg-primary-container text-primary flex items-center justify-center mx-auto mb-4">
          <Library className="w-6 h-6" />
        </div>
        <h2 className="font-headline text-headline-md text-on-surface mb-2">
          Bem-vindo ao OpenEBD
        </h2>
        <p className="font-body text-body-md text-on-surface-variant mb-6">
          Configure o primeiro trimestre e o catálogo CBAD da sua igreja, ou carregue dados de exemplo para testar todas as telas.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={() => onNavigate('configuracao')}
            className="min-h-11 px-6 rounded-full bg-primary text-on-primary font-label text-label-lg"
          >
            Configurar trimestre
          </button>
          <button
            type="button"
            onClick={() => void carregarDadosExemplo()}
            className="min-h-11 px-6 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg hover:bg-surface-container"
          >
            Carregar dados de exemplo
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Desktop Header (oculto no mobile onde a busca + botão ficam no topo estilo Stitch) */}
      <header className="hidden md:flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-display-lg text-on-surface tracking-tight">
            Pedidos de Revistas
          </h1>
          <p className="font-body text-body-md text-on-surface-variant mt-0.5">
            Controle de encomendas, pagamentos e entregas do trimestre
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {trimestresDisponiveis.length > 1 && (
            <select
              aria-label="Filtrar pedidos por trimestre"
              value={trimestreSelecionado.id}
              onChange={(e) => setTrimestrePedidosId(e.target.value)}
              className="min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-label text-label-md text-on-surface focus:border-primary focus:outline-none"
            >
              {trimestresDisponiveis.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                  {t.ativo ? ' (Em aula)' : ''}
                </option>
              ))}
            </select>
          )}
          {pendenciasMatricula.length > 0 && (
            <button
              type="button"
              onClick={abrirModalLote}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-primary/30 bg-primary-container/35 text-primary font-label text-label-md hover:bg-primary-container/60 active:scale-95 transition-all"
            >
              <UserPlus className="w-4 h-4" />
              <span>Matricular na chamada ({pendenciasMatricula.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setNovoPedidoAberto(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-on-primary font-label text-label-lg hover:opacity-95 active:scale-95 transition-all shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Novo pedido</span>
          </button>
        </div>
      </header>

      {/* Mobile: Seletor de Trimestre (quando houver mais de 1 cadastrado) */}
      {trimestresDisponiveis.length > 1 && (
        <div className="md:hidden flex items-center justify-between gap-2">
          <span className="font-label text-label-sm text-on-surface-variant shrink-0">
            Pedidos de:
          </span>
          <select
            aria-label="Filtrar pedidos por trimestre"
            value={trimestreSelecionado.id}
            onChange={(e) => setTrimestrePedidosId(e.target.value)}
            className="flex-1 min-h-9 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-label text-label-sm text-on-surface"
          >
            {trimestresDisponiveis.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
                {t.ativo ? ' (Em aula)' : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Mobile: Banner discreto se houver compradores sem matrícula */}
      {pendenciasMatricula.length > 0 && (
        <button
          type="button"
          onClick={abrirModalLote}
          className="md:hidden w-full px-3.5 py-2.5 rounded-xl border border-primary/30 bg-primary-container/30 text-primary font-label text-label-md flex items-center justify-between gap-2 active:scale-[0.99] transition-transform"
        >
          <span className="inline-flex items-center gap-2">
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>
              {pendenciasMatricula.length}{' '}
              {pendenciasMatricula.length === 1
                ? 'pessoa pediu revista sem matrícula'
                : 'pessoas pediram revista sem matrícula'}
            </span>
          </span>
          <span className="font-semibold shrink-0">Matricular →</span>
        </button>
      )}

      {/* Mobile: Busca + Botão "+ Novo pedido" na mesma linha (fiel ao Stitch Mobile) */}
      <section className="flex md:hidden items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            enterKeyHint="search"
            aria-label="Buscar família ou classe"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar aluno ou revista..."
            className="w-full h-11 pl-9 pr-3 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant/70 font-body text-body-md focus:outline-none focus:border-primary"
          />
        </div>
        <button
          type="button"
          onClick={() => setNovoPedidoAberto(true)}
          className="h-11 px-3.5 rounded-xl bg-primary text-on-primary font-label text-label-md font-semibold whitespace-nowrap inline-flex items-center gap-1 active:scale-95 transition-transform shrink-0"
        >
          <Plus className="w-4 h-4" /> Novo
        </button>
      </section>

      {/* 4 Cards KPI (2x2 no Mobile, 4 em linha no Desktop — fiel ao Stitch) */}
      <section aria-label="Resumo dos pedidos" className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-3.5 md:p-4 flex flex-col justify-between">
          <p className="font-label text-label-md text-on-surface-variant">Total de Pedidos</p>
          <p className="font-headline text-headline-md md:text-headline-lg text-on-surface tabular-nums mt-1">
            {pedidosAtivos.length}
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-3.5 md:p-4 flex flex-col justify-between">
          <p className="font-label text-label-md text-on-surface-variant">Revistas Encomendadas</p>
          <p className="font-headline text-headline-md md:text-headline-lg text-on-surface tabular-nums mt-1">
            {totais.totalRevistas}
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-3.5 md:p-4 flex flex-col justify-between">
          <p className="font-label text-label-md text-on-surface-variant">Entregues</p>
          <p className="font-headline text-headline-md md:text-headline-lg text-success tabular-nums mt-1">
            {pctEntregue}%
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-3.5 md:p-4 flex flex-col justify-between">
          <p className="font-label text-label-md text-on-surface-variant">
            Pendentes de Pagamento
          </p>
          <p
            className={`font-headline text-headline-md md:text-headline-lg tabular-nums mt-1 ${
              totais.pendente > 0 ? 'text-warning' : 'text-success'
            }`}
          >
            {formatBRL(totais.pendente)}
          </p>
        </div>
      </section>

      {/* Barra de Busca (Desktop) + Chips de Filtro */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="hidden md:block relative w-80">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            enterKeyHint="search"
            aria-label="Buscar família ou classe"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por aluno, responsável ou revista..."
            className="w-full pl-10 pr-4 py-2 rounded-full bg-surface-container-lowest border border-outline-variant font-body text-body-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-primary"
          />
        </div>

        {/* Mobile: Todos + Pendentes à esquerda | Botão Filtros à direita (fiel ao Stitch Mobile Animated) */}
        <div className="flex md:hidden items-center justify-between gap-2 py-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFiltro('todos')}
              className={`px-3.5 py-1.5 rounded-full font-label text-label-md border transition-colors active:scale-95 ${
                filtro === 'todos'
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
              }`}
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => setFiltro('pendentes')}
              className={`px-3.5 py-1.5 rounded-full font-label text-label-md border transition-colors active:scale-95 ${
                filtro === 'pendentes'
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
              }`}
            >
              Pendentes
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFiltroSheetAberto(true)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-label-md border transition-colors active:scale-95 ${
              filtro !== 'todos' && filtro !== 'pendentes'
                ? 'bg-primary-container text-primary border-primary/40 font-semibold'
                : 'bg-surface-container-lowest text-on-surface border-outline-variant'
            }`}
          >
            <ListFilter className="w-4 h-4" />
            <span>Filtros</span>
          </button>
        </div>

        {/* Desktop: Todos os chips em linha */}
        <div className="hidden md:flex items-center gap-2 flex-wrap">
          {(
            [
              { id: 'todos', label: 'Todos' },
              { id: 'pendentes', label: 'Pendentes' },
              { id: 'parciais', label: 'Parciais' },
              { id: 'nao-entregues', label: 'Não entregues' },
              { id: 'tardios', label: 'Tardios' },
              { id: 'cancelados', label: 'Cancelados' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltro(f.id)}
              className={`px-3.5 py-1.5 rounded-full font-label text-label-md border transition-colors whitespace-nowrap shrink-0 active:scale-95 ${
                filtro === f.id
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:bg-surface-container'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </section>

      {/* Estado Vazio */}
      {pedidosFiltrados.length === 0 ? (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-xl py-12 px-6 text-center">
          <p className="font-title text-title-md text-on-surface">Nenhum pedido encontrado</p>
          <p className="font-body text-body-sm text-on-surface-variant mt-1">
            Tente ajustar os filtros ou o termo de busca.
          </p>
        </section>
      ) : (
        <>
          {/* MOBILE: Cards individuais com separador inferior (fiel ao Stitch Mobile) */}
          <section aria-label="Lista de pedidos" className="flex flex-col gap-2.5 md:hidden">
            {pedidosFiltrados.map((p) => {
              const total = calcularValorPedido(p);
              const totalItens = p.itens.reduce((acc, i) => acc + i.quantidade, 0);
              const entreguesItens = p.itens
                .filter((i) => i.entregue)
                .reduce((acc, i) => acc + i.quantidade, 0);
              const tudoEntregue = isPedidoTotalmenteEntregue(p);
              const classePrincipal =
                p.itens.length === 1
                  ? `${p.itens[0]!.classe} (${p.itens[0]!.edicao})`
                  : `${p.itens[0]?.classe ?? 'Várias classes'} +${p.itens.length - 1}`;

              return (
                <article
                  key={p.id}
                  onClick={() => setPedidoSelecionadoId(p.id)}
                  className="bg-surface-container-lowest border border-outline-variant rounded-xl p-3.5 flex flex-col gap-2.5 active:scale-[0.99] transition-transform cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-title text-title-md text-on-surface truncate">
                        {p.responsavelNome}
                      </h2>
                      <p className="font-body text-body-sm text-on-surface-variant mt-0.5 truncate">
                        {classePrincipal} · {totalItens}{' '}
                        {totalItens === 1 ? 'revista' : 'revistas'}
                      </p>
                    </div>
                    <span className="font-title text-title-md text-on-surface whitespace-nowrap tabular-nums">
                      {formatBRL(total)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-outline-variant/60">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm ${getPagamentoBadgeClass(p.statusPagamento)}`}
                      >
                        {getPagamentoLabel(p)}
                      </span>
                      {p.tardio && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                          Tardio
                        </span>
                      )}
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 font-label text-label-md tabular-nums ${
                        tudoEntregue ? 'text-success' : 'text-warning'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          tudoEntregue ? 'bg-success' : 'bg-warning'
                        }`}
                      />
                      {tudoEntregue
                        ? 'Entregue'
                        : entreguesItens > 0
                          ? `${entreguesItens}/${totalItens} entregues`
                          : 'Falta entregar'}
                    </span>
                  </div>
                </article>
              );
            })}
          </section>

          {/* DESKTOP: Tabela Limpa de 6 Colunas (fiel ao Stitch Desktop) */}
          <section className="hidden md:block bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-container-low/60">
                    <th className="py-3 px-5 font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Responsável & Itens
                    </th>
                    <th className="py-3 px-4 font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Classe
                    </th>
                    <th className="py-3 px-4 font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Pagamento
                    </th>
                    <th className="py-3 px-4 font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Entrega
                    </th>
                    <th className="py-3 px-4 font-label text-label-sm text-on-surface-variant uppercase tracking-wider text-right">
                      Valor
                    </th>
                    <th className="py-3 px-5 font-label text-label-sm text-on-surface-variant uppercase tracking-wider text-right">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60">
                  {pedidosFiltrados.map((p) => {
                    const total = calcularValorPedido(p);
                    const totalItens = p.itens.reduce((acc, i) => acc + i.quantidade, 0);
                    const entreguesItens = p.itens
                      .filter((i) => i.entregue)
                      .reduce((acc, i) => acc + i.quantidade, 0);
                    const tudoEntregue = isPedidoTotalmenteEntregue(p);
                    const classesResumo = Array.from(
                      new Set(p.itens.map((i) => `${i.classe} (${i.edicao})`)),
                    ).join(', ');

                    return (
                      <tr
                        key={p.id}
                        onClick={() => setPedidoSelecionadoId(p.id)}
                        className="hover:bg-surface-container-low/50 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-2">
                            <p className="font-title text-title-md text-on-surface">
                              {p.responsavelNome}
                            </p>
                            {p.tardio && (
                              <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-[11px]">
                                Tardio
                              </span>
                            )}
                          </div>
                          <p className="font-body text-body-sm text-on-surface-variant">
                            {totalItens} {totalItens === 1 ? 'revista' : 'revistas'}
                            {p.ultimaMensagemEm ? ' · Avisado no WhatsApp' : ''}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 font-body text-body-md text-on-surface max-w-[220px] truncate">
                          {classesResumo}
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm ${getPagamentoBadgeClass(p.statusPagamento)}`}
                          >
                            {getPagamentoLabel(p)}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          <div
                            className={`inline-flex items-center gap-1.5 font-label text-label-md tabular-nums ${
                              tudoEntregue ? 'text-success' : 'text-warning'
                            }`}
                          >
                            {tudoEntregue ? (
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                            ) : (
                              <Clock className="w-4 h-4 shrink-0" />
                            )}
                            <span>
                              {tudoEntregue
                                ? 'Entregue'
                                : entreguesItens > 0
                                  ? `${entreguesItens}/${totalItens} entregues`
                                  : 'Falta entregar'}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right font-title text-title-md text-on-surface tabular-nums whitespace-nowrap">
                          {formatBRL(total)}
                        </td>

                        <td
                          className="py-3.5 px-5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setPedidoSelecionadoId(p.id)}
                              title="Enviar WhatsApp"
                              className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-success active:scale-95 transition-all"
                            >
                              <MessageCircle className="w-[18px] h-[18px]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPedidoSelecionadoId(p.id)}
                              title="Detalhes do pedido"
                              className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface active:scale-95 transition-all"
                            >
                              <MoreHorizontal className="w-[18px] h-[18px]" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <OrderDrawer
        pedido={pedidoSelecionado}
        onClose={() => setPedidoSelecionadoId(null)}
      />

      <NovoPedidoModal
        open={novoPedidoAberto}
        onClose={() => setNovoPedidoAberto(false)}
        trimestreIdInicial={trimestreSelecionado.id}
        onSuccess={(novoId) => setPedidoSelecionadoId(novoId)}
      />

      {/* Bottom Sheet de Filtros (Mobile — fiel ao Stitch) */}
      {filtroSheetAberto && (
        <div
          className="janela-fundo fixed inset-0 z-50 flex items-end justify-center bg-black/35 backdrop-blur-[2px]"
          onClick={filtroSwipe.fechar}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            ref={filtroSwipe.sheetRef}
            className="janela-folha w-full max-w-md bg-surface-container-lowest rounded-t-3xl border-t border-outline-variant shadow-xl px-5 pb-5 pt-2 safe-bottom flex flex-col gap-4"
          >
            <button
              type="button"
              aria-label="Arraste ou toque para fechar"
              onClick={filtroSwipe.fechar}
              {...filtroSwipe.dragHandlers}
              className="w-full flex justify-center pt-1 pb-2 cursor-grab active:cursor-grabbing touch-none"
            >
              <span className="w-10 h-1.5 rounded-full bg-outline-variant" />
            </button>

            <div className="flex items-center justify-between" {...filtroSwipe.dragHandlers}>
              <h2 className="font-title text-title-lg text-on-surface">Filtros</h2>
              <button
                type="button"
                aria-label="Fechar filtros"
                onClick={filtroSwipe.fechar}
                className="hidden sm:flex w-8 h-8 rounded-full bg-surface-container text-on-surface-variant items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <span className="font-label text-label-md text-on-surface-variant block">
                  Pagamento
                </span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'todos', label: 'Todos' },
                      { id: 'pendentes', label: 'Pendentes' },
                      { id: 'parciais', label: 'Parciais' },
                      { id: 'pagos', label: 'Pagos' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFiltro(opt.id)}
                      className={`px-3.5 py-1.5 rounded-full font-label text-label-md border transition-colors ${
                        filtro === opt.id
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="font-label text-label-md text-on-surface-variant block">
                  Entrega
                </span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'nao-entregues', label: 'Não entregues' },
                      { id: 'entregues', label: 'Entregues' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFiltro(opt.id)}
                      className={`px-3.5 py-1.5 rounded-full font-label text-label-md border transition-colors ${
                        filtro === opt.id
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="font-label text-label-md text-on-surface-variant block">
                  Outros
                </span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'tardios', label: 'Tardios' },
                      { id: 'cancelados', label: 'Cancelados' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFiltro(opt.id)}
                      className={`px-3.5 py-1.5 rounded-full font-label text-label-md border transition-colors ${
                        filtro === opt.id
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-2 border-t border-outline-variant">
              <button
                type="button"
                onClick={() => {
                  setFiltro('todos');
                  setFiltroSheetAberto(false);
                }}
                className="flex-1 h-11 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-lg"
              >
                Limpar
              </button>
              <button
                type="button"
                onClick={filtroSwipe.fechar}
                className="flex-1 h-11 rounded-xl bg-primary text-on-primary font-label text-label-lg"
              >
                Aplicar Filtros
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Matricular em Lote ou por Seleção */}
      {modalLoteAberto && (
        <div
          className="janela-fundo fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 backdrop-blur-[2px] sm:p-4"
          onClick={loteSwipe.fechar}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            ref={loteSwipe.sheetRef}
            className="janela-folha w-full sm:max-w-lg max-h-[88dvh] bg-surface-container-lowest rounded-t-3xl sm:rounded-2xl border border-outline-variant shadow-xl flex flex-col overflow-hidden"
          >
            <button
              type="button"
              aria-label="Arraste ou toque para fechar"
              onClick={loteSwipe.fechar}
              {...loteSwipe.dragHandlers}
              className="sm:hidden w-full flex justify-center pt-3 pb-2 cursor-grab active:cursor-grabbing touch-none shrink-0"
            >
              <span className="w-10 h-1.5 rounded-full bg-outline-variant" />
            </button>

            <header
              {...loteSwipe.dragHandlers}
              className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-3"
            >
              <div>
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Matricular na Chamada
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Selecione quem pediu revista para incluir na chamada da turma correspondente
                </p>
              </div>
              <button
                type="button"
                onClick={loteSwipe.fechar}
                aria-label="Fechar"
                className="hidden sm:flex w-8 h-8 rounded-full bg-surface-container text-on-surface-variant items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            <div className="px-5 py-2.5 bg-surface-container-low border-b border-outline-variant flex items-center justify-between">
              <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                {Object.values(chavesSelecionadas).filter(Boolean).length} de{' '}
                {pendenciasMatricula.length} selecionado(s)
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const todos: Record<string, boolean> = {};
                    pendenciasMatricula.forEach((p) => {
                      todos[p.chave] = true;
                    });
                    setChavesSelecionadas(todos);
                  }}
                  className="font-label text-label-sm text-primary hover:underline"
                >
                  Selecionar todos
                </button>
                <button
                  type="button"
                  onClick={() => setChavesSelecionadas({})}
                  className="font-label text-label-sm text-on-surface-variant hover:underline"
                >
                  Limpar
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-outline-variant">
              {pendenciasMatricula.map((pend) => {
                const marcado = Boolean(chavesSelecionadas[pend.chave]);
                return (
                  <label
                    key={pend.chave}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-surface-container-low/50 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={marcado}
                        onChange={(e) =>
                          setChavesSelecionadas((prev) => ({
                            ...prev,
                            [pend.chave]: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-title text-title-md text-on-surface truncate">
                          {pend.nome}
                        </p>
                        <p className="font-body text-label-sm text-on-surface-variant truncate">
                          Turma: <strong className="text-on-surface">{pend.classeNome}</strong> ·{' '}
                          {pend.papelSugerido === 'professor' ? 'Professor' : 'Aluno'}
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label text-[11px] shrink-0">
                      {pend.motivo === 'nao_matriculado' ? 'Promover' : 'Novo'}
                    </span>
                  </label>
                );
              })}
            </div>

            <footer className="px-5 py-3.5 border-t border-outline-variant bg-surface-container-lowest flex items-center justify-end gap-2 safe-bottom">
              <button
                type="button"
                onClick={loteSwipe.fechar}
                className="min-h-10 px-4 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={Object.values(chavesSelecionadas).filter(Boolean).length === 0}
                onClick={() => void confirmarMatriculaLote()}
                className="min-h-10 px-5 rounded-xl bg-primary text-on-primary font-label text-label-md disabled:opacity-50"
              >
                Matricular selecionados (
                {Object.values(chavesSelecionadas).filter(Boolean).length})
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
