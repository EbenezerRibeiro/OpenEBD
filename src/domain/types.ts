export type FormaPagamento = 'PIX' | 'Dinheiro' | 'Subsidiado';
export type StatusPagamento = 'Pendente' | 'Parcial' | 'Pago' | 'Subsidiado' | 'Cancelado';
export type EdicaoRevista = string;
export const EDICOES_SUGERIDAS = [
  'Aluno',
  'Mestre',
  'Gigante Aluno',
  'Gigante Mestre',
  'Capa Dura Mestre',
  'Livro de Apoio',
  'Visual',
  'Material',
] as const;
export type WhatsappMsgTipo = 'confirmacao' | 'cobranca' | 'recibo' | 'chegada';
export type PapelPessoa = 'aluno' | 'professor' | 'visitante' | 'nao_matriculado';

export interface ConfigIgreja {
  nome: string;
  chavePix: string;
  whatsappSecretaria: string;
  pinSecretaria?: string;
  pinProfessores?: string;
  /** Última edição dos dados da igreja (decide qual aparelho vence na sincronização). */
  updatedAt?: string;
}

export interface Trimestre {
  id: string;
  nome: string;
  ano: number;
  numero: number;
  dataLimitePedido: string; // YYYY-MM-DD
  dataPrevisaoChegada: string; // YYYY-MM-DD
  dataInicioAulas: string; // YYYY-MM-DD
  descontoEditoraPercent?: number;
  ativo: boolean;
  finalizado?: boolean;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string | null;
  /** Trimestre que ficou no lugar deste, quando dois iguais foram unidos. */
  unidoEm?: string;
}

