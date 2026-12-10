import { describe, expect, it } from 'vitest';
import {
  createEmptyState,
  criarPedido,
  criarTrimestre,
  gerarCatalogoPadrao,
} from '../src/domain/business.ts';
import { criarPessoa, gerarClassesPadrao } from '../src/domain/attendance.ts';
import { gerarHtmlRelatorioTrimestral } from '../src/domain/report.ts';

describe('Relatório Trimestral PDF/HTML', () => {
  it('gera HTML completo com frequência por turma, caixas separados e escape seguro', () => {
    const state = createEmptyState();
    state.igreja.nome = 'Igreja <Batista> & Esperança';

    const tri = criarTrimestre({
      nome: '1º Trimestre 2027',
      ano: 2027,
      numero: 1,
      dataLimitePedido: '2027-01-03',
      dataPrevisaoChegada: '2027-01-10',
      dataInicioAulas: '2027-01-17',
      ativo: true,
    });
    const classes = gerarClassesPadrao();
    const adultos = classes.find((c) => c.nome === 'Adultos')!;
    const aluno = criarPessoa({
      nome: 'João Silva',
      whatsapp: '11999998888',
      classeId: adultos.id,
      papel: 'aluno',
    });
    const catalogo = gerarCatalogoPadrao(tri.id);
    const rev = catalogo.find((c) => c.classe === 'Adultos' && c.edicao === 'Aluno')!;
    const ped = criarPedido({
      trimestre: tri,
      responsavelId: aluno.id,
      responsavelNome: aluno.nome,
      responsavelWhatsapp: aluno.whatsapp,
      formaPagamento: 'PIX',
      statusPagamento: 'Pago',
      itens: [{ catalogo: rev, quantidade: 1, pessoaId: aluno.id }],
    });

    state.trimestres = [tri];
    state.classes = classes;
    state.pessoas = [aluno];
    state.catalogo = catalogo;
    state.pedidos = [ped];
    state.chamadas = [
      {
        id: 'ch1',
        trimestreId: tri.id,
        dataDomingo: '2027-01-17',
        classeId: adultos.id,
        pessoaId: aluno.id,
        presente: true,
        trouxeBiblia: true,
        trouxeRevista: true,
        updatedAt: new Date().toISOString(),
      },
    ];
    state.ofertas = [
      {
        id: 'of1',
        trimestreId: tri.id,
        dataDomingo: '2027-01-17',
        classeId: adultos.id,
        valor: 50,
        updatedAt: new Date().toISOString(),
      },
    ];

    const html = gerarHtmlRelatorioTrimestral(state, tri);
    expect(html).toContain('Igreja &lt;Batista&gt; &amp; Esperança');
    expect(html).toContain('1º Trimestre 2027');
    expect(html).toContain('Frequência e Ofertas por Turma');
    expect(html).toContain('Prestação de Contas Financeira');
    expect(html).toContain('Caixa de Revistas');
    expect(html).toContain('Caixa Geral (Ofertas da EBD)');
    expect(html).toContain('Secretaria da EBD');
  });
});
