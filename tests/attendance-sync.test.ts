import { describe, expect, it } from 'vitest';
import {
  createEmptyState,
  createId,
  criarCatalogoItem,
  criarPedido,
  criarTrimestre,
} from '../src/domain/business.ts';
import {
  aplicarMatriculasDePedidos,
  calcularRelatorioDominical,
  calcularTermometroClasse,
  criarClasse,
  criarPessoa,
  detectarAlertasEvasao,
  detectarVisitantesParaConversao,
  encontrarPendenciasMatriculaTrimestre,
  gerarTextoRelatorioDominical,
  getRevistasPendentesParaPessoa,
  upsertChamada,
} from '../src/domain/attendance.ts';
import {
  exportarMicroPacoteDomingo,
  importarEMesclarPacote,
} from '../src/domain/sync.ts';

function buildAttendanceFixture() {
  const state = createEmptyState();
  state.igreja = {
    nome: 'Igreja Teste',
    chavePix: 'pix@teste.org',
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

  const clsAdultos = criarClasse({ nome: 'Adultos' });
  const clsJovens = criarClasse({ nome: 'Jovens' });

  const pai = criarPessoa({
    nome: 'João Pai',
    whatsapp: '11988881111',
    classeId: clsAdultos.id,
    papel: 'aluno',
  });
  const filho = criarPessoa({
    nome: 'Pedro Filho',
    whatsapp: '',
    classeId: clsJovens.id,
    papel: 'aluno',
    responsavelFinanceiroId: pai.id,
  });
  const faltoso = criarPessoa({
    nome: 'Carlos Faltoso',
    whatsapp: '11977772222',
    classeId: clsJovens.id,
    papel: 'aluno',
  });
  const visitante = criarPessoa({
    nome: 'Visitante Lucas',
    whatsapp: '11966663333',
    classeId: clsJovens.id,
    papel: 'visitante',
  });

  const catJovens = criarCatalogoItem({
    trimestreId: tri.id,
    classe: 'Jovens',
    edicao: 'Aluno',
    precoCusto: 10,
    precoVenda: 12,
  });

  const pedidoPai = criarPedido({
    trimestre: tri,
    responsavelId: pai.id,
    responsavelNome: pai.nome,
    responsavelWhatsapp: pai.whatsapp,
    formaPagamento: 'PIX',
    itens: [{ catalogo: catJovens, quantidade: 1, pessoaId: filho.id, paraQuem: filho.nome }],
    criadoEm: '2026-12-10T10:00:00.000Z',
  });

  state.trimestres.push(tri);
  state.classes.push(clsAdultos, clsJovens);
  state.pessoas.push(pai, filho, faltoso, visitante);
  state.catalogo.push(catJovens);
  state.pedidos.push(pedidoPai);

  return { state, tri, clsAdultos, clsJovens, pai, filho, faltoso, visitante, pedidoPai };
}

describe('Attendance, Intelligence & Sync LWW', () => {
  it('detecta revista pendente de entrega para dependente na chamada', () => {
    const { state, tri, filho, pai } = buildAttendanceFixture();
    const pendFilho = getRevistasPendentesParaPessoa(state, tri.id, filho.id);
    expect(pendFilho).toHaveLength(1);
    expect(pendFilho[0]!.classe).toBe('Jovens');

    const pendPai = getRevistasPendentesParaPessoa(state, tri.id, pai.id);
    expect(pendPai).toHaveLength(0);
  });

  it('calcula termômetro, alertas de evasão (3 faltas), conversão de visitante e relatório', () => {
    const { state, tri, clsJovens, filho, faltoso, visitante } = buildAttendanceFixture();

    for (const dom of ['2027-01-10', '2027-01-17', '2027-01-24']) {
      state.chamadas = upsertChamada(state.chamadas, {
        trimestreId: tri.id,
        dataDomingo: dom,
        classeId: clsJovens.id,
        pessoaId: filho.id,
        presente: true,
        trouxeBiblia: true,
        trouxeRevista: true,
      });
      state.chamadas = upsertChamada(state.chamadas, {
        trimestreId: tri.id,
        dataDomingo: dom,
        classeId: clsJovens.id,
        pessoaId: faltoso.id,
        presente: false,
        trouxeBiblia: false,
        trouxeRevista: false,
      });
    }

    for (const dom of ['2027-01-17', '2027-01-24']) {
      state.chamadas = upsertChamada(state.chamadas, {
        trimestreId: tri.id,
        dataDomingo: dom,
        classeId: clsJovens.id,
        pessoaId: visitante.id,
        presente: true,
        trouxeBiblia: false,
        trouxeRevista: false,
      });
    }

    state.ofertas.push({
      id: createId(),
      trimestreId: tri.id,
      dataDomingo: '2027-01-24',
      classeId: clsJovens.id,
      valor: 25.5,
      updatedAt: new Date().toISOString(),
    });

    const termo = calcularTermometroClasse(state, 'Jovens', tri.id);
    expect(termo.matriculados).toBe(2);
    expect(termo.domingosRegistrados).toBe(3);
    expect(termo.mediaPresenca).toBe(1.7); // (3 + 2) / 3 = 1.666 -> 1.7

    const evasao = detectarAlertasEvasao(state, tri.id, 3);
    expect(evasao).toHaveLength(1);
    expect(evasao[0]!.pessoa.id).toBe(faltoso.id);

    const conv = detectarVisitantesParaConversao(state, 2);
    expect(conv).toHaveLength(1);
    expect(conv[0]!.pessoa.id).toBe(visitante.id);

    const rel = calcularRelatorioDominical(state, tri.id, '2027-01-24');
    expect(rel.totalMatriculados).toBe(3); // pai + filho + faltoso
    expect(rel.presentes).toBe(1); // filho
    expect(rel.visitantesPresentes).toBe(1);
    expect(rel.ofertasTotal).toBe(25.5);

    const txt = gerarTextoRelatorioDominical(rel, state.igreja.nome, tri.nome);
    expect(txt).toContain('Relatório Dominical EBD');
    expect(txt).toContain('R$ 25,50');
  });

  it('exporta e mescla micro-pacote de domingo por LWW sem duplicar nem ressuscitar deletados', () => {
    const { state: secretariaState, tri, clsJovens, filho, pedidoPai } = buildAttendanceFixture();

    // Celular do professor clona o estado, registra chamada, novo visitante e entrega revista
    const profState = structuredClone(secretariaState);
    const novoVis = criarPessoa({
      nome: 'Visitante Novo Offline',
      whatsapp: '11912345678',
      classeId: clsJovens.id,
      papel: 'visitante',
    });
    profState.pessoas.push(novoVis);
    profState.chamadas = upsertChamada(profState.chamadas, {
      trimestreId: tri.id,
      dataDomingo: '2027-01-31',
      classeId: clsJovens.id,
      pessoaId: filho.id,
      presente: true,
      trouxeBiblia: true,
      trouxeRevista: true,
    });
    profState.pedidos[0]!.itens[0]!.entregue = true;

    const pacoteJson = exportarMicroPacoteDomingo(
      profState,
      tri.id,
      '2027-01-31',
      clsJovens.id,
    );

    // Secretaria deletou filho com timestamp futuro -> LWW deve respeitar o delete
    const futuro = new Date(Date.now() + 60000).toISOString();
    secretariaState.pessoas = secretariaState.pessoas.map((p) =>
      p.id === filho.id ? { ...p, ativo: false, deletedAt: futuro, updatedAt: futuro } : p,
    );

    const res = importarEMesclarPacote(secretariaState, pacoteJson);
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.resumo.entregasAplicadas).toBe(1);
      expect(res.state.pessoas.some((p) => p.id === novoVis.id)).toBe(true);
      expect(res.state.chamadas).toHaveLength(1);
      const filhoMesclado = res.state.pessoas.find((p) => p.id === filho.id);
      expect(filhoMesclado?.deletedAt).toBe(futuro);
      const pedMesclado = res.state.pedidos.find((p) => p.id === pedidoPai.id);
      expect(pedMesclado?.itens[0]!.entregue).toBe(true);
    }
  });

  it('falta justificada evita falso alerta de evasão e separa justificados de ausentes no relatório', () => {
    const { state, tri, clsJovens, filho, faltoso } = buildAttendanceFixture();

    state.chamadas = upsertChamada(state.chamadas, {
      trimestreId: tri.id,
      dataDomingo: '2027-01-10',
      classeId: clsJovens.id,
      pessoaId: faltoso.id,
      presente: false,
      trouxeBiblia: false,
      trouxeRevista: false,
    });
    state.chamadas = upsertChamada(state.chamadas, {
      trimestreId: tri.id,
      dataDomingo: '2027-01-17',
      classeId: clsJovens.id,
      pessoaId: faltoso.id,
      presente: false,
      trouxeBiblia: false,
      trouxeRevista: false,
      justificado: true,
      justificativa: 'Viagem',
    });
    state.chamadas = upsertChamada(state.chamadas, {
      trimestreId: tri.id,
      dataDomingo: '2027-01-24',
      classeId: clsJovens.id,
      pessoaId: faltoso.id,
      presente: false,
      trouxeBiblia: false,
      trouxeRevista: false,
    });
    state.chamadas = upsertChamada(state.chamadas, {
      trimestreId: tri.id,
      dataDomingo: '2027-01-24',
      classeId: clsJovens.id,
      pessoaId: filho.id,
      presente: true,
      trouxeBiblia: true,
      trouxeRevista: true,
    });

    const evasao = detectarAlertasEvasao(state, tri.id, 3);
    expect(evasao).toHaveLength(0);

    const rel = calcularRelatorioDominical(state, tri.id, '2027-01-17');
    expect(rel.justificados).toBe(1);
    expect(rel.ausentes).toBe(2); // pai + filho sem presença, faltoso justificado

    const txt = gerarTextoRelatorioDominical(rel, state.igreja.nome, tri.nome);
    expect(txt).toContain('Justificados: *1*');
  });

  it('contabiliza membros não matriculados separadamente no relatório dominical', () => {
    const { state, tri, clsAdultos } = buildAttendanceFixture();
    const naoMat = criarPessoa({
      nome: 'Marcos Vinícius',
      whatsapp: '11977776666',
      classeId: clsAdultos.id,
      papel: 'nao_matriculado',
    });
    state.pessoas.push(naoMat);
    state.chamadas = upsertChamada(state.chamadas, {
      trimestreId: tri.id,
      dataDomingo: '2027-02-28',
      classeId: clsAdultos.id,
      pessoaId: naoMat.id,
      presente: true,
      trouxeBiblia: true,
      trouxeRevista: false,
    });

    const rel = calcularRelatorioDominical(state, tri.id, '2027-02-28');
    expect(rel.naoMatriculadosPresentes).toBe(1);
    expect(rel.visitantesPresentes).toBe(0);
    expect(rel.totalMatriculados).toBe(3); // não entra na conta de matriculados
    const adultosRel = rel.porClasse.find((c) => c.classeId === clsAdultos.id);
    expect(adultosRel?.naoMatriculados).toBe(1);

    const txt = gerarTextoRelatorioDominical(rel, state.igreja.nome, tri.nome);
    expect(txt).toContain('Não matriculados: *1*');
    expect(txt).toContain('+1 não mat.');
  });

  it('detecta compradores sem matrícula e matricula em lote na turma correspondente', () => {
    const { state, tri } = buildAttendanceFixture();
    const catAdultos = {
      id: createId('cat'),
      trimestreId: tri.id,
      classe: 'Adultos',
      edicao: 'Aluno',
      precoCusto: 8,
      precoVenda: 12,
      ativo: true,
      createdAt: new Date().toISOString(),
    };
    state.catalogo.push(catAdultos);

    const pedidoAvulso = criarPedido({
      trimestre: tri,
      responsavelNome: 'Albetisa Silva',
      responsavelWhatsapp: '11988881111',
      formaPagamento: 'PIX',
      itens: [{ catalogo: catAdultos, quantidade: 1 }],
    });
    state.pedidos.push(pedidoAvulso);

    const pendencias = encontrarPendenciasMatriculaTrimestre(state, tri.id);
    expect(pendencias).toHaveLength(1);
    expect(pendencias[0]!.nome).toBe('Albetisa Silva');
    expect(pendencias[0]!.classeNome).toBe('Adultos');

    const atualizado = aplicarMatriculasDePedidos(state, pendencias);
    const novaPessoa = atualizado.pessoas.find((p) => p.nome === 'Albetisa Silva');
    expect(novaPessoa).toBeDefined();
    expect(novaPessoa?.papel).toBe('aluno');

    // Após matricular, não deve mais constar como pendente
    expect(encontrarPendenciasMatriculaTrimestre(atualizado, tri.id)).toHaveLength(0);
  });

  it('vincula professor a outra turma que leciona mantendo classe de membro', () => {
    const { clsAdultos, clsJovens } = buildAttendanceFixture();

    const profOutraTurma = criarPessoa({
      nome: 'Pr. Leandro',
      whatsapp: '11966665555',
      classeId: clsAdultos.id,
      classeLecionaId: clsJovens.id,
      papel: 'professor',
    });
    expect(profOutraTurma.classeId).toBe(clsAdultos.id);
    expect(profOutraTurma.classeLecionaId).toBe(clsJovens.id);

    const profMesmaTurma = criarPessoa({
      nome: 'Prof. Carlos',
      whatsapp: '11955554444',
      classeId: clsAdultos.id,
      classeLecionaId: clsAdultos.id,
      papel: 'professor',
    });
    expect(profMesmaTurma.classeLecionaId).toBeUndefined();

    const alunoComCampo = criarPessoa({
      nome: 'João',
      whatsapp: '',
      classeId: clsAdultos.id,
      classeLecionaId: clsJovens.id,
      papel: 'aluno',
    });
    expect(alunoComCampo.classeLecionaId).toBeUndefined();
  });

  it('mescla dados da igreja em aparelho novo e inclui professor via classeLecionaId no micro-pacote', () => {
    const { state, tri, clsAdultos, clsJovens } = buildAttendanceFixture();
    state.igreja = {
      nome: 'AD Parque Pavan',
      chavePix: 'pix@adpavan.org',
      whatsappSecretaria: '11999990000',
      pinSecretaria: '1234',
    };
    const profJovens = criarPessoa({
      nome: 'Raquel Gomes',
      whatsapp: '11988887777',
      classeId: clsAdultos.id,
      classeLecionaId: clsJovens.id,
      papel: 'professor',
    });
    state.pessoas.push(profJovens);

    // 1. Micro-pacote de Jovens deve incluir a professora de Adultos que leciona em Jovens
    const microRaw = exportarMicroPacoteDomingo(state, tri.id, '2027-01-10', clsJovens.id);
    const microParsed = JSON.parse(microRaw) as { pessoas: Array<{ id: string }> };
    expect(microParsed.pessoas.some((p) => p.id === profJovens.id)).toBe(true);

    // 2. Sync completo em aparelho vazio deve trazer os dados da igreja (PIX, nome, PIN)
    const aparelhoVazio = createEmptyState();
    const res = importarEMesclarPacote(aparelhoVazio, JSON.stringify(state));
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.state.igreja.nome).toBe('AD Parque Pavan');
      expect(res.state.igreja.chavePix).toBe('pix@adpavan.org');
      expect(res.state.igreja.whatsappSecretaria).toBe('11999990000');
      expect(res.state.igreja.pinSecretaria).toBe('1234');
    }
  });
});
