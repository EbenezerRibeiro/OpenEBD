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
    titulo: "Resumo para Livraria",
    subtitulo: trimestre ? trimestre.nome : "",
    nav: "padrao",
    ativo: "",
    trimestreId: trimestre ? trimestre.id : "",
    trimestreNome: trimestre ? trimestre.nome : "",
    extra: `
      <button id="export-resumo" class="inline-flex items-center justify-center gap-gutter-sm min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg">
        ${icon("download", "text-[18px]")} Exportar
      </button>`
  });

  if (state.pedidos.length === 0) {
    container.innerHTML = `
      <div class="text-center py-gutter-xl text-on-surface-variant">
        ${icon("shopping_basket", "text-[28px]")}
        <h3 class="font-headline text-headline-md mb-gutter-sm">Nenhum pedido registrado</h3>
        <p class="font-body text-body-md">Adicione pedidos para ver o resumo.</p>
      </div>`;
    return;
  }

  const agrupado = {};
  state.pedidos.forEach((p) => {
    p.itens.forEach((i) => {
      const key = `${i.classe} — ${i.edicao}`;
      if (!agrupado[key]) agrupado[key] = { qtd: 0, custo: 0 };
      agrupado[key].qtd += Number(i.quantidade) || 0;
      agrupado[key].custo += (Number(i.quantidade) || 0) * (Number(i.preco) || 0);
    });
  });

  container.innerHTML = `
    <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg">
      <h2 class="font-headline text-headline-md text-on-surface mb-gutter-md">Itens Agrupados</h2>
      <div id="resumo-list" class="flex flex-col gap-gutter-sm"></div>
    </div>
    <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg mt-gutter-md">
      <div class="flex items-center justify-between">
        <p class="font-label text-label-lg text-on-surface-variant">Total Geral</p>
        <p id="total-geral" class="font-headline text-headline-lg text-on-surface tabular-nums">R$ 0,00</p>
      </div>
    </div>`;

  const list = container.querySelector("#resumo-list");
  list.innerHTML = Object.entries(agrupado).map(([key, data]) => `
    <div class="border border-outline-variant rounded-md p-gutter-md">
      <div class="flex items-center justify-between">
        <h4 class="font-title text-title-md text-on-surface">${escapeHtml(key)}</h4>
        <span class="font-headline text-headline-md text-on-surface tabular-nums">${data.qtd}x</span>
      </div>
      <p class="font-body text-body-md text-on-surface-variant mt-gutter-sm">Custo estimado: ${formatBRL(data.custo)}</p>
    </div>`).join("");

  const total = Object.values(agrupado).reduce((s, v) => s + v.custo, 0);
  container.querySelector("#total-geral").textContent = formatBRL(total);

  container.querySelector("#export-resumo").addEventListener("click", () => {
    const dados = JSON.stringify({
      trimestre: trimestre ? trimestre.nome : "",
      pedidos: state.pedidos,
      exportadoEm: new Date().toISOString()
    }, null, 2);
    const blob = new Blob([dados], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `resumo-livraria-${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });
}

main();
