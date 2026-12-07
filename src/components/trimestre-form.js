/* Telas de trimestre: "Configurar Trimestre" (criação) e "Configurar Trimestre e Prazos" (cronograma). */

import { mountShell, escapeHtml } from "./shell.js";
import { icon } from "./icons.js";
import { novoTrimestre } from "../lib/core-data.js";

function formatShortDate(val) {
  if (!val) return "--/--";
  const parts = val.split("-");
  return parts[2] + "/" + parts[1];
}

function diffDias(dateStr) {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const alvo = new Date(dateStr);
  return Math.round((alvo - hoje) / 86400000);
}

/* ------------------------------------------------------------------ */
/| Tela 1 — Configurar Trimestre                                        */
/* ------------------------------------------------------------------ */
export async function mountTrimestre({ store }) {
  const { state } = store;
  const app = document.getElementById("app");

  const container = mountShell({
    container: app,
    titulo: "Configurar Trimestre",
    subtitulo: "Prepare o próximo ciclo de revistas da EBD",
    nav: "padrao",
    ativo: "Trimestre"
  });

  container.innerHTML = `
    <form id="quarter-form" class="flex flex-col gap-gutter-lg" novalidate>
      <div class="flex flex-col gap-gutter-xs">
        <label for="quarter-name" class="font-label text-label-lg text-on-surface">Nome do Trimestre</label>
        <input id="quarter-name" type="text" placeholder="Ex.: 2º Trimestre 2027" class="w-full min-h-12 px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-lg focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change">
      </div>

      <div class="flex flex-col gap-gutter-xs">
        <label for="church-name" class="font-label text-label-lg text-on-surface">Nome da Igreja / Congregação</label>
        <input id="church-name" type="text" value="${escapeHtml(state.igreja?.nome || "")}" placeholder="Ex.: Igreja Evangélica Central" class="w-full min-h-12 px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-lg focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change">
      </div>

      <div class="flex flex-col gap-gutter-xs">
        <label for="pix-key" class="font-label text-label-lg text-on-surface">Chave PIX para Cobrança</label>
        <input id="pix-key" type="text" value="${escapeHtml(state.igreja?.chavePix || "")}" placeholder="E-mail, CNPJ, telefone ou chave aleatória" class="w-full min-h-12 px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-mono text-mono-md focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change">
      </div>

      <label for="import-recurring" class="rounded-md bg-primary-container text-on-primary-container border border-primary p-gutter-md flex items-start gap-gutter-md cursor-pointer hover:bg-secondary-container transition-colors duration-state-change">
        <input id="import-recurring" type="checkbox" checked class="w-6 h-6 mt-0.5 rounded-sm border-primary text-primary focus:ring-2 focus:ring-primary cursor-pointer shrink-0">
        <span class="font-body text-body-md text-pretty">Importar pedidos recorrentes do trimestre anterior (mantendo nomes e revistas, zerando pagamentos e entregas)</span>
      </label>

      <div id="quarter-feedback" class="hidden rounded-md bg-success-container text-on-success-container px-gutter-md py-gutter-sm flex items-center gap-gutter-sm" role="status">
        ${icon("check_circle", "text-[20px] shrink-0")}
        <span id="quarter-feedback-text" class="font-label text-label-md">Trimestre criado com sucesso!</span>
      </div>

      <button id="create-quarter-btn" type="button" class="w-full inline-flex items-center justify-center gap-gutter-sm min-h-12 px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change">
        ${icon("add", "text-[20px]")} Criar Trimestre
      </button>
    </form>

    <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
      <h2 class="font-headline text-headline-md text-on-surface">Trimestres cadastrados</h2>
      <div id="quarter-list" class="flex flex-col gap-gutter-sm"></div>
    </div>`;

  const feedback = container.querySelector("#quarter-feedback");
  const feedbackText = container.querySelector("#quarter-feedback-text");
  const list = container.querySelector("#quarter-list");

  function renderQuarters() {
    if (state.trimestres.length === 0) {
      list.innerHTML = `<p class="font-body text-body-md text-on-surface-variant">Nenhum trimestre ainda.</p>`;
      return;
    }
    list.innerHTML = state.trimestres
      .map(
        (t) => `
      <div class="border border-outline-variant rounded-md p-gutter-md flex items-center justify-between gap-gutter-md">
        <div>
          <h3 class="font-title text-title-md text-on-surface">${escapeHtml(t.nome || `${t.numero}º ${t.ano}`)}</h3>
          <p class="font-body text-body-md text-on-surface-variant">Limite: ${formatShortDate(t.dataLimite)} • Chegada: ${formatShortDate(t.chegada)} • 1ª Aula: ${formatShortDate(t.primeiraAula)}</p>
        </div>
        <span class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full ${t.ativo ? "bg-success-container text-on-success-container" : "bg-surface-container-low text-on-surface-variant"} font-label text-label-md">${t.ativo ? "Ativo" : "Inativo"}</span>
      </div>`
      )
      .join("");
  }

  container.querySelector("#create-quarter-btn").addEventListener("click", async () => {
    const nome = container.querySelector("#quarter-name").value.trim() || "Novo Trimestre";
    const igreja = container.querySelector("#church-name").value.trim();
    const pix = container.querySelector("#pix-key").value.trim();
    const importarRecorrentes = container.querySelector("#import-recurring").checked;

    state.igreja.nome = igreja;
    state.igreja.chavePix = pix;

    const ano = new Date().getFullYear() + 1;
    const numero = parseInt((nome.match(/\d+/)?.[0] || "1"), 10);
    const novo = novoTrimestre(nome, ano, numero, pix, "", "", "");
    novo.ativo = true;
    state.trimestres.forEach((t) => {
      t.ativo = false;
    });
    state.trimestres.push(novo);
    state.trimestreAtivo = novo.id;

    if (importarRecorrentes && state.pedidos.length > 0) {
      const anterior = state.trimestres[state.trimestres.length - 2];
      if (anterior) {
        const catalogoAnterior = state.catalogo.filter((c) => c.trimestreId === anterior.id);
        state.catalogo.push(
          ...catalogoAnterior.map((c) => ({
            ...c,
            id: "c_" + Date.now() + "_" + c.id,
            trimestreId: novo.id
          }))
        );
      }
    }

    await store.save();

    feedbackText.textContent = importarRecorrentes
      ? nome + " criado com pedidos recorrentes importados!"
      : nome + " criado com sucesso!";
    feedback.classList.remove("hidden");
    setTimeout(() => feedback.classList.add("hidden"), 3000);

    renderQuarters();
  });

  renderQuarters();
  return container;
}

