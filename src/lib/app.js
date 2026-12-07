// OpenEBD - App Principal
// Migrado de OpenEBD/app.js para Tauri + Vite + TS
// Re-exports e estado; renderiza views delegadas a src/views/

import {
  loadState, saveState, subscribe,
  novoTrimestre, novaPessoa, novoCatalogo, novoPedido,
  calcularTotais, exportJSON, importJSON
} from './core-data.js';
import { openebdLogo, setNomeIgreja, getNomeIgreja, getLogoSource } from './logo-config.js';

// Função helper para obter ID ativo (evita import circular)
function getTrimestreAtivoId(state) {
  return state.trimestres.find(t => t.ativo)?.id;
}

export {
  loadState, saveState, subscribe,
  novoTrimestre, novaPessoa, novoCatalogo, novoPedido,
  calcularTotais, exportJSON, importJSON,
  getTrimestreAtivoId,
  openebdLogo, setNomeIgreja, getNomeIgreja, getLogoSource,
};

let state = null;

export async function init() {
  state = await loadState();
  return state;
}

export async function save() {
  return saveState(state);
}

export function getState() {
  return state;
}

// Views render (placeholder para Leo implementar)
export function renderDashboard() {
  // Dashboard render será implementado pelo Leo em src/views/dashboard.js
  console.log('renderDashboard placeholder');
}

export function renderTrimestres() {
  console.log('renderTrimestres placeholder');
}

export function renderCatalogo() {
  console.log('renderCatalogo placeholder');
}

export function renderPedidos() {
  console.log('renderPedidos placeholder');
}

export function renderDistribuicao() {
  console.log('renderDistribuicao placeholder');
}

export function renderPrestacaoContas() {
  console.log('renderPrestacaoContas placeholder');
}

export function renderContato() {
  console.log('renderContato placeholder');
}

export function renderAll() {
  renderDashboard();
  renderTrimestres();
  renderCatalogo();
  renderPedidos();
  renderDistribuicao();
  renderPrestacaoContas();
  renderContato();
}
