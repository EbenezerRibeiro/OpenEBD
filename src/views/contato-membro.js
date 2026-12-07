import { mountShell, formatBRL, escapeHtml } from "../components/shell.js";
import { icon } from "../components/icons.js";
import { novaPessoa } from "../lib/core-data.js";
import { initStore } from "../components/store.js";

async function main() {
  const store = await initStore();
  const { state } = store;
  const app = document.getElementById("app");
  const trimestre = store.trimestreAtivo();

  const container = mountShell({
    container: app,
    titulo: "Contatos e Membros",
    subtitulo: "Cadastro e WhatsApp",
    nav: "padrao",
    ativo: "",
    trimestreId: trimestre ? trimestre.id : "",
    trimestreNome: trimestre ? trimestre.nome : ""
  });

  container.innerHTML = `
    <div class="flex items-center justify-between gap-gutter-md">
      <button id="novo-membro-btn" class="inline-flex items-center justify-center gap-gutter-sm min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg">
        ${icon("add", "text-[18px]")} Novo Membro
      </button>
      <p class="font-label text-label-md text-on-surface-variant">${state.pessoas.length} membro(s) cadastrado(s)</p>
    </div>

    <div id="membros-list" class="flex flex-col gap-gutter-sm"></div>`;

  const list = container.querySelector("#membros-list");

  function render() {
    if (state.pessoas.length === 0) {
      list.innerHTML = `
        <div class="text-center py-gutter-xl text-on-surface-variant">
          ${icon("person", "text-[28px]")}
          <h3 class="font-headline text-headline-md mb-gutter-sm">Nenhum membro cadastrado</h3>
          <p class="font-body text-body-md">Cadastre o primeiro membro com o botão acima.</p>
        </div>`;
      return;
    }
    list.innerHTML = state.pessoas.map((p) => `
      <div class="border border-outline-variant rounded-md p-gutter-md flex items-center justify-between gap-gutter-md">
        <div>
          <h4 class="font-title text-title-md text-on-surface">${escapeHtml(p.nome)}</h4>
          <p class="font-body text-body-md text-on-surface-variant">${escapeHtml(p.classe || "Sem classe")} • ${escapeHtml(p.telefone || "Sem telefone")}</p>
        </div>
        <div class="flex items-center gap-gutter-sm">
          ${p.telefone ? `<a href="https://wa.me/55${p.telefone.replace(/\D/g, "")}" target="_blank" class="min-h-11 px-gutter-md py-gutter-sm rounded bg-primary text-on-primary font-label text-label-sm inline-flex items-center gap-gutter-xs">${icon("chat", "text-[16px]")} WhatsApp</a>` : ""}
          <button data-edit-membro="${p.id}" class="min-h-11 w-11 rounded bg-surface-container-low text-on-surface-variant inline-flex items-center justify-center" aria-label="Editar membro">${icon("edit", "text-[18px]")}</button>
          <button data-del-membro="${p.id}" class="min-h-11 w-11 rounded bg-error-container text-on-error-container inline-flex items-center justify-center" aria-label="Excluir membro">${icon("delete", "text-[18px]")}</button>
        </div>
      </div>`).join("");

    list.querySelectorAll("[data-edit-membro]").forEach((btn) => {
      btn.addEventListener("click", () => abrirModal(state.pessoas.find((p) => p.id === btn.getAttribute("data-edit-membro"))));
    });
    list.querySelectorAll("[data-del-membro]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const p = state.pessoas.find((x) => x.id === btn.getAttribute("data-del-membro"));
        if (!p) return;
        if (!confirm(`Excluir ${p.nome}? Os pedidos deste membro não serão apagados, mas ficarão sem responsável.`)) return;
        state.pessoas = state.pessoas.filter((x) => x.id !== p.id);
        await store.save();
        render();
      });
    });
  }

  function abrirModal(pessoa) {
    const isEdit = !!pessoa;
    const modal = document.createElement("div");
    modal.className = "fixed inset-0 z-50 flex items-end justify-center bg-on-surface/40";
    modal.innerHTML = `
      <div class="bg-surface-container-lowest border-t border-outline-variant rounded-t-xl shadow-xl w-full max-w-md p-gutter-lg flex flex-col gap-gutter-md">
        <h3 class="font-headline text-headline-md text-on-surface">${isEdit ? "Editar Membro" : "Cadastro de Membro"}</h3>
        <label class="font-label text-label-md text-on-surface-variant">Nome</label>
        <input id="membro-nome" value="${isEdit ? escapeHtml(pessoa.nome) : ""}" class="min-h-11 px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-lg">
        <label class="font-label text-label-md text-on-surface-variant">Classe</label>
        <select id="membro-classe" class="min-h-11 px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md">
          ${["Adultos", "Jovens", "Crianças", "Juventude", "Líderes"].map((c) => `<option ${isEdit && pessoa.classe === c ? "selected" : ""}>${c}</option>`).join("")}
        </select>
        <label class="font-label text-label-md text-on-surface-variant">Telefone (com DDI)</label>
        <input id="membro-telefone" value="${isEdit ? escapeHtml(pessoa.telefone || "") : ""}" placeholder="5519999999999" class="min-h-11 px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-md">
        <div class="flex items-center justify-end gap-gutter-sm mt-gutter-sm">
          <button id="membro-cancelar" class="min-h-11 px-gutter-lg rounded bg-surface-container-low text-on-surface-variant font-label text-label-md">Cancelar</button>
          <button id="membro-salvar" class="min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-md">Salvar</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector("#membro-cancelar").addEventListener("click", () => modal.remove());
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });
    modal.querySelector("#membro-salvar").addEventListener("click", async () => {
      const nome = modal.querySelector("#membro-nome").value.trim();
      const classe = modal.querySelector("#membro-classe").value;
      const telefone = modal.querySelector("#membro-telefone").value.trim();
      if (!nome) {
        alert("Nome é obrigatório.");
        return;
      }
      if (isEdit) {
        pessoa.nome = nome;
        pessoa.classe = classe;
        pessoa.telefone = telefone;
      } else {
        const novo = novaPessoa(nome, classe, null, null, telefone);
        state.pessoas.push(novo);
      }
      await store.save();
      modal.remove();
      render();
    });
  }

  container.querySelector("#novo-membro-btn").addEventListener("click", () => abrirModal(null));
  render();
}

main();
