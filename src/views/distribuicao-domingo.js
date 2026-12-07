import { mountShell, formatBRL, escapeHtml } from "../components/shell.js";
import { icon } from "../components/icons.js";
import { initStore } from "../components/store.js";

async function main() {
  const store = await initStore();
  const { state } = store;
  const app = document.getElementById("app");
  const trimestre = store.trimestreAtivo();

  const container = mountShell({
    container: app,
    titulo: "Distribuição de Domingo",
    subtitulo: trimestre ? trimestre.nome : "",
    nav: "domingo",
    ativo: "Domingo",
    trimestreId: trimestre ? trimestre.id : "",
    trimestreNome: trimestre ? trimestre.nome : ""
  });

  container.innerHTML = `
    ${!trimestre ? `<div class="bg-warning-container text-on-warning-container rounded-md p-gutter-md font-body text-body-md">Crie um trimestre primeiro em Configurações.</div>` : ""}

    <div id="entregas-stats" class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center"></div>

    <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg">
      <label class="font-label text-label-md text-on-surface-variant mb-gutter-sm block" for="date-filter">Filtrar por data</label>
      <input id="date-filter" type="date" class="w-full min-h-11 px-gutter-md rounded bg-surface border border-outline-variant text-on-surface">
    </div>

    <div id="entregas-list" class="flex-1 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md overflow-y-auto"></div>`;

  const list = container.querySelector("#entregas-list");
  const stats = container.querySelector("#entregas-stats");
  const dateFilter = container.querySelector("#date-filter");

  function renderEntregas() {
    const pendentes = state.pedidos.filter((p) => Object.values(p.entrega || {}).some((v) => !v));
    const entregues = state.pedidos.filter((p) => Object.values(p.entrega || {}).every((v) => v));
    const total = pendentes.length + entregues.length;

    if (pendentes.length === 0) {
      stats.innerHTML = `<p class="font-headline text-display-md-mobile text-on-surface">${total}</p><p class="font-label text-label-md text-on-surface-variant">pedidos processados</p>`;
      list.innerHTML = `
        <div class="text-center py-gutter-xl text-on-surface-variant">
          ${icon("check_circle", "text-[28px]")}
          <h3 class="font-headline text-headline-md mb-gutter-sm">Tudo entregue!</h3>
          <p class="font-body text-body-md">Todas as revistas foram distribuídas.</p>
        </div>`;
      return;
    }

    stats.innerHTML = `<p class="font-headline text-display-md-mobile text-on-success">${pendentes.length} por distribuir</p><p class="font-label text-label-md text-on-surface-variant">de ${total} pedidos</p>`;

    list.innerHTML = pendentes.slice(0, 10).map((p) => {
      const resp = store.pessoa(p.responsavelId);
      const totalItens = p.itens.reduce((s, i) => s + (Number(i.quantidade) || 0), 0);
      const itensHtml = p.itens.map((item) => `
        <label class="flex items-center gap-gutter-sm">
          <input type="checkbox" data-pedido="${p.id}" data-catalogo="${item.catalogoId}" ${p.entrega?.[item.catalogoId] ? "checked" : ""} class="w-5 h-5 rounded border-outline">
          <span class="font-body text-body-md text-on-surface">${escapeHtml(item.classe)} — ${escapeHtml(item.edicao)} (${item.quantidade}x)</span>
        </label>`).join("");
      return `
        <div class="border border-outline-variant rounded-md p-gutter-md mb-gutter-md">
          <div class="flex items-center justify-between mb-gutter-sm">
            <h4 class="font-title text-title-md text-on-surface">${escapeHtml(resp ? resp.nome : "Membro")}</h4>
            <span class="font-label text-label-md text-on-surface-variant">${totalItens} revistas</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">${itensHtml}</div>
          <button data-marcar-todas="${p.id}" class="mt-gutter-sm text-primary font-label text-label-sm underline">Marcar todas como entregues</button>
        </div>`;
    }).join("");

    if (pendentes.length > 10) {
      list.innerHTML += `<p class="text-center text-on-surface-variant mt-gutter-md">...e mais ${pendentes.length - 10} pedidos</p>`;
    }

    list.querySelectorAll("input[type=checkbox]").forEach((chk) => {
      chk.addEventListener("change", async () => {
        const pedidoId = chk.getAttribute("data-pedido");
        const catalogoId = chk.getAttribute("data-catalogo");
        const pedido = state.pedidos.find((p) => p.id === pedidoId);
        if (!pedido) return;
        if (!pedido.entrega) pedido.entrega = {};
        pedido.entrega[catalogoId] = chk.checked;
        await store.save();
        renderEntregas();
      });
    });
    list.querySelectorAll("[data-marcar-todas]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pedido = state.pedidos.find((p) => p.id === btn.getAttribute("data-marcar-todas"));
        if (!pedido) return;
        if (!pedido.entrega) pedido.entrega = {};
        pedido.itens.forEach((item) => { pedido.entrega[item.catalogoId] = true; });
        await store.save();
        renderEntregas();
      });
    });
  }

  dateFilter.value = new Date().toISOString().split("T")[0];
  dateFilter.addEventListener("change", renderEntregas);
  renderEntregas();
}

main();
