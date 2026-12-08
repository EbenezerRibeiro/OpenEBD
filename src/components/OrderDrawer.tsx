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

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-on-surface/40" onClick={onClose}>
      <div
        className="w-full max-w-lg bg-surface-container-lowest h-full overflow-y-auto shadow-xl flex flex-col border-l border-outline-variant"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-gutter-lg border-b border-outline-variant flex items-start justify-between gap-gutter-md sticky top-0 bg-surface-container-lowest z-10">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-gutter-sm flex-wrap">
              <h2 className="font-headline text-headline-md text-on-surface">
                {pedido.responsavelNome}
              </h2>
              {pedido.tardio && (
                <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                  Pedido Tardio
                </span>
              )}
              <button
                type="button"
                onClick={() => setEditandoDados((v) => !v)}
                className="min-h-8 px-2 rounded border border-outline-variant text-on-surface-variant font-label text-label-sm inline-flex items-center gap-1 hover:bg-surface-container-low"
              >
                <Pencil className="w-3.5 h-3.5" /> Editar dados
              </button>
            </div>
            <p className="font-mono text-mono-md text-on-surface-variant mt-1">
              WhatsApp: {pedido.responsavelWhatsapp || 'Não informado'}
            </p>
            {pedido.observacao && (
              <p className="font-body text-label-md text-on-surface-variant mt-0.5">
                Obs.: {pedido.observacao}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar gaveta"
            className="min-h-11 min-w-11 rounded flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo */}
        <div className="p-gutter-lg flex flex-col gap-gutter-lg flex-1">
          {editandoDados && (
            <form
              onSubmit={salvarDadosResponsavel}
              className="p-gutter-md rounded-md border border-primary/40 bg-primary-container/20 flex flex-col gap-gutter-sm"
            >
              <h3 className="font-label text-label-md text-on-surface">
                Alterar Dados do Responsável
              </h3>
              <input
                type="text"
                required
                value={editNome}
                onChange={(e) => setEditNome(e.target.value)}
                placeholder="Nome do responsável *"
                className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
              />
              <input
                type="tel"
                value={editWhatsapp}
                onChange={(e) => setEditWhatsapp(e.target.value)}
                placeholder="WhatsApp com DDD"
                className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
              />
              <input
                type="text"
                value={editObs}
                onChange={(e) => setEditObs(e.target.value)}
                placeholder="Observação (opcional)"
                className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
              />
              <div className="flex justify-end gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => setEditandoDados(false)}
                  className="min-h-10 px-3 rounded border border-outline-variant font-label text-label-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-10 px-4 rounded bg-primary text-on-primary font-label text-label-sm"
                >
                  Salvar Dados
                </button>
              </div>
            </form>
          )}
          {/* Pagamento Rápido em 1 Toque */}
          <section>
            <div className="flex items-center justify-between mb-gutter-sm">
              <h3 className="font-label text-label-lg text-on-surface">Pagamento</h3>
              <span className="font-headline text-headline-md text-primary tabular-nums">
                {formatBRL(valorTotal)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-gutter-sm">
              <button
                type="button"
                onClick={() => setPagamento('PIX', 'Pendente')}
                className={`min-h-11 px-gutter-sm rounded border font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Pendente'
                    ? 'bg-warning-container border-warning text-on-warning-container'
                    : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                Pendente
              </button>
              <button
                type="button"
                onClick={() => setPagamento('PIX', 'Pago')}
                className={`min-h-11 px-gutter-sm rounded border font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Pago' && pedido.formaPagamento === 'PIX'
                    ? 'bg-success-container border-success text-on-success-container'
                    : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                Pago (PIX)
              </button>
              <button
                type="button"
                onClick={() => setPagamento('Dinheiro', 'Pago')}
                className={`min-h-11 px-gutter-sm rounded border font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Pago' && pedido.formaPagamento === 'Dinheiro'
                    ? 'bg-success-container border-success text-on-success-container'
                    : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                Pago (Dinheiro)
              </button>
              <button
                type="button"
                onClick={() => setPagamento('Subsidiado', 'Subsidiado')}
                className={`min-h-11 px-gutter-sm rounded border font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Subsidiado'
                    ? 'bg-secondary-container border-secondary text-on-secondary-container'
                    : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                Subsidiado / Doação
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
                className={`min-h-11 px-gutter-sm rounded border font-label text-label-md transition-colors ${
                  pedido.statusPagamento === 'Parcial'
                    ? 'bg-primary-container border-primary text-on-primary-container'
                    : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                Pagamento Parcial
              </button>
              <button
                type="button"
                onClick={() => setPagamento(pedido.formaPagamento, 'Cancelado')}
                className={`min-h-11 px-gutter-sm rounded border font-label text-label-md inline-flex items-center justify-center gap-1 transition-colors ${
                  pedido.statusPagamento === 'Cancelado'
                    ? 'bg-error-container border-error text-on-error-container'
                    : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                <Ban className="w-4 h-4" /> Cancelar Pedido
              </button>
            </div>

            {pedido.statusPagamento === 'Parcial' && (
              <div className="mt-gutter-sm p-gutter-sm rounded bg-primary-container/25 border border-primary/30 flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-xs">
                  <label className="font-label text-label-sm text-on-surface">Já pago (R$):</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={valorParcialStr}
                    onChange={(e) => salvarValorParcial(e.target.value)}
                    placeholder="0,00"
                    className="w-28 min-h-10 px-2 rounded border border-outline-variant bg-surface-container-lowest font-mono text-mono-md tabular-nums"
                  />
                </div>
                <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                  Falta:{' '}
                  <strong className="text-warning">
                    {formatBRL(Math.max(0, valorTotal - (pedido.valorPago ?? 0)))}
                  </strong>
                </span>
              </div>
            )}
          </section>

          {/* Checklist de Entrega / Edição de Itens */}
          <section>
            <div className="flex items-center justify-between mb-gutter-sm">
              <h3 className="font-label text-label-lg text-on-surface">
                Entrega das Revistas (Domingo)
              </h3>
              <button
                type="button"
                onClick={() => setEditandoItens((v) => !v)}
                className="min-h-8 px-2.5 rounded border border-outline-variant text-on-surface-variant font-label text-label-sm inline-flex items-center gap-1 hover:bg-surface-container-low"
              >
                <Pencil className="w-3.5 h-3.5" />
                {editandoItens ? 'Concluir itens' : 'Editar itens'}
              </button>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              {pedido.itens.map((item) =>
                editandoItens ? (
                  <div
                    key={item.id}
                    className="p-gutter-sm rounded border border-outline-variant bg-surface-container-low flex items-center justify-between gap-gutter-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-label text-label-md text-on-surface truncate">
                        {item.classe} ({item.edicao})
                      </p>
                      <p className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                        {formatBRL(item.precoVendaUnitario)} un.
                        {item.paraQuem ? ` • ${item.paraQuem}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => alterarQtdItem(item.id, -1)}
                        aria-label="Diminuir quantidade"
                        className="w-9 h-9 rounded border border-outline-variant bg-surface-container-lowest flex items-center justify-center"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-7 text-center font-mono text-mono-md tabular-nums">
                        {item.quantidade}
                      </span>
                      <button
                        type="button"
                        onClick={() => alterarQtdItem(item.id, 1)}
                        aria-label="Aumentar quantidade"
                        className="w-9 h-9 rounded border border-outline-variant bg-surface-container-lowest flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                      {pedido.itens.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removerItemPedido(item.id)}
                          aria-label="Remover item"
                          className="w-9 h-9 rounded flex items-center justify-center text-error hover:bg-error-container ml-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleEntregaItem(item.id)}
                    className={`min-h-12 px-gutter-md py-gutter-sm rounded border flex items-center justify-between gap-gutter-sm text-left transition-colors ${
                      item.entregue
                        ? 'bg-success-container/50 border-success text-on-success-container'
                        : 'bg-surface-container-low border-outline-variant text-on-surface'
                    }`}
                  >
                    <div>
                      <p className="font-label text-label-lg">
                        {item.quantidade}x {item.classe} ({item.edicao})
                      </p>
                      {item.paraQuem && (
                        <p className="font-body text-label-sm text-on-surface-variant">
                          Para: {item.paraQuem}
                        </p>
                      )}
                    </div>
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        item.entregue
                          ? 'bg-success text-on-success'
                          : 'border-2 border-outline bg-surface-container-lowest'
                      }`}
                    >
                      {item.entregue && <Check className="w-4 h-4" />}
                    </span>
                  </button>
                ),
              )}
            </div>

            {editandoItens && catalogoAtivo.length > 0 && (
              <form
                onSubmit={adicionarItemPedido}
                className="mt-gutter-sm p-gutter-sm rounded border border-primary/30 bg-primary-container/15 flex flex-col gap-gutter-xs"
              >
                <span className="font-label text-label-sm text-on-surface">
                  Adicionar revista ao pedido
                </span>
                <select
                  value={novoItemCatalogoId || catalogoAtivo[0]?.id || ''}
                  onChange={(e) => setNovoItemCatalogoId(e.target.value)}
                  className="w-full min-h-10 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest font-body text-label-md"
                >
                  {catalogoAtivo.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.classe} ({c.edicao}) — {formatBRL(c.precoVenda)}
                    </option>
                  ))}
                </select>
                <div className="flex gap-gutter-xs">
                  <input
                    type="text"
                    value={novoItemParaQuem}
                    onChange={(e) => setNovoItemParaQuem(e.target.value)}
                    placeholder="Para quem? (opcional)"
                    className="flex-1 min-h-10 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest font-body text-label-md"
                  />
                  <button
                    type="submit"
                    className="min-h-10 px-3 rounded bg-primary text-on-primary font-label text-label-sm inline-flex items-center gap-1"
                  >
                    <Plus className="w-4 h-4" /> Adicionar
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Gaveta de WhatsApp */}
          <section className="border-t border-outline-variant pt-gutter-md">
            <div className="flex items-center justify-between mb-gutter-sm">
              <h3 className="font-label text-label-lg text-on-surface">
                Comunicação WhatsApp
              </h3>
              {pedido.ultimaMensagemEm && (
                <span className="font-body text-label-sm text-on-surface-variant">
                  Último envio: {new Date(pedido.ultimaMensagemEm).toLocaleDateString('pt-BR')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-gutter-xs mb-gutter-sm">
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
                  className={`min-h-11 px-2 rounded border font-label text-label-sm ${
                    msgTipo === btn.id
                      ? 'bg-primary-container border-primary text-on-primary-container'
                      : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <textarea
              rows={6}
              value={mensagem}
              onChange={(e) => setMensagem(e.target.value)}
              className="w-full rounded border border-outline-variant bg-surface-container-lowest p-gutter-sm font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            />

            <button
              type="button"
              onClick={enviarWhatsApp}
              disabled={!pedido.responsavelWhatsapp}
              className="mt-gutter-sm w-full min-h-12 rounded bg-success text-white font-label text-label-lg flex items-center justify-center gap-gutter-sm hover:opacity-95 disabled:opacity-50"
            >
              <MessageCircle className="w-5 h-5" />
              Enviar no WhatsApp
            </button>
          </section>
        </div>

        {/* Rodapé Excluir */}
        <div className="p-gutter-md border-t border-outline-variant bg-surface-container-low flex items-center justify-between">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-11 px-gutter-md rounded text-error font-label text-label-md flex items-center gap-gutter-xs hover:bg-error-container"
            >
              <Trash2 className="w-4 h-4" /> Excluir pedido
            </button>
          ) : (
            <div className="flex items-center gap-gutter-sm w-full justify-between">
              <span className="font-label text-label-md text-error">Confirmar exclusão?</span>
              <div className="flex gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-11 px-gutter-md rounded border border-outline-variant font-label text-label-md"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={excluirPedido}
                  className="min-h-11 px-gutter-md rounded bg-error text-on-error font-label text-label-md"
                >
                  Excluir
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
