import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  createEmptyState,
  criarCatalogoItem,
  criarTrimestre,
} from '../src/domain/business.ts';
import { criarClasse, criarPessoa } from '../src/domain/attendance.ts';
import {
  analisarPlanilhaPedidos,
  analisarPlanilhaPessoas,
  aplicarImportacaoPedidos,
  aplicarImportacaoPessoas,
  lerLinhasPlanilha,
} from '../src/domain/excel.ts';

function toXlsxArrayBuffer(rows: Record<string, unknown>[]): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Planilha');
  const raw = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return raw;
}

describe('Excel (.xlsx/.csv) — Importação em massa', () => {
  it('importa pessoas sem duplicar, cria turmas novas e resolve professor de outra turma e responsável financeiro', () => {
    const state = createEmptyState();
    const clsAdultos = criarClasse({ nome: 'Adultos', ativo: true });
    const jaExiste = criarPessoa({
      nome: 'João Existente',
      whatsapp: '11911110000',
      classeId: clsAdultos.id,
      papel: 'aluno',
    });
    state.classes.push(clsAdultos);
    state.pessoas.push(jaExiste);

    const buf = toXlsxArrayBuffer([
      {
        'Nome Completo': 'João Existente',
        WhatsApp: '11911110000',
        Classe: 'Adultos',
        Papel: 'Aluno',
      },
      {
        'Nome Completo': 'Maria Silva',
        WhatsApp: '(11) 99999-1111',
        Classe: 'Adultos',
        Papel: 'Aluno',
      },
      {
        'Nome Completo': 'Lucas Silva',
        WhatsApp: '',
        Classe: 'Adolescentes',
        Papel: 'Aluno',
        'Responsável Financeiro': 'Maria Silva',
      },
      {
        'Nome Completo': 'Raquel Gomes',
        WhatsApp: '11988882222',
        Classe: 'Adultos',
        Papel: 'Professor',
        'Turma que leciona': 'Primário',
      },
    ]);

    const rows = lerLinhasPlanilha(buf);
    const previa = analisarPlanilhaPessoas(state, rows);
    expect(previa.novasPessoas).toBe(3);
    expect(previa.duplicadas).toBe(1);
    expect(previa.turmasNovas).toEqual(['Adolescentes', 'Primário']);

    const atualizado = aplicarImportacaoPessoas(state, previa);
    expect(atualizado.pessoas).toHaveLength(4);
    expect(atualizado.classes).toHaveLength(3);

    const maria = atualizado.pessoas.find((p) => p.nome === 'Maria Silva')!;
    const lucas = atualizado.pessoas.find((p) => p.nome === 'Lucas Silva')!;
    const raquel = atualizado.pessoas.find((p) => p.nome === 'Raquel Gomes')!;
    const clsPrimario = atualizado.classes.find((c) => c.nome === 'Primário')!;

    expect(lucas.responsavelFinanceiroId).toBe(maria.id);
    expect(raquel.classeId).toBe(clsAdultos.id);
    expect(raquel.classeLecionaId).toBe(clsPrimario.id);
  });

  it('agrupa linhas do mesmo responsável em 1 pedido familiar usando preços do catálogo do trimestre', () => {
    const state = createEmptyState();
    const tri = criarTrimestre({
      nome: '1º Trimestre 2027',
      ano: 2027,
      numero: 1,
      dataLimitePedido: '2026-12-13',
      dataPrevisaoChegada: '2026-12-27',
      dataInicioAulas: '2027-01-03',
      ativo: true,
    });
    const catAdultos = criarCatalogoItem({
      trimestreId: tri.id,
      classe: 'Adultos',
      edicao: 'Aluno',
      precoCusto: 9,
      precoVenda: 12,
    });
    const catPrimario = criarCatalogoItem({
      trimestreId: tri.id,
      classe: 'Primário',
      edicao: 'Mestre',
      precoCusto: 14,
      precoVenda: 18,
    });
    state.trimestres.push(tri);
    state.catalogo.push(catAdultos, catPrimario);

    const buf = toXlsxArrayBuffer([
      {
        Responsável: 'Maria Silva',
        WhatsApp: '11999991111',
        Classe: 'Adultos',
        Edição: 'Aluno',
        Quantidade: 2,
        'Para quem': 'Maria e José',
        Pagamento: 'PIX',
        Status: 'Pago',
      },
      {
        Responsável: 'Maria Silva',
        WhatsApp: '11999991111',
        Classe: 'Primário',
        Edição: 'Mestre',
        Quantidade: 1,
        'Para quem': 'Raquel',
        Pagamento: 'PIX',
        Status: 'Pago',
      },
      {
        Responsável: 'Pedro',
        Classe: 'Inexistente',
        Edição: 'Aluno',
        Quantidade: 1,
      },
    ]);

    const rows = lerLinhasPlanilha(buf);
    const previa = analisarPlanilhaPedidos(state, tri.id, rows);
    expect(previa.itensValidos).toBe(2);
    expect(previa.pedidosAgrupados).toBe(1);
    expect(previa.invalidas).toBe(1);
    expect(previa.valorTotalEstimado).toBe(42); // 2*12 + 1*18

    const atualizado = aplicarImportacaoPedidos(state, tri, previa);
    expect(atualizado.pedidos).toHaveLength(1);
    expect(atualizado.pedidos[0]!.itens).toHaveLength(2);
    expect(atualizado.pedidos[0]!.statusPagamento).toBe('Pago');
  });
});
