import { useMemo, useState } from 'react';
import { Check, Copy, Printer, ShoppingBag, Thermometer } from 'lucide-react';
import {
  agruparCompraLivraria,
  calcularTotais,
  formatBRL,
  gerarTextoCompraLivraria,
  gerarTextoPrestacaoContas,
} from '../domain/business.ts';
import { calcularTermometroClasse } from '../domain/attendance.ts';
import { copyTextToClipboard } from '../utils/platform.ts';
import { useApp } from '../context/AppContext.tsx';

export function FinanceiroPage() {
  const { state, trimestreAtivo, updateState } = useApp();
  const [copiado, setCopiado] = useState(false);
  const [copiadoContas, setCopiadoContas] = useState(false);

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

  if (!trimestreAtivo) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
        Nenhum trimestre ativo selecionado.
      </div>
    );
  }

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
    <div className="flex flex-col gap-gutter-xl">
      {/* Módulo 6A: Compra Consolidada na Livraria / Editora + Termômetro Real */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <span className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center">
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
              className="w-20 min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest font-mono text-mono-md tabular-nums text-center"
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
                className="min-h-11 px-gutter-lg rounded bg-success text-white font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm print:hidden"
              >
                {copiado ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiado ? 'Lista Copiada!' : 'Copiar para WhatsApp da Editora'}
              </button>
            </div>
          </>
        )}
      </section>

      {/* Módulo 6B: Prestação de Contas (Bate-Caixa) */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md flex-wrap">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Prestação de Contas (Bate-Caixa)
            </h2>
            <p className="font-body text-label-md text-on-surface-variant">
              Resumo financeiro do trimestre {trimestreAtivo.nome}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-xs print:hidden">
            <button
              type="button"
              onClick={() => void copiarContas()}
              className="min-h-11 px-gutter-md rounded bg-success text-white font-label text-label-md inline-flex items-center gap-gutter-xs"
            >
              {copiadoContas ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiadoContas ? 'Resumo Copiado!' : 'Copiar Prestação p/ WhatsApp'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md inline-flex items-center gap-gutter-xs hover:bg-surface-container"
            >
              <Printer className="w-4 h-4" /> Imprimir / Salvar PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <div className="p-gutter-md rounded border border-outline-variant bg-surface-container-low">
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

          <div className="p-gutter-md rounded border border-success/40 bg-success-container/40">
            <span className="font-label text-label-md text-on-success-container">
              Recebido via PIX
            </span>
            <p className="font-headline text-headline-lg text-on-success-container tabular-nums mt-1">
              {formatBRL(totais.arrecadadoPix)}
            </p>
          </div>

          <div className="p-gutter-md rounded border border-success/40 bg-success-container/40">
            <span className="font-label text-label-md text-on-success-container">
              Recebido em Dinheiro
            </span>
            <p className="font-headline text-headline-lg text-on-success-container tabular-nums mt-1">
              {formatBRL(totais.arrecadadoDinheiro)}
            </p>
          </div>

          <div className="p-gutter-md rounded border border-warning/40 bg-warning-container/60">
            <span className="font-label text-label-md text-on-warning-container">
              Pendente a Receber
            </span>
            <p className="font-headline text-headline-lg text-on-warning-container tabular-nums mt-1">
              {formatBRL(totais.pendente)}
            </p>
          </div>

          <div className="p-gutter-md rounded border border-outline-variant bg-secondary-container/60">
            <span className="font-label text-label-md text-on-secondary-container">
              Subsidiado pela Igreja
            </span>
            <p className="font-headline text-headline-lg text-on-secondary-container tabular-nums mt-1">
              {formatBRL(totais.subsidiado)}
            </p>
          </div>

          <div className="p-gutter-md rounded border border-primary/40 bg-primary-container/50">
            <span className="font-label text-label-md text-on-primary-container">
              Saldo Líquido (Revistas)
            </span>
            <p
              className={`font-headline text-headline-lg tabular-nums mt-1 ${
                totais.saldoLiquido >= 0 ? 'text-on-primary-container' : 'text-error'
              }`}
            >
              {formatBRL(totais.saldoLiquido)}
            </p>
          </div>

          <div className="p-gutter-md rounded border border-outline-variant bg-surface-container-low sm:col-span-2">
            <span className="font-label text-label-md text-on-surface-variant">
              Ofertas das Turmas (Domingos)
            </span>
            <p className="font-headline text-headline-lg text-primary tabular-nums mt-1">
              {formatBRL(totais.ofertasTotal)}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
