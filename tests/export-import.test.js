// Teste: export/import roundtrip
// Cobre exportJSON e importJSON mantendo dados consistentes

import { describe, it, expect } from 'vitest';
import { exportJSON, importJSON } from '../src/lib/core-data.js';

describe('exportJSON / importJSON roundtrip', () => {
  it('deve exportar e importar estado mantendo estrutura', () => {
    const originalState = {
      schemaVersion: 2,
      updatedAt: '2026-01-15T10:30:00Z',
      igreja: { nome: 'Igreja Teste', chavePix: '00.000.000/0001-00' },
      trimestres: [
        { id: 't_123', nome: 'Trimestre 1', ano: '2026', numero: 1, chavePix: '00.000.000/0001-01', dataLimite: '2026-03-31', chegada: '2026-04-01', primeiraAula: '2026-04-07', ativo: false, createdAt: '2026-01-15T10:30:00Z' }
      ],
      trimestreAtivo: 't_123',
      pessoas: [
        { id: 'p_456', nome: 'João Silva', classe: 'Adultos', papel: 'Professor', preferencia: 'Letra Normal', telefone: '1198888-8888', ativa: true, createdAt: '2026-01-15T10:30:00Z' }
      ],
      catalogo: [
        { id: 'c_789', trimestreId: 't_123', classe: 'Adultos', edicao: '1', custoEditora: 25.50, valorAluno: 30.00, createdAt: '2026-01-15T10:30:00Z' }
      ],
      pedidos: [
        {
          id: 'ped_012',
          responsavelId: 'p_456',
          telefonesResponsavel: ['1198888-8888'],
          itens: [{ catalogoId: 'c_789', classe: 'Adultos', edicao: '1', quantidade: 10, paraQuem: 'Alunos' }],
          pagamento: 'Pago',
          pagamentoMetodo: 'PIX',
          entrega: { c_789: true },
          criadoEm: '2026-01-15T10:30:00Z',
          atualizadoEm: '2026-01-15T10:30:00Z'
        }
      ]
    };

    const json = exportJSON(originalState);
    const result = importJSON(json, { ...originalState, pedidos: [] });

    expect(result.success).toBe(true);
    expect(result.state.igreja.nome).toBe('Igreja Teste');
    expect(result.state.igreja.chavePix).toBe('00.000.000/0001-00');
    expect(result.state.pedidos).toHaveLength(1);
    expect(result.state.pedidos[0].pagamento).toBe('Pago');
    expect(result.state.pedidos[0].itens[0].quantidade).toBe(10);
    expect(result.state.trimestreAtivo).toBe('t_123');
    expect(result.state.pessoas[0].nome).toBe('João Silva');
  });

  it('deve lidar com importJSON de texto inválido', () => {
    const result = importJSON('{}invalid}', { schemaVersion: 2, pedidos: [], catalogo: [], pessoas: [], trimestres: [], trimestreAtivo: null, igreja: { nome: '', chavePix: '' } });
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });
});
