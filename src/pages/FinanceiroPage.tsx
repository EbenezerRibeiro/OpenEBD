import { type FormEvent, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  History,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  Trash2,
  Wallet,
  X,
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
  type MovimentacaoCaixa,
  type TipoMovimentacaoCaixa,
} from '../domain/types.ts';
import { calcularTermometroClasse } from '../domain/attendance.ts';
import { imprimirRelatorioTrimestral } from '../domain/report.ts';
import { copyTextToClipboard } from '../utils/platform.ts';
import { useApp } from '../context/AppContext.tsx';
import { useSwipeToClose } from '../utils/useSwipeToClose.ts';

function getHojeIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function FinanceiroPage() {
  const { state, trimestreAtivo: trimestreGlobal, updateState } = useApp();
  const [abaFinanceiro, setAbaFinanceiro] = useState<'caixa' | 'editora'>('caixa');
  const [trimestreFinId, setTrimestreFinId] = useState<string>('');
  const [copiado, setCopiado] = useState(false);
  const [copiadoContas, setCopiadoContas] = useState(false);

  const trimestresDisponiveis = useMemo(
    () =>
      state.trimestres
        .filter(isNotDeleted)
        .sort((a, b) => b.ano - a.ano || b.numero - a.numero),
    [state.trimestres],
  );

  const trimestreAtivo = useMemo(() => {
    if (trimestreFinId) {
      const encontrado = trimestresDisponiveis.find((t) => t.id === trimestreFinId);
      if (encontrado) return encontrado;
    }
    return trimestreGlobal ?? trimestresDisponiveis[0];
  }, [trimestreFinId, trimestresDisponiveis, trimestreGlobal]);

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

  // Modal: Trazer saldo de caixa do trimestre anterior
  const [modalSaldoAntAberto, setModalSaldoAntAberto] = useState(false);
  const swipeSaldo = useSwipeToClose(() => setModalSaldoAntAberto(false), modalSaldoAntAberto);
  const [trimestreOrigemId, setTrimestreOrigemId] = useState('');
  const [trazerCaixaRevistas, setTrazerCaixaRevistas] = useState(true);
  const [trazerCaixaGeral, setTrazerCaixaGeral] = useState(true);
  const [saldoImportadoMsg, setSaldoImportadoMsg] = useState('');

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

  const outrosTrimestres = useMemo(() => {
    if (!trimestreAtivo) return [];
    return state.trimestres
      .filter((t) => isNotDeleted(t) && t.id !== trimestreAtivo.id)
      .sort((a, b) => b.ano - a.ano || b.numero - a.numero);
  }, [state.trimestres, trimestreAtivo]);

  const totaisTrimestreOrigem = useMemo(() => {
    const id = trimestreOrigemId || outrosTrimestres[0]?.id;
    if (!id) return null;
    return calcularTotais(state, id);
  }, [state, trimestreOrigemId, outrosTrimestres]);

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

  const movimentacoesAgrupadas = useMemo(() => {
    const grupos = new Map<string, typeof movimentacoesFiltradas>();
    for (const mov of movimentacoesFiltradas) {
      const lista = grupos.get(mov.data) ?? [];
      lista.push(mov);
      grupos.set(mov.data, lista);
    }
    return Array.from(grupos.entries());
  }, [movimentacoesFiltradas]);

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

  const abrirModalSaldoAnterior = () => {
    const primeiro = outrosTrimestres[0];
    if (!primeiro) return;
    setTrimestreOrigemId(primeiro.id);
    setTrazerCaixaRevistas(true);
    setTrazerCaixaGeral(true);
    setModalSaldoAntAberto(true);
  };

  const confirmarImportarSaldoAnterior = async () => {
    const origemId = trimestreOrigemId || outrosTrimestres[0]?.id;
    const origem = outrosTrimestres.find((t) => t.id === origemId);
    if (!origem || !totaisTrimestreOrigem) return;

    const novasMovs: MovimentacaoCaixa[] = [];
    const hoje = getHojeIso();

    if (trazerCaixaRevistas && Math.abs(totaisTrimestreOrigem.saldoCaixaRevistas) > 0.009) {
      const val = totaisTrimestreOrigem.saldoCaixaRevistas;
      novasMovs.push(
        criarMovimentacaoCaixa({
          trimestreId: trimestreAtivo.id,
          caixa: 'revistas',
          tipo: val >= 0 ? 'entrada' : 'saida',
          descricao: `Saldo transportado — ${origem.nome}`,
          categoria: 'Saldo Trimestre Anterior',
          valor: Math.abs(val),
          data: hoje,
        }),
      );
    }

    if (trazerCaixaGeral && Math.abs(totaisTrimestreOrigem.saldoCaixaGeral) > 0.009) {
      const val = totaisTrimestreOrigem.saldoCaixaGeral;
      novasMovs.push(
        criarMovimentacaoCaixa({
          trimestreId: trimestreAtivo.id,
          caixa: 'geral',
          tipo: val >= 0 ? 'entrada' : 'saida',
          descricao: `Saldo transportado — ${origem.nome}`,
          categoria: 'Saldo Trimestre Anterior',
          valor: Math.abs(val),
          data: hoje,
        }),
      );
    }

    if (novasMovs.length > 0) {
      await updateState((prev) => ({
        ...prev,
        movimentacoes: [...(prev.movimentacoes ?? []), ...novasMovs],
      }));
      setSaldoImportadoMsg(`Saldo de ${origem.nome} importado para o Livro Caixa!`);
      setTimeout(() => setSaldoImportadoMsg(''), 3500);
    }
    setModalSaldoAntAberto(false);
  };

  const custoBrutoCompra = itensCompra.reduce((acc, i) => acc + i.custoTotal, 0);
  const custoLiquidoCompra = custoBrutoCompra * (1 - descontoPercent / 100);
  const totalExemplaresCompra = itensCompra.reduce((acc, i) => acc + i.quantidadeTotal, 0);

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
      {/* Cabeçalho + Segmented Control (Layout fiel ao Stitch) */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="hidden md:block">
          <h1 className="font-display text-display-lg text-on-surface">
            Livraria & Finanças
          </h1>
          <p className="hidden sm:block font-body text-body-sm text-on-surface-variant mt-0.5">
            Gestão de caixas separados e livro caixa da secretaria
          </p>
        </div>

        {/* Seletor de Trimestre + Apple Segmented Control (2 abas) */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto print:hidden">
          {trimestresDisponiveis.length > 1 && (
            <select
              aria-label="Filtrar financeiro por trimestre"
              value={trimestreAtivo.id}
              onChange={(e) => setTrimestreFinId(e.target.value)}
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
          <div
            role="tablist"
            aria-label="Seções de Livraria e Finanças"
            className="grid grid-cols-2 sm:inline-flex rounded-xl bg-surface-container p-1 border border-outline-variant w-full sm:w-auto self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={abaFinanceiro === 'caixa'}
            onClick={() => setAbaFinanceiro('caixa')}
            className={`px-3.5 py-1.5 rounded-lg font-label text-label-md transition-all active:scale-95 ${
              abaFinanceiro === 'caixa'
                ? 'bg-surface-container-lowest text-primary font-semibold border border-outline-variant/60 shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Caixa & Finanças
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={abaFinanceiro === 'editora'}
            onClick={() => setAbaFinanceiro('editora')}
            className={`px-3.5 py-1.5 rounded-lg font-label text-label-md transition-all active:scale-95 tabular-nums ${
              abaFinanceiro === 'editora'
                ? 'bg-surface-container-lowest text-primary font-semibold border border-outline-variant/60 shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Compra na Editora{totalExemplaresCompra > 0 ? ` (${totalExemplaresCompra})` : ''}
          </button>
        </div>
        </div>
      </header>

      {/* ABA 1: Caixa & Finanças (Layout fiel ao Stitch Mobile + Desktop) */}
      {abaFinanceiro === 'caixa' && (
        <>
      {/* Seção 1: Caixa de Revistas (7 cols) + Caixa Geral & Consolidado (5 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Esquerda (7 cols): Caixa de Revistas */}
        <div className="lg:col-span-7 lg:bg-surface-container-lowest lg:border lg:border-outline-variant lg:rounded-2xl lg:p-5 flex flex-col justify-between gap-3 lg:gap-4">
          <div className="flex items-start justify-between gap-3 px-0.5 lg:px-0">
            <div>
              <h2 className="font-headline text-headline-sm lg:text-headline-md text-on-surface">
                Caixa de Revistas (Fundo Editorial)
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                Separado das ofertas
              </p>
            </div>
            <span className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-container text-primary font-label text-label-sm shrink-0">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Editorial</span>
            </span>
          </div>

          {/* Grid 2x2 limpo estilo Stitch (apenas Saldo com destaque azul) */}
          <div className="grid grid-cols-2 gap-2.5 lg:gap-3">
            <div className="p-3.5 lg:p-4 rounded-2xl lg:rounded-xl bg-surface-container-lowest lg:bg-surface-container-low border border-outline-variant flex flex-col justify-between gap-1.5">
              <span className="font-label text-label-md text-on-surface-variant">
                Custo Editora {totais.descontoEditoraPercent > 0 ? `(-${totais.descontoEditoraPercent}%)` : ''}
              </span>
              <div>
                <p className="font-headline text-headline-sm lg:text-headline-md text-on-surface tabular-nums">
                  {formatBRL(totais.custoEditora)}
                </p>
                {totais.descontoEditoraPercent > 0 && (
                  <p className="font-body text-[11px] text-on-surface-variant tabular-nums mt-0.5">
                    Bruto: {formatBRL(totais.custoEditoraBruto)}
                  </p>
                )}
              </div>
            </div>

            <div className="p-3.5 lg:p-4 rounded-2xl lg:rounded-xl bg-surface-container-lowest lg:bg-surface-container-low border border-outline-variant flex flex-col justify-between gap-1.5">
              <span className="font-label text-label-md text-on-surface-variant">
                Recebido (PIX+Din.)
              </span>
              <div>
                <p className="font-headline text-headline-sm lg:text-headline-md text-success tabular-nums">
                  {formatBRL(totais.arrecadadoTotal)}
                </p>
                <p className="font-body text-[11px] text-on-surface-variant tabular-nums mt-0.5">
                  PIX {formatBRL(totais.arrecadadoPix)} · Din. {formatBRL(totais.arrecadadoDinheiro)}
                </p>
              </div>
            </div>

            <div className="p-3.5 lg:p-4 rounded-2xl lg:rounded-xl bg-surface-container-lowest lg:bg-surface-container-low border border-outline-variant flex flex-col justify-between gap-1.5">
              <span className="font-label text-label-md text-on-surface-variant">
                Pendente
              </span>
              <div>
                <p className="font-headline text-headline-sm lg:text-headline-md text-warning tabular-nums">
                  {formatBRL(totais.pendente)}
                </p>
                {totais.subsidiado > 0 && (
                  <p className="font-body text-[11px] text-on-surface-variant tabular-nums mt-0.5">
                    Subsidiado: {formatBRL(totais.subsidiado)}
                  </p>
                )}
              </div>
            </div>

            <div className="p-3.5 lg:p-4 rounded-2xl lg:rounded-xl bg-primary-container/40 border border-primary/25 flex flex-col justify-between gap-1.5">
              <span className="font-label text-label-md text-primary">
                Saldo Caixa Revistas
              </span>
              <div>
                <p
                  className={`font-headline text-headline-sm lg:text-headline-md tabular-nums ${
                    totais.saldoCaixaRevistas >= 0 ? 'text-primary' : 'text-error'
                  }`}
                >
                  {formatBRL(totais.saldoCaixaRevistas)}
                </p>
                {(totais.entradasRevistas > 0 || totais.saidasRevistas > 0) && (
                  <p className="font-body text-[11px] text-on-surface-variant tabular-nums mt-0.5">
                    +{formatBRL(totais.entradasRevistas)} · −{formatBRL(totais.saidasRevistas)}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Direita (5 cols): Caixa Geral + Card Azul Consolidado */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="flex flex-col gap-2.5 lg:bg-surface-container-lowest lg:border lg:border-outline-variant lg:rounded-2xl lg:p-5 flex-1">
            <div className="flex items-center justify-between gap-2 px-0.5 lg:px-0 lg:mb-1">
              <h2 className="font-headline text-headline-sm lg:text-headline-md text-on-surface">
                Caixa Geral da EBD (Ofertas)
              </h2>
              <span className="hidden lg:inline-flex items-center px-2.5 py-1 rounded-full bg-success-container/60 text-success font-label text-label-sm shrink-0">
                Ofertas
              </span>
            </div>

            <div className="bg-surface-container-lowest border border-outline-variant lg:border-0 rounded-2xl lg:rounded-none overflow-hidden divide-y divide-outline-variant">
              <div className="px-4 py-3.5 lg:px-0 lg:py-2.5 flex items-center justify-between">
                <span className="font-body text-body-md text-on-surface-variant">
                  Ofertas Domingos
                </span>
                <span className="font-title text-title-md text-on-surface tabular-nums">
                  {formatBRL(totais.ofertasTotal)}
                </span>
              </div>
              {totais.entradasGeral > 0 && (
                <div className="px-4 py-3.5 lg:px-0 lg:py-2.5 flex items-center justify-between">
                  <span className="font-body text-body-md text-on-surface-variant">
                    Outras Entradas
                  </span>
                  <span className="font-title text-title-md text-success tabular-nums">
                    +{formatBRL(totais.entradasGeral)}
                  </span>
                </div>
              )}
              <div className="px-4 py-3.5 lg:px-0 lg:py-2.5 flex items-center justify-between">
                <span className="font-body text-body-md text-on-surface-variant">
                  Saídas
                </span>
                <span className="font-title text-title-md text-error tabular-nums">
                  −{formatBRL(totais.saidasGeral)}
                </span>
              </div>
              <div className="px-4 py-3.5 lg:px-0 lg:pt-3 lg:pb-0 bg-surface-container-low/60 lg:bg-transparent flex items-center justify-between">
                <span className="font-title text-title-md text-on-surface">
                  Saldo Caixa Geral
                </span>
                <span
                  className={`font-headline text-headline-sm font-bold tabular-nums ${
                    totais.saldoCaixaGeral >= 0 ? 'text-on-surface' : 'text-error'
                  }`}
                >
                  {formatBRL(totais.saldoCaixaGeral)}
                </span>
              </div>
            </div>
          </div>

          <div className="p-4 lg:p-5 rounded-2xl bg-primary text-on-primary flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <span className="font-label text-label-md lg:text-label-lg text-on-primary/85 block">
                Total Consolidado na Secretaria
              </span>
              <p className="font-display text-headline-md lg:text-headline-lg text-on-primary tabular-nums">
                {formatBRL(totais.saldoTotalConsolidado)}
              </p>
            </div>
            <span className="w-10 h-10 lg:w-12 lg:h-12 rounded-full lg:rounded-xl bg-on-primary/15 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5 lg:w-6 lg:h-6 text-on-primary" />
            </span>
          </div>
        </div>
      </section>

      {/* Seção 2: Livro Caixa (Form 5 cols + Histórico & Botões 7 cols) */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="font-headline text-headline-sm lg:text-headline-md text-on-surface px-0.5 lg:px-0">
              Livro Caixa (Entradas e Saídas)
            </h2>
            {outrosTrimestres.length > 0 && (
              <button
                type="button"
                onClick={abrirModalSaldoAnterior}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-primary/30 bg-primary-container/30 text-primary font-label text-label-sm hover:bg-primary-container/50 active:scale-95 transition-all print:hidden"
              >
                <History className="w-3.5 h-3.5" />
                Trazer saldo anterior
              </button>
            )}
          </div>

          {movimentacoesTrimestre.length > 0 && (
            <div className="flex flex-wrap gap-2 self-start sm:self-auto print:hidden">
              <div className="inline-flex rounded-full bg-surface-container p-1 border border-outline-variant">
                {(['todos', 'revistas', 'geral'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setFiltroCaixa(c)}
                    className={`px-3 py-1 rounded-full font-label text-label-sm transition-colors ${
                      filtroCaixa === c
                        ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {c === 'todos' ? 'Ambos' : c === 'revistas' ? 'Revistas' : 'Geral'}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-full bg-surface-container p-1 border border-outline-variant">
                {(['todos', 'entrada', 'saida'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFiltroMov(f)}
                    className={`px-3 py-1 rounded-full font-label text-label-sm transition-colors ${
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
          )}
        </div>

        {saldoImportadoMsg && (
          <div className="rounded-xl bg-success-container text-on-success-container px-4 py-2.5 font-label text-label-md">
            {saldoImportadoMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Esquerda (5 cols): Formulário de Novo Lançamento */}
          <form
            onSubmit={handleAdicionarMovimentacao}
            className="lg:col-span-5 rounded-2xl bg-surface-container-lowest border border-outline-variant p-4 lg:p-5 flex flex-col gap-3.5 lg:gap-4 print:hidden"
          >
            <div>
              <span className="hidden lg:block font-label text-label-md text-on-surface-variant mb-1.5">
                Caixa de destino
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-container-low border border-outline-variant/60">
                <button
                  type="button"
                  onClick={() => {
                    setCaixaMov('revistas');
                    setCategoriaMov('');
                  }}
                  className={`py-2 px-3 rounded-lg font-label text-label-lg transition-all ${
                    caixaMov === 'revistas'
                      ? 'bg-surface-container-lowest text-primary border border-outline-variant/60 shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Caixa Revistas
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCaixaMov('geral');
                    setCategoriaMov('');
                  }}
                  className={`py-2 px-3 rounded-lg font-label text-label-lg transition-all ${
                    caixaMov === 'geral'
                      ? 'bg-surface-container-lowest text-primary border border-outline-variant/60 shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Caixa Geral
                </button>
              </div>
            </div>

            <div>
              <span className="hidden lg:block font-label text-label-md text-on-surface-variant mb-1.5">
                Tipo de movimentação
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-container-low border border-outline-variant/60">
                <button
                  type="button"
                  onClick={() => {
                    setTipoMov('entrada');
                    setCategoriaMov('');
                  }}
                  className={`py-2 px-3 rounded-lg font-label text-label-lg transition-all ${
                    tipoMov === 'entrada'
                      ? 'bg-success-container text-success border border-success/20'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Entrada (+)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTipoMov('saida');
                    setCategoriaMov('');
                  }}
                  className={`py-2 px-3 rounded-lg font-label text-label-lg transition-all ${
                    tipoMov === 'saida'
                      ? 'bg-error-container text-error border border-error/20'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Saída (−)
                </button>
              </div>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">Descrição</span>
              <input
                type="text"
                required
                placeholder={
                  tipoMov === 'entrada'
                    ? 'Ex: Oferta missionária ou frete'
                    : 'Ex: Frete encomenda ou lanche'
                }
                value={descricaoMov}
                onChange={(e) => setDescricaoMov(e.target.value)}
                className="min-h-11 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">Valor R$</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="0,00"
                  value={valorMov}
                  onChange={(e) => setValorMov(e.target.value)}
                  className="min-h-11 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest font-mono text-mono-md tabular-nums text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">Data</span>
                <input
                  type="date"
                  value={dataMov}
                  onChange={(e) => setDataMov(e.target.value)}
                  className="min-h-11 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest font-mono text-label-md tabular-nums text-on-surface"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="block font-label text-label-md text-on-surface-variant">
                Categoria rápida
              </span>
              <div className="flex flex-wrap gap-2">
                {categoriasSugeridas.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoriaMov((prev) => (prev === cat ? '' : cat))}
                    className={`px-3 py-1.5 rounded-full font-label text-label-md border transition-colors active:scale-95 ${
                      categoriaMov === cat
                        ? 'bg-primary-container/50 text-primary border-primary/40'
                        : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {erroMov && (
              <p className="font-label text-label-sm text-error">{erroMov}</p>
            )}

            <button
              type="submit"
              className="w-full py-2.5 lg:py-3 px-4 rounded-lg bg-primary text-on-primary font-title text-title-md inline-flex items-center justify-center gap-1.5 hover:opacity-95 active:scale-[0.98] transition-all"
            >
              <Plus className="w-4 h-4" /> Lançar
            </button>
          </form>

          {/* Direita (7 cols): Histórico Agrupado por Data + Botões WhatsApp / PDF */}
          <div className="lg:col-span-7 space-y-4">
            {movimentacoesAgrupadas.length === 0 ? (
              <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant p-8 text-center font-body text-body-md text-on-surface-variant">
                Nenhuma movimentação registrada neste trimestre ainda.
              </div>
            ) : (
              movimentacoesAgrupadas.map(([dataIso, itensDia]) => (
                <div key={dataIso} className="space-y-1.5 lg:space-y-0">
                  {/* Data fora do card no Mobile */}
                  <h3 className="lg:hidden font-label text-label-md text-on-surface-variant px-1 tabular-nums">
                    {formatDataBR(dataIso)}
                  </h3>

                  <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant overflow-hidden">
                    {/* Data no header do card no Desktop */}
                    <div className="hidden lg:block px-4 py-2.5 bg-surface-container-low border-b border-outline-variant">
                      <h3 className="font-label text-label-lg text-on-surface-variant tabular-nums">
                        {formatDataBR(dataIso)}
                      </h3>
                    </div>

                    <div className="divide-y divide-outline-variant">
                      {itensDia.map((mov) => {
                        const isEntrada = mov.tipo === 'entrada';
                        return (
                          <div
                            key={mov.id}
                            className="px-4 py-3.5 lg:p-4 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1.5">
                              <p className="font-title text-title-md text-on-surface truncate">
                                {mov.descricao}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {mov.categoria && (
                                  <span
                                    className={`inline-flex items-center rounded-full px-2 py-0.5 font-label text-label-sm ${
                                      isEntrada
                                        ? 'bg-success-container/60 text-success'
                                        : 'bg-warning-container text-on-warning-container'
                                    }`}
                                  >
                                    {mov.categoria}
                                  </span>
                                )}
                                <span
                                  className={`inline-flex items-center rounded-full px-2 py-0.5 font-label text-label-sm ${
                                    mov.caixa === 'revistas'
                                      ? 'bg-primary-container/50 text-primary'
                                      : 'bg-surface-container text-on-surface-variant'
                                  }`}
                                >
                                  {mov.caixa === 'revistas' ? 'Caixa Revistas' : 'Caixa Geral'}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`font-title text-title-md tabular-nums whitespace-nowrap ${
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
                                className={`min-h-8 rounded-lg inline-flex items-center justify-center transition-colors print:hidden ${
                                  confirmarExcluirMovId === mov.id
                                    ? 'px-2.5 bg-error text-on-error font-label text-label-sm'
                                    : 'w-8 h-8 text-on-surface-variant hover:text-error hover:bg-error-container/40'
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
                  </div>
                </div>
              ))
            )}

            {/* Botões de Fechamento no rodapé (Stitch: Copiar WhatsApp + PDF) */}
            <div className="pt-1 flex items-center gap-3 print:hidden">
              <button
                type="button"
                onClick={() => void copiarContas()}
                className="flex-1 rounded-xl bg-success text-white py-3 px-4 font-title text-title-md flex items-center justify-center gap-2 shadow-sm hover:opacity-95 active:scale-[0.99] transition-all"
              >
                {copiadoContas ? (
                  <Check className="w-5 h-5" />
                ) : (
                  <Copy className="w-5 h-5" />
                )}
                <span>{copiadoContas ? 'Resumo Copiado!' : 'Copiar WhatsApp'}</span>
              </button>
              <button
                type="button"
                onClick={() => imprimirRelatorioTrimestral(state, trimestreAtivo)}
                title="Gerar relatório trimestral completo (frequência e financeiro) em PDF / Impressão"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-surface-container-lowest border border-outline-variant px-4 py-3 font-title text-title-md text-on-surface shadow-sm hover:bg-surface-container active:scale-[0.99] transition-all shrink-0"
              >
                <Printer className="w-5 h-5 text-on-surface-variant" />
                <span>Relatório PDF</span>
              </button>
            </div>
          </div>
        </div>
      </section>
        </>
      )}

      {/* ABA 2: Compra Consolidada na Editora / Livraria (Layout fiel ao Stitch Mobile + Desktop) */}
      {abaFinanceiro === 'editora' && (
        <>
          {itensCompra.length === 0 ? (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-8 text-center font-body text-body-md text-on-surface-variant">
              Nenhum pedido ativo lançado neste trimestre ainda.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Coluna Esquerda (5 cols Desktop): Resumo da Compra + Stepper + Botão WhatsApp */}
              <section className="lg:col-span-5 space-y-4">
                <div className="bg-primary-container/30 lg:bg-surface-container-lowest border border-primary/20 lg:border-outline-variant rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
                  {/* Topo do Card */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-label text-label-sm text-primary lg:text-on-surface-variant uppercase tracking-wider">
                        Resumo da Compra
                      </p>
                      <p className="font-display text-[24px] lg:text-[28px] leading-tight font-semibold text-on-surface mt-1 tabular-nums">
                        {totalExemplaresCompra}{' '}
                        {totalExemplaresCompra === 1 ? 'exemplar' : 'exemplares'}
                      </p>
                    </div>
                    {descontoPercent > 0 && (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm tabular-nums shrink-0">
                        -{descontoPercent}% Editora
                      </span>
                    )}
                  </div>

                  {/* Quebra de Custos (2 colunas) */}
                  <div className="grid grid-cols-2 gap-4 pt-3.5 border-t border-primary/15 lg:border-outline-variant">
                    <div>
                      <p className="font-body text-label-md text-on-surface-variant">Custo bruto</p>
                      <p
                        className={`font-title text-title-md sm:text-title-lg tabular-nums mt-0.5 ${
                          descontoPercent > 0
                            ? 'text-on-surface-variant line-through'
                            : 'text-on-surface'
                        }`}
                      >
                        {formatBRL(custoBrutoCompra)}
                      </p>
                    </div>
                    <div className="text-right lg:text-left">
                      <p className="font-body text-label-md text-on-surface-variant">
                        {descontoPercent > 0
                          ? `Custo com desconto (-${descontoPercent}%)`
                          : 'Custo estimado'}
                      </p>
                      <p className="font-title text-title-lg font-bold text-success tabular-nums mt-0.5">
                        {formatBRL(descontoPercent > 0 ? custoLiquidoCompra : custoBrutoCompra)}
                      </p>
                    </div>
                  </div>

                  {/* Controle de Margem (Stepper) */}
                  <div className="flex items-center justify-between pt-3.5 border-t border-primary/15 lg:border-outline-variant">
                    <span className="font-label text-label-lg text-on-surface">
                      Extras por item (+):
                    </span>
                    <div className="inline-flex items-center rounded-lg border border-outline-variant bg-surface-container-lowest lg:bg-surface-container-low p-0.5">
                      <button
                        type="button"
                        aria-label="Diminuir extras"
                        onClick={() =>
                          void updateState((prev) => ({
                            ...prev,
                            margemSeguranca: Math.max(0, (prev.margemSeguranca ?? 0) - 1),
                          }))
                        }
                        className="w-8 h-8 lg:w-9 lg:h-9 flex items-center justify-center rounded-md text-on-surface hover:bg-surface-container active:scale-95 transition-transform"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-8 lg:w-10 text-center font-title text-title-md text-primary lg:text-on-surface tabular-nums select-none">
                        {margem}
                      </span>
                      <button
                        type="button"
                        aria-label="Aumentar extras"
                        onClick={() =>
                          void updateState((prev) => ({
                            ...prev,
                            margemSeguranca: Math.min(50, (prev.margemSeguranca ?? 0) + 1),
                          }))
                        }
                        className="w-8 h-8 lg:w-9 lg:h-9 flex items-center justify-center rounded-md text-on-surface hover:bg-surface-container active:scale-95 transition-transform"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Botão CTA Verde Desktop (logo abaixo do card de resumo) */}
                <button
                  type="button"
                  onClick={() => void copiarLista()}
                  className="hidden lg:flex w-full py-3 px-4 rounded-xl bg-success text-white hover:opacity-95 active:scale-[0.99] transition-all items-center justify-center gap-2 font-title text-title-md print:hidden"
                >
                  {copiado ? (
                    <Check className="w-5 h-5" />
                  ) : (
                    <MessageCircle className="w-5 h-5" />
                  )}
                  <span>
                    {copiado
                      ? 'Pedido copiado para o WhatsApp!'
                      : 'Copiar para WhatsApp da Editora'}
                  </span>
                </button>
              </section>

              {/* Coluna Direita (7 cols Desktop): Lista de Revistas a Comprar */}
              <section aria-label="Revistas a comprar" className="lg:col-span-7 flex flex-col gap-3">
                {/* Mobile: Cards individuais agrupados estilo iOS */}
                <div className="flex flex-col gap-2.5 lg:hidden">
                  {itensCompra.map((item) => {
                    const termo = calcularTermometroClasse(state, item.classe, trimestreAtivo.id);
                    return (
                      <article
                        key={`${item.classe}-${item.edicao}-mob`}
                        className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-4 flex items-center justify-between gap-3"
                      >
                        <div className="flex flex-col gap-1.5 min-w-0">
                          <h2 className="font-title text-title-md text-on-surface truncate">
                            {item.classe} ({item.edicao})
                          </h2>
                          {(termo.matriculados > 0 || termo.domingosRegistrados > 0) && (
                            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                              {termo.matriculados} matriculados
                              {termo.domingosRegistrados > 0
                                ? ` · média ${termo.mediaPresenca} (${termo.domingosRegistrados} dom.)`
                                : ''}
                            </p>
                          )}
                          <div className="flex items-center">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-primary-container/60 text-on-primary-container font-label text-label-sm tabular-nums">
                              {item.quantidadePedida}{' '}
                              {item.quantidadePedida === 1 ? 'pedido' : 'pedidos'}
                              {item.extras > 0
                                ? ` + ${item.extras} ${item.extras === 1 ? 'extra' : 'extras'}`
                                : ''}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-col items-end shrink-0">
                          <span className="font-headline text-headline-sm font-bold text-primary tabular-nums">
                            {item.quantidadeTotal}x
                          </span>
                          <span className="font-label text-label-lg text-on-surface-variant tabular-nums">
                            {formatBRL(item.custoTotal)}
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Desktop: Container único com divisores limpos */}
                <div className="hidden lg:block bg-surface-container-lowest rounded-2xl border border-outline-variant divide-y divide-outline-variant overflow-hidden">
                  {itensCompra.map((item) => {
                    const termo = calcularTermometroClasse(state, item.classe, trimestreAtivo.id);
                    return (
                      <div
                        key={`${item.classe}-${item.edicao}-desk`}
                        className="p-5 flex items-center justify-between gap-4 hover:bg-surface-container-low/50 transition-colors"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="font-title text-title-md text-on-surface">
                            {item.classe} ({item.edicao})
                          </div>
                          {(termo.matriculados > 0 || termo.domingosRegistrados > 0) && (
                            <div className="font-body text-body-sm text-on-surface-variant tabular-nums">
                              {termo.matriculados} matriculados
                              {termo.domingosRegistrados > 0
                                ? ` · média ${termo.mediaPresenca} (${termo.domingosRegistrados} dom.)`
                                : ''}
                            </div>
                          )}
                          <div>
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-primary-container/60 text-on-primary-container font-label text-label-sm tabular-nums">
                              {item.quantidadePedida}{' '}
                              {item.quantidadePedida === 1 ? 'pedido' : 'pedidos'}
                              {item.extras > 0
                                ? ` + ${item.extras} ${item.extras === 1 ? 'extra' : 'extras'}`
                                : ''}
                            </span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-title text-title-lg font-semibold text-primary tabular-nums">
                            {item.quantidadeTotal}x
                          </div>
                          <div className="font-body text-body-sm text-on-surface-variant tabular-nums mt-0.5">
                            {formatBRL(item.custoTotal)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Botão Pill Verde Mobile (perto do polegar) */}
                <button
                  type="button"
                  onClick={() => void copiarLista()}
                  className="lg:hidden w-full py-3.5 px-5 rounded-full bg-success text-white font-title text-title-md flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-transform print:hidden mt-1"
                >
                  {copiado ? (
                    <Check className="w-5 h-5" />
                  ) : (
                    <MessageCircle className="w-5 h-5" />
                  )}
                  <span>
                    {copiado
                      ? 'Pedido copiado para o WhatsApp!'
                      : 'Copiar para WhatsApp da Editora'}
                  </span>
                </button>
              </section>
            </div>
          )}
        </>
      )}

      {/* Modal: Trazer Saldo do Trimestre Anterior */}
      {modalSaldoAntAberto && outrosTrimestres.length > 0 && totaisTrimestreOrigem && (
        <div
          className="janela-fundo fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 backdrop-blur-[2px] sm:p-4"
          onClick={swipeSaldo.fechar}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            ref={swipeSaldo.sheetRef}
            className="janela-folha w-full sm:max-w-md bg-surface-container-lowest rounded-t-3xl sm:rounded-2xl border border-outline-variant shadow-xl overflow-hidden"
          >
            <div
              {...swipeSaldo.dragHandlers}
              onClick={swipeSaldo.fechar}
              className="sm:hidden flex justify-center pt-3 pb-1.5 touch-none"
              aria-label="Arraste ou toque para fechar"
            >
              <span className="w-11 h-1.5 rounded-full bg-outline-variant" />
            </div>

            <header className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Trazer Saldo Anterior
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Transporta o saldo final para o Livro Caixa de {trimestreAtivo.nome}
                </p>
              </div>
              <button
                type="button"
                onClick={swipeSaldo.fechar}
                aria-label="Fechar"
                className="w-8 h-8 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            <div className="p-5 space-y-4">
              <div>
                <label className="block font-label text-label-md text-on-surface-variant mb-1.5">
                  Trimestre de origem
                </label>
                <select
                  value={trimestreOrigemId || outrosTrimestres[0]?.id || ''}
                  onChange={(e) => setTrimestreOrigemId(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
                >
                  {outrosTrimestres.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5">
                <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-outline-variant bg-surface-container-low cursor-pointer">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={trazerCaixaRevistas}
                      onChange={(e) => setTrazerCaixaRevistas(e.target.checked)}
                      className="w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary"
                    />
                    <div>
                      <p className="font-title text-title-md text-on-surface">Caixa de Revistas</p>
                      <p className="font-body text-label-sm text-on-surface-variant">
                        Fundo Editorial
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-title text-title-md tabular-nums ${
                      totaisTrimestreOrigem.saldoCaixaRevistas >= 0 ? 'text-primary' : 'text-error'
                    }`}
                  >
                    {formatBRL(totaisTrimestreOrigem.saldoCaixaRevistas)}
                  </span>
                </label>

                <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-outline-variant bg-surface-container-low cursor-pointer">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={trazerCaixaGeral}
                      onChange={(e) => setTrazerCaixaGeral(e.target.checked)}
                      className="w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary"
                    />
                    <div>
                      <p className="font-title text-title-md text-on-surface">Caixa Geral</p>
                      <p className="font-body text-label-sm text-on-surface-variant">
                        Ofertas e despesas
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-title text-title-md tabular-nums ${
                      totaisTrimestreOrigem.saldoCaixaGeral >= 0 ? 'text-success' : 'text-error'
                    }`}
                  >
                    {formatBRL(totaisTrimestreOrigem.saldoCaixaGeral)}
                  </span>
                </label>
              </div>
            </div>

            <footer className="px-5 py-3.5 border-t border-outline-variant bg-surface-container-lowest flex items-center justify-end gap-2 safe-bottom">
              <button
                type="button"
                onClick={swipeSaldo.fechar}
                className="min-h-10 px-4 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!trazerCaixaRevistas && !trazerCaixaGeral}
                onClick={() => void confirmarImportarSaldoAnterior()}
                className="min-h-10 px-5 rounded-xl bg-primary text-on-primary font-label text-label-md disabled:opacity-50"
              >
                Importar saldo
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
