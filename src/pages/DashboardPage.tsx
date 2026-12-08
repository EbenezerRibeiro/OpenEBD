import { useMemo, useState } from 'react';
import {
  ChevronRight,
  Library,
  MessageCircle,
  Plus,
  Search,
} from 'lucide-react';
import {
  calcularTotais,
  calcularValorPedido,
  formatBRL,
  isNotDeleted,
  isPedidoTotalmenteEntregue,
} from '../domain/business.ts';
import type { Pedido } from '../domain/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { OrderDrawer } from '../components/OrderDrawer.tsx';
import type { AppRoute } from '../components/AppShell.tsx';

type FiltroRapido = 'todos' | 'pendentes' | 'parciais' | 'nao-entregues' | 'tardios' | 'cancelados';

export function DashboardPage({ onNavigate }: { onNavigate: (r: AppRoute) => void }) {
  const { state, trimestreAtivo, carregarDadosExemplo } = useApp();
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroRapido>('todos');
  const [pedidoSelecionadoId, setPedidoSelecionadoId] = useState<string | null>(null);

  const pedidosTrimestre = useMemo(() => {
    if (!trimestreAtivo) return [];
    return state.pedidos.filter((p) => p.trimestreId === trimestreAtivo.id && isNotDeleted(p));
  }, [state.pedidos, trimestreAtivo]);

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
      if (filtro === 'nao-entregues' && isPedidoTotalmenteEntregue(p)) return false;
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
    () => calcularTotais(state, trimestreAtivo?.id),
    [state, trimestreAtivo?.id],
  );

  const pctEntregue =
    totais.totalRevistas > 0 ? Math.round((totais.entregues / totais.totalRevistas) * 100) : 0;

  const pedidoSelecionado: Pedido | null =
    pedidosTrimestre.find((p) => p.id === pedidoSelecionadoId) ?? null;

  if (!trimestreAtivo) {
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
            className="min-h-11 px-6 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container transition-colors"
          >
            Configurar trimestre
          </button>
          <button
            type="button"
            onClick={() => void carregarDadosExemplo()}
            className="min-h-11 px-6 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg hover:bg-surface-container transition-colors"
          >
            Carregar dados de exemplo
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Title & Primary Action */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="font-display text-display-md-mobile md:text-display-lg text-on-surface">
          Pedidos
        </h1>
        <button
          type="button"
          onClick={() => onNavigate('novo-pedido')}
          className="inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Novo pedido</span>
        </button>
      </header>

      {/* Pill-Shaped Spotlight Search Bar */}
      <div className="relative flex items-center w-full rounded-full bg-surface-container-lowest border border-outline-variant px-4 py-3 transition-colors focus-within:border-apple-blue focus-within:ring-2 focus-within:ring-apple-blue/20">
        <Search className="w-4 h-4 text-on-surface-variant mr-3 shrink-0" />
        <input
          type="search"
          aria-label="Buscar família ou classe"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar família, aluno ou classe..."
          className="w-full bg-transparent border-none p-0 font-body text-body-lg text-on-surface placeholder:text-on-surface-variant focus:outline-none"
        />
      </div>

      {/* 3 Minimal Inline Metric Counters */}
      <section aria-label="Resumo dos pedidos" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant px-5 py-4 flex flex-col gap-1">
          <span className="font-label text-label-md text-on-surface-variant">Total Revistas</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {totais.totalRevistas}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
              {pedidosAtivos.length} {pedidosAtivos.length === 1 ? 'família' : 'famílias'}
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant px-5 py-4 flex flex-col gap-1">
          <span className="font-label text-label-md text-on-surface-variant">Arrecadado</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {formatBRL(totais.arrecadadoTotal)}
            </span>
            <span
              className={`font-label text-label-sm tabular-nums ${
                totais.pendente > 0 ? 'text-warning' : 'text-success'
              }`}
            >
              {totais.pendente > 0 ? `${formatBRL(totais.pendente)} pend.` : 'Quitado'}
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant px-5 py-4 flex flex-col gap-1">
          <span className="font-label text-label-md text-on-surface-variant">Entregues</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {totais.entregues} / {totais.totalRevistas}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
              {pctEntregue}%
            </span>
          </div>
        </div>
      </section>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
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
            className={`min-h-9 px-4 rounded-full font-label text-label-md border transition-colors ${
              filtro === f.id
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:bg-surface-container'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Inset Grouped List (iOS / Linear Style) */}
      <section className="rounded-2xl bg-surface-container-lowest border border-outline-variant overflow-hidden">
        {pedidosFiltrados.length === 0 ? (
          <div className="p-10 text-center text-on-surface-variant font-body text-body-md">
            Nenhum pedido encontrado para este filtro.
          </div>
        ) : (
          <div className="divide-y divide-outline-variant">
            {pedidosFiltrados.map((p) => {
              const total = calcularValorPedido(p);
              const totalItens = p.itens.reduce((acc, i) => acc + i.quantidade, 0);
              const entreguesItens = p.itens
                .filter((i) => i.entregue)
                .reduce((acc, i) => acc + i.quantidade, 0);
              const tudoEntregue = isPedidoTotalmenteEntregue(p);

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPedidoSelecionadoId(p.id)}
                  className="w-full px-5 py-4 text-left hover:bg-surface-container-low transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-title text-title-md text-on-surface">
                        {p.responsavelNome}
                      </span>
                      {p.tardio && (
                        <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                          Tardio
                        </span>
                      )}
                      {p.ultimaMensagemEm && (
                        <span
                          title={`Último WhatsApp: ${new Date(p.ultimaMensagemEm).toLocaleDateString('pt-BR')}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label text-label-sm"
                        >
                          <MessageCircle className="w-3 h-3 text-success" /> Avisado
                        </span>
                      )}
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant truncate mt-0.5">
                      {p.itens.map((i) => `${i.quantidade}× ${i.classe} (${i.edicao})`).join(' · ')}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                    <span className="font-title text-title-md text-on-surface tabular-nums">
                      {formatBRL(total)}
                    </span>

                    <span
                      className={`px-2.5 py-1 rounded-full font-label text-label-md ${
                        p.statusPagamento === 'Pago'
                          ? 'bg-success-container text-on-success-container'
                          : p.statusPagamento === 'Subsidiado'
                            ? 'bg-secondary-container text-on-secondary-container'
                            : p.statusPagamento === 'Parcial'
                              ? 'bg-primary-container text-on-primary-container'
                              : p.statusPagamento === 'Cancelado'
                                ? 'bg-error-container text-on-error-container'
                                : 'bg-warning-container text-on-warning-container'
                      }`}
                    >
                      {p.statusPagamento === 'Pago'
                        ? `Pago · ${p.formaPagamento}`
                        : p.statusPagamento === 'Parcial'
                          ? `Parcial · ${formatBRL(p.valorPago ?? 0)}`
                          : p.statusPagamento}
                    </span>

                    <span
                      className={`px-2.5 py-1 rounded-full font-label text-label-md tabular-nums ${
                        tudoEntregue
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {entreguesItens}/{totalItens}
                    </span>

                    <ChevronRight className="w-4 h-4 text-outline hidden sm:block" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <OrderDrawer
        pedido={pedidoSelecionado}
        onClose={() => setPedidoSelecionadoId(null)}
      />
    </div>
  );
}