export interface ClasseEBD {
  id: string;
  nome: string;
  faixaEtaria?: string;
  professorResponsavel?: string;
  ativo: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface Pessoa {
  id: string;
  nome: string;
  whatsapp: string;
  classeId: string;
  classeLecionaId?: string;
  papel: PapelPessoa;
  responsavelFinanceiroId?: string;
  ativo: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface CatalogoItem {
  id: string;
  trimestreId: string;
  classeId?: string;
  classe: string;
  edicao: EdicaoRevista;
  precoCusto: number;
  precoVenda: number;
  ativo: boolean;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string | null;
  /** Revista que ficou no lugar desta, quando dois trimestres iguais foram unidos. */
  unidoEm?: string;
}

export interface PedidoItem {
  id: string;
  catalogoId: string;
  classe: string;
  edicao: EdicaoRevista;
  quantidade: number;
  precoCustoUnitario: number;
  precoVendaUnitario: number;
  pessoaId?: string;
  paraQuem?: string;
  entregue: boolean;
}

export interface Pedido {
  id: string;
  trimestreId: string;
  responsavelId?: string;
  responsavelNome: string;
  responsavelWhatsapp: string;
  formaPagamento: FormaPagamento;
  statusPagamento: StatusPagamento;
  valorPago?: number;
  itens: PedidoItem[];
  tardio: boolean;
  observacao?: string;
  ultimaMensagemEm?: string;
  ultimaMensagemTipo?: WhatsappMsgTipo;
  criadoEm: string;
  atualizadoEm: string;
  deletedAt?: string | null;
}

export interface ChamadaRegistro {
  id: string;
  trimestreId: string;
  dataDomingo: string; // YYYY-MM-DD
  classeId: string;
  pessoaId: string;
  presente: boolean;
  trouxeBiblia: boolean;
  trouxeRevista: boolean;
  justificado?: boolean;
  justificativa?: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface OfertaDomingo {
  id: string;
  trimestreId: string;
  dataDomingo: string; // YYYY-MM-DD
  classeId: string;
  valor: number;
  updatedAt: string;
  deletedAt?: string | null;
}

export type TipoMovimentacaoCaixa = 'entrada' | 'saida';
export type CaixaDestino = 'revistas' | 'geral';

export const CATEGORIAS_ENTRADA_REVISTAS = [
  'Doação p/ Revistas',
  'Repasse da Igreja',
  'Saldo Trimestre Anterior',
  'Venda Avulsa',
  'Outros',
] as const;

export const CATEGORIAS_SAIDA_REVISTAS = [
  'Frete / Livraria',
  'Compra Avulsa Extra',
  'Ajuste Editora',
  'Outros',
] as const;

export const CATEGORIAS_ENTRADA_SUGERIDAS = [
  'Oferta Extra',
  'Doação',
  'Evento / Confraternização',
  'Repasse Igreja',
  'Outros',
] as const;

export const CATEGORIAS_SAIDA_SUGERIDAS = [
  'Lanche',
  'Papelaria / Cópias',
  'Brindes / Eventos',
  'Material Didático',
  'Outros',
] as const;

export interface MovimentacaoCaixa {
  id: string;
  trimestreId: string;
  caixa: CaixaDestino;
  tipo: TipoMovimentacaoCaixa;
  descricao: string;
  categoria?: string;
  valor: number;
  data: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export type CargoEquipe = 'professor' | 'secretaria';

export interface MembroEquipe {
  id: string;
  nome: string;
  cargo: CargoEquipe;
  classeId?: string;
  classeNome?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface ByobSyncConfig {
  provider: 'none' | 'turso';
  url: string;
  authToken?: string;
  lastSyncAt?: string;
}

export interface AppState {
  schemaVersion: number;
  updatedAt: string;
  igreja: ConfigIgreja;
  trimestres: Trimestre[];
  classes: ClasseEBD[];
  pessoas: Pessoa[];
  catalogo: CatalogoItem[];
  pedidos: Pedido[];
  chamadas: ChamadaRegistro[];
  ofertas: OfertaDomingo[];
  movimentacoes: MovimentacaoCaixa[];
  equipe: MembroEquipe[];
  margemSeguranca: number;
  byobSync?: ByobSyncConfig;
}

export interface TotaisFinanceiros {
  totalRevistas: number;
  entregues: number;
  custoEditoraBruto: number;
  descontoEditoraPercent: number;
  custoEditora: number;
  arrecadadoTotal: number;
  arrecadadoPix: number;
  arrecadadoDinheiro: number;
  pendente: number;
  subsidiado: number;
  saldoLiquido: number;
  ofertasTotal: number;
  entradasRevistas: number;
  saidasRevistas: number;
  saldoCaixaRevistas: number;
  entradasGeral: number;
  saidasGeral: number;
  saldoCaixaGeral: number;
  entradasExtras: number;
  saidasExtras: number;
  saldoTotalConsolidado: number;
}

export interface ResumoCompraItem {
  catalogoId: string;
  classe: string;
  edicao: EdicaoRevista;
  quantidadePedida: number;
  extras: number;
  quantidadeTotal: number;
  precoCustoUnitario: number;
  custoTotal: number;
}

export interface RevistaPendenteEntrega {
  pedidoId: string;
  itemId: string;
  responsavelNome: string;
  classe: string;
  edicao: string;
  quantidade: number;
  paraQuem?: string;
}

export interface TermometroClasse {
  classeNome: string;
  matriculados: number;
  domingosRegistrados: number;
  mediaPresenca: number;
}

export interface AlertaEvasao {
  pessoa: Pessoa;
  classeNome: string;
  faltasConsecutivas: number;
  whatsappEfetivo: string;
  responsavelNome?: string;
}

export interface VisitanteConversao {
  pessoa: Pessoa;
  classeNome: string;
  presencas: number;
}

export interface RelatorioClasseDomingo {
  classeId: string;
  classeNome: string;
  matriculados: number;
  presentes: number;
  justificados: number;
  ausentes: number;
  visitantes: number;
  naoMatriculados: number;
  biblias: number;
  revistas: number;
  oferta: number;
}

export interface RelatorioDominical {
  dataDomingo: string;
  totalMatriculados: number;
  presentes: number;
  justificados: number;
  ausentes: number;
  visitantesPresentes: number;
  naoMatriculadosPresentes: number;
  percentualPresenca: number;
  biblias: number;
  revistas: number;
  ofertasTotal: number;
  porClasse: RelatorioClasseDomingo[];
}

export interface MicroPacoteEntrega {
  pedidoId: string;
  itemId: string;
  entregue: boolean;
  atualizadoEm: string;
}

export interface MicroPacoteDomingo {
  tipo: 'openebd-micro-pacote';
  schemaVersion: number;
  exportadoEm: string;
  trimestreId: string;
  /** Ausente em pacotes de versões anteriores. */
  trimestre?: Trimestre;
  dataDomingo: string;
  classeId?: string;
  classes: ClasseEBD[];
  pessoas: Pessoa[];
  chamadas: ChamadaRegistro[];
  ofertas: OfertaDomingo[];
  entregas: MicroPacoteEntrega[];
}
