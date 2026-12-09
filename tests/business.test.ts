import { describe, expect, it } from 'vitest';
import {
  CATALOGO_PADRAO_CBAD,
  agruparCompraLivraria,
  buildWhatsAppUrl,
  calcularDatasTrimestre,
  calcularTotais,
  calcularValorPedido,
  createEmptyState,
  criarCatalogoItem,
  criarMovimentacaoCaixa,
  criarPedido,
  criarTrimestre,
  diasAteDataLimite,
  exportJSON,
  gerarCatalogoPadrao,
  gerarMensagemWhatsApp,
  gerarTextoCompraLivraria,
  gerarTextoPrestacaoContas,
  gerarTrimestresDoAno,
  importJSON,
  isCatalogoAtivo,
  isPedidoTardio,
  isPedidoTotalmenteEntregue,
  virarTrimestre,
} from '../src/domain/business.ts';
import {
  decodificarConvite,
  gerarLinkConvite,
  gerarMensagemWhatsAppConvite,
} from '../src/domain/invite.ts';
import { normalizarTursoHttpUrl } from '../src/domain/turso.ts';
import {
  extrairCodigoOAuthDeUrl,
  gerarPkcePair,
} from '../src/domain/googleDrive.ts';
import { compararSemver } from '../src/utils/updater.ts';

function buildFixture() {
  const state = createEmptyState();
  state.igreja = {
    nome: 'Igreja Central',
    chavePix: 'pix@igrejacentral.org',
    whatsappSecretaria: '11999990000',
  };

  const tri = criarTrimestre({
    nome: '1º Trimestre 2027',
    ano: 2027,
    numero: 1,
    dataLimitePedido: '2026-12-20',
    dataPrevisaoChegada: '2027-01-03',
    dataInicioAulas: '2027-01-10',
    ativo: true,
  });

  const catAdultos = criarCatalogoItem({
    trimestreId: tri.id,
    classe: 'Adultos',
    edicao: 'Aluno',
    precoCusto: 10,
    precoVenda: 15,
  });
  const catJovens = criarCatalogoItem({
    trimestreId: tri.id,
    classe: 'Jovens',
    edicao: 'Professor',
    precoCusto: 14,
    precoVenda: 20,
  });

  state.trimestres.push(tri);
  state.catalogo.push(catAdultos, catJovens);

  return { state, tri, catAdultos, catJovens };
}

