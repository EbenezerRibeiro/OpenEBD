import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Library,
  MessageCircle,
  PackageCheck,
  Plus,
  Search,
  Wallet,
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
      <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xl text-center max-w-xl mx-auto my-8 shadow-sm">
        <div className="w-14 h-14 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center mx-auto mb-gutter-md">
          <Library className="w-7 h-7" />
        </div>
        <h2 className="font-headline text-headline-lg text-on-surface mb-gutter-sm">
          Bem-vindo ao OpenEBD
        </h2>
        <p className="font-body text-body-md text-on-surface-variant mb-gutter-lg">
          Comece configurando o primeiro trimestre e o catálogo de revistas da sua igreja, ou carregue dados de exemplo para testar todas as telas agora.
        </p>
        <div className="flex flex-col sm:flex-row gap-gutter-sm justify-center">
          <button
            type="button"
            onClick={() => onNavigate('configuracao')}
            className="min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg"
          >
            Configurar Trimestre
          </button>
          <button
            type="button"
            onClick={() => void carregarDadosExemplo()}
            className="min-h-11 px-gutter-lg rounded border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-lg hover:bg-surface-container"
          >
            Carregar Dados de Exemplo
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* KPIs */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">
              Total de Revistas
            </span>
            <span className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center">
              <Library className="w-5 h-5" />
            </span>
          </div>
          <div className="flex items-baseline gap-gutter-xs">
            <p className="font-headline text-display-md-mobile text-on-surface tabular-nums">
              {totais.totalRevistas}
            </p>
            <span className="font-body text-body-md text-on-surface-variant">exemplares</span>
          </div>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">
              Custo vs. Arrecadado
            </span>
            <span className="w-9 h-9 rounded-full bg-warning-container text-on-warning-container flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">
            {formatBRL(totais.custoEditora)} / {formatBRL(totais.arrecadadoTotal)}
          </p>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-label-sm self-start tabular-nums ${
              totais.pendente > 0
                ? 'bg-warning-container text-on-warning-container'
                : 'bg-success-container text-on-success-container'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {totais.pendente > 0 ? `${formatBRL(totais.pendente)} pendente` : 'Tudo quitado'}
          </span>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">
              Entregas de Domingo
            </span>
            <span className="w-9 h-9 rounded-full bg-success-container text-on-success-container flex items-center justify-center">
              <PackageCheck className="w-5 h-5" />
            </span>
          </div>
          <div className="flex items-center justify-between">
            <p className="font-headline text-display-md-mobile text-on-surface tabular-nums">
              {totais.entregues}/{totais.totalRevistas}
            </p>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm tabular-nums">
              <CheckCircle2 className="w-3.5 h-3.5" /> {pctEntregue}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
            <div className="h-full bg-success rounded-full transition-all" style={{ width: `${pctEntregue}%` }} />
          </div>
        </article>
      </section>

      {/* Operação de Domingo: Busca, Filtros e Lista */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md shadow-sm overflow-hidden">
        <div className="p-gutter-md md:p-gutter-lg border-b border-outline-variant flex flex-col gap-gutter-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Pedidos — {trimestreAtivo.nome}
              </h2>
              <p className="font-body text-label-md text-on-surface-variant">
                Toque em qualquer família para dar baixa na entrega, pagamento ou enviar WhatsApp.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('novo-pedido')}
              className="min-h-11 px-gutter-md rounded bg-primary text-on-primary font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs shrink-0"
            >
              <Plus className="w-4 h-4" /> Novo Pedido
            </button>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-sm">
            {/* Busca com ícone corretamente posicionado */}
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por nome, classe ou aluno..."
                className="w-full min-h-11 pl-10 pr-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            {/* Filtros Rápidos */}
            <div className="flex flex-wrap gap-gutter-xs">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'pendentes', label: 'Pendentes' },
                  { id: 'parciais', label: 'Parciais' },
                  { id: 'nao-entregues', label: 'Não Entregues' },
                  { id: 'tardios', label: 'Tardios' },
                  { id: 'cancelados', label: 'Cancelados' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFiltro(f.id)}
                  className={`min-h-10 px-gutter-md rounded-full font-label text-label-md border transition-colors ${
                    filtro === f.id
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:bg-surface-container'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Lista de Pedidos */}
        {pedidosFiltrados.length === 0 ? (
          <div className="p-gutter-xl text-center text-on-surface-variant font-body text-body-md">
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
                  className="w-full p-gutter-md md:px-gutter-lg text-left hover:bg-surface-container-low transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-gutter-xs flex-wrap">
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
                          <MessageCircle className="w-3 h-3 text-success" /> Enviado
                        </span>
                      )}
                    </div>
                    <p className="font-body text-label-md text-on-surface-variant truncate mt-0.5">
                      {p.itens.map((i) => `${i.quantidade}x ${i.classe} (${i.edicao})`).join(' • ')}
                    </p>
                  </div>

                  <div className="flex items-center gap-gutter-sm shrink-0 flex-wrap">
                    <span className="font-mono text-mono-md text-on-surface tabular-nums">
                      {formatBRL(total)}
                    </span>

                    <span
                      className={`px-2.5 py-1 rounded-full font-label text-label-sm ${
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
                        ? `Pago (${p.formaPagamento})`
                        : p.statusPagamento === 'Parcial'
                          ? `Parcial (${formatBRL(p.valorPago ?? 0)} pago)`
                          : p.statusPagamento}
                    </span>

                    <span
                      className={`px-2.5 py-1 rounded-full font-label text-label-sm tabular-nums ${
                        tudoEntregue
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-surface-container-high text-on-surface-variant'
                      }`}
                    >
                      {entreguesItens}/{totalItens} entregues
                    </span>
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
