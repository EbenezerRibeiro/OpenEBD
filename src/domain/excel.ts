import * as XLSX from 'xlsx';
import {
  agruparCompraLivraria,
  calcularTotais,
  calcularValorPedido,
  criarPedido,
  isCatalogoAtivo,
  isNotDeleted,
  isPedidoTotalmenteEntregue,
  limparTelefone,
} from './business.ts';
import { criarClasse, criarPessoa } from './attendance.ts';
import type {
  AppState,
  FormaPagamento,
  PapelPessoa,
  StatusPagamento,
  Trimestre,
} from './types.ts';

function norm(s: unknown): string {
  return String(s ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function getCol(row: Record<string, unknown>, aliases: string[]): string {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const alvo = norm(alias);
    const found = keys.find((k) => norm(k) === alvo || norm(k).includes(alvo));
    if (found !== undefined) {
      const val = row[found];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return String(val).trim();
      }
    }
  }
  return '';
}

function parsePapel(raw: string): PapelPessoa {
  const n = norm(raw);
  if (n.includes('prof') || n.includes('mestre')) return 'professor';
  if (n.includes('visit')) return 'visitante';
  if (n.includes('nao mat') || n.includes('nao_mat') || n.includes('membro')) {
    return 'nao_matriculado';
  }
  return 'aluno';
}

function parseFormaPagamento(raw: string): FormaPagamento {
  const n = norm(raw);
  if (n.includes('dinheiro') || n.includes('especie')) return 'Dinheiro';
  if (n.includes('subsid') || n.includes('igreja') || n.includes('isento')) return 'Subsidiado';
  return 'PIX';
}

function parseStatusPagamento(raw: string, forma: FormaPagamento): StatusPagamento {
  const n = norm(raw);
  if (n.includes('cancel')) return 'Cancelado';
  if (forma === 'Subsidiado') return 'Subsidiado';
  if (n.includes('parc')) return 'Parcial';
  // "Não pago" e "a ser pago" também contêm "pago": as negativas vêm antes.
  if (/\b(nao|sem|falta|ser|sera|pagar|pendente|aberto)\b/.test(n)) return 'Pendente';
  if (n.includes('pago') || n === 'ok' || n === 'sim') return 'Pago';
  if (n.includes('subsid')) return 'Subsidiado';
  return 'Pendente';
}

/**
 * Lê um ArrayBuffer de arquivo .xlsx, .xls ou .csv e retorna as linhas da 1ª aba.
 */
export function lerLinhasPlanilha(buffer: ArrayBuffer): Record<string, unknown>[] {
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = wb.Sheets[firstSheetName];
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
}

/* ===================== IMPORTAÇÃO DE PESSOAS ===================== */

export interface LinhaPessoaImportacao {
  linha: number;
  nome: string;
  whatsapp: string;
  classeNome: string;
  papel: PapelPessoa;
  classeLecionaNome: string;
  responsavelNome: string;
  status: 'novo' | 'duplicado' | 'invalido';
  motivo?: string;
}

export interface PreviaImportacaoPessoas {
  linhas: LinhaPessoaImportacao[];
  novasPessoas: number;
  duplicadas: number;
  invalidas: number;
  turmasNovas: string[];
}

