import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import {
  analisarPlanilhaPedidos,
  analisarPlanilhaPessoas,
  aplicarImportacaoPedidos,
  aplicarImportacaoPessoas,
  baixarModeloPedidosXlsx,
  baixarModeloPessoasXlsx,
  exportarPedidosXlsx,
  exportarPessoasXlsx,
  lerLinhasPlanilha,
  type PreviaImportacaoPedidos,
  type PreviaImportacaoPessoas,
} from '../domain/excel.ts';
import { formatBRL } from '../domain/business.ts';
import type { Trimestre } from '../domain/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { useSwipeToClose } from '../utils/useSwipeToClose.ts';

export function ExcelImportModal({
  open,
  modo,
  trimestre,
  onClose,
}: {
  open: boolean;
  modo: 'pessoas' | 'pedidos';
  trimestre?: Trimestre;
  onClose: () => void;
}) {
  const { state, updateState } = useApp();
  const { dragHandlers, sheetStyle } = useSwipeToClose(() => {
    setNomeArquivo('');
    setErro('');
    setPreviaPessoas(null);
    setPreviaPedidos(null);
    setConcluidoMsg('');
    onClose();
  });
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [nomeArquivo, setNomeArquivo] = useState('');
  const [erro, setErro] = useState('');
  const [previaPessoas, setPreviaPessoas] = useState<PreviaImportacaoPessoas | null>(null);
  const [previaPedidos, setPreviaPedidos] = useState<PreviaImportacaoPedidos | null>(null);
  const [concluidoMsg, setConcluidoMsg] = useState('');

  if (!open) return null;

  const limparEstado = () => {
    setNomeArquivo('');
    setErro('');
    setPreviaPessoas(null);
    setPreviaPedidos(null);
    setConcluidoMsg('');
  };

  const fechar = () => {
    limparEstado();
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErro('');
    setConcluidoMsg('');
    setNomeArquivo(file.name);
    try {
      const buf = await file.arrayBuffer();
      const rows = lerLinhasPlanilha(buf);
      if (rows.length === 0) {
        setErro('A planilha está vazia ou não possui cabeçalho na primeira linha.');
        setPreviaPessoas(null);
        setPreviaPedidos(null);
        return;
      }

      if (modo === 'pessoas') {
        setPreviaPessoas(analisarPlanilhaPessoas(state, rows));
        setPreviaPedidos(null);
      } else {
        if (!trimestre) {
          setErro('Selecione um trimestre ativo antes de importar pedidos.');
          return;
        }
        setPreviaPedidos(analisarPlanilhaPedidos(state, trimestre.id, rows));
        setPreviaPessoas(null);
      }
    } catch {
      setErro('Não foi possível ler o arquivo. Envie uma planilha .xlsx, .xls ou .csv válida.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmar = async () => {
    if (modo === 'pessoas' && previaPessoas && previaPessoas.novasPessoas > 0) {
      await updateState((prev) => aplicarImportacaoPessoas(prev, previaPessoas));
      setConcluidoMsg(
        `${previaPessoas.novasPessoas} pessoa(s) importada(s) com sucesso!` +
          (previaPessoas.turmasNovas.length > 0
            ? ` (${previaPessoas.turmasNovas.length} turma(s) criada(s))`
            : ''),
      );
      setPreviaPessoas(null);
    } else if (
      modo === 'pedidos' &&
      trimestre &&
      previaPedidos &&
      previaPedidos.itensValidos > 0
    ) {
      await updateState((prev) => aplicarImportacaoPedidos(prev, trimestre, previaPedidos));
      setConcluidoMsg(
        `${previaPedidos.pedidosAgrupados} pedido(s) (${previaPedidos.itensValidos} item(ns)) importado(s) para ${trimestre.nome}!`,
      );
      setPreviaPedidos(null);
    }
  };

  const podeConfirmar =
    (modo === 'pessoas' && (previaPessoas?.novasPessoas ?? 0) > 0) ||
    (modo === 'pedidos' && (previaPedidos?.itensValidos ?? 0) > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 backdrop-blur-[2px] sm:p-4"
      onClick={fechar}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={sheetStyle}
        className="w-full sm:max-w-2xl max-h-[90dvh] bg-surface-container-lowest rounded-t-3xl sm:rounded-2xl border border-outline-variant shadow-xl flex flex-col overflow-hidden"
      >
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
          className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-3 touch-pan-x"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-success-container text-on-success-container flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-headline text-headline-sm text-on-surface truncate">
                {modo === 'pessoas'
                  ? 'Planilha Excel — Pessoas & Classes'
                  : `Planilha Excel — Pedidos (${trimestre?.nome ?? ''})`}
              </h2>
              <p className="font-body text-label-sm text-on-surface-variant truncate">
                Importe em massa (.xlsx / .csv) com prévia segura ou exporte os dados atuais
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={fechar}
            aria-label="Fechar"
            className="hidden sm:flex w-8 h-8 rounded-full bg-surface-container text-on-surface-variant items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Passo 1: Baixar Planilha Modelo + Exportar */}
          <div className="rounded-2xl bg-primary-container/15 border border-primary/20 p-4 space-y-2.5">
            <p className="font-label text-label-md text-on-surface">
              <strong>Passo 1:</strong> Baixe a planilha modelo para preencher os dados no formato correto
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  modo === 'pessoas'
                    ? baixarModeloPessoasXlsx()
                    : baixarModeloPedidosXlsx(trimestre?.nome)
                }
                className="min-h-10 px-4 rounded-xl bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1.5 hover:opacity-95 active:scale-95 transition-all"
              >
                <Download className="w-4 h-4" />
                Baixar Planilha Modelo (.xlsx)
              </button>

              <button
                type="button"
                onClick={() =>
                  modo === 'pessoas'
                    ? exportarPessoasXlsx(state)
                    : trimestre && exportarPedidosXlsx(state, trimestre)
                }
                className="min-h-10 px-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md inline-flex items-center gap-1.5 hover:bg-surface-container-low active:scale-95 transition-all"
              >
                <FileSpreadsheet className="w-4 h-4 text-success" />
                Exportar Atual (.xlsx)
              </button>
            </div>
          </div>

          {/* Passo 2: Área de Upload */}
          <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container-low/50 p-5 text-center space-y-2.5">
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <p className="font-body text-body-sm text-on-surface-variant">
              {nomeArquivo
                ? `Arquivo selecionado: ${nomeArquivo}`
                : 'Passo 2: Selecione a planilha preenchida (.xlsx, .xls ou .csv) para ver a prévia antes de salvar.'}
            </p>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="min-h-10 px-5 rounded-xl bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-2 hover:opacity-95 active:scale-95 transition-all"
            >
              <Upload className="w-4 h-4" />
              {nomeArquivo ? 'Escolher outra planilha' : 'Selecionar Planilha (.xlsx / .csv)'}
            </button>
          </div>

          {erro && (
            <div className="rounded-xl bg-error-container text-on-error-container px-4 py-3 flex items-center gap-2 font-label text-label-md">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{erro}</span>
            </div>
          )}

          {concluidoMsg && (
            <div className="rounded-xl bg-success-container text-on-success-container px-4 py-3 flex items-center gap-2 font-label text-label-md">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{concluidoMsg}</span>
            </div>
          )}

          {/* Prévia: Pessoas */}
          {previaPessoas && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-success-container/35 border border-success/25 p-3">
                  <p className="font-label text-label-sm text-on-surface-variant">Novas pessoas</p>
                  <p className="font-headline text-headline-sm text-success tabular-nums">
                    {previaPessoas.novasPessoas}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-container-low border border-outline-variant p-3">
                  <p className="font-label text-label-sm text-on-surface-variant">Duplicadas (puladas)</p>
                  <p className="font-headline text-headline-sm text-on-surface tabular-nums">
                    {previaPessoas.duplicadas}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-container-low border border-outline-variant p-3">
                  <p className="font-label text-label-sm text-on-surface-variant">Turmas novas</p>
                  <p className="font-headline text-headline-sm text-primary tabular-nums">
                    {previaPessoas.turmasNovas.length}
                  </p>
                </div>
              </div>

              {previaPessoas.turmasNovas.length > 0 && (
                <p className="font-body text-label-sm text-primary">
                  Turmas criadas automaticamente: <strong>{previaPessoas.turmasNovas.join(', ')}</strong>
                </p>
              )}

              <div className="rounded-xl border border-outline-variant overflow-hidden max-h-60 overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-surface-container-low text-on-surface-variant font-label text-[11px] uppercase">
                    <tr>
                      <th className="px-3 py-2">Nome</th>
                      <th className="px-3 py-2">Classe</th>
                      <th className="px-3 py-2">Papel</th>
                      <th className="px-3 py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/60 font-body text-body-sm">
                    {previaPessoas.linhas.slice(0, 50).map((l) => (
                      <tr key={l.linha}>
                        <td className="px-3 py-2 text-on-surface font-medium truncate max-w-[180px]">
                          {l.nome || `(Linha ${l.linha})`}
                        </td>
                        <td className="px-3 py-2 text-on-surface-variant">
                          {l.classeNome}
                          {l.classeLecionaNome ? ` · Leciona ${l.classeLecionaNome}` : ''}
                        </td>
                        <td className="px-3 py-2 text-on-surface-variant capitalize">
                          {l.papel === 'nao_matriculado' ? 'Não matric.' : l.papel}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <span
                            className={`px-2 py-0.5 rounded-full font-label text-[11px] ${
                              l.status === 'novo'
                                ? 'bg-success-container text-on-success-container'
                                : l.status === 'duplicado'
                                  ? 'bg-warning-container text-on-warning-container'
                                  : 'bg-error-container text-on-error-container'
                            }`}
                          >
                            {l.status === 'novo' ? 'Importar' : l.motivo}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {previaPessoas.linhas.length > 50 && (
                <p className="font-body text-label-sm text-on-surface-variant text-center">
                  Exibindo as primeiras 50 de {previaPessoas.linhas.length} linhas. Todas as válidas serão importadas.
                </p>
              )}
            </div>
          )}

          {/* Prévia: Pedidos */}
          {previaPedidos && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-success-container/35 border border-success/25 p-3">
                  <p className="font-label text-label-sm text-on-surface-variant">Pedidos agrupados</p>
                  <p className="font-headline text-headline-sm text-success tabular-nums">
                    {previaPedidos.pedidosAgrupados}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-container-low border border-outline-variant p-3">
                  <p className="font-label text-label-sm text-on-surface-variant">Total estimado</p>
                  <p className="font-headline text-headline-sm text-on-surface tabular-nums">
                    {formatBRL(previaPedidos.valorTotalEstimado)}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-container-low border border-outline-variant p-3">
                  <p className="font-label text-label-sm text-on-surface-variant">Com aviso</p>
                  <p className="font-headline text-headline-sm text-error tabular-nums">
                    {previaPedidos.invalidas}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-outline-variant overflow-hidden max-h-60 overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-surface-container-low text-on-surface-variant font-label text-[11px] uppercase">
                    <tr>
                      <th className="px-3 py-2">Responsável</th>
                      <th className="px-3 py-2">Revista</th>
                      <th className="px-3 py-2 text-center">Qtd</th>
                      <th className="px-3 py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/60 font-body text-body-sm">
                    {previaPedidos.linhas.slice(0, 50).map((l) => (
                      <tr key={l.linha}>
                        <td className="px-3 py-2 text-on-surface font-medium truncate max-w-[150px]">
                          {l.responsavelNome || `(Linha ${l.linha})`}
                        </td>
                        <td className="px-3 py-2 text-on-surface-variant">
                          {l.classeNome} ({l.edicao})
                        </td>
                        <td className="px-3 py-2 text-center tabular-nums">{l.quantidade}</td>
                        <td className="px-3 py-2 text-right">
                          <span
                            className={`px-2 py-0.5 rounded-full font-label text-[11px] ${
                              l.status === 'valido'
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-error-container text-on-error-container'
                            }`}
                            title={l.motivo}
                          >
                            {l.status === 'valido' ? l.statusPagamento : l.motivo}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="px-5 py-3.5 border-t border-outline-variant bg-surface-container-lowest flex items-center justify-end gap-2 safe-bottom">
          <button
            type="button"
            onClick={fechar}
            className="min-h-10 px-4 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md"
          >
            Fechar
          </button>
          <button
            type="button"
            disabled={!podeConfirmar}
            onClick={() => void handleConfirmar()}
            className="min-h-10 px-5 rounded-xl bg-primary text-on-primary font-label text-label-md disabled:opacity-45 hover:opacity-95 active:scale-95 transition-all"
          >
            {modo === 'pessoas'
              ? `Importar ${previaPessoas?.novasPessoas ?? 0} pessoa(s)`
              : `Importar ${previaPedidos?.pedidosAgrupados ?? 0} pedido(s)`}
          </button>
        </footer>
      </div>
    </div>
  );
}
