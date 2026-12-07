/* Estado compartilhado entre views: carrega src/lib/core-data.js e salva. */

import { loadState, saveState } from "../lib/core-data.js";
import { setNomeIgreja } from "../lib/logo-config.js";

export async function initStore() {
  const state = await loadState();
  setNomeIgreja(state.igreja?.nome || "Igreja");

  return {
    state,
    async save() {
      return saveState(state);
    },
    trimestreAtivo() {
      if (state.trimestreAtivo) {
        const encontrado = state.trimestres.find((t) => t.id === state.trimestreAtivo);
        if (encontrado) return encontrado;
      }
      return state.trimestres.find((t) => t.ativo) || state.trimestres[0] || null;
    },
    pessoa(id) {
      return state.pessoas.find((p) => p.id === id) || null;
    },
    catalogo(id) {
      return state.catalogo.find((c) => c.id === id) || null;
    }
  };
}