export function analisarPlanilhaPessoas(
  state: AppState,
  rows: Record<string, unknown>[],
): PreviaImportacaoPessoas {
  const nomesExistentes = new Set(
    state.pessoas.filter((p) => isNotDeleted(p) && p.ativo).map((p) => norm(p.nome)),
  );
  const classesExistentes = new Set(
    state.classes.filter(isNotDeleted).map((c) => norm(c.nome)),
  );
  const nomesNaPlanilha = new Set<string>();
  const turmasNovasSet = new Map<string, string>();
  const linhas: LinhaPessoaImportacao[] = [];

  rows.forEach((row, idx) => {
    const linhaNum = idx + 2;
    const nome = getCol(row, ['nome completo', 'nome', 'aluno', 'pessoa']);
    const whatsapp = limparTelefone(getCol(row, ['whatsapp', 'telefone', 'celular', 'fone']));
    const classeNome = getCol(row, ['classe', 'turma', 'sala']) || 'Adultos';
    const papel = parsePapel(getCol(row, ['papel', 'funcao', 'tipo', 'cargo']));
    const classeLecionaNome = getCol(row, ['turma que leciona', 'leciona em', 'leciona']);
    const responsavelNome = getCol(row, ['responsavel financeiro', 'responsavel', 'pai', 'mae']);

    if (!nome) {
      linhas.push({
        linha: linhaNum,
        nome: '',
        whatsapp,
        classeNome,
        papel,
        classeLecionaNome,
        responsavelNome,
        status: 'invalido',
        motivo: 'Nome em branco',
      });
      return;
    }

    const chaveNome = norm(nome);
    if (nomesExistentes.has(chaveNome) || nomesNaPlanilha.has(chaveNome)) {
      linhas.push({
        linha: linhaNum,
        nome,
        whatsapp,
        classeNome,
        papel,
        classeLecionaNome,
        responsavelNome,
        status: 'duplicado',
        motivo: nomesExistentes.has(chaveNome) ? 'Já cadastrado' : 'Duplicado na planilha',
      });
      return;
    }

    nomesNaPlanilha.add(chaveNome);
    if (!classesExistentes.has(norm(classeNome)) && !turmasNovasSet.has(norm(classeNome))) {
      turmasNovasSet.set(norm(classeNome), classeNome);
    }
    if (
      papel === 'professor' &&
      classeLecionaNome &&
      !classesExistentes.has(norm(classeLecionaNome)) &&
      !turmasNovasSet.has(norm(classeLecionaNome))
    ) {
      turmasNovasSet.set(norm(classeLecionaNome), classeLecionaNome);
    }

    linhas.push({
      linha: linhaNum,
      nome,
      whatsapp,
      classeNome,
      papel,
      classeLecionaNome,
      responsavelNome,
      status: 'novo',
    });
  });

  return {
    linhas,
    novasPessoas: linhas.filter((l) => l.status === 'novo').length,
    duplicadas: linhas.filter((l) => l.status === 'duplicado').length,
    invalidas: linhas.filter((l) => l.status === 'invalido').length,
    turmasNovas: Array.from(turmasNovasSet.values()),
  };
}

export function aplicarImportacaoPessoas(
  state: AppState,
  previa: PreviaImportacaoPessoas,
): AppState {
  const validas = previa.linhas.filter((l) => l.status === 'novo');
  if (validas.length === 0) return state;

  const classes = [...state.classes];
  const garantirClasse = (nomeCls: string): string => {
    const alvo = norm(nomeCls);
    const existente = classes.find((c) => isNotDeleted(c) && norm(c.nome) === alvo);
    if (existente) return existente.id;
    const nova = criarClasse({ nome: nomeCls, ativo: true });
    classes.push(nova);
    return nova.id;
  };

  const novasPessoas = validas.map((l) => {
    const classeId = garantirClasse(l.classeNome);
    const classeLecionaId =
      l.papel === 'professor' && l.classeLecionaNome
        ? garantirClasse(l.classeLecionaNome)
        : undefined;
    return {
      linha: l,
      pessoa: criarPessoa({
        nome: l.nome,
        whatsapp: l.whatsapp,
        classeId,
        classeLecionaId,
        papel: l.papel,
      }),
    };
  });

  const todasPessoas = [...state.pessoas, ...novasPessoas.map((x) => x.pessoa)];
  const mapaIdPorNome = new Map<string, string>();
  for (const p of todasPessoas) {
    if (isNotDeleted(p) && p.ativo) {
      mapaIdPorNome.set(norm(p.nome), p.id);
    }
  }

  // Resolve vínculo de responsável financeiro após criar todas as pessoas
  const pessoasFinais = todasPessoas.map((p) => {
    const match = novasPessoas.find((x) => x.pessoa.id === p.id);
    if (!match || !match.linha.responsavelNome) return p;
    const respId = mapaIdPorNome.get(norm(match.linha.responsavelNome));
    if (!respId || respId === p.id) return p;
    return { ...p, responsavelFinanceiroId: respId };
  });

  return {
    ...state,
    updatedAt: new Date().toISOString(),
    classes,
    pessoas: pessoasFinais,
  };
}

