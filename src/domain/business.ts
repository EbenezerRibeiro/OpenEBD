import { unirTrimestresDuplicados } from './trimestres.ts';
import type {
  AppState,
  CaixaDestino,
  CatalogoItem,
  ChamadaRegistro,
  EdicaoRevista,
  FormaPagamento,
  MovimentacaoCaixa,
  OfertaDomingo,
  Pedido,
  PedidoItem,
  ResumoCompraItem,
  StatusPagamento,
  TipoMovimentacaoCaixa,
  TotaisFinanceiros,
  Trimestre,
  WhatsappMsgTipo,
} from './types.ts';

export const SCHEMA_VERSION = 4;

export function createId(_prefix?: string): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function isNotDeleted(item: { deletedAt?: string | null }): boolean {
  return !item.deletedAt;
}

export function createEmptyState(): AppState {
  return {
    schemaVersion: SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    igreja: { nome: 'Minha Igreja EBD', chavePix: '', whatsappSecretaria: '' },
    trimestres: [],
    classes: [],
    pessoas: [],
    catalogo: [],
    pedidos: [],
    chamadas: [],
    ofertas: [],
    movimentacoes: [],
    equipe: [],
    margemSeguranca: 0,
  };
}

/** Une trimestres iguais e, em seguida, os registros que passaram a coincidir. */
export function unificarTrimestres(state: AppState): AppState {
  const unido = unirTrimestresDuplicados(state);
  if (unido === state) return state;
  return {
    ...unido,
    chamadas: deduplicarPorChave(unido.chamadas, chaveChamada),
    ofertas: deduplicarPorChave(unido.ofertas, chaveOferta),
  };
}

function ehRegistroValido(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const id = (item as { id?: unknown }).id;
  return typeof id === 'string' && id !== '';
}

/** Descarta itens corrompidos (nulos ou sem id) que quebrariam as telas. */
export function filtrarRegistrosValidos<T>(lista: unknown): T[] {
  return Array.isArray(lista) ? (lista.filter(ehRegistroValido) as T[]) : [];
}

export function chaveChamada(
  c: Pick<ChamadaRegistro, 'trimestreId' | 'dataDomingo' | 'classeId' | 'pessoaId'>,
): string {
  return `ch:${c.trimestreId}:${c.dataDomingo}:${c.classeId}:${c.pessoaId}`;
}

export function chaveOferta(
  o: Pick<OfertaDomingo, 'trimestreId' | 'dataDomingo' | 'classeId'>,
): string {
  return `of:${o.trimestreId}:${o.dataDomingo}:${o.classeId}`;
}

/**
 * Mantém um único registro por chave natural (o mais recente). Dois aparelhos podem ter
 * criado a mesma chamada/oferta com ids diferentes. O desempate por id garante que todos
 * os aparelhos escolham o mesmo registro.
 */
export function deduplicarPorChave<
  T extends { id: string; updatedAt?: string; deletedAt?: string | null },
>(lista: T[], chave: (item: T) => string): T[] {
  const instante = (i: T) =>
    Math.max(Date.parse(i.updatedAt ?? '') || 0, Date.parse(i.deletedAt ?? '') || 0);
  const vencedores = new Map<string, T>();
  for (const item of lista) {
    const k = chave(item);
    const atual = vencedores.get(k);
    const diff = atual ? instante(item) - instante(atual) : 1;
    if (!atual || diff > 0 || (diff === 0 && item.id < atual.id)) vencedores.set(k, item);
  }
  return vencedores.size === lista.length
    ? lista
    : lista.filter((item) => vencedores.get(chave(item)) === item);
}

export function migrateState(raw: unknown): AppState {
  const base = createEmptyState();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<AppState>;
  return unificarTrimestres({
    ...base,
    ...obj,
    schemaVersion: SCHEMA_VERSION,
    updatedAt: obj.updatedAt ?? new Date().toISOString(),
    igreja: { ...base.igreja, ...(obj.igreja ?? {}) },
    trimestres: filtrarRegistrosValidos(obj.trimestres),
    classes: filtrarRegistrosValidos(obj.classes),
    pessoas: filtrarRegistrosValidos(obj.pessoas),
    catalogo: filtrarRegistrosValidos(obj.catalogo),
    pedidos: filtrarRegistrosValidos<Pedido>(obj.pedidos).map((p) =>
      Array.isArray(p.itens) ? p : { ...p, itens: [] },
    ),
    chamadas: deduplicarPorChave(
      filtrarRegistrosValidos<ChamadaRegistro>(obj.chamadas),
      chaveChamada,
    ),
    ofertas: deduplicarPorChave(filtrarRegistrosValidos<OfertaDomingo>(obj.ofertas), chaveOferta),
    movimentacoes: filtrarRegistrosValidos<MovimentacaoCaixa>(obj.movimentacoes).map((m) => ({
      ...m,
      caixa: m.caixa === 'revistas' ? 'revistas' : 'geral',
    })),
    equipe: filtrarRegistrosValidos(obj.equipe),
    margemSeguranca: Number(obj.margemSeguranca) || 0,
  });
}

