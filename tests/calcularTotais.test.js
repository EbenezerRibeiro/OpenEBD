// Teste: calcularTotais
// Cobre custos, arrecadado, pendente, subsidiado, revistas e entregas

import { describe, it, expect } from 'vitest';
import { calcularTotais } from '../src/lib/core-data.js';

describe('calcularTotais', () => {
  it('deve retornar zeros para estado vazio', () => {
    const state = {
      pedidos: [],
      catalogo: [],
      igreja: { nome: 'Teste', chavePix: '' },
      trimestres: [],
      trimestreAtivo: null,
      pessoas: [],
    };
    const result = calcularTotais(state);
    expect(result).toEqual({
      custoEditora: 0,
      arrecadado: 0,
      pendente: 0,
      subsidiado: 0,
      totalRevistas: 0,
      entregues: 0,
    });
  });

  it('deve calcular custoEditora e arrecadado corretamente para pedido pago', () => {
    const state = {
      pedidos: [
        {
          id: 'ped_1',
          responsavelId: 'p_1',
          telefonesResponsavel: ['11999999999'],
          itens: [
            { catalogoId: 'c_1', classe: 'Adultos', edicao: '1', quantidade: 5, paraQuem: 'Alunos' },
          ],
          pagamento: 'Pago',
          entrega: { c_1: true },
        },
      ],
      catalogo: [
        { id: 'c_1', trimestreId: 't_1', classe: 'Adultos', edicao: '1', custoEditora: 15.00, valorAluno: 20.00 },
      ],
      igreja: { nome: 'Teste', chavePix: '' },
      trimestres: [],
      trimestreAtivo: null,
      pessoas: [],
    };
    const result = calcularTotais(state);
    expect(result.custoEditora).toBe(75.00); // 15 * 5
    expect(result.arrecadado).toBe(100.00); // 20 * 5
    expect(result.pendente).toBe(0);
    expect(result.subsidiado).toBe(0);
    expect(result.totalRevistas).toBe(5);
    expect(result.entregues).toBe(5);
  });

  it('deve separar pendente e subsidiado corretamente', () => {
    const state = {
      pedidos: [
        {
          id: 'ped_1',
          responsavelId: 'p_1',
          telefonesResponsavel: ['11999999999'],
          itens: [{ catalogoId: 'c_1', classe: 'Adultos', edicao: '1', quantidade: 3, paraQuem: 'Alunos' }],
          pagamento: 'Pago',
          entrega: {},
        },
        {
          id: 'ped_2',
          responsavelId: 'p_2',
          telefonesResponsavel: ['11988888888'],
          itens: [{ catalogoId: 'c_1', classe: 'Adultos', edicao: '1', quantidade: 2, paraQuem: 'Alunos' }],
          pagamento: 'Pendente',
          entrega: {},
        },
        {
          id: 'ped_3',
          responsavelId: 'p_3',
          telefonesResponsavel: ['11977777777'],
          itens: [{ catalogoId: 'c_1', classe: 'Adultos', edicao: '1', quantidade: 4, paraQuem: 'Alunos' }],
          pagamento: 'Subsidiado',
          entrega: {},
        },
      ],
      catalogo: [
        { id: 'c_1', trimestreId: 't_1', classe: 'Adultos', edicao: '1', custoEditora: 10.00, valorAluno: 15.00 },
      ],
      igreja: { nome: 'Teste', chavePix: '' },
      trimestres: [],
      trimestreAtivo: null,
      pessoas: [],
    };
    const result = calcularTotais(state);
    expect(result.arrecadado).toBe(45.00); // 15 * 3
    expect(result.pendente).toBe(30.00); // 15 * 2
    expect(result.subsidiado).toBe(60.00); // 15 * 4
    expect(result.totalRevistas).toBe(9);
    expect(result.custoEditora).toBe(90.00); // 10 * 9
  });
});
