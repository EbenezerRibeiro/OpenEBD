import { mountShell, formatBRL, escapeHtml } from "../components/shell.js";
import { icon } from "../components/icons.js";
import { novoCatalogo } from "../lib/core-data.js";
import { initStore } from "../components/store.js";

async function main() {
  const store = await initStore();
  const { state } = store;
  const app = document.getElementById("app");
  const trimestre = store.trimestreAtivo();

  const container = mountShell({
    container: app,
    titulo: "Catálogo e Precificação",
    subtitulo: trimestre ? trimestre.nome : "",
    nav: "padrao",
    ativo: "",
    trimestreId: trimestre ? trimestre.id : "",
    trimestreNome: trimestre ? trimestre.nome : "",
    extra: `
      <button id="novo-catalogo" class="inline-flex items-center justify-center gap-gutter-sm min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg">
        ${icon("add", "text-[18px]")} Novo Item
      </button>`
  });

  if (!trimestre) {
    container.innerHTML = `
      <div class="text-center py-gutter-xl text-on-surface-variant">
        ${icon("inventory_2", "text-[28px]")}
        <h3 class="font-headline text-headline-md mb-gutter-sm">Nenhum trimestre ativo</h3>
        <p class="font-body text-body-md">Crie um trimestre em Configurações.</p>
      </div>`;
    return;
  }

  container.innerHTML = `
    <div class="flex items-center gap-gutter-md mb-gutter-md">
      <input id="catalogo-search" type="search" placeholder="Buscar..." class="flex-1 min-h-11 px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md">
    </div>
    <div id="catalogo-list" class="flex flex-col gap-gutter-sm"></div>`;

  const list = container.querySelector("#catalogo-list");
  const search = container.querySelector("#catalogo-search");

  function render() {
    const query = (search.value || "").trim().toLowerCase();
    const filtrados = state.catalogo.filter((c) =>
      c.trimestreId === trimestre.id &&
      ((c.classe || "").toLowerCase().includes(query) || (c.edicao || "").toLowerCase().includes(query))
    );

    if (filtrados.length === 0) {
      list.innerHTML = `<p class="text-center py-gutter-xl text-on-surface-variant">Nenhum item encontrado.</p>`;
      return;
    }

    list.innerHTML = filtrados.map((c) => `
      <div class="border border-outline-variant rounded-md p-gutter-md flex items-center justify-between gap-gutter-md">
        <div>
          <h4 class="font-title text-title-md text-on-surface">${escapeHtml(c.classe)} — ${escapeHtml(c.edicao)}</h4>
          <p class="font-body text-body-md text-on-surface-variant">Custo: ${formatBRL(c.custoEditora)} • Venda: ${formatBRL(c.valorAluno)}</p>
        </div>
        <div class="flex items-center gap-gutter-sm">
          <button data-edit-cat="${c.id}" class="min-h-11 w-11 rounded bg-surface-container-low text-on-surface-variant inline-flex items-center justify-center">${icon("edit", "text-[18px]")}</button>
          <button data-del-cat="${c.id}" class="min-h-11 w-11 rounded bg-error-container text-on-error-container inline-flex items-center justify-center">${icon("delete", "text-[18px]")}</button>
        </div>
      </div>`).join("");

    list.querySelectorAll("[data-edit-cat]").forEach((btn) => {
      btn.addEventListener("click", () => abrirModal(state.catalogo.find((c) => c.id === btn.getAttribute("data-edit-cat"))));
    });
    list.querySelectorAll("[data-del-cat]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const c = state.catalogo.find((x) => x.id === btn.getAttribute("data-del-cat"));
        if (!c || !confirm(`Excluir ${c.classe} — ${c.edicao}?`)) return;
        state.catalogo = state.catalogo.filter((x) => x.id !== c.id);
        await store.save();
        render();
      });
    });
  }

  function abrirModal(item) {
    const isEdit = !!item;
    const modal = document.createElement("div");
    modal.className = "fixed inset-0 z-50 flex items-end justify-center bg-on-surface/40";
    modal.innerHTML = `
      <div class="bg-surface-container-lowest border-t border-outline-variant rounded-t-xl shadow-xl w-full max-w-md p-gutter-lg flex flex-col gap-gutter-md">
        <h3 class="font-headline text-headline-md text-on-surface">${isEdit ? "Editar Item" : "Novo Item do Catálogo"}</h3>
        <label class="font-label text-label-md text-on-surface-variant">Classe</label>
        <input id="cat-classe" value="${isEdit ? escapeHtml(item.classe) : ""}" class="min-h-11 px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md">
        <label class="font-label text-label-md text-on-surface-variant">Edição</label>
        <input id="cat-edicao" value="${isEdit ? escapeHtml(item.edicao) : ""}" class="min-h-11 px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md">
        <label class="font-label text-label-md text-on-surface-variant">Custo Editora (R$)</label>
        <input id="cat-custo" type="number" step="0.01" value="${isEdit ? item.custoEditora : ""}" class="min-h-11 px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-md">
        <label class="font-label text-label-md text-on-surface-variant">Valor Aluno (R$)</label>
        <input id="cat-venda" type="number" step="0.01" value="${isEdit ? item.valorAluno : ""}" class="min-h-11 px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-md">
        <div class="flex items-center justify-end gap-gutter-sm mt-gutter-sm">
          <button id="cat-cancelar" class="min-h-11 px-gutter-lg rounded bg-surface-container-low text-on-surface-variant font-label text-label-md">Cancelar</button>
          <button id="cat-salvar" class="min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-md">Salvar</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector("#cat-cancelar").addEventListener("click", () => modal.remove());
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });
    modal.querySelector("#cat-salvar").addEventListener("click", async () => {
      const classe = modal.querySelector("#cat-classe").value.trim();
      const edicao = modal.querySelector("#cat-edicao").value.trim();
      const custo = Number(modal.querySelector("#cat-custo").value) || 0;
      const venda = Number(modal.querySelector("#cat-venda").value) || 0;
      if (!classe || !edicao) {
        alert("Preencha classe e edição.");
        return;
      }
      if (isEdit) {
        item.classe = classe;
        item.edicao = edicao;
        item.custoEditora = custo;
        item.valorAluno = venda;
      } else {
        const novo = novoCatalogo(trimestre.id, classe, edicao, custo, venda);
        state.catalogo.push(novo);
      }
      await store.save();
      modal.remove();
      render();
    });
  }

  container.querySelector("#novo-catalogo").addEventListener("click", () => abrirModal(null));
  search.addEventListener("input", render);
  render();
}

main();