export function getTrimestreAtivo(state: AppState): Trimestre | undefined {
  const validos = state.trimestres.filter(isNotDeleted);
  return validos.find((t) => t.ativo) ?? validos[0];
}

/**
 * Retorna a diferença em dias inteiros entre hoje e `dataLimitePedido` (YYYY-MM-DD).
 * Valores negativos indicam prazo vencido.
 */
export function diasAteDataLimite(dataLimitePedido: string, referencia: Date = new Date()): number | null {
  if (!dataLimitePedido) return null;
  const [y, m, d] = dataLimitePedido.split('-').map(Number);
  if (!y || !m || !d) return null;
  const limite = new Date(y, m - 1, d, 23, 59, 59, 999);
  const hoje = new Date(referencia.getFullYear(), referencia.getMonth(), referencia.getDate(), 0, 0, 0, 0);
  const diffMs = limite.getTime() - hoje.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export function isPedidoTardio(criadoEmIso: string, dataLimitePedido: string): boolean {
  if (!dataLimitePedido) return false;
  const [y, m, d] = dataLimitePedido.split('-').map(Number);
  if (!y || !m || !d) return false;
  const limite = new Date(y, m - 1, d, 23, 59, 59, 999);
  const criado = new Date(criadoEmIso);
  return criado.getTime() > limite.getTime();
}

function toIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Calcula automaticamente as 3 datas-chave de um trimestre da EBD:
 * - 1ª Aula: 1º domingo do mês inicial do trimestre (Jan, Abr, Jul ou Out)
 * - Previsão de chegada: domingo anterior à 1ª aula (-7 dias)
 * - Data limite de pedidos: 3 semanas antes da 1ª aula (-21 dias)
 */
export function calcularDatasTrimestre(ano: number, numero: number): {
  nome: string;
  ano: number;
  numero: 1 | 2 | 3 | 4;
  dataLimitePedido: string;
  dataPrevisaoChegada: string;
  dataInicioAulas: string;
} {
  const numSeguro = (Math.min(4, Math.max(1, Math.round(numero) || 1))) as 1 | 2 | 3 | 4;
  const mesInicio = (numSeguro - 1) * 3; // 0=Jan, 3=Abr, 6=Jul, 9=Out
  const primeiroDiaMes = new Date(ano, mesInicio, 1);
  const offsetDomingo = (7 - primeiroDiaMes.getDay()) % 7;
  const primeiraAula = new Date(ano, mesInicio, 1 + offsetDomingo);

  const previsaoChegada = new Date(primeiraAula);
  previsaoChegada.setDate(primeiraAula.getDate() - 7);

  const limitePedido = new Date(primeiraAula);
  limitePedido.setDate(primeiraAula.getDate() - 21);

  return {
    nome: `${numSeguro}º Trimestre ${ano}`,
    ano,
    numero: numSeguro,
    dataLimitePedido: toIsoDateLocal(limitePedido),
    dataPrevisaoChegada: toIsoDateLocal(previsaoChegada),
    dataInicioAulas: toIsoDateLocal(primeiraAula),
  };
}

/**
 * Gera os 4 trimestres de um ano inteiro (pulando os que já existem para aquele ano/número).
 */
export function gerarTrimestresDoAno(
  ano: number,
  existentes: Trimestre[] = [],
  descontoEditoraPercent = 20,
): Trimestre[] {
  const chavesExistentes = new Set(
    existentes.filter(isNotDeleted).map((t) => `${t.ano}-${t.numero}`),
  );
  const temAtivo = existentes.some((t) => isNotDeleted(t) && t.ativo);
  const novos: Trimestre[] = [];

  for (const num of [1, 2, 3, 4] as const) {
    if (chavesExistentes.has(`${ano}-${num}`)) continue;
    const datas = calcularDatasTrimestre(ano, num);
    novos.push(
      criarTrimestre({
        ...datas,
        descontoEditoraPercent,
        ativo: !temAtivo && novos.length === 0,
      }),
    );
  }
  return novos;
}

export function criarTrimestre(input: {
  nome: string;
  ano: number;
  numero: number;
  dataLimitePedido: string;
  dataPrevisaoChegada: string;
  dataInicioAulas: string;
  descontoEditoraPercent?: number;
  ativo?: boolean;
  finalizado?: boolean;
}): Trimestre {
  const agora = new Date().toISOString();
  return {
    id: createId('tri'),
    nome: input.nome.trim(),
    ano: input.ano,
    numero: input.numero,
    dataLimitePedido: input.dataLimitePedido,
    dataPrevisaoChegada: input.dataPrevisaoChegada,
    dataInicioAulas: input.dataInicioAulas,
    descontoEditoraPercent: Math.min(100, Math.max(0, Number(input.descontoEditoraPercent) || 0)),
    ativo: input.ativo ?? false,
    finalizado: input.finalizado ?? false,
    createdAt: agora,
    updatedAt: agora,
  };
}

export function criarCatalogoItem(input: {
  trimestreId: string;
  classeId?: string;
  classe: string;
  edicao: EdicaoRevista;
  precoCusto: number;
  precoVenda: number;
  ativo?: boolean;
}): CatalogoItem {
  const agora = new Date().toISOString();
  return {
    id: createId('cat'),
    trimestreId: input.trimestreId,
    classeId: input.classeId,
    classe: input.classe.trim(),
    edicao: input.edicao.trim(),
    precoCusto: Number(input.precoCusto) || 0,
    precoVenda: Number(input.precoVenda) || 0,
    ativo: input.ativo ?? true,
    createdAt: agora,
    updatedAt: agora,
  };
}

export function isCatalogoAtivo(item: CatalogoItem): boolean {
  return isNotDeleted(item) && item.ativo !== false;
}

export const CATALOGO_PADRAO_CBAD: ReadonlyArray<{
  classe: string;
  edicao: string;
  valor: number;
}> = [
  { classe: 'Adultos', edicao: 'Aluno', valor: 11.99 },
  { classe: 'Adultos', edicao: 'Mestre', valor: 17.99 },
  { classe: 'Adultos', edicao: 'Gigante Aluno', valor: 19.99 },
  { classe: 'Adultos', edicao: 'Gigante Mestre', valor: 23.99 },
  { classe: 'Adultos', edicao: 'Capa Dura Mestre', valor: 36.99 },
  { classe: 'Adultos', edicao: 'Livro de Apoio', valor: 19.99 },
  { classe: 'Jovens', edicao: 'Aluno', valor: 11.99 },
  { classe: 'Jovens', edicao: 'Mestre', valor: 17.99 },
  { classe: 'Jovens', edicao: 'Livro de Apoio', valor: 19.99 },
  { classe: 'Juvenis', edicao: 'Aluno', valor: 11.99 },
  { classe: 'Juvenis', edicao: 'Mestre', valor: 17.99 },
  { classe: 'Adolescentes', edicao: 'Aluno', valor: 11.99 },
  { classe: 'Adolescentes', edicao: 'Mestre', valor: 17.99 },
  { classe: 'Pré-Adolescentes', edicao: 'Aluno', valor: 11.99 },
  { classe: 'Pré-Adolescentes', edicao: 'Mestre', valor: 17.99 },
  { classe: 'Juniores', edicao: 'Aluno', valor: 9.49 },
  { classe: 'Juniores', edicao: 'Mestre', valor: 15.49 },
  { classe: 'Juniores', edicao: 'Visual', valor: 39.99 },
  { classe: 'Primário', edicao: 'Aluno', valor: 9.49 },
  { classe: 'Primário', edicao: 'Mestre', valor: 15.49 },
  { classe: 'Primário', edicao: 'Visual', valor: 39.99 },
  { classe: 'Jardim da Infância', edicao: 'Aluno', valor: 9.49 },
  { classe: 'Jardim da Infância', edicao: 'Mestre', valor: 15.49 },
  { classe: 'Jardim da Infância', edicao: 'Visual', valor: 39.99 },
  { classe: 'Maternal', edicao: 'Aluno', valor: 9.49 },
  { classe: 'Maternal', edicao: 'Mestre', valor: 15.49 },
  { classe: 'Maternal', edicao: 'Visual', valor: 39.99 },
  { classe: 'Berçário', edicao: 'Mestre', valor: 13.99 },
  { classe: 'Berçário', edicao: 'Visual', valor: 27.99 },
  { classe: 'Discipulado', edicao: 'Aluno', valor: 9.99 },
  { classe: 'Discipulado', edicao: 'Mestre', valor: 14.99 },
  { classe: 'Caderneta de Chamada', edicao: 'Material', valor: 6.99 },
  { classe: 'Relatório Geral', edicao: 'Material', valor: 24.95 },
];

export function gerarCatalogoPadrao(
  trimestreId: string,
  existentes: CatalogoItem[] = [],
): CatalogoItem[] {
  const chavesExistentes = new Set(
    existentes
      .filter((c) => c.trimestreId === trimestreId && isNotDeleted(c))
      .map((c) => `${c.classe.toLowerCase()}::${c.edicao.toLowerCase()}`),
  );

  return CATALOGO_PADRAO_CBAD.filter(
    (item) => !chavesExistentes.has(`${item.classe.toLowerCase()}::${item.edicao.toLowerCase()}`),
  ).map((item) =>
    criarCatalogoItem({
      trimestreId,
      classe: item.classe,
      edicao: item.edicao,
      precoCusto: item.valor,
      precoVenda: item.valor,
      ativo: true,
    }),
  );
}

export function criarPedido(input: {
  trimestre: Trimestre;
  responsavelId?: string;
  responsavelNome: string;
  responsavelWhatsapp: string;
  formaPagamento: FormaPagamento;
  statusPagamento?: StatusPagamento;
  valorPago?: number;
  itens: Array<{
    catalogo: CatalogoItem;
    quantidade: number;
    pessoaId?: string;
    paraQuem?: string;
  }>;
  observacao?: string;
  criadoEm?: string;
}): Pedido {
  const agora = input.criadoEm ?? new Date().toISOString();
  const statusPagamento: StatusPagamento =
    input.statusPagamento ??
    (input.formaPagamento === 'Subsidiado' ? 'Subsidiado' : 'Pendente');

  const itens: PedidoItem[] = input.itens
    .filter((i) => i.quantidade > 0)
    .map((i) => ({
      id: createId('item'),
      catalogoId: i.catalogo.id,
      classe: i.catalogo.classe,
      edicao: i.catalogo.edicao,
      quantidade: i.quantidade,
      precoCustoUnitario: i.catalogo.precoCusto,
      precoVendaUnitario: i.catalogo.precoVenda,
      pessoaId: i.pessoaId,
      paraQuem: i.paraQuem?.trim() || undefined,
      entregue: false,
    }));

  return {
    id: createId('ped'),
    trimestreId: input.trimestre.id,
    responsavelId: input.responsavelId,
    responsavelNome: input.responsavelNome.trim(),
    responsavelWhatsapp: limparTelefone(input.responsavelWhatsapp),
    formaPagamento: input.formaPagamento,
    statusPagamento,
    valorPago: statusPagamento === 'Parcial' ? Number(input.valorPago) || 0 : undefined,
    itens,
    tardio: isPedidoTardio(agora, input.trimestre.dataLimitePedido),
    observacao: input.observacao?.trim() || undefined,
    criadoEm: agora,
    atualizadoEm: agora,
  };
}

export function criarMovimentacaoCaixa(input: {
  trimestreId: string;
  caixa?: CaixaDestino;
  tipo: TipoMovimentacaoCaixa;
  descricao: string;
  categoria?: string;
  valor: number;
  data?: string;
}): MovimentacaoCaixa {
  const agora = new Date().toISOString();
  const dataPadrao = agora.slice(0, 10);
  return {
    id: createId('mov'),
    trimestreId: input.trimestreId,
    caixa: input.caixa ?? 'geral',
    tipo: input.tipo,
    descricao: input.descricao.trim(),
    categoria: input.categoria?.trim() || undefined,
    valor: Math.max(0, Number(input.valor) || 0),
    data: input.data?.trim() || dataPadrao,
    createdAt: agora,
    updatedAt: agora,
  };
}

export function calcularValorPedido(pedido: Pedido): number {
  return pedido.itens.reduce((acc, item) => acc + item.precoVendaUnitario * item.quantidade, 0);
}

export function isPedidoTotalmenteEntregue(pedido: Pedido): boolean {
  return pedido.itens.length > 0 && pedido.itens.every((item) => item.entregue);
}

export function calcularTotais(state: AppState, trimestreId?: string): TotaisFinanceiros {
  const tri = trimestreId
    ? state.trimestres.find((t) => t.id === trimestreId && isNotDeleted(t))
    : getTrimestreAtivo(state);
  const targetTriId = tri?.id;

  const pedidos = (targetTriId
    ? state.pedidos.filter((p) => p.trimestreId === targetTriId)
    : state.pedidos
  ).filter((p) => isNotDeleted(p) && p.statusPagamento !== 'Cancelado');

  let custoEditoraBruto = 0;
  let arrecadadoPix = 0;
  let arrecadadoDinheiro = 0;
  let pendente = 0;
  let subsidiado = 0;
  let totalRevistas = 0;
  let entregues = 0;

  for (const pedido of pedidos) {
    let valorTotalPedido = 0;
    for (const item of pedido.itens) {
      totalRevistas += item.quantidade;
      custoEditoraBruto += item.precoCustoUnitario * item.quantidade;
      if (item.entregue) {
        entregues += item.quantidade;
      }
      valorTotalPedido += item.precoVendaUnitario * item.quantidade;
    }

    if (pedido.statusPagamento === 'Pago') {
      if (pedido.formaPagamento === 'PIX') {
        arrecadadoPix += valorTotalPedido;
      } else {
        arrecadadoDinheiro += valorTotalPedido;
      }
    } else if (pedido.statusPagamento === 'Parcial') {
      const pago = Math.min(valorTotalPedido, Math.max(0, Number(pedido.valorPago) || 0));
      const restante = Math.max(0, valorTotalPedido - pago);
      if (pedido.formaPagamento === 'PIX') {
        arrecadadoPix += pago;
      } else {
        arrecadadoDinheiro += pago;
      }
      pendente += restante;
    } else if (pedido.statusPagamento === 'Pendente') {
      pendente += valorTotalPedido;
    } else if (pedido.statusPagamento === 'Subsidiado') {
      subsidiado += valorTotalPedido;
    }
  }

  const descontoEditoraPercent = Math.min(100, Math.max(0, Number(tri?.descontoEditoraPercent) || 0));
  const custoEditora = Number((custoEditoraBruto * (1 - descontoEditoraPercent / 100)).toFixed(2));
  const arrecadadoTotal = arrecadadoPix + arrecadadoDinheiro;
  const saldoLiquido = arrecadadoTotal - custoEditora;

  const ofertasTotal = state.ofertas
    .filter((o) => isNotDeleted(o) && (!targetTriId || o.trimestreId === targetTriId))
    .reduce((acc, o) => acc + (Number(o.valor) || 0), 0);

  const movimentacoesAtivas = (state.movimentacoes ?? []).filter(
    (m) => isNotDeleted(m) && (!targetTriId || m.trimestreId === targetTriId),
  );

  const entradasRevistas = movimentacoesAtivas
    .filter((m) => m.caixa === 'revistas' && m.tipo === 'entrada')
    .reduce((acc, m) => acc + (Number(m.valor) || 0), 0);
  const saidasRevistas = movimentacoesAtivas
    .filter((m) => m.caixa === 'revistas' && m.tipo === 'saida')
    .reduce((acc, m) => acc + (Number(m.valor) || 0), 0);

  const entradasGeral = movimentacoesAtivas
    .filter((m) => m.caixa !== 'revistas' && m.tipo === 'entrada')
    .reduce((acc, m) => acc + (Number(m.valor) || 0), 0);
  const saidasGeral = movimentacoesAtivas
    .filter((m) => m.caixa !== 'revistas' && m.tipo === 'saida')
    .reduce((acc, m) => acc + (Number(m.valor) || 0), 0);

  const entradasExtras = Number((entradasRevistas + entradasGeral).toFixed(2));
  const saidasExtras = Number((saidasRevistas + saidasGeral).toFixed(2));

  const saldoCaixaRevistas = Number(
    (saldoLiquido + entradasRevistas - saidasRevistas).toFixed(2),
  );
  const saldoCaixaGeral = Number(
    (ofertasTotal + entradasGeral - saidasGeral).toFixed(2),
  );
  const saldoTotalConsolidado = Number(
    (saldoCaixaRevistas + saldoCaixaGeral).toFixed(2),
  );

  return {
    totalRevistas,
    entregues,
    custoEditoraBruto,
    descontoEditoraPercent,
    custoEditora,
    arrecadadoTotal,
    arrecadadoPix,
    arrecadadoDinheiro,
    pendente,
    subsidiado,
    saldoLiquido,
    ofertasTotal,
    entradasRevistas,
    saidasRevistas,
    saldoCaixaRevistas,
    entradasGeral,
    saidasGeral,
    saldoCaixaGeral,
    entradasExtras,
    saidasExtras,
    saldoTotalConsolidado,
  };
}

export function agruparCompraLivraria(
  state: AppState,
  trimestreId?: string,
  margemExtrasPorItem = 0,
): ResumoCompraItem[] {
  const targetTriId = trimestreId ?? getTrimestreAtivo(state)?.id;
  if (!targetTriId) return [];

  const mapa = new Map<string, ResumoCompraItem>();
  const pedidos = state.pedidos.filter(
    (p) => p.trimestreId === targetTriId && isNotDeleted(p) && p.statusPagamento !== 'Cancelado',
  );

  for (const pedido of pedidos) {
    for (const item of pedido.itens) {
      const chave = `${item.classe}::${item.edicao}`;
      const existente = mapa.get(chave);
      if (existente) {
        existente.quantidadePedida += item.quantidade;
      } else {
        mapa.set(chave, {
          catalogoId: item.catalogoId,
          classe: item.classe,
          edicao: item.edicao,
          quantidadePedida: item.quantidade,
          extras: 0,
          quantidadeTotal: item.quantidade,
          precoCustoUnitario: item.precoCustoUnitario,
          custoTotal: 0,
        });
      }
    }
  }

  const extrasSeguros = Math.max(0, Math.floor(margemExtrasPorItem));
  return Array.from(mapa.values())
    .map((linha) => {
      const total = linha.quantidadePedida + extrasSeguros;
      return {
        ...linha,
        extras: extrasSeguros,
        quantidadeTotal: total,
        custoTotal: total * linha.precoCustoUnitario,
      };
    })
    .sort((a, b) => a.classe.localeCompare(b.classe) || a.edicao.localeCompare(b.edicao));
}

export function gerarTextoCompraLivraria(
  trimestreNome: string,
  igrejaNome: string,
  itens: ResumoCompraItem[],
  descontoEditoraPercent = 0,
): string {
  const custoBruto = itens.reduce((acc, i) => acc + i.custoTotal, 0);
  const desc = Math.min(100, Math.max(0, descontoEditoraPercent));
  const custoLiquido = custoBruto * (1 - desc / 100);

  const linhas = [
    `*Pedido de Revistas EBD — ${igrejaNome}*`,
    `Trimestre: ${trimestreNome}`,
    '',
    ...itens.map(
      (i) =>
        `• ${i.classe} (${i.edicao}): *${i.quantidadeTotal}x*` +
        (i.extras > 0 ? ` (${i.quantidadePedida} pedidos + ${i.extras} extras)` : ''),
    ),
    '',
    `Total de exemplares: *${itens.reduce((acc, i) => acc + i.quantidadeTotal, 0)}*`,
    desc > 0
      ? `Custo bruto: ${formatBRL(custoBruto)} | Desconto (${desc}%): *${formatBRL(custoLiquido)}*`
      : `Custo estimado: *${formatBRL(custoBruto)}*`,
  ];
  return linhas.join('\n');
}

export function gerarTextoPrestacaoContas(
  totais: TotaisFinanceiros,
  trimestreNome: string,
  igrejaNome: string,
): string {
  const linhaCusto =
    totais.descontoEditoraPercent > 0
      ? `📦 Custo Editora (-${totais.descontoEditoraPercent}%): *${formatBRL(totais.custoEditora)}* (Bruto: ${formatBRL(totais.custoEditoraBruto)})`
      : `📦 Custo Total Editora: *${formatBRL(totais.custoEditora)}*`;

  return [
    `*Prestação de Contas EBD — ${igrejaNome}*`,
    `Trimestre: ${trimestreNome}`,
    '',
    '*📚 CAIXA DE REVISTAS*',
    linhaCusto,
    `💠 Recebido via PIX: *${formatBRL(totais.arrecadadoPix)}*`,
    `💵 Recebido em Dinheiro: *${formatBRL(totais.arrecadadoDinheiro)}*`,
    `⏳ Pendente a Receber: *${formatBRL(totais.pendente)}*`,
    `🤝 Subsidiado pela Igreja: *${formatBRL(totais.subsidiado)}*`,
    `➕ Entradas Extras (Revistas): *${formatBRL(totais.entradasRevistas)}*`,
    `➖ Saídas (Revistas): *${formatBRL(totais.saidasRevistas)}*`,
    `📊 Saldo Caixa de Revistas: *${formatBRL(totais.saldoCaixaRevistas)}*`,
    '',
    '*⛪ CAIXA GERAL (OFERTAS & ATIVIDADES)*',
    `⛪ Ofertas das Turmas (Domingos): *${formatBRL(totais.ofertasTotal)}*`,
    `➕ Outras Entradas (Geral): *${formatBRL(totais.entradasGeral)}*`,
    `➖ Saídas / Despesas (Geral): *${formatBRL(totais.saidasGeral)}*`,
    `📊 Saldo Caixa Geral: *${formatBRL(totais.saldoCaixaGeral)}*`,
    '',
    `💰 *TOTAL CONSOLIDADO EM CAIXA: ${formatBRL(totais.saldoTotalConsolidado)}*`,
  ].join('\n');
}

/**
 * Virada de Trimestre Inteligente:
 * Cria o novo trimestre, clona opcionalmente o catálogo do trimestre de origem
 * e importa famílias/pedidos recorrentes zerando pagamento e entregas.
 */
export function virarTrimestre(
  state: AppState,
  novoInput: {
    nome: string;
    ano: number;
    numero: number;
    dataLimitePedido: string;
    dataPrevisaoChegada: string;
    dataInicioAulas: string;
    descontoEditoraPercent?: number;
  },
  opcoes: {
    origemTrimestreId?: string;
    clonarCatalogo: boolean;
    importarPedidosRecorrentes: boolean;
    ativarNovo?: boolean;
    finalizado?: boolean;
  },
): AppState {
  const ativarNovo = opcoes.ativarNovo ?? true;
  const origemTri = opcoes.origemTrimestreId
    ? state.trimestres.find((t) => t.id === opcoes.origemTrimestreId)
    : getTrimestreAtivo(state);

  const novoTri = criarTrimestre({
    ...novoInput,
    descontoEditoraPercent:
      novoInput.descontoEditoraPercent ?? origemTri?.descontoEditoraPercent ?? 0,
    ativo: ativarNovo,
    finalizado: opcoes.finalizado ?? false,
  });
  const trimestresAtualizados = state.trimestres
    .map((t) => (ativarNovo ? { ...t, ativo: false, updatedAt: new Date().toISOString() } : t))
    .concat(novoTri);

  const origemId = origemTri?.id;
  const mapaCatalogoId = new Map<string, CatalogoItem>();
  const novosCatalogos: CatalogoItem[] = [];

  if (origemId && opcoes.clonarCatalogo) {
    for (const cat of state.catalogo.filter((c) => c.trimestreId === origemId && isNotDeleted(c))) {
      const clonado = criarCatalogoItem({
        trimestreId: novoTri.id,
        classeId: cat.classeId,
        classe: cat.classe,
        edicao: cat.edicao,
        precoCusto: cat.precoCusto,
        precoVenda: cat.precoVenda,
        ativo: cat.ativo !== false,
      });
      mapaCatalogoId.set(cat.id, clonado);
      novosCatalogos.push(clonado);
    }
  }

  const novosPedidos: Pedido[] = [];
  if (origemId && opcoes.importarPedidosRecorrentes && opcoes.clonarCatalogo) {
    const agora = new Date().toISOString();
    for (const ped of state.pedidos.filter(
      (p) => p.trimestreId === origemId && isNotDeleted(p) && p.statusPagamento !== 'Cancelado',
    )) {
      const itensClonados: PedidoItem[] = [];
      for (const item of ped.itens) {
        const catNovo = mapaCatalogoId.get(item.catalogoId);
        if (!catNovo) continue;
        itensClonados.push({
          ...item,
          id: createId('item'),
          catalogoId: catNovo.id,
          precoCustoUnitario: catNovo.precoCusto,
          precoVendaUnitario: catNovo.precoVenda,
          entregue: false,
        });
      }
      if (itensClonados.length === 0) continue;

      novosPedidos.push({
        id: createId('ped'),
        trimestreId: novoTri.id,
        responsavelId: ped.responsavelId,
        responsavelNome: ped.responsavelNome,
        responsavelWhatsapp: ped.responsavelWhatsapp,
        formaPagamento: ped.formaPagamento,
        statusPagamento: ped.formaPagamento === 'Subsidiado' ? 'Subsidiado' : 'Pendente',
        itens: itensClonados,
        tardio: false,
        observacao: ped.observacao,
        criadoEm: agora,
        atualizadoEm: agora,
      });
    }
  }

  return {
    ...state,
    updatedAt: new Date().toISOString(),
    trimestres: trimestresAtualizados,
    catalogo: [...state.catalogo, ...novosCatalogos],
    pedidos: [...state.pedidos, ...novosPedidos],
  };
}

export function limparTelefone(telefone: string): string {
  return String(telefone ?? '').replace(/\D/g, '');
}

export function buildWhatsAppUrl(telefone: string, mensagem: string): string {
  const digits = limparTelefone(telefone);
  // Sem telefone: o WhatsApp abre a lista de contatos para escolher o destinatário.
  if (!digits) return `https://wa.me/?text=${encodeURIComponent(mensagem)}`;
  // 55 também é DDD (RS): só é código do país quando há DDD + número depois dele.
  const comDdi = digits.length >= 12 && digits.startsWith('55') ? digits : `55${digits}`;
  return `https://wa.me/${comDdi}?text=${encodeURIComponent(mensagem)}`;
}

export function gerarMensagemWhatsApp(
  tipo: WhatsappMsgTipo,
  pedido: Pedido,
  trimestre: Trimestre | undefined,
  igreja: { nome: string; chavePix: string },
): string {
  const resumoItens = pedido.itens
    .map(
      (i) =>
        `• ${i.quantidade}x ${i.classe} (${i.edicao})${i.paraQuem ? ` — ${i.paraQuem}` : ''}`,
    )
    .join('\n');
  const total = formatBRL(calcularValorPedido(pedido));
  const nomeTri = trimestre?.nome ?? 'Trimestre Atual';

  if (tipo === 'confirmacao') {
    return [
      `Olá, *${pedido.responsavelNome}*! Paz do Senhor!`,
      `Confirmamos o seu pedido de revistas da EBD (${nomeTri}) — ${igreja.nome}:`,
      '',
      resumoItens,
      '',
      `Total: *${total}*`,
      `Status: *${pedido.statusPagamento}*`,
    ].join('\n');
  }

  if (tipo === 'cobranca') {
    const prazo = trimestre?.dataLimitePedido
      ? formatDataBR(trimestre.dataLimitePedido)
      : 'em breve';
    const pixInfo = igreja.chavePix
      ? `\nChave PIX: *${igreja.chavePix}*`
      : '\nPagamento pode ser feito via PIX ou na secretaria da EBD.';
    const restanteInfo =
      pedido.statusPagamento === 'Parcial'
        ? `\nJá pago: *${formatBRL(pedido.valorPago ?? 0)}* | Restante: *${formatBRL(Math.max(0, calcularValorPedido(pedido) - (pedido.valorPago ?? 0)))}*`
        : '';
    return [
      `Olá, *${pedido.responsavelNome}*! Paz do Senhor!`,
      `Lembrete amigável do pedido de revistas da EBD (${nomeTri}):`,
      '',
      resumoItens,
      '',
      `Valor: *${total}*${restanteInfo}`,
      `Prazo para fechamento do pedido: *${prazo}*${pixInfo}`,
      '',
      'Assim que realizar o pagamento, pode nos avisar por aqui. Deus abençoe!',
    ].join('\n');
  }

  if (tipo === 'recibo') {
    const valorTotalNum = calcularValorPedido(pedido);
    const ehParcial = pedido.statusPagamento === 'Parcial';
    const valorRecebido = ehParcial
      ? formatBRL(pedido.valorPago ?? 0)
      : total;
    const restante = Math.max(0, valorTotalNum - (pedido.valorPago ?? 0));
    const linhaSaldo = ehParcial
      ? `Saldo restante: *${formatBRL(restante)}*`
      : 'Status: *Quitado ✓*';

    return [
      `Olá, *${pedido.responsavelNome}*! Paz do Senhor!`,
      `Confirmamos o recebimento do pagamento das suas revistas da EBD (${nomeTri}) — ${igreja.nome}:`,
      '',
      resumoItens,
      '',
      `Valor recebido: *${valorRecebido}* (${pedido.formaPagamento})`,
      linhaSaldo,
      '',
      'Muito obrigado! Assim que as revistas chegarem, avisaremos por aqui. Deus abençoe!',
    ].join('\n');
  }

  return [
    `Olá, *${pedido.responsavelNome}*! Boas notícias!`,
    `As revistas da EBD (${nomeTri}) já chegaram!`,
    '',
    resumoItens,
    '',
    'Você já pode retirar neste domingo na secretaria da EBD. Te esperamos!',
  ].join('\n');
}

export function formatBRL(valor: number): string {
  const n = Number.isFinite(valor) ? valor : 0;
  return 'R$ ' + n.toFixed(2).replace('.', ',');
}

export function formatDataBR(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

/**
 * Formata telefone brasileiro para exibição legível sem alterar o envio ao WhatsApp.
 * Ex.: "5519988071055" -> "+55 (19) 98807-1055" | "19988071055" -> "(19) 98807-1055"
 */
export function formatTelefoneBR(raw?: string): string {
  if (!raw) return '';
  const d = raw.replace(/\D/g, '');
  if (!d) return '';
  if (d.length === 13 && d.startsWith('55')) {
    return `+55 (${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}`;
  }
  if (d.length === 12 && d.startsWith('55')) {
    return `+55 (${d.slice(2, 4)}) ${d.slice(4, 8)}-${d.slice(8)}`;
  }
  if (d.length === 11) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }
  if (d.length === 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  }
  return raw.trim();
}

/** Serializa os dados sem as credenciais da nuvem, que pertencem só a cada aparelho. */
export function exportJSON(state: AppState): string {
  const { byobSync: _credenciais, ...dados } = state;
  return JSON.stringify(dados, null, 2);
}

/** Cópia para guardar ou enviar a alguém: além das credenciais, remove os PINs de acesso. */
export function exportarCopiaCompartilhavel(state: AppState): string {
  const {
    pinSecretaria: _ps,
    pinProfessores: _pp,
    updatedAt: _u, // sem data, a ausência dos PINs não é lida como remoção ao mesclar
    ...igreja
  } = state.igreja;
  return exportJSON({ ...state, igreja });
}

/**
 * Aplica um backup mantendo a conexão de nuvem e os PINs deste aparelho.
 * Com a nuvem ativa, os itens restaurados recebem data atual; do contrário a próxima
 * sincronização traria de volta as versões que o usuário acabou de desfazer.
 */
export function aplicarRestauracao(atual: AppState, backup: AppState): AppState {
  const next: AppState = {
    ...backup,
    byobSync: atual.byobSync,
    igreja: {
      ...backup.igreja,
      pinSecretaria: backup.igreja.pinSecretaria ?? atual.igreja.pinSecretaria,
      pinProfessores: backup.igreja.pinProfessores ?? atual.igreja.pinProfessores,
    },
  };
  if (atual.byobSync?.provider !== 'turso') return next;

  const agora = new Date().toISOString();
  const renovar = <T extends object>(lista: T[]): T[] =>
    lista.map((i) => ({ ...i, updatedAt: agora }));
  return {
    ...next,
    igreja: { ...next.igreja, updatedAt: agora },
    trimestres: renovar(next.trimestres),
    classes: renovar(next.classes),
    pessoas: renovar(next.pessoas),
    catalogo: renovar(next.catalogo),
    pedidos: next.pedidos.map((p) => ({ ...p, atualizadoEm: agora })),
    chamadas: renovar(next.chamadas),
    ofertas: renovar(next.ofertas),
    movimentacoes: renovar(next.movimentacoes),
    equipe: renovar(next.equipe),
  };
}

export function importJSON(
  text: string,
):
  | { success: true; state: AppState; geradoEm: string }
  | { success: false; error: string } {
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') {
      return { success: false, error: 'Arquivo JSON inválido.' };
    }
    if (!Array.isArray(parsed.trimestres) || !Array.isArray(parsed.catalogo) || !Array.isArray(parsed.pedidos)) {
      return {
        success: false,
        error: 'Estrutura incompatível: trimestres, catálogo ou pedidos ausentes.',
      };
    }

    const listas = [
      'trimestres',
      'classes',
      'pessoas',
      'catalogo',
      'pedidos',
      'chamadas',
      'ofertas',
      'movimentacoes',
      'equipe',
    ];
    const corrompida = listas.find(
      (nome) => Array.isArray(parsed[nome]) && !parsed[nome].every(ehRegistroValido),
    );
    if (corrompida) {
      return { success: false, error: `Arquivo corrompido: há itens inválidos em "${corrompida}".` };
    }

    const state = migrateState(parsed);
    // Um arquivo nunca define para qual servidor este aparelho envia os dados.
    delete state.byobSync;
    state.updatedAt = new Date().toISOString();
    const geradoEm = typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '';
    return { success: true, state, geradoEm };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erro ao ler JSON.',
    };
  }
}
