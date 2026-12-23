import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  avancarHistorico,
  definirVoltarRota,
  registrarCamada,
  temParaOndeVoltar,
  voltar,
} from '../src/utils/voltar.ts';

describe('botão voltar', () => {
  afterEach(() => definirVoltarRota(null));

  it('sem janela nem tela anterior, deixa o Android sair do app', () => {
    expect(temParaOndeVoltar()).toBe(false);
    expect(voltar()).toBe(false);
  });

  it('fecha a janela de cima, depois a de baixo, e só então volta de tela', () => {
    const ordem: string[] = [];
    // A tela anterior surge depois das janelas e mesmo assim fica por último.
    const tirarA = registrarCamada(() => {
      ordem.push('A');
      tirarA();
    });
    const tirarB = registrarCamada(() => {
      ordem.push('B');
      tirarB();
    });
    definirVoltarRota(() => {
      ordem.push('tela');
      definirVoltarRota(null);
    });
    while (voltar());
    expect(ordem).toEqual(['B', 'A', 'tela']);
    expect(temParaOndeVoltar()).toBe(false);
  });

  it('fechar uma janela por outro caminho não afeta a que está em cima', () => {
    const baixo = vi.fn();
    const cima = vi.fn();
    const tirarBaixo = registrarCamada(baixo);
    const tirarCima = registrarCamada(cima);
    tirarBaixo();
    tirarBaixo();
    voltar();
    expect(cima).toHaveBeenCalledOnce();
    expect(baixo).not.toHaveBeenCalled();
    tirarCima();
  });
});

describe('histórico de telas', () => {
  const ir = (rotas: string[]) =>
    rotas.reduce(
      (s, r) => ({ h: avancarHistorico(s.h, s.atual, r, 'inicio'), atual: r }),
      { h: [] as string[], atual: 'inicio' },
    ).h;

  it('guarda o caminho de volta', () => {
    expect(ir(['mais', 'financeiro'])).toEqual(['inicio', 'mais']);
  });
  it('a tela inicial limpa o histórico', () => {
    expect(ir(['chamada', 'pessoas', 'inicio'])).toEqual([]);
  });
  it('alternar entre abas não acumula repetições', () => {
    expect(ir(['chamada', 'pessoas', 'chamada', 'pessoas'])).toEqual(['inicio', 'chamada']);
  });
  it('tocar na aba atual não muda nada', () => {
    expect(ir(['chamada', 'chamada'])).toEqual(['inicio']);
  });
});
