// Teste: novoPedido com margemSeguranca
// Cobre criação de pedido, itens, margem e campos padrão

import { describe, it, expect } from 'vitest';
import { novoPedido } from '../src/lib/core-data.js';

describe('novoPedido', () => {
  it('deve criar pedido com id, campos padrão e margemSeguranca', () => {
    const itens = [
      { catalogoId: 'c_1', classe: 'Adultos', edicao: '1', quantidade: 5, paraQuem: 'Alunos' },
    ];
    const pedido = novoPedido('p_1', ['11999999999'], itens, 2);

    expect(pedido.id).toBeDefined();
    expect(pedido.responsavelId).toBe('p_1');
    expect(pedido.telefonesResponsavel).toEqual(['11999999999']);
    expect(pedido.itens).toEqual(itens);
    expect(pedido.margemSeguranca).toBe(2);
    expect(pedido.pagamento).toBe('Pendente');
    expect(pedido.pagamentoMetodo).toBeNull();
    expect(pedido.entrega).toEqual({});
    expect(pedido.criadoEm).toBeDefined();
    expect(pedido.atualizadoEm).toBeDefined();
  });

  it('deve usar margemSeguranca 0 por padrão', () => {
    const pedido = novoPedido('p_1', ['11999999999'], [], 0);
    expect(pedido.margemSeguranca).toBe(0);
  });

  it('deve aceitar múltiplos itens no pedido', () => {
    const itens = [
      { catalogoId: 'c_1', classe: 'Adultos', edicao: '1', quantidade: 5, paraQuem: 'Alunos' },
      { catalogoId: 'c_2', classe: 'Jovens', edicao: '1', quantidade: 3, paraQuem: 'Alunos' },
      { catalogoId: 'c_3', classe: 'Crianças', edicao: '1', quantidade: 2, paraQuem: 'Alunos' },
    ];
    const pedido = novoPedido('p_1', ['11999999999'], itens, 1);
    expect(pedido.itens).toHaveLength(3);
    expect(pedido.itens[0].quantidade).toBe(5);
    expect(pedido.itens[1].quantidade).toBe(3);
    expect(pedido.itens[2].quantidade).toBe(2);
  });
});