/* ===================== IMPORTAÇÃO DE PEDIDOS ===================== */

export interface LinhaPedidoImportacao {
  linha: number;
  responsavelNome: string;
  whatsapp: string;
  classeNome: string;
  edicao: string;
  quantidade: number;
  paraQuem: string;
  formaPagamento: FormaPagamento;
  statusPagamento: StatusPagamento;
  observacao: string;
  catalogoId?: string;
  precoVendaUnitario: number;
  status: 'valido' | 'invalido';
  motivo?: string;
}

export interface PreviaImportacaoPedidos {
  linhas: LinhaPedidoImportacao[];
  itensValidos: number;
  pedidosAgrupados: number;
  invalidas: number;
  valorTotalEstimado: number;
}

export function analisarPlanilhaPedidos(
  state: AppState,
  trimestreId: string,
  rows: Record<string, unknown>[],
): PreviaImportacaoPedidos {
  const catalogoTri = state.catalogo.filter(
    (c) => c.trimestreId === trimestreId && isCatalogoAtivo(c),
  );
  const linhas: LinhaPedidoImportacao[] = [];

  rows.forEach((row, idx) => {
    const linhaNum = idx + 2;
    const responsavelNome = getCol(row, ['responsavel', 'nome', 'familia', 'comprador']);
    const whatsapp = limparTelefone(getCol(row, ['whatsapp', 'telefone', 'celular']));
    const classeNome = getCol(row, ['classe', 'revista', 'turma']);
    const edicao = getCol(row, ['edicao', 'tipo']) || 'Aluno';
    const quantidade = Number(
      (getCol(row, ['quantidade', 'qtd', 'qtde']) || '1').replace(',', '.'),
    );
    const quantidadeValida = Number.isInteger(quantidade) && quantidade >= 1;
    const paraQuem = getCol(row, ['para quem', 'aluno', 'destinatario']);
    const formaPagamento = parseFormaPagamento(getCol(row, ['forma', 'pagamento']));
    const statusPagamento = parseStatusPagamento(getCol(row, ['status', 'situacao']), formaPagamento);
    const observacao = getCol(row, ['observacao', 'obs']);

    if (!responsavelNome || !classeNome || !quantidadeValida) {
      linhas.push({
        linha: linhaNum,
        responsavelNome,
        whatsapp,
        classeNome,
        edicao,
        quantidade: quantidadeValida ? quantidade : 0,
        paraQuem,
        formaPagamento,
        statusPagamento,
        observacao,
        precoVendaUnitario: 0,
        status: 'invalido',
        motivo: !responsavelNome
          ? 'Responsável em branco'
          : !classeNome
            ? 'Classe/Revista em branco'
            : 'Quantidade inválida',
      });
      return;
    }

    const cat =
      catalogoTri.find(
        (c) => norm(c.classe) === norm(classeNome) && norm(c.edicao) === norm(edicao),
      ) ??
      catalogoTri.find(
        (c) =>
          (norm(c.classe).includes(norm(classeNome)) || norm(classeNome).includes(norm(c.classe))) &&
          norm(c.edicao) === norm(edicao),
      ) ??
      catalogoTri.find((c) => norm(c.classe) === norm(classeNome));

    if (!cat) {
      linhas.push({
        linha: linhaNum,
        responsavelNome,
        whatsapp,
        classeNome,
        edicao,
        quantidade,
        paraQuem,
        formaPagamento,
        statusPagamento,
        observacao,
        precoVendaUnitario: 0,
        status: 'invalido',
        motivo: `Revista "${classeNome} (${edicao})" não encontrada no catálogo deste trimestre`,
      });
      return;
    }

    linhas.push({
      linha: linhaNum,
      responsavelNome,
      whatsapp,
      classeNome: cat.classe,
      edicao: cat.edicao,
      quantidade,
      paraQuem,
      formaPagamento,
      statusPagamento,
      observacao,
      catalogoId: cat.id,
      precoVendaUnitario: cat.precoVenda,
      status: 'valido',
    });
  });

  const validas = linhas.filter((l) => l.status === 'valido');
  const gruposResp = new Set(validas.map((l) => norm(l.responsavelNome)));
  const valorTotalEstimado = validas.reduce(
    (acc, l) => acc + l.quantidade * l.precoVendaUnitario,
    0,
  );

  return {
    linhas,
    itensValidos: validas.length,
    pedidosAgrupados: gruposResp.size,
    invalidas: linhas.length - validas.length,
    valorTotalEstimado,
  };
}

