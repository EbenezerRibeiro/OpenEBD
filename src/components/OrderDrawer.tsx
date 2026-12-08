import { useEffect, useState } from 'react';
import { Ban, Check, MessageCircle, Minus, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  buildWhatsAppUrl,
  calcularValorPedido,
  createId,
  formatBRL,
  gerarMensagemWhatsApp,
  isCatalogoAtivo,
  limparTelefone,
} from '../domain/business.ts';
import { openExternalUrl } from '../utils/platform.ts';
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
  const [msgTipo, setMsgTipo] = useState<WhatsappMsgTipo>('confirmacao');
  const [mensagem, setMensagem] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editandoDados, setEditandoDados] = useState(false);
  const [editNome, setEditNome] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editObs, setEditObs] = useState('');
  const [valorParcialStr, setValorParcialStr] = useState('');
  const [editandoItens, setEditandoItens] = useState(false);
  const [novoItemCatalogoId, setNovoItemCatalogoId] = useState('');
  const [novoItemParaQuem, setNovoItemParaQuem] = useState('');

  const catalogoAtivo = trimestreAtivo
    ? state.catalogo.filter((c) => c.trimestreId === trimestreAtivo.id && isCatalogoAtivo(c))
    : [];

  useEffect(() => {
    if (pedido) {
      setMsgTipo('confirmacao');
      setMensagem(gerarMensagemWhatsApp('confirmacao', pedido, trimestreAtivo, state.igreja));
      setConfirmDelete(false);
      setEditandoDados(false);
      setEditandoItens(false);
      setEditNome(pedido.responsavelNome);
      setEditWhatsapp(pedido.responsavelWhatsapp);
      setEditObs(pedido.observacao ?? '');
      setValorParcialStr(pedido.valorPago !== undefined ? String(pedido.valorPago) : '');
      setNovoItemCatalogoId(catalogoAtivo[0]?.id ?? '');
      setNovoItemParaQuem('');
    }
  }, [pedido?.id]);

  if (!pedido) return null;

  const trocarTipoMensagem = (tipo: WhatsappMsgTipo) => {
    setMsgTipo(tipo);
    setMensagem(gerarMensagemWhatsApp(tipo, pedido, trimestreAtivo, state.igreja));
  };

  const setPagamento = (forma: FormaPagamento, status: StatusPagamento, valorPago?: number) => {
    void updateState((prev) => ({
      ...prev,
      pedidos: prev.pedidos.map((p) =>
        p.id === pedido.id
          ? {
              ...p,
              formaPagamento: forma,
              statusPagamento: status,
              valorPago: status === 'Parcial' ? (valorPago ?? p.valorPago ?? 0) : undefined,
              atualizadoEm: new Date().toISOString(),
            }
          : p,
      ),
    }));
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

  const enviarWhatsApp = () => {
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      pedidos: prev.pedidos.map((p) =>
        p.id === pedido.id
          ? { ...p, ultimaMensagemEm: agora, ultimaMensagemTipo: msgTipo }
          : p,
      ),
    }));
    const url = buildWhatsAppUrl(pedido.responsavelWhatsapp, mensagem);
    void openExternalUrl(url);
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
                  paraQuem: novoItemParaQuem.trim() || undefined,
                  entregue: false,
                },
              ],
            }
          : p,
      ),
    }));
    setNovoItemParaQuem('');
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
    setEditandoDados(false);
  };

  const valorTotal = calcularValorPedido(pedido);
  const totalExemplares = pedido.itens.reduce((acc, i) => acc + i.quantidade, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/15 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        aria-labelledby="drawer-family-title"
        className="w-full max-w-lg bg-surface h-full overflow-y-auto border-l border-outline-variant shadow-sm flex flex-col justify-between"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Frosted Translucent Header */}
        <header className="px-6 py-4 bg-surface-bright/85 backdrop-blur-xl border-b border-outline-variant sticky top-0 z-10 space-y-3">
          {/* Top-Right Compact Action Bar */}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditandoDados((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-surface-container text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container-high transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Editar dados</span>
            </button>

            <button
              type="button"
              onClick={() => setEditandoItens((v) => !v)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full font-label text-label-md transition-colors ${
                editandoItens
                  ? 'bg-primary text-on-primary'
                  : 'bg-primary-container text-primary hover:bg-primary-container/80'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{editandoItens ? 'Concluir itens' : 'Editar itens'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar gaveta"
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Family Identity & Status */}
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                id="drawer-family-title"
                className="font-headline text-headline-md text-on-surface"
              >
                {pedido.responsavelNome}
              </h2>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-md ${
                  pedido.statusPagamento === 'Pago'
                    ? 'bg-success-container text-on-success-container'
                    : pedido.statusPagamento === 'Subsidiado'
                      ? 'bg-secondary-container text-on-secondary-container'
                      : pedido.statusPagamento === 'Parcial'
                        ? 'bg-primary-container text-on-primary-container'
                        : pedido.statusPagamento === 'Cancelado'
                          ? 'bg-error-container text-on-error-container'
                          : 'bg-warning-container text-on-warning-container'
                }`}
              >
                {pedido.statusPagamento}
              </span>
              {pedido.tardio && (
                <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                  Tardio
                </span>
              )}
            </div>
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              WhatsApp: {pedido.responsavelWhatsapp || 'Não informado'}
              {pedido.observacao ? ` • ${pedido.observacao}` : ''}
            </p>
          </div>
        </header>

        {/* Main Body */}
        <div className="p-6 flex flex-col gap-6 flex-1">
          {editandoDados && (
            <form
              onSubmit={salvarDadosResponsavel}
              className="p-4 rounded-2xl bg-surface-container-lowest border border-outline-variant flex flex-col gap-3"
            >
              <h3 className="font-label text-label-md text-on-surface-variant uppercase tracking-wider">
                Alterar dados do responsável
              </h3>
              <input
                type="text"
                required
                value={editNome}
                onChange={(e) => setEditNome(e.target.value)}
                placeholder="Nome do responsável *"
                className="w-full min-h-11 px-3.5 rounded-xl border border-outline-variant bg-surface-container-low focus:border-apple-blue focus:outline-none"
              />
              <input
                type="tel"
                value={editWhatsapp}
                onChange={(e) => setEditWhatsapp(e.target.value)}
                placeholder="WhatsApp com DDD"
                className="w-full min-h-11 px-3.5 rounded-xl border border-outline-variant bg-surface-container-low focus:border-apple-blue focus:outline-none"
              />
              <input
                type="text"
                value={editObs}
                onChange={(e) => setEditObs(e.target.value)}
                placeholder="Observação (opcional)"
                className="w-full min-h-11 px-3.5 rounded-xl border border-outline-variant bg-surface-container-low focus:border-apple-blue focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditandoDados(false)}
                  className="min-h-9 px-4 rounded-full border border-outline-variant font-label text-label-md"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-9 px-4 rounded-full bg-primary text-on-primary font-label text-label-md"
                >
                  Salvar
                </button>
              </div>
            </form>
          )}

          {/* Revistas Solicitadas (Inset Grouped List) */}
          <section aria-label="Revistas solicitadas" className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h3 className="font-label text-label-md text-on-surface-variant uppercase tracking-wider">
                Revistas solicitadas
              </h3>
              <span className="font-label text-label-md text-on-surface-variant tabular-nums">
                {totalExemplares} {totalExemplares === 1 ? 'exemplar' : 'exemplares'}
              </span>
            </div>

            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant divide-y divide-outline-variant overflow-hidden">
              {pedido.itens.map((item) =>
                editandoItens ? (
                  <div
                    key={item.id}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-title text-title-md text-on-surface truncate">
                        {item.classe} ({item.edicao})
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                        {formatBRL(item.precoVendaUnitario)} un.
                        {item.paraQuem ? ` • ${item.paraQuem}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => alterarQtdItem(item.id, -1)}
                        aria-label="Diminuir quantidade"
                        className="w-8 h-8 rounded-full border border-outline-variant bg-surface-container flex items-center justify-center"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-7 text-center font-mono text-mono-md tabular-nums">
                        {item.quantidade}
                      </span>
                      <button
                        type="button"
                        onClick={() => alterarQtdItem(item.id, 1)}
                        aria-label="Aumentar quantidade"
                        className="w-8 h-8 rounded-full border border-outline-variant bg-surface-container flex items-center justify-center"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      {pedido.itens.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removerItemPedido(item.id)}
                          aria-label="Remover item"
                          className="w-8 h-8 rounded-full flex items-center justify-center text-error hover:bg-error-container ml-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleEntregaItem(item.id)}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-surface-container-low transition-colors"
                  >
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <span className="font-title text-title-md text-on-surface">
                        {item.classe} ({item.edicao})
                      </span>
                      <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                        {item.quantidade} un. × {formatBRL(item.precoVendaUnitario)}
                        {item.paraQuem ? ` • ${item.paraQuem}` : ''}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-title text-title-md text-on-surface tabular-nums">
                        {formatBRL(item.quantidade * item.precoVendaUnitario)}
                      </span>
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                          item.entregue
                            ? 'bg-success text-on-success'
                            : 'border-2 border-outline-variant bg-surface-container-lowest'
                        }`}
                      >
                        {item.entregue && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </div>
                  </button>
                ),
              )}
            </div>

            {editandoItens && catalogoAtivo.length > 0 && (
              <form
                onSubmit={adicionarItemPedido}
                className="p-3.5 rounded-2xl border border-outline-variant bg-surface-container-lowest flex flex-col gap-2"
              >
                <select
                  value={novoItemCatalogoId || catalogoAtivo[0]?.id || ''}
                  onChange={(e) => setNovoItemCatalogoId(e.target.value)}
                  className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-low font-body text-body-sm"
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
                    onChange={(e) => setNovoItemParaQuem(e.target.value)}
                    placeholder="Para quem? (opcional)"
                    className="flex-1 min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-low font-body text-body-sm"
                  />
                  <button
                    type="submit"
                    className="min-h-10 px-4 rounded-full bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1"
                  >
                    <Plus className="w-4 h-4" /> Adicionar
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Calculated Total Card */}
          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant px-5 py-4 flex items-center justify-between">
            <span className="font-label text-label-lg text-on-surface-variant">
              Total calculado
            </span>
            <span className="font-headline text-headline-md text-on-surface tabular-nums">
              {formatBRL(valorTotal)}
            </span>
          </div>

          {/* Pagamento Rápido */}
          <section className="space-y-2">
            <h3 className="font-label text-label-md text-on-surface-variant uppercase tracking-wider px-1">
              Status do pagamento
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPagamento('PIX', 'Pendente')}
                className={`min-h-10 px-3 rounded-xl border font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Pendente'
                    ? 'bg-warning-container border-warning text-on-warning-container'
                    : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                Pendente
              </button>
              <button
                type="button"
                onClick={() => setPagamento('PIX', 'Pago')}
                className={`min-h-10 px-3 rounded-xl border font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Pago' && pedido.formaPagamento === 'PIX'
                    ? 'bg-success-container border-success text-on-success-container'
                    : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                Pago · PIX
              </button>
              <button
                type="button"
                onClick={() => setPagamento('Dinheiro', 'Pago')}
                className={`min-h-10 px-3 rounded-xl border font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Pago' && pedido.formaPagamento === 'Dinheiro'
                    ? 'bg-success-container border-success text-on-success-container'
                    : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                Pago · Dinheiro
              </button>
              <button
                type="button"
                onClick={() => setPagamento('Subsidiado', 'Subsidiado')}
                className={`min-h-10 px-3 rounded-xl border font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Subsidiado'
                    ? 'bg-secondary-container border-secondary text-on-secondary-container'
                    : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                Subsidiado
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
                className={`min-h-10 px-3 rounded-xl border font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Parcial'
                    ? 'bg-primary-container border-primary text-primary'
                    : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                Parcial
              </button>
              <button
                type="button"
                onClick={() => setPagamento(pedido.formaPagamento, 'Cancelado')}
                className={`min-h-10 px-3 rounded-xl border font-label text-label-md inline-flex items-center justify-center gap-1 transition-colors ${
                  pedido.statusPagamento === 'Cancelado'
                    ? 'bg-error-container border-error text-on-error-container'
                    : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                <Ban className="w-3.5 h-3.5" /> Cancelar
              </button>
            </div>

            {pedido.statusPagamento === 'Parcial' && (
              <div className="p-3.5 rounded-2xl bg-surface-container-lowest border border-outline-variant flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label className="font-label text-label-md text-on-surface">Já pago (R$):</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={valorParcialStr}
                    onChange={(e) => salvarValorParcial(e.target.value)}
                    placeholder="0,00"
                    className="w-28 min-h-9 px-2.5 rounded-lg border border-outline-variant bg-surface-container-low font-mono text-mono-md tabular-nums"
                  />
                </div>
                <span className="font-label text-label-md text-on-surface-variant tabular-nums">
                  Falta:{' '}
                  <strong className="text-warning">
                    {formatBRL(Math.max(0, valorTotal - (pedido.valorPago ?? 0)))}
                  </strong>
                </span>
              </div>
            )}
          </section>

          {/* WhatsApp Message Preview */}
          <section className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h3 className="font-label text-label-md text-on-surface-variant uppercase tracking-wider">
                Prévia da mensagem
              </h3>
              {pedido.ultimaMensagemEm && (
                <span className="font-body text-label-sm text-on-surface-variant tabular-nums">
                  Último: {new Date(pedido.ultimaMensagemEm).toLocaleDateString('pt-BR')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'confirmacao', label: 'Confirmação' },
                  { id: 'cobranca', label: 'Cobrança PIX' },
                  { id: 'chegada', label: 'Chegaram!' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => trocarTipoMensagem(btn.id)}
                  className={`min-h-9 px-2 rounded-full border font-label text-label-md transition-colors ${
                    msgTipo === btn.id
                      ? 'bg-primary-container border-primary text-primary'
                      : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <textarea
              rows={5}
              value={mensagem}
              onChange={(e) => setMensagem(e.target.value)}
              className="w-full rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 font-body text-body-sm text-on-surface leading-relaxed focus:border-apple-blue focus:outline-none"
            />

            <button
              type="button"
              onClick={enviarWhatsApp}
              disabled={!pedido.responsavelWhatsapp}
              className="w-full min-h-11 rounded-full bg-success text-on-success font-label text-label-lg flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 transition-opacity"
            >
              <MessageCircle className="w-4 h-4" />
              Enviar no WhatsApp
            </button>
          </section>
        </div>

        {/* Footer Delete */}
        <footer className="px-6 py-3.5 border-t border-outline-variant bg-surface-bright/80 backdrop-blur-xl flex items-center justify-between">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-9 px-3 rounded-full text-error font-label text-label-md inline-flex items-center gap-1.5 hover:bg-error-container transition-colors"
            >
              <Trash2 className="w-4 h-4" /> Excluir pedido
            </button>
          ) : (
            <div className="flex items-center gap-2 w-full justify-between">
              <span className="font-label text-label-md text-error">Confirmar exclusão?</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-9 px-3 rounded-full border border-outline-variant font-label text-label-md"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={excluirPedido}
                  className="min-h-9 px-4 rounded-full bg-error text-on-error font-label text-label-md"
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
