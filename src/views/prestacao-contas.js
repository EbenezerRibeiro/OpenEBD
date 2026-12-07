import { mountShell, formatBRL, escapeHtml } from "../components/shell.js";
import { icon } from "../components/icons.js";
import { calcularTotais } from "../lib/core-data.js";
import { initStore } from "../components/store.js";

async function main() {
  const store = await initStore();
  const { state } = store;
  const app = document.getElementById("app");
  const trimestre = store.trimestreAtivo();

  const container = mountShell({
    container: app,
    titulo: "Prestação de Contas",
    subtitulo: trimestre ? trimestre.nome : "",
    nav: "padrao",
    ativo: "",
    trimestreId: trimestre ? trimestre.id : "",
    trimestreNome: trimestre ? trimestre.nome : ""
  });

  if (state.pedidos.length === 0) {
    container.innerHTML = `
      <div class="text-center py-gutter-xl text-on-surface-variant">
        ${icon("assignment_late", "text-[28px]")}
        <h3 class="font-headline text-headline-md mb-gutter-sm">Nenhum dado</h3>
        <p class="font-body text-body-md">Complete alguns pedidos para ver as contas.</p>
      </div>`;
    return;
  }

  const t = calcularTotais(state);
  const saldo = t.arrecadado - t.custoEditora;

  container.innerHTML = `
    <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg">
      <h2 class="font-headline text-headline-md text-on-surface mb-gutter-md">Resumo Financeiro</h2>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
        <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg">
          <p class="font-label text-label-md text-on-surface-variant">Custo Editora</p>
          <p class="font-headline text-headline-lg text-on-error">${formatBRL(t.custoEditora)}</p>
        </div>
        <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg">
          <p class="font-label text-label-md text-on-surface-variant">Arrecadado</p>
          <p class="font-headline text-headline-lg text-on-success">${formatBRL(t.arrecadado)}</p>
        </div>
        <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg">
          <p class="font-label text-label-md text-on-surface-variant">Pendente</p>
          <p class="font-headline text-headline-lg text-on-warning">${formatBRL(t.pendente)}</p>
        </div>
        <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg">
          <p class="font-label text-label-md text-on-surface-variant">Subsidiado</p>
          <p class="font-headline text-headline-lg text-on-primary">${formatBRL(t.subsidiado)}</p>
        </div>
      </div>
    </div>

    <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg mt-gutter-md">
      <h3 class="font-headline text-headline-md text-on-surface mb-gutter-md">Totais</h3>
      <div class="space-y-gutter-sm">
        <p class="font-label text-label-md text-on-surface-variant">Total de revistas pedidas: <span class="font-headline text-headline-md text-on-surface tabular-nums">${t.totalRevistas}</span></p>
        <p class="font-label text-label-md text-on-surface-variant">Entregues: <span class="font-headline text-headline-md text-on-surface tabular-nums">${t.entregues}</span></p>
        <p class="font-label text-label-md text-on-surface-variant">Saldo: <span class="font-headline text-headline-md ${saldo >= 0 ? "text-on-success" : "text-on-error"} tabular-nums">${formatBRL(saldo)}</span></p>
      </div>
    </div>`;
}

main();
