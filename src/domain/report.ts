import {
  calcularTotais,
  calcularValorPedido,
  formatBRL,
  formatDataBR,
  isNotDeleted,
} from './business.ts';
import type { AppState, Trimestre } from './types.ts';
import { APP_VERSION } from '../utils/updater.ts';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface LinhaFrequenciaClasse {
  classeNome: string;
  matriculados: number;
  domingos: number;
  presencas: number;
  mediaPorDomingo: number;
  biblias: number;
  revistas: number;
  visitantes: number;
  ofertas: number;
}

export function gerarHtmlRelatorioTrimestral(
  state: AppState,
  trimestre: Trimestre,
): string {
  const totais = calcularTotais(state, trimestre.id);
  const classesAtivas = state.classes.filter((c) => isNotDeleted(c) && c.ativo);
  const pessoasAtivas = state.pessoas.filter((p) => isNotDeleted(p) && p.ativo);
  const chamadasTri = state.chamadas.filter(
    (ch) => isNotDeleted(ch) && ch.trimestreId === trimestre.id,
  );
  const ofertasTri = state.ofertas.filter(
    (o) => isNotDeleted(o) && o.trimestreId === trimestre.id,
  );
  const movimentacoesTri = (state.movimentacoes ?? [])
    .filter((m) => isNotDeleted(m) && m.trimestreId === trimestre.id)
    .sort((a, b) => a.data.localeCompare(b.data));

  const pedidosTri = state.pedidos.filter(
    (p) => isNotDeleted(p) && p.trimestreId === trimestre.id && p.statusPagamento !== 'Cancelado',
  );

  const domingosUnicos = new Set(chamadasTri.map((c) => c.dataDomingo));
  const totalDomingos = domingosUnicos.size;
  const totalAlunos = pessoasAtivas.filter((p) => p.papel === 'aluno').length;
  const totalProfessores = pessoasAtivas.filter((p) => p.papel === 'professor').length;

  const linhasClasses: LinhaFrequenciaClasse[] = classesAtivas.map((cls) => {
    const matriculados = pessoasAtivas.filter(
      (p) =>
        (p.papel === 'aluno' && p.classeId === cls.id) ||
        (p.papel === 'professor' &&
          ((p.classeLecionaId && p.classeLecionaId === cls.id) ||
            (!p.classeLecionaId && p.classeId === cls.id))),
    ).length;

    const chClasse = chamadasTri.filter((c) => c.classeId === cls.id);
    const domsClasse = new Set(chClasse.map((c) => c.dataDomingo)).size;
    const presentesRegistros = chClasse.filter((c) => c.presente);
    const presencas = presentesRegistros.length;
    const biblias = presentesRegistros.filter((c) => c.trouxeBiblia).length;
    const revistas = presentesRegistros.filter((c) => c.trouxeRevista).length;

    const pessoasVisitantesIds = new Set(
      pessoasAtivas.filter((p) => p.papel === 'visitante').map((p) => p.id),
    );
    const visitantes = presentesRegistros.filter((c) =>
      pessoasVisitantesIds.has(c.pessoaId),
    ).length;

    const ofertas = ofertasTri
      .filter((o) => o.classeId === cls.id)
      .reduce((acc, o) => acc + o.valor, 0);

    return {
      classeNome: cls.nome,
      matriculados,
      domingos: domsClasse,
      presencas,
      mediaPorDomingo: domsClasse > 0 ? presencas / domsClasse : 0,
      biblias,
      revistas,
      visitantes,
      ofertas,
    };
  });

  const somaPresencas = linhasClasses.reduce((acc, l) => acc + l.presencas, 0);
  const somaBiblias = linhasClasses.reduce((acc, l) => acc + l.biblias, 0);
  const somaRevistasChamada = linhasClasses.reduce((acc, l) => acc + l.revistas, 0);
  const somaVisitantes = linhasClasses.reduce((acc, l) => acc + l.visitantes, 0);
  const somaOfertas = linhasClasses.reduce((acc, l) => acc + l.ofertas, 0);
  const mediaGeralDomingo = totalDomingos > 0 ? somaPresencas / totalDomingos : 0;

  const pedidosPendentes = pedidosTri
    .filter((p) => p.statusPagamento === 'Pendente' || p.statusPagamento === 'Parcial')
    .map((p) => {
      const total = calcularValorPedido(p);
      const pago = p.statusPagamento === 'Parcial' ? (p.valorPago ?? 0) : 0;
      const falta = Math.max(0, total - pago);
      return {
        responsavel: p.responsavelNome,
        status: p.statusPagamento,
        total,
        pago,
        falta,
      };
    });

  const geradoEm = new Date().toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const linhasClassesHtml =
    linhasClasses.length > 0
      ? linhasClasses
          .map(
            (l) => `
          <tr>
            <td><strong>${escapeHtml(l.classeNome)}</strong></td>
            <td class="num">${l.matriculados}</td>
            <td class="num">${l.domingos}</td>
            <td class="num">${l.presencas}</td>
            <td class="num">${l.mediaPorDomingo.toFixed(1).replace('.', ',')}</td>
            <td class="num">${l.biblias}</td>
            <td class="num">${l.revistas}</td>
            <td class="num">${l.visitantes}</td>
            <td class="num">${escapeHtml(formatBRL(l.ofertas))}</td>
          </tr>`,
          )
          .join('')
      : `<tr><td colspan="9" class="empty">Nenhuma turma ativa cadastrada.</td></tr>`;

  const movimentacoesHtml =
    movimentacoesTri.length > 0
      ? `
      <section class="block">
        <h2>Livro Caixa — Lançamentos do Trimestre (${movimentacoesTri.length})</h2>
        <table>
          <thead>
            <tr>
              <th>Data</th>
              <th>Caixa</th>
              <th>Categoria / Descrição</th>
              <th>Tipo</th>
              <th class="num">Valor</th>
            </tr>
          </thead>
          <tbody>
            ${movimentacoesTri
              .map(
                (m) => `
              <tr>
                <td class="num">${escapeHtml(formatDataBR(m.data))}</td>
                <td>${m.caixa === 'revistas' ? 'Revistas' : 'Geral / Ofertas'}</td>
                <td><strong>${escapeHtml(m.categoria || 'Geral')}</strong>${m.descricao ? ` — ${escapeHtml(m.descricao)}` : ''}</td>
                <td>${m.tipo === 'entrada' ? 'Entrada' : 'Saída'}</td>
                <td class="num ${m.tipo === 'entrada' ? 'pos' : 'neg'}">${m.tipo === 'entrada' ? '+' : '−'} ${escapeHtml(formatBRL(m.valor))}</td>
              </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </section>`
      : '';

  const pendenciasHtml =
    pedidosPendentes.length > 0
      ? `
      <section class="block">
        <h2>Pedidos Pendentes ou Parciais (${pedidosPendentes.length})</h2>
        <table>
          <thead>
            <tr>
              <th>Responsável</th>
              <th>Situação</th>
              <th class="num">Total</th>
              <th class="num">Pago</th>
              <th class="num">A Receber</th>
            </tr>
          </thead>
          <tbody>
            ${pedidosPendentes
              .map(
                (p) => `
              <tr>
                <td><strong>${escapeHtml(p.responsavel)}</strong></td>
                <td>${escapeHtml(p.status)}</td>
                <td class="num">${escapeHtml(formatBRL(p.total))}</td>
                <td class="num">${escapeHtml(formatBRL(p.pago))}</td>
                <td class="num neg">${escapeHtml(formatBRL(p.falta))}</td>
              </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </section>`
      : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Relatório Trimestral — ${escapeHtml(trimestre.nome)} — ${escapeHtml(state.igreja.nome)}</title>
  <style>
    * { box-sizing: border-box; }
    @page { size: A4; margin: 14mm; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #111827;
      margin: 0;
      padding: 20px;
      background: #ffffff;
      font-size: 12px;
      line-height: 1.45;
    }
    @media print {
      body { padding: 0; }
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0055c4;
      padding-bottom: 12px;
      margin-bottom: 18px;
      gap: 16px;
    }
    .header h1 {
      margin: 0;
      font-size: 20px;
      color: #0055c4;
      letter-spacing: -0.01em;
    }
    .header .subtitle {
      margin: 3px 0 0;
      font-size: 13px;
      color: #374151;
      font-weight: 600;
    }
    .header .meta {
      text-align: right;
      font-size: 11px;
      color: #6b7280;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 18px;
    }
    .kpi {
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 10px 12px;
      background: #f9fafb;
    }
    .kpi .label {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #6b7280;
      font-weight: 600;
    }
    .kpi .value {
      font-size: 17px;
      font-weight: 700;
      color: #111827;
      margin-top: 3px;
      font-variant-numeric: tabular-nums;
    }
    .kpi .hint {
      font-size: 10px;
      color: #6b7280;
      margin-top: 2px;
    }
    .block {
      margin-bottom: 18px;
      break-inside: avoid;
    }
    h2 {
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #0055c4;
      margin: 0 0 8px;
      padding-bottom: 4px;
      border-bottom: 1px solid #e5e7eb;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
    }
    th, td {
      padding: 6px 8px;
      border-bottom: 1px solid #e5e7eb;
      text-align: left;
    }
    th {
      background: #f3f4f6;
      font-size: 10.5px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: #4b5563;
      font-weight: 700;
    }
    tfoot td {
      background: #f9fafb;
      font-weight: 700;
      border-top: 1.5px solid #d1d5db;
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .pos { color: #15803d; font-weight: 600; }
    .neg { color: #b91c1c; font-weight: 600; }
    .empty { text-align: center; color: #6b7280; padding: 14px; }
    .fin-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .fin-box {
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 10px 12px;
    }
    .fin-box h3 {
      margin: 0 0 8px;
      font-size: 12px;
      color: #111827;
    }
    .fin-row {
      display: flex;
      justify-content: space-between;
      padding: 3px 0;
      border-bottom: 1px dashed #f3f4f6;
    }
    .fin-row.total {
      border-bottom: none;
      border-top: 1.5px solid #d1d5db;
      margin-top: 6px;
      padding-top: 6px;
      font-weight: 700;
      font-size: 12.5px;
    }
    .consolidado {
      margin-top: 10px;
      padding: 10px 14px;
      border-radius: 10px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-weight: 700;
      font-size: 13px;
      color: #1e3a8a;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 36px;
      margin-top: 34px;
      break-inside: avoid;
    }
    .sig-line {
      border-top: 1px solid #6b7280;
      padding-top: 5px;
      text-align: center;
      font-size: 11px;
      color: #4b5563;
    }
    .footer {
      margin-top: 22px;
      padding-top: 8px;
      border-top: 1px solid #e5e7eb;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #9ca3af;
    }
  </style>
</head>
<body>
  <header class="header">
    <div>
      <h1>${escapeHtml(state.igreja.nome || 'Escola Bíblica Dominical')}</h1>
      <p class="subtitle">Relatório Trimestral de Frequência e Prestação de Contas — ${escapeHtml(trimestre.nome)}</p>
    </div>
    <div class="meta">
      <div><strong>Início das aulas:</strong> ${escapeHtml(formatDataBR(trimestre.dataInicioAulas))}</div>
      <div><strong>Prazo de pedidos:</strong> ${escapeHtml(formatDataBR(trimestre.dataLimitePedido))}</div>
      <div><strong>Emitido em:</strong> ${escapeHtml(geradoEm)}</div>
    </div>
  </header>

  <section class="kpis">
    <div class="kpi">
      <div class="label">Matriculados</div>
      <div class="value">${totalAlunos + totalProfessores}</div>
      <div class="hint">${totalAlunos} alunos · ${totalProfessores} prof.</div>
    </div>
    <div class="kpi">
      <div class="label">Média / Domingo</div>
      <div class="value">${mediaGeralDomingo.toFixed(1).replace('.', ',')}</div>
      <div class="hint">${totalDomingos} domingo(s) com chamada</div>
    </div>
    <div class="kpi">
      <div class="label">Revistas</div>
      <div class="value">${totais.totalRevistas}</div>
      <div class="hint">${totais.entregues} entregue(s) · ${pedidosTri.length} pedido(s)</div>
    </div>
    <div class="kpi">
      <div class="label">Saldo Consolidado</div>
      <div class="value ${totais.saldoTotalConsolidado >= 0 ? 'pos' : 'neg'}">${escapeHtml(formatBRL(totais.saldoTotalConsolidado))}</div>
      <div class="hint">Revistas + Ofertas</div>
    </div>
  </section>

  <section class="block">
    <h2>Frequência e Ofertas por Turma</h2>
    <table>
      <thead>
        <tr>
          <th>Turma</th>
          <th class="num">Matric.</th>
          <th class="num">Dom.</th>
          <th class="num">Presenças</th>
          <th class="num">Média</th>
          <th class="num">Bíblias</th>
          <th class="num">Revistas</th>
          <th class="num">Visit.</th>
          <th class="num">Ofertas</th>
        </tr>
      </thead>
      <tbody>
        ${linhasClassesHtml}
      </tbody>
      <tfoot>
        <tr>
          <td>Total Geral</td>
          <td class="num">${totalAlunos + totalProfessores}</td>
          <td class="num">${totalDomingos}</td>
          <td class="num">${somaPresencas}</td>
          <td class="num">${mediaGeralDomingo.toFixed(1).replace('.', ',')}</td>
          <td class="num">${somaBiblias}</td>
          <td class="num">${somaRevistasChamada}</td>
          <td class="num">${somaVisitantes}</td>
          <td class="num">${escapeHtml(formatBRL(somaOfertas))}</td>
        </tr>
      </tfoot>
    </table>
  </section>

  <section class="block">
    <h2>Prestação de Contas Financeira</h2>
    <div class="fin-grid">
      <div class="fin-box">
        <h3>Caixa de Revistas</h3>
        <div class="fin-row"><span>Arrecadado (PIX + Dinheiro + Parciais)</span><span class="num pos">${escapeHtml(formatBRL(totais.arrecadadoTotal))}</span></div>
        <div class="fin-row"><span>Entradas Extras (Revistas)</span><span class="num pos">${escapeHtml(formatBRL(totais.entradasRevistas))}</span></div>
        <div class="fin-row"><span>Custo Editora${totais.descontoEditoraPercent > 0 ? ` (${totais.descontoEditoraPercent}% desc.)` : ''}</span><span class="num neg">− ${escapeHtml(formatBRL(totais.custoEditora))}</span></div>
        <div class="fin-row"><span>Saídas Extras (Revistas)</span><span class="num neg">− ${escapeHtml(formatBRL(totais.saidasRevistas))}</span></div>
        <div class="fin-row"><span>Pendente a Receber</span><span class="num">${escapeHtml(formatBRL(totais.pendente))}</span></div>
        <div class="fin-row total"><span>Saldo Caixa de Revistas</span><span class="num ${totais.saldoCaixaRevistas >= 0 ? 'pos' : 'neg'}">${escapeHtml(formatBRL(totais.saldoCaixaRevistas))}</span></div>
      </div>

      <div class="fin-box">
        <h3>Caixa Geral (Ofertas da EBD)</h3>
        <div class="fin-row"><span>Ofertas das Turmas</span><span class="num pos">${escapeHtml(formatBRL(totais.ofertasTotal))}</span></div>
        <div class="fin-row"><span>Outras Entradas (Caixa Geral)</span><span class="num pos">${escapeHtml(formatBRL(totais.entradasGeral))}</span></div>
        <div class="fin-row"><span>Despesas / Saídas (Caixa Geral)</span><span class="num neg">− ${escapeHtml(formatBRL(totais.saidasGeral))}</span></div>
        <div class="fin-row total"><span>Saldo Caixa Geral</span><span class="num ${totais.saldoCaixaGeral >= 0 ? 'pos' : 'neg'}">${escapeHtml(formatBRL(totais.saldoCaixaGeral))}</span></div>
      </div>
    </div>

    <div class="consolidado">
      <span>Saldo Geral Consolidado (Revistas + Caixa Geral)</span>
      <span class="num">${escapeHtml(formatBRL(totais.saldoTotalConsolidado))}</span>
    </div>
  </section>

  ${movimentacoesHtml}
  ${pendenciasHtml}

  <div class="signatures">
    <div class="sig-line">Secretaria da EBD</div>
    <div class="sig-line">Superintendência / Tesouraria</div>
  </div>

  <footer class="footer">
    <span>OpenEBD v${escapeHtml(APP_VERSION)} — Gestão de Escola Bíblica Dominical</span>
    <span>Documento gerado localmente (100% offline)</span>
  </footer>
</body>
</html>`;
}

/**
 * Abre o diálogo nativo de Impressão / Salvar como PDF usando um iframe oculto
 * (evita bloqueadores de popup e funciona tanto no navegador quanto no Tauri Desktop).
 */
export function imprimirRelatorioTrimestral(state: AppState, trimestre: Trimestre): void {
  const html = gerarHtmlRelatorioTrimestral(state, trimestre);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  };

  iframe.onload = () => {
    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }
    win.addEventListener('afterprint', cleanup, { once: true });
    setTimeout(() => {
      win.focus();
      win.print();
      // Fallback de limpeza caso o navegador não dispare afterprint
      setTimeout(cleanup, 60_000);
    }, 150);
  };

  iframe.srcdoc = html;
}
