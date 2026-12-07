// OpenEBD - Core de Dados Local (localStorage + Tauri IndexedDB fallback)
// Migrado de OpenEBD/core-data.js para Tauri + Vite + TS

// Ajuste: usar localStorage em vez de IndexDB puro para funcionar no browser/Tauri fallback
const STATE_KEY = 'openebd_state_v2';

function emptyState() {
  return {
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
    igreja: { nome: '', chavePix: '' },
    trimestres: [],
    trimestreAtivo: null,
    pessoas: [],
    catalogo: [],
    pedidos: [],
  };
}

// --- localStorage ---
function loadFromLS() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function saveToLS(state) {
  try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch {}
  return state;
}

// --- Tauri IndexedDB fallback (usar @tauri-apps/plugin-indexeddb quando disponível) ---
// Para now, usamos localStorage como backend principal compatível

export async function loadState() {
  const fromLS = loadFromLS();
  if (fromLS) return fromLS;
  return emptyState();
}

export async function saveState(state) {
  state.updatedAt = new Date().toISOString();
  saveToLS(state);
  return state;
}

export function subscribe(fn) {
  // Em ambiente Tauri, subscribers são notificados via evento; aqui mantemos Set simples
  const subscribers = new Set();
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

function notify(state) {
  for (const fn of subscribers) {
    try { fn(state); } catch {}
  }
}

// --- Helpers de domínio ---
export function novoTrimestre(nome, ano, numero, chavePix, dataLimite, chegada, primeiraAula) {
  return {
    id: 't_' + Date.now(),
    nome, ano, numero, chavePix,
    dataLimite, chegada, primeiraAula,
    ativo: false,
    createdAt: new Date().toISOString()
  };
}

export function novaPessoa(nome, classe, papel, preferencia, telefone) {
  return {
    id: 'p_' + Date.now(),
    nome, classe, papel, preferencia, telefone,
    ativa: true,
    createdAt: new Date().toISOString()
  };
}

export function novoCatalogo(trimestreId, classe, edicao, custoEditora, valorAluno) {
  return {
    id: 'c_' + Date.now(),
    trimestreId, classe, edicao, custoEditora, valorAluno,
    createdAt: new Date().toISOString()
  };
}

export function novoPedido(responsavelId, telefonesResponsavel, itens, margemSeguranca = 0) {
  return {
    id: 'ped_' + Date.now(),
    responsavelId,
    telefonesResponsavel,
    itens, // [{ catalogoId, classe, edicao, quantidade, paraQuem }]
    margemSeguranca,
    pagamento: 'Pendente', // Pago, Pendente, Subsidiado
    pagamentoMetodo: null, // PIX, DINHEIRO
    entrega: {}, // { catalogoId: true/false }
    criadoEm: new Date().toISOString(),
    atualizadoEm: new Date().toISOString()
  };
}

export function calcularTotais(state) {
  let custoEditora = 0;
  let arrecadado = 0;
  let pendente = 0;
  let subsidiado = 0;
  let totalRevistas = 0;
  let entregues = 0;

  for (const pedido of state.pedidos) {
    for (const item of pedido.itens) {
      const cat = state.catalogo.find(c => c.id === item.catalogoId);
      if (!cat) continue;
      totalRevistas += item.quantidade;
      custoEditora += cat.custoEditora * item.quantidade;

      const entregue = pedido.entrega && pedido.entrega[item.catalogoId];
      if (entregue) entregues += item.quantidade;

      if (pedido.pagamento === 'Pago') arrecadado += cat.valorAluno * item.quantidade;
      else if (pedido.pagamento === 'Pendente') pendente += cat.valorAluno * item.quantidade;
      else if (pedido.pagamento === 'Subsidiado') subsidiado += cat.valorAluno * item.quantidade;
    }
  }

  return { custoEditora, arrecadado, pendente, subsidiado, totalRevistas, entregues };
}

export function exportJSON(state) {
  return JSON.stringify(state, null, 2);
}

export function importJSON(text, estadoAtual) {
  try {
    const dados = JSON.parse(text);
    // Merge simples: sobrescreve listas mas preserva IDs
    const mesclado = { ...estadoAtual, ...dados, updatedAt: new Date().toISOString() };
    return { success: true, state: mesclado, conflicts: [] };
  } catch (e) {
    return { success: false, error: e.message };
  }
}
