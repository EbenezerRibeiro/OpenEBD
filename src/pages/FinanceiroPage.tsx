import { type FormEvent, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  Plus,
  Printer,
  ShoppingBag,
  Thermometer,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  agruparCompraLivraria,
  calcularTotais,
  criarMovimentacaoCaixa,
  formatBRL,
  formatDataBR,
  gerarTextoCompraLivraria,
  gerarTextoPrestacaoContas,
  isNotDeleted,
} from '../domain/business.ts';
import {
  CATEGORIAS_ENTRADA_REVISTAS,
  CATEGORIAS_ENTRADA_SUGERIDAS,
  CATEGORIAS_SAIDA_REVISTAS,
  CATEGORIAS_SAIDA_SUGERIDAS,
  type CaixaDestino,
  type TipoMovimentacaoCaixa,
} from '../domain/types.ts';
import { calcularTermometroClasse } from '../domain/attendance.ts';
import { copyTextToClipboard } from '../utils/platform.ts';
import { useApp } from '../context/AppContext.tsx';

function getHojeIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function FinanceiroPage() {
  const { state, trimestreAtivo, updateState } = useApp();
  const [copiado, setCopiado] = useState(false);
  const [copiadoContas, setCopiadoContas] = useState(false);

  // Estado do Livro Caixa (Entradas e Saídas manuais — 2 Caixas separados)
  const [caixaMov, setCaixaMov] = useState<CaixaDestino>('revistas');
  const [tipoMov, setTipoMov] = useState<TipoMovimentacaoCaixa>('entrada');
  const [descricaoMov, setDescricaoMov] = useState('');
  const [valorMov, setValorMov] = useState('');
  const [dataMov, setDataMov] = useState(getHojeIso);
  const [categoriaMov, setCategoriaMov] = useState('');
  const [filtroCaixa, setFiltroCaixa] = useState<'todos' | CaixaDestino>('todos');
  const [filtroMov, setFiltroMov] = useState<'todos' | TipoMovimentacaoCaixa>('todos');
  const [confirmarExcluirMovId, setConfirmarExcluirMovId] = useState<string | null>(null);
  const [erroMov, setErroMov] = useState<string | null>(null);

  const margem = state.margemSeguranca ?? 0;
  const descontoPercent = Number(trimestreAtivo?.descontoEditoraPercent) || 0;

  const itensCompra = useMemo(
    () => agruparCompraLivraria(state, trimestreAtivo?.id, margem),
    [state, trimestreAtivo?.id, margem],
  );

  const totais = useMemo(
    () => calcularTotais(state, trimestreAtivo?.id),
    [state, trimestreAtivo?.id],
  );

  const movimentacoesTrimestre = useMemo(() => {
    if (!trimestreAtivo) return [];
    return (state.movimentacoes ?? [])
      .filter((m) => isNotDeleted(m) && m.trimestreId === trimestreAtivo.id)
      .sort((a, b) => b.data.localeCompare(a.data) || b.createdAt.localeCompare(a.createdAt));
  }, [state.movimentacoes, trimestreAtivo]);

  const movimentacoesFiltradas = useMemo(() => {
    return movimentacoesTrimestre.filter((m) => {
      if (filtroCaixa !== 'todos' && m.caixa !== filtroCaixa) return false;
      if (filtroMov !== 'todos' && m.tipo !== filtroMov) return false;
      return true;
    });
  }, [movimentacoesTrimestre, filtroCaixa, filtroMov]);

  if (!trimestreAtivo) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
        Nenhum trimestre ativo selecionado.
      </div>
    );
  }

  const categoriasSugeridas =
    caixaMov === 'revistas'
      ? tipoMov === 'entrada'
        ? CATEGORIAS_ENTRADA_REVISTAS
        : CATEGORIAS_SAIDA_REVISTAS
      : tipoMov === 'entrada'
        ? CATEGORIAS_ENTRADA_SUGERIDAS
        : CATEGORIAS_SAIDA_SUGERIDAS;

  const handleAdicionarMovimentacao = (e: FormEvent) => {
    e.preventDefault();
    setErroMov(null);
    const desc = descricaoMov.trim();
    const valorNum = Number(valorMov.replace(',', '.'));
    if (!desc) {
      setErroMov('Informe uma descrição para o lançamento.');
      return;
    }
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
      setErroMov('Informe um valor válido maior que zero.');
      return;
    }

    const nova = criarMovimentacaoCaixa({
      trimestreId: trimestreAtivo.id,
      caixa: caixaMov,
      tipo: tipoMov,
      descricao: desc,
      categoria: categoriaMov.trim() || undefined,
      valor: valorNum,
      data: dataMov || getHojeIso(),
    });

    void updateState((prev) => ({
      ...prev,
      movimentacoes: [...(prev.movimentacoes ?? []), nova],
    }));

    setDescricaoMov('');
    setValorMov('');
    setCategoriaMov('');
  };

  const handleExcluirMovimentacao = (id: string) => {
    if (confirmarExcluirMovId !== id) {
      setConfirmarExcluirMovId(id);
      return;
    }
    setConfirmarExcluirMovId(null);
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      movimentacoes: (prev.movimentacoes ?? []).map((m) =>
        m.id === id ? { ...m, deletedAt: agora, updatedAt: agora } : m,
      ),
    }));
  };

  const custoBrutoCompra = itensCompra.reduce((acc, i) => acc + i.custoTotal, 0);
  const custoLiquidoCompra = custoBrutoCompra * (1 - descontoPercent / 100);

  const textoLivraria = gerarTextoCompraLivraria(
    trimestreAtivo.nome,
    state.igreja.nome,
    itensCompra,
    descontoPercent,
  );

  const copiarLista = async () => {
    const ok = await copyTextToClipboard(textoLivraria);
    if (ok) {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    }
  };

  const copiarContas = async () => {
    const texto = gerarTextoPrestacaoContas(
      totais,
      trimestreAtivo.nome,
      state.igreja.nome,
    );
    const ok = await copyTextToClipboard(texto);
    if (ok) {
      setCopiadoContas(true);
      setTimeout(() => setCopiadoContas(false), 2500);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-display text-display-md-mobile md:text-display-lg text-on-surface">
          Livraria & Finanças
        </h1>
      </header>

      {/* Módulo 6A: Compra Consolidada na Livraria / Editora + Termômetro Real */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <span className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Compra Consolidada (Editora / Livraria)
              </h2>
              <p className="font-body text-label-md text-on-surface-variant">
                Agrupado por classe/edição com Termômetro de Presença e margem de segurança.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <label className="font-label text-label-md text-on-surface-variant">
              Extras por item (+):
            </label>
            <input
              type="number"
              min={0}
              max={50}
              value={margem}
              onChange={(e) =>
                void updateState((prev) => ({
                  ...prev,
                  margemSeguranca: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="w-20 min-h-11 px-gutter-sm rounded-xl border border-outline-variant bg-surface-container-lowest font-mono text-mono-md tabular-nums text-center"
            />
          </div>
        </div>

        {itensCompra.length === 0 ? (
          <p className="font-body text-body-md text-on-surface-variant py-gutter-md text-center">
            Nenhum pedido ativo lançado neste trimestre ainda.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-y border-outline-variant">
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Classe / Edição & Termômetro
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      Pedidos
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      Extras
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      Comprar
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      Custo Bruto
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {itensCompra.map((item) => {
                    const termo = calcularTermometroClasse(
                      state,
                      item.classe,
                      trimestreAtivo.id,
                    );
                    return (
                      <tr key={`${item.classe}-${item.edicao}`}>
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="font-title text-title-md text-on-surface">
                            {item.classe}{' '}
                            <span className="font-body text-label-md text-on-surface-variant">
                              ({item.edicao})
                            </span>
                          </div>
                          {(termo.matriculados > 0 || termo.domingosRegistrados > 0) && (
                            <div className="inline-flex items-center gap-1 text-label-sm text-primary font-label mt-0.5">
                              <Thermometer className="w-3.5 h-3.5" />
                              <span>
                                {termo.matriculados} matriculados
                                {termo.domingosRegistrados > 0
                                  ? ` • média pres.: ${termo.mediaPresenca} (${termo.domingosRegistrados} dom.)`
                                  : ''}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-md text-right tabular-nums">
                          {item.quantidadePedida}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-md text-right tabular-nums text-on-surface-variant">
                          +{item.extras}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-md text-right tabular-nums font-bold text-primary">
                          {item.quantidadeTotal}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-md text-right tabular-nums">
                          {formatBRL(item.custoTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md pt-gutter-sm border-t border-outline-variant">
              <div className="font-body text-body-md text-on-surface flex flex-col gap-0.5">
                <span>
                  Total a comprar:{' '}
                  <strong className="tabular-nums">
                    {itensCompra.reduce((acc, i) => acc + i.quantidadeTotal, 0)} exemplares
                  </strong>{' '}
                  • Custo bruto:{' '}
                  <strong className="tabular-nums">{formatBRL(custoBrutoCompra)}</strong>
                </span>
                {descontoPercent > 0 && (
                  <span className="text-success font-label text-label-md tabular-nums">
                    Com desconto da editora ({descontoPercent}%):{' '}
                    <strong>{formatBRL(custoLiquidoCompra)}</strong>
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={copiarLista}
                className="min-h-11 px-gutter-lg rounded-xl bg-success text-white font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm print:hidden"
              >
                {copiado ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiado ? 'Lista Copiada!' : 'Copiar para WhatsApp da Editora'}
              </button>
            </div>
          </>
        )}
      </section>

      {/* Módulo 6B: Prestação de Contas (Bate-Caixa) */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-gutter-md flex-wrap">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Prestação de Contas (Bate-Caixa)
            </h2>
            <p className="font-body text-label-md text-on-surface-variant">
              Resumo financeiro consolidado do trimestre {trimestreAtivo.nome}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => void copiarContas()}
              className="min-h-11 px-4 rounded-xl bg-success text-white font-label text-label-md inline-flex items-center gap-1.5"
            >
              {copiadoContas ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiadoContas ? 'Resumo Copiado!' : 'Copiar Prestação p/ WhatsApp'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-11 px-4 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md inline-flex items-center gap-1.5 hover:bg-surface-container"
            >
              <Printer className="w-4 h-4" /> Imprimir / Salvar PDF
            </button>
          </div>
        </div>

        {/* Bloco 1: Caixa de Revistas (Fundo Editorial) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-label text-label-md uppercase tracking-wider text-on-surface-variant">
              1. Caixa de Revistas (Fundo Editorial)
            </h3>
            <span className="font-body text-label-sm text-on-surface-variant">
              Separado das ofertas para garantir o pagamento da editora
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-outline-variant bg-surface-container-low">
              <span className="font-label text-label-md text-on-surface-variant">
                Custo Editora {totais.descontoEditoraPercent > 0 ? `(c/ -${totais.descontoEditoraPercent}%)` : ''}
              </span>
              <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">
                {formatBRL(totais.custoEditora)}
              </p>
              {totais.descontoEditoraPercent > 0 && (
                <p className="font-body text-label-sm text-on-surface-variant tabular-nums">
                  Bruto: {formatBRL(totais.custoEditoraBruto)}
                </p>
              )}
            </div>

            <div className="p-4 rounded-xl border border-success/40 bg-success-container/40">
              <span className="font-label text-label-md text-on-success-container">
                Recebido (PIX + Dinheiro)
              </span>
              <p className="font-headline text-headline-lg text-on-success-container tabular-nums mt-1">
                {formatBRL(totais.arrecadadoTotal)}
              </p>
              <p className="font-body text-label-sm text-on-success-container/80 tabular-nums">
                PIX {formatBRL(totais.arrecadadoPix)} · Din. {formatBRL(totais.arrecadadoDinheiro)}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-warning/40 bg-warning-container/60">
              <span className="font-label text-label-md text-on-warning-container">
                Pendente / Subsidiado
              </span>
              <p className="font-headline text-headline-lg text-on-warning-container tabular-nums mt-1">
                {formatBRL(totais.pendente)}
              </p>
              <p className="font-body text-label-sm text-on-warning-container/80 tabular-nums">
                Subsidiado pela Igreja: {formatBRL(totais.subsidiado)}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-primary/40 bg-primary-container/50">
              <span className="font-label text-label-md text-on-primary-container">
                Saldo Caixa de Revistas
              </span>
              <p
                className={`font-headline text-headline-lg tabular-nums mt-1 ${
                  totais.saldoCaixaRevistas >= 0 ? 'text-on-primary-container' : 'text-error'
                }`}
              >
                {formatBRL(totais.saldoCaixaRevistas)}
              </p>
              <p className="font-body text-label-sm text-on-surface-variant tabular-nums">
                +{formatBRL(totais.entradasRevistas)} extras · −{formatBRL(totais.saidasRevistas)} saídas
              </p>
            </div>
          </div>
        </div>

        {/* Bloco 2: Caixa Geral (Ofertas & Atividades) */}
        <div className="space-y-2.5 pt-2 border-t border-outline-variant">
          <h3 className="font-label text-label-md uppercase tracking-wider text-on-surface-variant">
            2. Caixa Geral da EBD (Ofertas & Atividades)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-outline-variant bg-surface-container-low">
              <span className="font-label text-label-md text-on-surface-variant">
                Ofertas das Turmas (Dom.)
              </span>
              <p className="font-headline text-headline-lg text-primary tabular-nums mt-1">
                {formatBRL(totais.ofertasTotal)}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-success/30 bg-success-container/30">
              <span className="font-label text-label-md text-on-success-container">
                Outras Entradas (Geral)
              </span>
              <p className="font-headline text-headline-lg text-on-success-container tabular-nums mt-1">
                +{formatBRL(totais.entradasGeral)}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-error/30 bg-error-container/30">
              <span className="font-label text-label-md text-on-error-container">
                Saídas / Despesas (Geral)
              </span>
              <p className="font-headline text-headline-lg text-on-error-container tabular-nums mt-1">
                −{formatBRL(totais.saidasGeral)}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-outline-variant bg-surface-container-low">
              <span className="font-label text-label-md text-on-surface-variant">
                Saldo Caixa Geral
              </span>
              <p
                className={`font-headline text-headline-lg tabular-nums mt-1 ${
                  totais.saldoCaixaGeral >= 0 ? 'text-on-surface' : 'text-error'
                }`}
              >
                {formatBRL(totais.saldoCaixaGeral)}
              </p>
            </div>
          </div>
        </div>

        {/* Bloco 3: Total Consolidado na Secretaria */}
        <div className="p-4 rounded-xl border border-primary/50 bg-primary-container/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="font-label text-label-md text-on-primary-container">
              Total Consolidado na Secretaria
            </span>
            <p className="font-body text-label-sm text-on-surface-variant">
              Soma dos dois caixas (Caixa de Revistas + Caixa Geral) para conferência real de dinheiro e PIX
            </p>
          </div>
          <p
            className={`font-display text-headline-lg md:text-display-md-mobile tabular-nums ${
              totais.saldoTotalConsolidado >= 0 ? 'text-on-primary-container' : 'text-error'
            }`}
          >
            {formatBRL(totais.saldoTotalConsolidado)}
          </p>
        </div>
      </section>

      {/* Módulo 6C: Livro Caixa (Lançamentos Manuais de Entradas e Saídas) */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Livro Caixa (Entradas e Saídas)
              </h2>
              <p className="font-body text-label-md text-on-surface-variant">
                Registre despesas (lanche, cópias, frete, brindes) e entradas extras (doações, ofertas avulsas).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 self-start sm:self-auto print:hidden">
            <div className="inline-flex rounded-full bg-surface-container p-1 border border-outline-variant">
              {(['todos', 'revistas', 'geral'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setFiltroCaixa(c)}
                  className={`px-3 py-1.5 rounded-full font-label text-label-sm transition-colors ${
                    filtroCaixa === c
                      ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {c === 'todos' ? 'Ambos Caixas' : c === 'revistas' ? 'Revistas' : 'Geral'}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-full bg-surface-container p-1 border border-outline-variant">
              {(['todos', 'entrada', 'saida'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFiltroMov(f)}
                  className={`px-3 py-1.5 rounded-full font-label text-label-sm transition-colors ${
                    filtroMov === f
                      ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {f === 'todos' ? 'Todos' : f === 'entrada' ? 'Entradas' : 'Saídas'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Formulário de Novo Lançamento */}
        <form
          onSubmit={handleAdicionarMovimentacao}
          className="rounded-xl bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-4 print:hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-label text-label-md text-on-surface-variant mr-1">Caixa:</span>
              <button
                type="button"
                onClick={() => {
                  setCaixaMov('revistas');
                  setCategoriaMov('');
                }}
                className={`min-h-10 px-4 rounded-full font-label text-label-md border transition-colors ${
                  caixaMov === 'revistas'
                    ? 'bg-primary-container text-on-primary-container border-primary/50'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:text-on-surface'
                }`}
              >
                Caixa de Revistas
              </button>
              <button
                type="button"
                onClick={() => {
                  setCaixaMov('geral');
                  setCategoriaMov('');
                }}
                className={`min-h-10 px-4 rounded-full font-label text-label-md border transition-colors ${
                  caixaMov === 'geral'
                    ? 'bg-primary-container text-on-primary-container border-primary/50'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:text-on-surface'
                }`}
              >
                Caixa Geral (Ofertas)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="font-label text-label-md text-on-surface-variant mr-1">Tipo:</span>
              <button
                type="button"
                onClick={() => {
                  setTipoMov('entrada');
                  setCategoriaMov('');
                }}
                className={`min-h-10 px-4 rounded-full font-label text-label-md inline-flex items-center gap-1.5 border transition-colors ${
                  tipoMov === 'entrada'
                    ? 'bg-success-container text-on-success-container border-success/50'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:text-on-surface'
                }`}
              >
                <ArrowDownLeft className="w-4 h-4" /> Entrada (+)
              </button>
              <button
                type="button"
                onClick={() => {
                  setTipoMov('saida');
                  setCategoriaMov('');
                }}
                className={`min-h-10 px-4 rounded-full font-label text-label-md inline-flex items-center gap-1.5 border transition-colors ${
                  tipoMov === 'saida'
                    ? 'bg-error-container text-on-error-container border-error/50'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:text-on-surface'
                }`}
              >
                <ArrowUpRight className="w-4 h-4" /> Saída (−)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <label className="md:col-span-5 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">Descrição *</span>
              <input
                type="text"
                required
                placeholder={
                  tipoMov === 'entrada'
                    ? 'Ex.: Oferta extra da confraternização'
                    : 'Ex.: Frete das revistas ou café da manhã'
                }
                value={descricaoMov}
                onChange={(e) => setDescricaoMov(e.target.value)}
                className="min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
              />
            </label>

            <label className="md:col-span-3 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">Valor (R$) *</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="0,00"
                value={valorMov}
                onChange={(e) => setValorMov(e.target.value)}
                className="min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-mono text-mono-md tabular-nums text-on-surface"
              />
            </label>

            <label className="md:col-span-2 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">Data</span>
              <input
                type="date"
                value={dataMov}
                onChange={(e) => setDataMov(e.target.value)}
                className="min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-mono text-label-md tabular-nums text-on-surface"
              />
            </label>

            <div className="md:col-span-2 flex items-end">
              <button
                type="submit"
                className="w-full min-h-11 px-4 rounded-xl bg-primary text-on-primary font-label text-label-md inline-flex items-center justify-center gap-1.5 hover:bg-on-primary-container transition-colors"
              >
                <Plus className="w-4 h-4" /> Lançar
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant mr-1">
              Categoria (opcional):
            </span>
            {categoriasSugeridas.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoriaMov((prev) => (prev === cat ? '' : cat))}
                className={`px-3 py-1 rounded-full font-label text-label-sm border transition-colors ${
                  categoriaMov === cat
                    ? 'bg-primary-container text-on-primary-container border-primary/40'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:text-on-surface'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {erroMov && (
            <p className="font-label text-label-sm text-error">{erroMov}</p>
          )}
        </form>

        {/* Lista de Lançamentos */}
        {movimentacoesFiltradas.length === 0 ? (
          <p className="font-body text-body-md text-on-surface-variant py-4 text-center">
            Nenhuma movimentação registrada neste trimestre ainda.
          </p>
        ) : (
          <div className="rounded-xl border border-outline-variant divide-y divide-outline-variant overflow-hidden">
            {movimentacoesFiltradas.map((mov) => {
              const isEntrada = mov.tipo === 'entrada';
              return (
                <div
                  key={mov.id}
                  className="px-4 py-3.5 bg-surface-container-lowest flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isEntrada
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-error-container text-on-error-container'
                      }`}
                    >
                      {isEntrada ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="font-title text-title-md text-on-surface truncate">
                        {mov.descricao}
                      </p>
                      <p className="font-body text-label-sm text-on-surface-variant">
                        <span className="font-label text-primary">
                          {mov.caixa === 'revistas' ? 'Caixa Revistas' : 'Caixa Geral'}
                        </span>
                        {' • '}
                        {formatDataBR(mov.data)}
                        {mov.categoria ? ` • ${mov.categoria}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-mono text-title-md font-semibold tabular-nums ${
                        isEntrada ? 'text-success' : 'text-error'
                      }`}
                    >
                      {isEntrada ? '+' : '−'}
                      {formatBRL(mov.valor)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remover lançamento ${mov.descricao}`}
                      onClick={() => handleExcluirMovimentacao(mov.id)}
                      onBlur={() => {
                        if (confirmarExcluirMovId === mov.id) setConfirmarExcluirMovId(null);
                      }}
                      className={`min-h-9 rounded-lg border inline-flex items-center justify-center transition-colors print:hidden ${
                        confirmarExcluirMovId === mov.id
                          ? 'px-3 bg-error text-on-error border-error font-label text-label-sm'
                          : 'min-w-9 border-outline-variant text-on-surface-variant hover:text-error hover:border-error/40'
                      }`}
                    >
                      {confirmarExcluirMovId === mov.id ? (
                        'Confirmar?'
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
