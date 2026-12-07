import { mountShell, formatBRL, formatBRLCompact, escapeHtml, renderHeader, renderNav } from "../components/shell.js";
import { icon } from "../components/icons.js";
import { calcularTotais } from "../lib/core-data.js";
import { initStore } from "../components/store.js";

async function main() {
  const store = await initStore();
  const { state } = store;

  const app = document.getElementById("app");
  const trimestre = store.trimestreAtivo();

  const extra = trimestre
    ? `
      <button id="export-whatsapp-btn" class="inline-flex items-center justify-center gap-gutter-sm min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container">
        ${icon("share", "text-[20px]")} Exportar WhatsApp
      </button>`
    : "";

  const container = mountShell({
    container: app,
    titulo: "OpenEBD",
    subtitulo: "Gestão de Revistas EBD",
    nav: "padrao",
    ativo: "Início",
    trimestreId: trimestre ? trimestre.id : "",
    trimestreNome: trimestre ? trimestre.nome : "",
    extra
  });

  const totais = calcularTotais(state);
  const pctEntregue = totais.totalRevistas > 0 ? Math.round((totais.entregues / totais.totalRevistas) * 100) : 0;

  container.innerHTML = `
    <section class="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
      <article class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md">
        <header class="flex items-center justify-between gap-gutter-sm">
          <h3 class="font-label text-label-lg text-on-surface-variant">Total de Revistas</h3>
          <span class="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">${icon("library_books", "text-[20px]")}</span>
        </header>
        <div class="flex items-center gap-gutter-sm">
          <p class="font-headline text-display-md-mobile text-on-surface tabular-nums">${totais.totalRevistas}</p>
          <span class="font-body text-body-md text-on-surface-variant">exemplares</span>
        </div>
      </article>
      <article class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md">
        <header class="flex items-center justify-between gap-gutter-sm">
          <h3 class="font-label text-label-lg text-on-surface-variant">Custo vs Arrecadado</h3>
          <span class="w-10 h-10 rounded-full bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">${icon("payments", "text-[20px]")}</span>
        </header>
        <p class="font-headline text-headline-lg text-on-surface tabular-nums">${formatBRL(totais.custoEditora)} / ${formatBRL(totais.arrecadado)}</p>
        <span class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-md tabular-nums self-start">${icon("schedule", "text-[16px]")}${totais.pendente > 0 ? " " + formatBRLCompact(totais.pendente) + " pendente" : " Tudo quitado"}</span>
      </article>
      <article class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md">
        <header class="flex items-center justify-between gap-gutter-sm">
          <h3 class="font-label text-label-lg text-on-surface-variant">Entregas</h3>
          <span class="w-10 h-10 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">${icon("inventory_2", "text-[20px]")}</span>
        </header>
        <div class="flex items-center justify-between gap-gutter-sm">
          <p class="font-headline text-display-md-mobile text-on-surface tabular-nums">${totais.entregues}/${totais.totalRevistas}</p>
          <span class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-md tabular-nums">${icon("check_circle", "text-[16px]")}${pctEntregue}% entregue</span>
        </div>
        <div class="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
          <div class="h-full bg-success rounded-full" style="width: ${pctEntregue}%"></div>
        </div>
      </article>
    </section>

    <section class="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden shadow-sm">
      <div class="p-gutter-lg border-b border-outline-variant flex items-center justify-between gap-gutter-md flex-wrap">
        <h2 class="font-headline text-headline-md text-on-surface">Membros</h2>
        <label class="sr-only" for="member-search">Buscar membro</label>
        <div class="relative">
          <input id="member-search" type="search" placeholder="Buscar por nome ou classe" class="min-h-11 pl-gutter-md pr-10 py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary-container w-full sm:w-72">
          ${icon("search", "text-[18px]")}
        </div>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-left">
          <thead class="bg-surface-container-low border-b">
            <tr>
              <th class="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">Nome</th>
              <th class="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">Classe</th>
              <th class="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">WhatsApp</th>
              <th class="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">Status</th>
            </tr>
          </thead>
          <tbody id="members-tbody">
            <tr><td colspan="4" class="px-gutter-md py-gutter-md text-center text-on-surface-variant">Carregando...</td></tr>
          </tbody>
        </table>
        <div id="empty-search-state" class="hidden text-center py-gutter-xl text-on-surface-variant">
          ${icon("search", "text-[28px]")}<p class="font-body text-body-md">Nenhum membro encontrado.</p>
        </div>
      </div>
    </section>`;

  const tbody = container.querySelector("#members-tbody");
  const empty = container.querySelector("#empty-search-state");
  const search = container.querySelector("#member-search");

  function renderMembers() {
    const query = (search.value || "").trim().toLowerCase();
    const filtrados = state.pessoas.filter((p) =>
      (p.nome || "").toLowerCase().includes(query) || (p.classe || "").toLowerCase().includes(query)
    );
    empty.classList.add("hidden");
    if (filtrados.length === 0) {
      tbody.innerHTML = "";
      empty.classList.remove("hidden");
      return;
    }
    tbody.innerHTML = filtrados.map((pessoa) => `
      <tr class="hover:bg-surface-container-low transition-colors duration-state-change">
        <td class="min-w-48 px-gutter-md py-gutter-sm font-title text-title-md text-on-surface">${escapeHtml(pessoa.nome)}</td>
        <td class="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant">${escapeHtml(pessoa.classe || "---")}</td>
        <td class="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface">${escapeHtml(pessoa.telefone || "Sem WhatsApp")}</td>
        <td class="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface">${escapeHtml(pessoa.pagamento || "Ativo")}</td>
      </tr>`).join("");
  }

  search.addEventListener("input", renderMembers);
  renderMembers();

  const exportBtn = container.querySelector("#export-whatsapp-btn");
  if (exportBtn) {
    exportBtn.addEventListener("click", () => {
      const resumo =
        "*Resumo EBD*" + (trimestre ? " — " + trimestre.nome : "") +
        "\nTotal de famílias: " + state.pessoas.length +
        "\n📦 " + totais.totalRevistas + " revistas pedidas" +
        "\n💰 " + formatBRL(totais.arrecadado) + " recebidos";
      navigator.clipboard.writeText(resumo).then(
        () => alert("Resumo copiado para colar no WhatsApp!"),
        () => {
          prompt("Copie o resumo abaixo:", resumo);
        }
      );
    });
  }

  const quarterSelect = container.querySelector("[data-trimestre-select]");
  if (quarterSelect && state.trimestres.length > 0) {
    quarterSelect.innerHTML = state.trimestres.map((t) => `<option value="${t.id}" ${t.ativo ? "selected" : ""}>${escapeHtml(t.nome)}</option>`).join("");
  }
}

main();