export function aplicarImportacaoPedidos(
  state: AppState,
  trimestre: Trimestre,
  previa: PreviaImportacaoPedidos,
): AppState {
  const validas = previa.linhas.filter((l) => l.status === 'valido' && l.catalogoId);
  if (validas.length === 0) return state;

  const pessoasAtivas = state.pessoas.filter((p) => isNotDeleted(p) && p.ativo);
  const mapaPessoaPorNome = new Map(pessoasAtivas.map((p) => [norm(p.nome), p]));

  // Agrupa linhas do mesmo responsável no mesmo pedido familiar
  const porResp = new Map<string, LinhaPedidoImportacao[]>();
  for (const l of validas) {
    const chave = norm(l.responsavelNome);
    const lista = porResp.get(chave) ?? [];
    lista.push(l);
    porResp.set(chave, lista);
  }

  const novosPedidos = [];
  for (const grupo of porResp.values()) {
    const primeira = grupo[0]!;
    const respPessoa = mapaPessoaPorNome.get(norm(primeira.responsavelNome));

    const itens = grupo
      .map((l) => {
        const cat = state.catalogo.find((c) => c.id === l.catalogoId);
        if (!cat) return null;
        const destPessoa = l.paraQuem
          ? mapaPessoaPorNome.get(norm(l.paraQuem))
          : respPessoa;
        return {
          catalogo: cat,
          quantidade: l.quantidade,
          pessoaId: destPessoa?.id,
          paraQuem: l.paraQuem || undefined,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (itens.length === 0) continue;

    novosPedidos.push(
      criarPedido({
        trimestre,
        responsavelId: respPessoa?.id,
        responsavelNome: respPessoa?.nome ?? primeira.responsavelNome,
        responsavelWhatsapp: primeira.whatsapp || respPessoa?.whatsapp || '',
        formaPagamento: primeira.formaPagamento,
        statusPagamento: primeira.statusPagamento,
        observacao: primeira.observacao || undefined,
        itens,
      }),
    );
  }

  return {
    ...state,
    updatedAt: new Date().toISOString(),
    pedidos: [...novosPedidos, ...state.pedidos],
  };
}

/* ===================== MODELOS & EXPORTAÇÃO (.XLSX) ===================== */

function triggerDownloadWorkbook(wb: XLSX.WorkBook, fileName: string): void {
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function baixarModeloPessoasXlsx(): void {
  const wb = XLSX.utils.book_new();
  const exemplo = [
    {
      'Nome Completo': 'Maria Aparecida Silva',
      WhatsApp: '11999990001',
      Classe: 'Adultos',
      Papel: 'Aluno',
      'Turma que leciona': '',
      'Responsável Financeiro': '',
    },
    {
      'Nome Completo': 'Raquel Gomes',
      WhatsApp: '11999990002',
      Classe: 'Adultos',
      Papel: 'Professor',
      'Turma que leciona': 'Primário',
      'Responsável Financeiro': '',
    },
    {
      'Nome Completo': 'Lucas Silva',
      WhatsApp: '',
      Classe: 'Adolescentes',
      Papel: 'Aluno',
      'Turma que leciona': '',
      'Responsável Financeiro': 'Maria Aparecida Silva',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(exemplo);
  ws['!cols'] = [
    { wch: 28 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 20 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Pessoas');
  triggerDownloadWorkbook(wb, 'OpenEBD_Modelo_Pessoas.xlsx');
}

export function baixarModeloPedidosXlsx(trimestreNome = 'Trimestre'): void {
  const wb = XLSX.utils.book_new();
  const exemplo = [
    {
      Responsável: 'Maria Aparecida Silva',
      WhatsApp: '11999990001',
      Classe: 'Adultos',
      Edição: 'Aluno',
      Quantidade: 1,
      'Para quem': 'Maria Aparecida Silva',
      Pagamento: 'PIX',
      Status: 'Pago',
      Observação: '',
    },
    {
      Responsável: 'Maria Aparecida Silva',
      WhatsApp: '11999990001',
      Classe: 'Adolescentes',
      Edição: 'Aluno',
      Quantidade: 1,
      'Para quem': 'Lucas Silva',
      Pagamento: 'PIX',
      Status: 'Pago',
      Observação: 'Mesmo pedido da família',
    },
    {
      Responsável: 'Raquel Gomes',
      WhatsApp: '11999990002',
      Classe: 'Primário',
      Edição: 'Mestre',
      Quantidade: 1,
      'Para quem': 'Raquel Gomes',
      Pagamento: 'Dinheiro',
      Status: 'Pendente',
      Observação: '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(exemplo);
  ws['!cols'] = [
    { wch: 26 },
    { wch: 16 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
    { wch: 24 },
    { wch: 13 },
    { wch: 12 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Pedidos');
  const slug = trimestreNome.replace(/[^\w\d]+/g, '_');
  triggerDownloadWorkbook(wb, `OpenEBD_Modelo_Pedidos_${slug}.xlsx`);
}

export function exportarPessoasXlsx(state: AppState): void {
  const wb = XLSX.utils.book_new();
  const classes = state.classes.filter(isNotDeleted);
  const pessoas = state.pessoas
    .filter((p) => isNotDeleted(p) && p.ativo)
    .sort((a, b) => a.nome.localeCompare(b.nome));

  const rowsPessoas = pessoas.map((p) => ({
    'Nome Completo': p.nome,
    WhatsApp: p.whatsapp,
    Classe: classes.find((c) => c.id === p.classeId)?.nome ?? '',
    Papel:
      p.papel === 'professor'
        ? 'Professor'
        : p.papel === 'visitante'
          ? 'Visitante'
          : p.papel === 'nao_matriculado'
            ? 'Não matriculado'
            : 'Aluno',
    'Turma que leciona': p.classeLecionaId
      ? classes.find((c) => c.id === p.classeLecionaId)?.nome ?? ''
      : '',
    'Responsável Financeiro': p.responsavelFinanceiroId
      ? pessoas.find((x) => x.id === p.responsavelFinanceiroId)?.nome ?? ''
      : '',
  }));

  const rowsClasses = classes.map((c) => ({
    Classe: c.nome,
    Status: c.ativo ? 'Ativa' : 'Inativa',
    'Faixa Etária': c.faixaEtaria ?? '',
    Alunos: pessoas.filter((p) => p.classeId === c.id && p.papel === 'aluno').length,
    Professores: pessoas
      .filter((p) => p.papel === 'professor' && (p.classeLecionaId || p.classeId) === c.id)
      .map((p) => p.nome)
      .join(', '),
  }));

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsPessoas), 'Pessoas');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsClasses), 'Classes');
  triggerDownloadWorkbook(wb, `OpenEBD_Pessoas_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportarPedidosXlsx(state: AppState, trimestre: Trimestre): void {
  const wb = XLSX.utils.book_new();
  const pedidos = state.pedidos.filter(
    (p) => p.trimestreId === trimestre.id && isNotDeleted(p),
  );

  const linhasDetalhadas = pedidos.flatMap((p) =>
    p.itens.map((it) => ({
      Responsável: p.responsavelNome,
      WhatsApp: p.responsavelWhatsapp,
      Classe: it.classe,
      Edição: it.edicao,
      Quantidade: it.quantidade,
      'Para quem': it.paraQuem ?? '',
      'Valor Unitário (R$)': it.precoVendaUnitario,
      'Subtotal (R$)': Number((it.precoVendaUnitario * it.quantidade).toFixed(2)),
      Pagamento: p.formaPagamento,
      Status: p.statusPagamento,
      Entregue: it.entregue ? 'Sim' : 'Não',
      'Pedido Completo Entregue': isPedidoTotalmenteEntregue(p) ? 'Sim' : 'Não',
      'Total Pedido (R$)': calcularValorPedido(p),
      Observação: p.observacao ?? '',
    })),
  );

  const resumoCompra = agruparCompraLivraria(state, trimestre.id, state.margemSeguranca ?? 0).map(
    (item) => ({
      Classe: item.classe,
      Edição: item.edicao,
      'Qtd Pedida': item.quantidadePedida,
      Extras: item.extras,
      'Qtd Total': item.quantidadeTotal,
      'Custo Unitário (R$)': item.precoCustoUnitario,
      'Custo Total (R$)': Number(item.custoTotal.toFixed(2)),
    }),
  );

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(linhasDetalhadas), 'Pedidos');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumoCompra), 'Resumo Revistas');
  const slug = trimestre.nome.replace(/[^\w\d]+/g, '_');
  triggerDownloadWorkbook(wb, `OpenEBD_Pedidos_${slug}.xlsx`);
}

export function exportarFinanceiroXlsx(state: AppState, trimestre: Trimestre): void {
  const wb = XLSX.utils.book_new();
  const totais = calcularTotais(state, trimestre.id);

  const resumo = [
    { Indicador: 'Igreja', Valor: state.igreja.nome },
    { Indicador: 'Trimestre', Valor: trimestre.nome },
    { Indicador: 'Total de Revistas', Valor: totais.totalRevistas },
    { Indicador: 'Revistas Entregues', Valor: totais.entregues },
    { Indicador: 'Arrecadado PIX (R$)', Valor: Number(totais.arrecadadoPix.toFixed(2)) },
    { Indicador: 'Arrecadado Dinheiro (R$)', Valor: Number(totais.arrecadadoDinheiro.toFixed(2)) },
    { Indicador: 'Arrecadado Total (R$)', Valor: Number(totais.arrecadadoTotal.toFixed(2)) },
    { Indicador: 'A Receber / Pendente (R$)', Valor: Number(totais.pendente.toFixed(2)) },
    { Indicador: 'Custo Editora Líquido (R$)', Valor: Number(totais.custoEditora.toFixed(2)) },
    { Indicador: 'Saldo Caixa de Revistas (R$)', Valor: Number(totais.saldoCaixaRevistas.toFixed(2)) },
    { Indicador: 'Ofertas Dominicais (R$)', Valor: Number(totais.ofertasTotal.toFixed(2)) },
    { Indicador: 'Saldo Caixa Geral (R$)', Valor: Number(totais.saldoCaixaGeral.toFixed(2)) },
    {
      Indicador: 'TOTAL CONSOLIDADO EM CAIXA (R$)',
      Valor: Number(totais.saldoTotalConsolidado.toFixed(2)),
    },
  ];

  const livroCaixa = (state.movimentacoes ?? [])
    .filter((m) => isNotDeleted(m) && m.trimestreId === trimestre.id)
    .sort((a, b) => b.data.localeCompare(a.data))
    .map((m) => ({
      Data: m.data,
      Caixa: m.caixa === 'revistas' ? 'Caixa de Revistas' : 'Caixa Geral',
      Tipo: m.tipo === 'entrada' ? 'Entrada' : 'Saída',
      Categoria: m.categoria ?? '',
      Descrição: m.descricao,
      'Valor (R$)': Number((m.tipo === 'saida' ? -m.valor : m.valor).toFixed(2)),
    }));

  const editora = agruparCompraLivraria(state, trimestre.id, state.margemSeguranca ?? 0).map(
    (item) => ({
      Classe: item.classe,
      Edição: item.edicao,
      'Qtd Pedida': item.quantidadePedida,
      Extras: item.extras,
      'Qtd Total': item.quantidadeTotal,
      'Custo Unitário (R$)': item.precoCustoUnitario,
      'Custo Bruto (R$)': Number(item.custoTotal.toFixed(2)),
    }),
  );

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumo), 'Resumo Financeiro');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(livroCaixa), 'Livro Caixa');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(editora), 'Compra Editora');
  const slug = trimestre.nome.replace(/[^\w\d]+/g, '_');
  triggerDownloadWorkbook(wb, `OpenEBD_Financeiro_${slug}.xlsx`);
}
