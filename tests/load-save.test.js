// Teste: loadState e saveState com localStorage mock
// Em ambiente Vitest, usamos storage mock global

import { describe, it, expect, beforeEach, afterEach } from 'vitest';

// Mock do localStorage antes de qualquer teste
beforeEach(() => {
  global.localStorage = (() => {
    const store = {};
    return {
      getItem: (key) => store[key] || null,
      setItem: (key, value) => { store[key] = String(value); },
      removeItem: (key) => { delete store[key]; },
      clear: () => { Object.keys(store).forEach(key => delete store[key]); },
      key: (i) => Object.keys(store)[i] || null,
      length: Object.keys(store).length,
    };
  })();
});

afterEach(() => {
  // Restaurar undefined (Vitest já limpa global por default)
  global.localStorage = undefined;
});

import { loadState, saveState } from '../src/lib/core-data.js';

describe('loadState / saveState', () => {
  it('deve salvar e carregar estado corretamente via localStorage', async () => {
    const state = { test: 'value', updatedAt: '2026-01-15T10:30:00Z' };
    await saveState(state);
    const loaded = await loadState();
    expect(loaded.test).toBe('value');
    expect(loaded.updatedAt).toBeDefined();
    expect(typeof loaded.updatedAt).toBe('string');
  });

  it('deve retornar estado vazio quando não houver nada no localStorage', async () => {
    // localStorage já foi limpo no beforeEach
    const loaded = await loadState();
    expect(loaded).toEqual({ schemaVersion: 2, updatedAt: expect.any(String), igreja: { nome: '', chavePix: '' }, trimestres: [], trimestreAtivo: null, pessoas: [], catalogo: [], pedidos: [] });
  });

  it('deve lidar com localStorage corrompido', async () => {
    global.localStorage.setItem('openebd_state_v2', 'not valid json {{{');
    const loaded = await loadState();
    // Deve cair no emptyState quando JSON.parse falhar
    expect(loaded).toEqual({ schemaVersion: 2, updatedAt: expect.any(String), igreja: { nome: '', chavePix: '' }, trimestres: [], trimestreAtivo: null, pessoas: [], catalogo: [], pedidos: [] });
  });
});