describe('OpenEBD Domain Business Rules', () => {
  it('calcula totais separando PIX, Dinheiro, Pendente, Subsidiado e Entregas', () => {
    const { state, tri, catAdultos, catJovens } = buildFixture();

    const p1 = criarPedido({
      trimestre: tri,
      responsavelNome: 'Maria Silva',
      responsavelWhatsapp: '(11) 98888-1111',
      formaPagamento: 'PIX',
      statusPagamento: 'Pago',
      itens: [{ catalogo: catAdultos, quantidade: 2, paraQuem: 'Maria e João' }],
      criadoEm: '2026-12-10T10:00:00.000Z',
    });
    p1.itens[0]!.entregue = true;

    const p2 = criarPedido({
      trimestre: tri,
      responsavelNome: 'Carlos Souza',
      responsavelWhatsapp: '11977772222',
      formaPagamento: 'Dinheiro',
      statusPagamento: 'Pago',
      itens: [{ catalogo: catJovens, quantidade: 1 }],
      criadoEm: '2026-12-10T10:00:00.000Z',
    });

    const p3 = criarPedido({
      trimestre: tri,
      responsavelNome: 'Ana Costa',
      responsavelWhatsapp: '11966663333',
      formaPagamento: 'Subsidiado',
      itens: [{ catalogo: catAdultos, quantidade: 1 }],
      criadoEm: '2026-12-10T10:00:00.000Z',
    });

    const p4 = criarPedido({
      trimestre: tri,
      responsavelNome: 'Pedro Lima',
      responsavelWhatsapp: '11955554444',
      formaPagamento: 'PIX',
      statusPagamento: 'Pendente',
      itens: [{ catalogo: catAdultos, quantidade: 1 }],
      criadoEm: '2026-12-10T10:00:00.000Z',
    });

    state.pedidos.push(p1, p2, p3, p4);

    const totais = calcularTotais(state, tri.id);
    expect(totais.totalRevistas).toBe(5);
    expect(totais.entregues).toBe(2);
    expect(totais.custoEditora).toBe(4 * 10 + 1 * 14); // 54
    expect(totais.arrecadadoPix).toBe(30); // 2 * 15
    expect(totais.arrecadadoDinheiro).toBe(20); // 1 * 20
    expect(totais.arrecadadoTotal).toBe(50);
    expect(totais.pendente).toBe(15);
    expect(totais.subsidiado).toBe(15);
    expect(totais.saldoLiquido).toBe(-4);
    expect(calcularValorPedido(p1)).toBe(30);
    expect(isPedidoTotalmenteEntregue(p1)).toBe(true);
    expect(isPedidoTotalmenteEntregue(p2)).toBe(false);
  });

  it('marca pedido como tardio após dataLimitePedido e calcula dias restantes', () => {
    expect(isPedidoTardio('2026-12-21T08:00:00.000Z', '2026-12-20')).toBe(true);
    expect(isPedidoTardio('2026-12-20T12:00:00.000Z', '2026-12-20')).toBe(false);

    const dias = diasAteDataLimite('2026-12-20', new Date(2026, 11, 15));
    expect(dias).toBe(5);
  });

  it('agrupa compra consolidada com margem de segurança e gera texto WhatsApp', () => {
    const { state, tri, catAdultos, catJovens } = buildFixture();
    state.pedidos.push(
      criarPedido({
        trimestre: tri,
        responsavelNome: 'Família A',
        responsavelWhatsapp: '11999991111',
        formaPagamento: 'PIX',
        itens: [
          { catalogo: catAdultos, quantidade: 3 },
          { catalogo: catJovens, quantidade: 1 },
        ],
        criadoEm: '2026-12-10T10:00:00.000Z',
      }),
    );

    const compra = agruparCompraLivraria(state, tri.id, 2);
    expect(compra).toHaveLength(2);
    expect(compra[0]!.quantidadePedida).toBe(3);
    expect(compra[0]!.quantidadeTotal).toBe(5);
    expect(compra[0]!.custoTotal).toBe(50);

    const texto = gerarTextoCompraLivraria(tri.nome, state.igreja.nome, compra);
    expect(texto).toContain('Adultos (Aluno): *5x*');
    expect(texto).toContain('3 pedidos + 2 extras');
  });

  it('executa virada de trimestre clonando catálogo e zerando pagamento/entrega dos pedidos', () => {
    const { state, tri, catAdultos } = buildFixture();
    const ped = criarPedido({
      trimestre: tri,
      responsavelNome: 'João Recorrente',
      responsavelWhatsapp: '11944445555',
      formaPagamento: 'PIX',
      statusPagamento: 'Pago',
      itens: [{ catalogo: catAdultos, quantidade: 2 }],
      criadoEm: '2026-12-10T10:00:00.000Z',
    });
    ped.itens[0]!.entregue = true;
    state.pedidos.push(ped);

    const novoState = virarTrimestre(
      state,
      {
        nome: '2º Trimestre 2027',
        ano: 2027,
        numero: 2,
        dataLimitePedido: '2027-03-20',
        dataPrevisaoChegada: '2027-04-01',
        dataInicioAulas: '2027-04-04',
      },
      {
        origemTrimestreId: tri.id,
        clonarCatalogo: true,
        importarPedidosRecorrentes: true,
      },
    );

    expect(novoState.trimestres).toHaveLength(2);
    expect(novoState.trimestres.find((t) => t.id === tri.id)?.ativo).toBe(false);
    const triNovo = novoState.trimestres.find((t) => t.ativo);
    expect(triNovo?.nome).toBe('2º Trimestre 2027');

    const pedidosNovos = novoState.pedidos.filter((p) => p.trimestreId === triNovo?.id);
    expect(pedidosNovos).toHaveLength(1);
    expect(pedidosNovos[0]!.statusPagamento).toBe('Pendente');
    expect(pedidosNovos[0]!.itens[0]!.entregue).toBe(false);
  });

  it('gera mensagens de WhatsApp e URL wa.me válidas', () => {
    const { state, tri, catAdultos } = buildFixture();
    const ped = criarPedido({
      trimestre: tri,
      responsavelNome: 'Lucas',
      responsavelWhatsapp: '(11) 91234-5678',
      formaPagamento: 'PIX',
      itens: [{ catalogo: catAdultos, quantidade: 1 }],
      criadoEm: '2026-12-10T10:00:00.000Z',
    });

    const msg = gerarMensagemWhatsApp('cobranca', ped, tri, state.igreja);
    expect(msg).toContain('pix@igrejacentral.org');
    expect(msg).toContain('20/12/2026');

    const url = buildWhatsAppUrl(ped.responsavelWhatsapp, msg);
    expect(url.startsWith('https://wa.me/5511912345678?text=')).toBe(true);
  });

  it('faz roundtrip de exportJSON e importJSON com validação', () => {
    const { state } = buildFixture();
    const raw = exportJSON(state);
    const res = importJSON(raw);
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.state.igreja.nome).toBe('Igreja Central');
      expect(res.state.trimestres).toHaveLength(1);
    }

    const invalid = importJSON('{"foo": "bar"}');
    expect(invalid.success).toBe(false);
  });

  it('permite inserir trimestre anterior sem desativar o trimestre atual', () => {
    const { state, tri } = buildFixture();
    const atualizado = virarTrimestre(
      state,
      {
        nome: '4º Trimestre 2026',
        ano: 2026,
        numero: 4,
        dataLimitePedido: '2026-09-20',
        dataPrevisaoChegada: '2026-10-01',
        dataInicioAulas: '2026-10-04',
      },
      {
        origemTrimestreId: tri.id,
        clonarCatalogo: true,
        importarPedidosRecorrentes: false,
        ativarNovo: false,
      },
    );

    expect(atualizado.trimestres).toHaveLength(2);
    expect(atualizado.trimestres.find((t) => t.id === tri.id)?.ativo).toBe(true);
    expect(atualizado.trimestres.find((t) => t.nome === '4º Trimestre 2026')?.ativo).toBe(false);
  });

  it('gera catálogo padrão CBAD com 33 itens sem duplicar e respeita flag ativo', () => {
    const tri = criarTrimestre({
      nome: '1º Trimestre 2027',
      ano: 2027,
      numero: 1,
      dataLimitePedido: '2026-12-20',
      dataPrevisaoChegada: '2027-01-03',
      dataInicioAulas: '2027-01-10',
      ativo: true,
    });

    const itens = gerarCatalogoPadrao(tri.id);
    expect(itens).toHaveLength(CATALOGO_PADRAO_CBAD.length);
    expect(itens).toHaveLength(33);
    expect(itens.every((i) => isCatalogoAtivo(i))).toBe(true);

    const repetidos = gerarCatalogoPadrao(tri.id, itens);
    expect(repetidos).toHaveLength(0);

    itens[0]!.ativo = false;
    expect(isCatalogoAtivo(itens[0]!)).toBe(false);
  });

  it('gera UUID v4 válido e suporta pagamento Parcial, Cancelado e desconto da editora', () => {
    const { state, tri, catAdultos } = buildFixture();
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    expect(tri.id).toMatch(uuidRegex);

    tri.descontoEditoraPercent = 20;

    const pedParcial = criarPedido({
      trimestre: tri,
      responsavelNome: 'Marcos',
      responsavelWhatsapp: '11911112222',
      formaPagamento: 'PIX',
      statusPagamento: 'Parcial',
      valorPago: 10,
      itens: [{ catalogo: catAdultos, quantidade: 2 }], // venda 30, custo bruto 20
      criadoEm: '2026-12-10T10:00:00.000Z',
    });

    const pedCancelado = criarPedido({
      trimestre: tri,
      responsavelNome: 'Cancelado',
      responsavelWhatsapp: '11933334444',
      formaPagamento: 'PIX',
      statusPagamento: 'Cancelado',
      itens: [{ catalogo: catAdultos, quantidade: 5 }],
      criadoEm: '2026-12-10T10:00:00.000Z',
    });

    state.pedidos.push(pedParcial, pedCancelado);

    const totais = calcularTotais(state, tri.id);
    expect(totais.totalRevistas).toBe(2); // cancelado ignorado
    expect(totais.custoEditoraBruto).toBe(20);
    expect(totais.custoEditora).toBe(16); // 20% desconto aplicado
    expect(totais.arrecadadoPix).toBe(10);
    expect(totais.pendente).toBe(20);
    expect(agruparCompraLivraria(state, tri.id, 0)[0]!.quantidadePedida).toBe(2);

    const textoContas = gerarTextoPrestacaoContas(totais, tri.nome, state.igreja.nome);
    expect(textoContas).toContain('Prestação de Contas EBD');
    expect(textoContas).toContain('Custo Editora (-20%)');
    expect(textoContas).toContain('R$ 16,00');
  });

  it('calcula entradas e saídas separando Caixa de Revistas e Caixa Geral, ignora excluídas e reflete na prestação de contas', () => {
    const { state, tri, catAdultos } = buildFixture();

    const ped = criarPedido({
      trimestre: tri,
      responsavelNome: 'Maria',
      responsavelWhatsapp: '11999998888',
      formaPagamento: 'PIX',
      statusPagamento: 'Pago',
      itens: [{ catalogo: catAdultos, quantidade: 2 }], // venda 30, custo 20 -> saldoLiquido = +10
      criadoEm: '2026-12-10T10:00:00.000Z',
    });
    state.pedidos.push(ped);

    state.ofertas.push({
      id: 'of-1',
      trimestreId: tri.id,
      dataDomingo: '2027-01-10',
      classeId: 'cls-1',
      valor: 40,
      updatedAt: '2027-01-10T12:00:00.000Z',
    });

    const entradaRevistas = criarMovimentacaoCaixa({
      trimestreId: tri.id,
      caixa: 'revistas',
      tipo: 'entrada',
      descricao: 'Doação para revistas subsidiadas',
      categoria: 'Doação p/ Revistas',
      valor: 25,
      data: '2027-01-11',
    });

    const saidaRevistas = criarMovimentacaoCaixa({
      trimestreId: tri.id,
      caixa: 'revistas',
      tipo: 'saida',
      descricao: 'Frete da livraria',
      categoria: 'Frete / Livraria',
      valor: 15,
      data: '2027-01-11',
    });

    const entradaGeral = criarMovimentacaoCaixa({
      trimestreId: tri.id,
      caixa: 'geral',
      tipo: 'entrada',
      descricao: 'Doação para café da manhã',
      categoria: 'Doação',
      valor: 50,
      data: '2027-01-12',
    });

    const saidaGeral = criarMovimentacaoCaixa({
      trimestreId: tri.id,
      caixa: 'geral',
      tipo: 'saida',
      descricao: 'Compra de pão e café',
      categoria: 'Lanche',
      valor: 35,
      data: '2027-01-14',
    });

    const saidaExcluida = criarMovimentacaoCaixa({
      trimestreId: tri.id,
      caixa: 'geral',
      tipo: 'saida',
      descricao: 'Lançamento duplicado',
      valor: 99,
      data: '2027-01-14',
    });
    saidaExcluida.deletedAt = '2027-01-15T10:00:00.000Z';

    state.movimentacoes.push(
      entradaRevistas,
      saidaRevistas,
      entradaGeral,
      saidaGeral,
      saidaExcluida,
    );

    const totais = calcularTotais(state, tri.id);
    expect(totais.saldoLiquido).toBe(10); // 30 - 20
    expect(totais.entradasRevistas).toBe(25);
    expect(totais.saidasRevistas).toBe(15);
    expect(totais.saldoCaixaRevistas).toBe(20); // 10 + 25 - 15
    expect(totais.ofertasTotal).toBe(40);
    expect(totais.entradasGeral).toBe(50);
    expect(totais.saidasGeral).toBe(35);
    expect(totais.saldoCaixaGeral).toBe(55); // 40 + 50 - 35
    expect(totais.saldoTotalConsolidado).toBe(75); // 20 + 55

    const texto = gerarTextoPrestacaoContas(totais, tri.nome, state.igreja.nome);
    expect(texto).toContain('CAIXA DE REVISTAS');
    expect(texto).toContain('Saldo Caixa de Revistas: *R$ 20,00*');
    expect(texto).toContain('Saldo Caixa Geral: *R$ 55,00*');
    expect(texto).toContain('TOTAL CONSOLIDADO EM CAIXA: R$ 75,00');
  });

  it('gera e decodifica convite de equipe mesmo colando mensagem completa do WhatsApp e normaliza URL do Turso', () => {
    const link = gerarLinkConvite({
      v: 1,
      igreja: 'AD Congregação Central',
      nome: 'Prof. João Cláudio',
      cargo: 'professor',
      classeId: 'cls-jovens',
      classeNome: 'Jovens',
      tursoUrl: 'libsql://openebd-central.turso.io',
      tursoToken: 'tok_123',
    });
    expect(link.startsWith('openebd://convite?data=')).toBe(true);

    const msgWhatsapp = gerarMensagemWhatsAppConvite(
      {
        v: 1,
        igreja: 'AD Congregação Central',
        nome: 'Prof. João Cláudio',
        cargo: 'professor',
        classeId: 'cls-jovens',
        classeNome: 'Jovens',
      },
      link,
    );

    const decoded = decodificarConvite(msgWhatsapp);
    expect(decoded.success).toBe(true);
    if (decoded.success) {
      expect(decoded.convite.nome).toBe('Prof. João Cláudio');
      expect(decoded.convite.cargo).toBe('professor');
      expect(decoded.convite.classeId).toBe('cls-jovens');
      expect(decoded.convite.tursoUrl).toBe('libsql://openebd-central.turso.io');
    }

    expect(normalizarTursoHttpUrl('libsql://openebd-central.turso.io/')).toBe(
      'https://openebd-central.turso.io',
    );
  });

  it('gera par PKCE S256 válido e extrai código OAuth de deep links', async () => {
    const pkce = await gerarPkcePair();
    expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(40);
    expect(pkce.codeChallenge.length).toBeGreaterThanOrEqual(40);
    expect(pkce.codeChallenge).not.toBe(pkce.codeVerifier);

    const parsed = extrairCodigoOAuthDeUrl('openebd://auth/callback?code=4/0Axyz&state=abc123');
    expect(parsed).toEqual({ code: '4/0Axyz', state: 'abc123' });

    const parsedAndroid = extrairCodigoOAuthDeUrl(
      'dev.openebd.app:/oauth2redirect?code=4/0And&state=s99',
    );
    expect(parsedAndroid).toEqual({ code: '4/0And', state: 's99' });
  });

  it('compara versões SemVer corretamente para o verificador de atualizações', () => {
    expect(compararSemver('v1.0.1', '1.0.0')).toBeGreaterThan(0);
    expect(compararSemver('v1.1.0', '1.0.9')).toBeGreaterThan(0);
    expect(compararSemver('v2.0.0', '1.9.9')).toBeGreaterThan(0);
    expect(compararSemver('v1.0.0', '1.0.0')).toBe(0);
    expect(compararSemver('v0.9.9', '1.0.0')).toBeLessThan(0);
  });

  it('calcula automaticamente as datas-chave dos 4 trimestres de 2027 sem duplicar', () => {
    const t1 = calcularDatasTrimestre(2027, 1);
    expect(t1.nome).toBe('1º Trimestre 2027');
    expect(t1.dataInicioAulas).toBe('2027-01-03'); // 1º domingo de jan/2027
    expect(t1.dataPrevisaoChegada).toBe('2026-12-27');
    expect(t1.dataLimitePedido).toBe('2026-12-13');

    const todos2027 = gerarTrimestresDoAno(2027);
    expect(todos2027).toHaveLength(4);
    expect(todos2027.map((t) => t.dataInicioAulas)).toEqual([
      '2027-01-03',
      '2027-04-04',
      '2027-07-04',
      '2027-10-03',
    ]);
    expect(todos2027[0]!.ativo).toBe(true);
    expect(todos2027[1]!.ativo).toBe(false);

    // Não duplica trimestres já existentes
    expect(gerarTrimestresDoAno(2027, todos2027)).toHaveLength(0);
  });
});
