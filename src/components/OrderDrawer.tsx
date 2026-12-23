import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  MessageCircle,
  Minus,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  buildWhatsAppUrl,
  calcularValorPedido,
  createId,
  formatBRL,
  formatTelefoneBR,
  gerarMensagemWhatsApp,
  isCatalogoAtivo,
  isNotDeleted,
  limparTelefone,
} from '../domain/business.ts';
import {
  aplicarMatriculasDePedidos,
  encontrarPendenciasMatriculaDoPedido,
} from '../domain/attendance.ts';
import { copyTextToClipboard, openExternalUrl } from '../utils/platform.ts';
import { useSwipeToClose } from '../utils/useSwipeToClose.ts';
import { useCamadaVoltar } from '../utils/voltar.ts';
import type { FormaPagamento, Pedido, StatusPagamento, WhatsappMsgTipo } from '../domain/types.ts';
import { useApp } from '../context/AppContext.tsx';

export function OrderDrawer({
  pedido,
  onClose,
}: {
  pedido: Pedido | null;
  onClose: () => void;
}) {
  const { state, trimestreAtivo, updateState } = useApp();
  const { dragHandlers, sheetRef, fechar } = useSwipeToClose(onClose, pedido !== null);
  const [msgTipo, setMsgTipo] = useState<WhatsappMsgTipo>('confirmacao');
  const [mensagem, setMensagem] = useState('');
  const [msgCopiada, setMsgCopiada] = useState(false);
  const [modoEdicao, setModoEdicao] = useState(false);
  useCamadaVoltar(modoEdicao && pedido !== null, () => setModoEdicao(false));
  const [confirmAcaoPerigosa, setConfirmAcaoPerigosa] = useState(false);

  const [editNome, setEditNome] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editObs, setEditObs] = useState('');
  const [valorParcialStr, setValorParcialStr] = useState('');
  const [novoItemCatalogoId, setNovoItemCatalogoId] = useState('');
  const [novoItemParaQuem, setNovoItemParaQuem] = useState('');
  const [novoItemPessoaId, setNovoItemPessoaId] = useState<string | undefined>(undefined);

  const pessoasAtivas = useMemo(
    () =>
      state.pessoas
        .filter((p) => isNotDeleted(p) && p.ativo)
        .sort((a, b) => a.nome.localeCompare(b.nome)),
    [state.pessoas],
  );

  const trimestreDoPedido = useMemo(
    () =>
      (pedido ? state.trimestres.find((t) => t.id === pedido.trimestreId) : undefined) ??
      trimestreAtivo,
    [state.trimestres, pedido?.trimestreId, trimestreAtivo],
  );

  const catalogoAtivo = useMemo(
    () =>
      trimestreDoPedido
        ? state.catalogo.filter(
            (c) => c.trimestreId === trimestreDoPedido.id && isCatalogoAtivo(c),
          )
        : [],
    [state.catalogo, trimestreDoPedido],
  );

  const pendenciasMatricula = useMemo(
    () => (pedido ? encontrarPendenciasMatriculaDoPedido(state, pedido) : []),
    [state, pedido],
  );

  useEffect(() => {
    if (pedido) {
      setMsgTipo('confirmacao');
      setMensagem(gerarMensagemWhatsApp('confirmacao', pedido, trimestreDoPedido, state.igreja));
      setMsgCopiada(false);
      setModoEdicao(false);
      setConfirmAcaoPerigosa(false);
      setEditNome(pedido.responsavelNome);
      setEditWhatsapp(pedido.responsavelWhatsapp);
      setEditObs(pedido.observacao ?? '');
      setValorParcialStr(pedido.valorPago !== undefined ? String(pedido.valorPago) : '');
      setNovoItemCatalogoId(catalogoAtivo[0]?.id ?? '');
      setNovoItemParaQuem('');
      setNovoItemPessoaId(undefined);
    }
  }, [pedido?.id]);

  if (!pedido) return null;

  const trocarTipoMensagem = (tipo: WhatsappMsgTipo) => {
    setMsgTipo(tipo);
    setMensagem(gerarMensagemWhatsApp(tipo, pedido, trimestreDoPedido, state.igreja));
  };

  const setPagamento = (forma: FormaPagamento, status: StatusPagamento, valorPago?: number) => {
    const pedidoAtualizado: Pedido = {
      ...pedido,
      formaPagamento: forma,
      statusPagamento: status,
      valorPago: status === 'Parcial' ? (valorPago ?? pedido.valorPago ?? 0) : undefined,
      atualizadoEm: new Date().toISOString(),
    };
    void updateState((prev) => ({
      ...prev,
      pedidos: prev.pedidos.map((p) => (p.id === pedido.id ? pedidoAtualizado : p)),
    }));
    if (status === 'Pago') {
      setMsgTipo('recibo');
      setMensagem(gerarMensagemWhatsApp('recibo', pedidoAtualizado, trimestreDoPedido, state.igreja));
    }
  };

  const salvarValorParcial = (raw: string) => {
    setValorParcialStr(raw);
    const num = Math.max(0, Number(raw.replace(',', '.')) || 0);
    setPagamento(
      pedido.formaPagamento === 'Subsidiado' ? 'PIX' : pedido.formaPagamento,
      'Parcial',
      num,
    );
  };

  const toggleEntregaItem = (itemId: string) => {
    void updateState((prev) => ({
      ...prev,
      pedidos: prev.pedidos.map((p) =>
        p.id === pedido.id
          ? {
              ...p,
              atualizadoEm: new Date().toISOString(),
              itens: p.itens.map((it) =>
                it.id === itemId ? { ...it, entregue: !it.entregue } : it,
              ),
            }
          : p,
      ),
    }));
  };

  const copiarMensagem = async () => {
    const ok = await copyTextToClipboard(mensagem);
    if (ok) {
      setMsgCopiada(true);
      setTimeout(() => setMsgCopiada(false), 2200);
    }
  };

  const enviarWhatsApp = () => {
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      pedidos: prev.pedidos.map((p) =>
        p.id === pedido.id
          ? { ...p, ultimaMensagemEm: agora, ultimaMensagemTipo: msgTipo, atualizadoEm: agora }
          : p,
      ),
    }));
    void openExternalUrl(buildWhatsAppUrl(pedido.responsavelWhatsapp, mensagem));
  };

  const alterarQtdItem = (itemId: string, delta: number) => {
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      pedidos: prev.pedidos.map((p) =>
        p.id === pedido.id
          ? {
              ...p,
              atualizadoEm: agora,
              itens: p.itens.map((it) =>
                it.id === itemId
                  ? { ...it, quantidade: Math.max(1, it.quantidade + delta) }
                  : it,
              ),
            }
          : p,
      ),
    }));
  };

  const removerItemPedido = (itemId: string) => {
    if (pedido.itens.length <= 1) return;
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      pedidos: prev.pedidos.map((p) =>
        p.id === pedido.id
          ? {
              ...p,
              atualizadoEm: agora,
              itens: p.itens.filter((it) => it.id !== itemId),
            }
          : p,
      ),
    }));
  };

  const adicionarItemPedido = (e: React.FormEvent) => {
    e.preventDefault();
    const cat = catalogoAtivo.find((c) => c.id === novoItemCatalogoId) ?? catalogoAtivo[0];
    if (!cat) return;
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      pedidos: prev.pedidos.map((p) =>
        p.id === pedido.id
          ? {
              ...p,
              atualizadoEm: agora,
              itens: [
                ...p.itens,
                {
                  id: createId('item'),
                  catalogoId: cat.id,
                  classe: cat.classe,
                  edicao: cat.edicao,
                  quantidade: 1,
                  precoCustoUnitario: cat.precoCusto,
                  precoVendaUnitario: cat.precoVenda,
                  pessoaId: novoItemPessoaId,
                  paraQuem: novoItemParaQuem.trim() || undefined,
                  entregue: false,
                },
              ],
            }
          : p,
      ),
    }));
    setNovoItemParaQuem('');
    setNovoItemPessoaId(undefined);
  };

  const salvarDadosResponsavel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editNome.trim()) return;
    const limpo = limparTelefone(editWhatsapp);
    void updateState((prev) => ({
      ...prev,
      pedidos: prev.pedidos.map((p) =>
        p.id === pedido.id
          ? {
              ...p,
              responsavelNome: editNome.trim(),
              responsavelWhatsapp: limpo,
              observacao: editObs.trim() || undefined,
              atualizadoEm: new Date().toISOString(),
            }
          : p,
      ),
    }));
    setModoEdicao(false);
  };

  const excluirPedido = () => {
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      pedidos: prev.pedidos.map((p) =>
        p.id === pedido.id ? { ...p, deletedAt: agora, atualizadoEm: agora } : p,
      ),
    }));
    onClose();
  };

  const matricularNaChamada = () => {
    if (pendenciasMatricula.length === 0) return;
    void updateState((prev) => aplicarMatriculasDePedidos(prev, pendenciasMatricula));
  };

  const valorTotal = calcularValorPedido(pedido);

  return (
    <div
      className="janela-fundo fixed inset-0 z-50 flex items-end sm:items-stretch justify-end bg-black/30 backdrop-blur-[2px]"
      onClick={fechar}
    >
      <aside
        aria-labelledby="drawer-family-title"
        ref={sheetRef}
        className="janela-folha w-full sm:w-[460px] bg-surface-container-lowest max-h-[92dvh] sm:max-h-none sm:h-full rounded-t-3xl sm:rounded-none border-t sm:border-t-0 sm:border-l border-outline-variant shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle Mobile (puxe para baixo ou toque para fechar) */}
        <div
          {...dragHandlers}
          onClick={fechar}
          className="sm:hidden flex justify-center pt-3 pb-1.5 cursor-grab active:cursor-grabbing touch-none"
          aria-label="Arraste ou toque para fechar"
        >
          <span className="w-11 h-1.5 rounded-full bg-outline-variant" />
        </div>

        {/* Header Limpo estilo Stitch (também aceita arrastar para baixo no mobile) */}
        <header
          {...dragHandlers}
          className="px-6 py-4 sm:py-5 border-b border-outline-variant flex items-start justify-between gap-4 shrink-0 touch-pan-x"
        >
          <div className="min-w-0">
            <h2
              id="drawer-family-title"
              className="font-headline text-headline-sm text-on-surface tracking-tight truncate"
            >
              {pedido.responsavelNome}
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5 tabular-nums truncate">
              {pedido.responsavelWhatsapp
                ? formatTelefoneBR(pedido.responsavelWhatsapp)
                : 'Sem WhatsApp cadastrado'}
              {pedido.observacao ? ` · ${pedido.observacao}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={fechar}
            aria-label="Fechar"
            className="hidden sm:inline-flex p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Aviso de Matrícula na Chamada (1 clique) */}
          {pendenciasMatricula.length > 0 && (
            <div className="rounded-xl border border-primary/25 bg-primary-container/25 p-3.5 flex flex-col gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-label text-label-md text-primary font-semibold">
                    Não matriculado na chamada
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                    {pendenciasMatricula
                      .map((p) => `${p.nome} (${p.classeNome})`)
                      .join(', ')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={matricularNaChamada}
                className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-on-primary font-label text-label-sm hover:opacity-95 active:scale-95 transition-all"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Matricular na chamada da turma
              </button>
            </div>
          )}

          {/* Edição de Dados (quando modoEdicao = true) */}
          {modoEdicao && (
            <form
              onSubmit={salvarDadosResponsavel}
              className="p-4 rounded-xl bg-surface-container-low border border-outline-variant space-y-3"
            >
              <h3 className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                Editar Dados do Responsável
              </h3>
              <input
                type="text"
                required
                value={editNome}
                autoCapitalize="words"
                onChange={(e) => setEditNome(e.target.value)}
                placeholder="Nome do responsável *"
                className="w-full min-h-10 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
              />
              <input
                type="tel"
                value={editWhatsapp}
                onChange={(e) => setEditWhatsapp(e.target.value)}
                placeholder="WhatsApp com DDD"
                className="w-full min-h-10 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
              />
              <input
                type="text"
                value={editObs}
                onChange={(e) => setEditObs(e.target.value)}
                placeholder="Observação (opcional)"
                className="w-full min-h-10 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-primary text-on-primary font-label text-label-sm"
                >
                  Salvar dados
                </button>
              </div>
            </form>
          )}

          {/* 1. Itens do Pedido */}
          <section className="space-y-3">
            <h3 className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
              Itens do Pedido
            </h3>

            <div className="divide-y divide-outline-variant/60 border border-outline-variant rounded-xl bg-surface-container-lowest overflow-hidden">
              {pedido.itens.map((item) =>
                modoEdicao ? (
                  <div
                    key={item.id}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-body text-body-md font-medium text-on-surface truncate">
                        {item.classe} ({item.edicao})
                      </p>
                      <p className="font-body text-label-sm text-on-surface-variant tabular-nums">
                        {formatBRL(item.precoVendaUnitario)} un.
                        {item.paraQuem ? ` · para ${item.paraQuem}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => alterarQtdItem(item.id, -1)}
                        aria-label="Diminuir"
                        className="w-7 h-7 rounded-md border border-outline-variant bg-surface-container-low flex items-center justify-center"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center font-mono text-label-md tabular-nums">
                        {item.quantidade}
                      </span>
                      <button
                        type="button"
                        onClick={() => alterarQtdItem(item.id, 1)}
                        aria-label="Aumentar"
                        className="w-7 h-7 rounded-md border border-outline-variant bg-surface-container-low flex items-center justify-center"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      {pedido.itens.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removerItemPedido(item.id)}
                          aria-label="Remover item"
                          className="w-7 h-7 rounded-md flex items-center justify-center text-error hover:bg-error-container/50 ml-0.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    key={item.id}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-body text-body-md text-on-surface">
                        {item.quantidade > 1 ? `${item.quantidade}× ` : ''}
                        {item.classe} ({item.edicao})
                        {item.paraQuem ? ` · para ${item.paraQuem}` : ''} ·{' '}
                        <span className="tabular-nums font-medium">
                          {formatBRL(item.quantidade * item.precoVendaUnitario)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleEntregaItem(item.id)}
                      className={`shrink-0 transition-colors active:scale-95 ${
                        item.entregue
                          ? 'inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm'
                          : 'px-3 py-1 rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-sm hover:bg-surface-container'
                      }`}
                    >
                      {item.entregue ? 'Entregue ✓' : 'Marcar entregue'}
                    </button>
                  </div>
                ),
              )}
            </div>

            {modoEdicao && catalogoAtivo.length > 0 && (
              <form
                onSubmit={adicionarItemPedido}
                className="p-3 rounded-xl border border-outline-variant bg-surface-container-low space-y-2"
              >
                <select
                  value={novoItemCatalogoId || catalogoAtivo[0]?.id || ''}
                  onChange={(e) => setNovoItemCatalogoId(e.target.value)}
                  className="w-full min-h-9 px-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm"
                >
                  {catalogoAtivo.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.classe} ({c.edicao}) — {formatBRL(c.precoVenda)}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={novoItemParaQuem}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNovoItemParaQuem(val);
                      const exata = pessoasAtivas.find(
                        (p) => p.nome.trim().toLowerCase() === val.trim().toLowerCase(),
                      );
                      setNovoItemPessoaId(exata?.id);
                    }}
                    placeholder="Para quem? Buscar aluno matriculado..."
                    className="flex-1 min-h-9 px-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm"
                  />
                  <button
                    type="submit"
                    className="min-h-9 px-3 rounded-lg bg-primary text-on-primary font-label text-label-sm inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
                {novoItemParaQuem.trim().length > 0 && !novoItemPessoaId && (
                  <div className="rounded-lg border border-outline-variant bg-surface-container-lowest divide-y divide-outline-variant overflow-hidden shadow-sm">
                    {pessoasAtivas
                      .filter((p) =>
                        p.nome.toLowerCase().includes(novoItemParaQuem.trim().toLowerCase()),
                      )
                      .slice(0, 6)
                      .map((p) => {
                        const cls = state.classes.find((c) => c.id === p.classeId)?.nome;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setNovoItemParaQuem(p.nome);
                              setNovoItemPessoaId(p.id);
                            }}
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
              </form>
            )}
          </section>

          {/* 2. Pagamento (Total + Chips pill na mesma seção, igual ao Stitch) */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                Pagamento
              </h3>
              <span className="font-headline text-headline-md text-on-surface tabular-nums">
                {formatBRL(valorTotal)}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPagamento('PIX', 'Pendente')}
                className={`px-3 py-1.5 rounded-full font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Pendente'
                    ? 'bg-warning-container text-on-warning-container font-semibold border border-warning/40'
                    : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                Pendente
              </button>
              <button
                type="button"
                onClick={() => setPagamento('PIX', 'Pago')}
                className={`px-3 py-1.5 rounded-full font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Pago' && pedido.formaPagamento === 'PIX'
                    ? 'bg-success text-white font-semibold'
                    : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                Pago PIX
              </button>
              <button
                type="button"
                onClick={() => setPagamento('Dinheiro', 'Pago')}
                className={`px-3 py-1.5 rounded-full font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Pago' && pedido.formaPagamento === 'Dinheiro'
                    ? 'bg-success text-white font-semibold'
                    : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                Pago Dinheiro
              </button>
              <button
                type="button"
                onClick={() =>
                  setPagamento(
                    pedido.formaPagamento === 'Subsidiado' ? 'PIX' : pedido.formaPagamento,
                    'Parcial',
                    Number(valorParcialStr.replace(',', '.')) || pedido.valorPago || 0,
                  )
                }
                className={`px-3 py-1.5 rounded-full font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Parcial'
                    ? 'bg-primary text-on-primary font-semibold'
                    : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                Parcial
              </button>
              <button
                type="button"
                onClick={() => setPagamento('Subsidiado', 'Subsidiado')}
                className={`px-3 py-1.5 rounded-full font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Subsidiado'
                    ? 'bg-primary-container text-primary font-semibold border border-primary/30'
                    : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                Subsidiado
              </button>
            </div>

            {pedido.statusPagamento === 'Parcial' && (
              <div className="pt-1 space-y-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="partial-amount"
                    className="font-label text-label-sm text-on-surface-variant"
                  >
                    Valor pago (parcial)
                  </label>
                  <span className="font-label text-label-sm text-warning tabular-nums">
                    Falta {formatBRL(Math.max(0, valorTotal - (pedido.valorPago ?? 0)))}
                  </span>
                </div>
                <input
                  id="partial-amount"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={valorParcialStr}
                  onChange={(e) => salvarValorParcial(e.target.value)}
                  placeholder="0,00"
                  className="w-full px-3 py-2 rounded-lg bg-surface-container-low border border-outline-variant font-mono text-body-sm text-on-surface tabular-nums"
                />
              </div>
            )}
          </section>

          {/* 3. Mensagem WhatsApp */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                Mensagem WhatsApp
              </h3>
              {pedido.ultimaMensagemEm && (
                <span className="font-body text-label-sm text-on-surface-variant tabular-nums">
                  Último: {new Date(pedido.ultimaMensagemEm).toLocaleDateString('pt-BR')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'confirmacao', label: 'Confirmação' },
                  { id: 'cobranca', label: 'Cobrança' },
                  { id: 'recibo', label: 'Pago ✓' },
                  { id: 'chegada', label: 'Chegaram!' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => trocarTipoMensagem(btn.id)}
                  className={`py-1.5 px-2 rounded-lg border font-label text-label-sm transition-colors ${
                    msgTipo === btn.id
                      ? 'bg-primary-container border-primary/40 text-primary font-semibold'
                      : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <textarea
              rows={4}
              value={mensagem}
              onChange={(e) => setMensagem(e.target.value)}
              className="w-full rounded-xl border border-outline-variant bg-surface-container-low p-3 font-body text-body-sm text-on-surface leading-relaxed"
            />

            <div className="space-y-2">
              <button
                type="button"
                onClick={enviarWhatsApp}
                disabled={!pedido.responsavelWhatsapp}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-success text-white font-label text-label-lg hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-50"
              >
                <MessageCircle className="w-[18px] h-[18px]" />
                <span>Enviar Cobrança / Confirmação no WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => void copiarMensagem()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg hover:bg-surface-container transition-colors"
              >
                {msgCopiada ? (
                  <Check className="w-[18px] h-[18px] text-success" />
                ) : (
                  <Copy className="w-[18px] h-[18px]" />
                )}
                <span>{msgCopiada ? 'Mensagem copiada!' : 'Copiar mensagem'}</span>
              </button>
            </div>
          </section>
        </div>

        {/* Rodapé limpo estilo Stitch: Editar Pedido | Cancelar / Excluir */}
        <footer className="px-6 py-4 border-t border-outline-variant flex items-center justify-between gap-2 shrink-0 bg-surface-container-lowest safe-bottom">
          {!confirmAcaoPerigosa ? (
            <>
              <button
                type="button"
                onClick={() => setModoEdicao((v) => !v)}
                className={`px-4 py-2 rounded-lg border font-label text-label-md inline-flex items-center gap-1.5 transition-colors ${
                  modoEdicao
                    ? 'bg-primary text-on-primary border-primary'
                    : 'border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                {modoEdicao ? 'Concluir Edição' : 'Editar Pedido'}
              </button>

              <button
                type="button"
                onClick={() => setConfirmAcaoPerigosa(true)}
                className="px-3 py-2 rounded-lg text-error font-label text-label-md hover:bg-error-container/40 transition-colors"
              >
                Cancelar / Excluir
              </button>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2 w-full">
              <button
                type="button"
                onClick={() => setConfirmAcaoPerigosa(false)}
                className="px-3 py-1.5 rounded-lg border border-outline-variant font-label text-label-sm text-on-surface"
              >
                Voltar
              </button>
              <div className="flex items-center gap-2">
                {pedido.statusPagamento !== 'Cancelado' && (
                  <button
                    type="button"
                    onClick={() => {
                      setPagamento(pedido.formaPagamento, 'Cancelado');
                      setConfirmAcaoPerigosa(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-warning-container text-on-warning-container font-label text-label-sm"
                  >
                    Cancelar status
                  </button>
                )}
                <button
                  type="button"
                  onClick={excluirPedido}
                  className="px-3 py-1.5 rounded-lg bg-error text-on-error font-label text-label-sm"
                >
                  Excluir
                </button>
              </div>
            </div>
          )}
        </footer>
      </aside>
    </div>
  );
}