/* ------------------------------------------------------------------ */
/| Tela 2 — Configurar Trimestre e Prazos                               */
/* ------------------------------------------------------------------ */
export async function mountPrazos({ store }) {
  const { state } = store;
  const app = document.getElementById("app");

  const container = mountShell({
    container: app,
    titulo: "Configurar Trimestre e Prazos",
    subtitulo: "OpenEBD · Defina identificação, cobrança PIX e datas do cronograma",
    nav: "padrao",
    ativo: "Trimestre"
  });

  const atual = store.trimestreAtivo() || { nome: "", chavePix: "", dataLimite: "", chegada: "", primeiraAula: "" };

  container.innerHTML = `
    <section aria-labelledby="id-payment-title" class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
      <h2 id="id-payment-title" class="font-headline text-headline-md text-on-surface">Identificação e Pagamento</h2>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
        <div class="flex flex-col gap-gutter-xs">
          <label for="quarter-title" class="font-label text-label-md text-on-surface">Nome do Trimestre</label>
          <input id="quarter-title" type="text" value="${escapeHtml(atual.nome || "")}" placeholder="Ex.: 1º Trimestre 2027" class="w-full min-h-11 px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none">
        </div>
        <div class="flex flex-col gap-gutter-xs">
          <label for="church-name" class="font-label text-label-md text-on-surface">Nome da Igreja / Congregação</label>
          <input id="church-name" type="text" value="${escapeHtml(state.igreja?.nome || "")}" placeholder="Ex.: Igreja Evangélica Central" class="w-full min-h-11 px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none">
        </div>
        <div class="flex flex-col gap-gutter-xs">
          <label for="pix-key" class="font-label text-label-md text-on-surface">Chave PIX para Recebimento</label>
          <input id="pix-key" type="text" value="${escapeHtml(atual.chavePix || state.igreja?.chavePix || "")}" placeholder="E-mail, CNPJ, telefone ou chave aleatória" class="w-full min-h-11 px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-mono text-mono-md focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none">
        </div>
      </div>
    </section>

    <section aria-labelledby="schedule-title" class="flex flex-col gap-gutter-md">
      <div>
        <h2 id="schedule-title" class="font-headline text-headline-md text-on-surface">Cronograma do Trimestre</h2>
        <p class="font-body text-body-md text-on-surface-variant">Defina as três datas principais para acompanhar os prazos de pedido e entrega.</p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
        <article class="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md">
          <div class="flex items-start gap-gutter-sm">
            <span class="w-10 h-10 rounded-full bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">${icon("schedule", "text-[20px]")}</span>
            <div class="flex flex-col gap-gutter-xs">
              <label for="date-deadline" class="font-title text-title-md text-on-surface">Data Limite para Pedidos</label>
              <p class="font-body text-label-md text-on-surface-variant">Prazo para fechar a lista com a livraria</p>
            </div>
          </div>
          <input id="date-deadline" type="date" value="${escapeHtml(atual.dataLimite || "")}" class="w-full min-h-11 px-gutter-md py-gutter-sm rounded bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none">
        </article>

        <article class="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md">
          <div class="flex items-start gap-gutter-sm">
            <span class="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">${icon("delivery_dining", "text-[20px]")}</span>
            <div class="flex flex-col gap-gutter-xs">
              <label for="date-arrival" class="font-title text-title-md text-on-surface">Previsão de Chegada</label>
              <p class="font-body text-label-md text-on-surface-variant">Data estimada de entrega na igreja</p>
            </div>
          </div>
          <input id="date-arrival" type="date" value="${escapeHtml(atual.chegada || "")}" class="w-full min-h-11 px-gutter-md py-gutter-sm rounded bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none">
        </article>

        <article class="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md">
          <div class="flex items-start gap-gutter-sm">
            <span class="w-10 h-10 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">${icon("check_circle", "text-[20px]")}</span>
            <div class="flex flex-col gap-gutter-xs">
              <label for="date-start" class="font-title text-title-md text-on-surface">Início das Aulas (1º Domingo)</label>
              <p class="font-body text-label-md text-on-surface-variant">Abertura oficial do trimestre</p>
            </div>
          </div>
          <input id="date-start" type="date" value="${escapeHtml(atual.primeiraAula || "")}" class="w-full min-h-11 px-gutter-md py-gutter-sm rounded bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none">
        </article>
      </div>

      <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
          <span class="font-title text-title-md text-on-surface">Linha do Tempo do Cronograma</span>
          <span id="days-remaining-badge" role="status" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-md tabular-nums">
            ${icon("schedule", "text-[16px]")}
            <span id="days-remaining-text">--</span>
          </span>
        </div>
        <div class="grid grid-cols-3 gap-gutter-sm items-center pt-gutter-xs">
          <div class="flex flex-col gap-gutter-xs">
            <div class="h-2.5 rounded-full bg-warning"></div>
            <span id="tl-deadline" class="font-label text-label-sm text-on-surface tabular-nums">--/-- · Prazo Pedidos</span>
          </div>
          <div class="flex flex-col gap-gutter-xs">
            <div class="h-2.5 rounded-full bg-primary"></div>
            <span id="tl-arrival" class="font-label text-label-sm text-on-surface tabular-nums">--/-- · Chegada</span>
          </div>
          <div class="flex flex-col gap-gutter-xs">
            <div class="h-2.5 rounded-full bg-success"></div>
            <span id="tl-start" class="font-label text-label-sm text-on-surface tabular-nums">--/-- · 1º Domingo</span>
          </div>
        </div>
      </div>
    </section>

    <section class="flex flex-col gap-gutter-md">
      <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div class="flex items-start gap-gutter-md">
          <span class="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">${icon("person", "text-[20px]")}</span>
          <p class="font-body text-body-md text-on-surface text-pretty">Importar famílias e pedidos recorrentes do trimestre anterior (zerando pagamentos e entregas)</p>
        </div>
        <button id="import-toggle" type="button" role="switch" aria-checked="true" aria-label="Importar famílias e pedidos recorrentes do trimestre anterior" class="shrink-0 min-h-11 inline-flex items-center gap-gutter-sm pl-gutter-md pr-gutter-xs py-gutter-xs rounded-full bg-primary text-on-primary font-label text-label-md transition-colors duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <span id="import-toggle-label">Ativado</span>
          <span class="w-7 h-7 rounded-full bg-on-primary text-primary flex items-center justify-center">${icon("check", "text-[18px]")}</span>
        </button>
      </div>

      <div id="save-feedback" class="hidden rounded-md bg-success-container text-on-success-container px-gutter-md py-gutter-sm flex items-center gap-gutter-sm" role="status">
        ${icon("check_circle", "text-[20px] shrink-0")}
        <span id="save-feedback-text" class="font-label text-label-md">Trimestre ativado com sucesso!</span>
      </div>

      <div class="flex justify-end">
        <button id="activate-quarter-btn" type="button" class="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-sm min-h-11 px-gutter-xl py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change">
          ${icon("check_circle", "text-[20px]")} Salvar e Ativar Trimestre
        </button>
      </div>
    </section>`;

  const badge = container.querySelector("#days-remaining-badge");
  const daysText = container.querySelector("#days-remaining-text");

  function renderTimeline() {
    const deadline = container.querySelector("#date-deadline").value;
    const arrival = container.querySelector("#date-arrival").value;
    const start = container.querySelector("#date-start").value;

    container.querySelector("#tl-deadline").textContent = formatShortDate(deadline) + " · Prazo Pedidos";
    container.querySelector("#tl-arrival").textContent = formatShortDate(arrival) + " · Chegada";
    container.querySelector("#tl-start").textContent = formatShortDate(start) + " · 1º Domingo";

    if (!deadline) {
      daysText.textContent = "Defina a data limite para calcular";
      return;
    }
    const diff = diffDias(deadline);
    if (diff > 0) {
      daysText.textContent = "Faltam " + diff + (diff === 1 ? " dia" : " dias") + " para o prazo de pedidos";
    } else if (diff === 0) {
      daysText.textContent = "O prazo de pedidos vence hoje";
    } else {
      daysText.textContent = "Prazo encerrado há " + Math.abs(diff) + " dias";
      badge.className =
        "inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-error-container text-on-error-container font-label text-label-md tabular-nums";
    }
  }

  ["date-deadline", "date-arrival", "date-start"].forEach((id) => {
    container.querySelector("#" + id).addEventListener("change", renderTimeline);
  });

  const toggle = container.querySelector("#import-toggle");
  toggle.addEventListener("click", () => {
    const enabled = toggle.getAttribute("aria-checked") !== "true";
    toggle.setAttribute("aria-checked", String(enabled));
    container.querySelector("#import-toggle-label").textContent = enabled ? "Ativado" : "Desativado";
  });

  container.querySelector("#activate-quarter-btn").addEventListener("click", async () => {
    const titulo = container.querySelector("#quarter-title").value.trim() || "Trimestre";
    const pix = container.querySelector("#pix-key").value.trim();
    const dataLimite = container.querySelector("#date-deadline").value;
    const chegada = container.querySelector("#date-arrival").value;
    const primeiraAula = container.querySelector("#date-start").value;
    const igreja = container.querySelector("#church-name").value.trim();

    state.igreja.nome = igreja;
    state.igreja.chavePix = pix;

    const ano = dataLimite ? new Date(dataLimite).getFullYear() : new Date().getFullYear();
    const numero = parseInt(titulo.match(/\d+/)?.[0] || "1", 10);

    state.trimestres.forEach((t) => {
      t.ativo = false;
    });

    const existente = state.trimestres.find((t) => t.ano === ano && t.numero === numero);
    let alvo;
    if (existente) {
      existente.nome = titulo;
      existente.chavePix = pix;
      existente.dataLimite = dataLimite;
      existente.chegada = chegada;
      existente.primeiraAula = primeiraAula;
      existente.ativo = true;
      existente.updatedAt = new Date().toISOString();
      alvo = existente;
    } else {
      alvo = novoTrimestre(titulo, ano, numero, pix, dataLimite, chegada, primeiraAula);
      alvo.ativo = true;
      state.trimestres.push(alvo);
    }

    state.trimestreAtivo = alvo.id;
    await store.save();

    const feedback = container.querySelector("#save-feedback");
    container.querySelector("#save-feedback-text").textContent =
      titulo + " ativado com cronograma atualizado!";
    feedback.classList.remove("hidden");
    setTimeout(() => feedback.classList.add("hidden"), 3000);

    renderTimeline();
  });

  renderTimeline();
  return container;
}
