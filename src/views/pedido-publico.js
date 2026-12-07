/* Pedido público de revistas — tela de autoatendimento (membro monta o pedido e envia no WhatsApp). */

import { mountShell, formatBRL, escapeHtml } from "../components/shell.js";
import { icon } from "../components/icons.js";
import { initStore } from "../components/store.js";
import { novaPessoa, novoPedido, calcularTotais } from "../lib/core-data.js";

async function main() {
  const store = await initStore();
  const { state } = store;
  const app = document.getElementById("app");
  const trimestre = store.trimestreAtivo();

  const catalogo = state.catalogo.filter(
    (c) => !trimestre || !c.trimestreId || c.trimestreId === trimestre.id
  );

  const container = mountShell({
    container: app,
    titulo: "OpenEBD",
    subtitulo: state.igreja?.nome || "Assembleia de Deus - Congregação Central",
    nav: "padrao",
    ativo: ""
  });

  const prazo = trimestre?.dataLimite
    ? trimestre.dataLimite.split("-").reverse().join("/")
    : "";

  container.innerHTML = `
    <div class="flex items-center gap-gutter-sm">
      <span class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-md tabular-nums">
        ${icon("schedule", "text-[16px]")}
        ${trimestre ? `${escapeHtml(trimestre.nome)}${prazo ? " • Pedidos até " + prazo : ""}` : "Sem trimestre ativo"}
      </span>
    </div>

    <section aria-labelledby="sec-dados-title" class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md shadow-sm flex flex-col gap-gutter-md">
      <h2 id="sec-dados-title" class="font-headline text-headline-md text-on-surface">Seus Dados</h2>

      <div class="flex flex-col gap-gutter-xs">
        <label for="member-name" class="font-label text-label-lg text-on-surface">Seu Nome Completo</label>
        <input id="member-name" type="text" placeholder="Ex.: Maria Aparecida Silva" class="w-full min-h-12 px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-lg focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none">
      </div>

      <div class="flex flex-col gap-gutter-xs">
        <label for="member-whatsapp" class="font-label text-label-lg text-on-surface">Seu WhatsApp (opcional)</label>
        <input id="member-whatsapp" type="tel" placeholder="(19) 99876-5432" class="w-full min-h-12 px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-lg tabular-nums focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none">
      </div>
    </section>

    <section aria-labelledby="sec-revistas-title" class="flex flex-col gap-gutter-sm">
      <div class="flex items-center justify-between gap-gutter-sm">
        <h2 id="sec-revistas-title" class="font-headline text-headline-md text-on-surface">Escolha as Revistas</h2>
        <button id="open-picker-btn" type="button" class="inline-flex items-center justify-center gap-gutter-xs min-h-11 px-gutter-md py-gutter-xs rounded bg-primary-container text-on-primary-container font-label text-label-md hover:bg-primary hover:text-on-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary transition-colors duration-state-change">
          ${icon("add", "text-[18px]")} Adicionar Revista
        </button>
      </div>

      <div id="magazines-list" class="flex flex-col gap-gutter-sm"></div>

      <div id="empty-magazines" class="hidden rounded-md border border-dashed border-outline-variant bg-surface-container-lowest p-gutter-lg text-center flex flex-col items-center gap-gutter-xs">
        ${icon("menu_book", "text-[28px] text-on-surface-variant")}
        <p class="font-title text-title-md text-on-surface">Nenhuma revista adicionada</p>
        <p class="font-body text-body-md text-on-surface-variant">Toque em "+ Adicionar Revista" para ver as opções e valores.</p>
      </div>
    </section>

    <section aria-label="Observação do pedido" class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
      <label for="order-notes" class="font-label text-label-lg text-on-surface">Observação (ex: nomes dos familiares)</label>
      <input id="order-notes" type="text" placeholder="Ex.: 1 para minha esposa, 1 para meu filho Pedro" class="w-full min-h-11 px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none">
    </section>

    <div id="public-feedback" class="hidden rounded-md bg-success-container text-on-success-container p-gutter-md flex items-center gap-gutter-sm" role="status">
      ${icon("check_circle", "text-[20px] shrink-0")}
      <span id="public-feedback-text" class="font-label text-label-md">Pedido pronto para envio no WhatsApp!</span>
    </div>

    <div class="sticky bottom-0 z-20 bg-surface-container-lowest border-t border-outline-variant px-gutter-md py-gutter-md shadow-sm flex flex-col gap-gutter-sm">
      <div class="flex items-center justify-between">
        <span class="font-label text-label-md text-on-surface-variant">Resumo do seu pedido</span>
        <p id="sticky-total" class="font-headline text-headline-md text-on-surface tabular-nums">Total: 0 revistas • R$ 0,00</p>
      </div>
      <button id="send-wa-btn" type="button" class="w-full inline-flex items-center justify-center gap-gutter-sm min-h-12 px-gutter-lg py-gutter-sm rounded bg-success text-on-success font-label text-label-lg hover:bg-success-container hover:text-on-success-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-success transition-colors duration-state-change">
        ${icon("chat", "text-[20px]")} Enviar Pedido pelo WhatsApp
      </button>
    </div>

    <div id="magazine-picker-modal" class="hidden fixed inset-0 z-50 flex items-end justify-center bg-on-surface/40" role="dialog" aria-modal="true" aria-labelledby="picker-modal-title">
      <div class="bg-surface-container-lowest border-t border-outline-variant rounded-t-xl shadow-xl max-w-md w-full p-gutter-lg flex flex-col gap-gutter-md">
        <div class="flex items-center justify-between gap-gutter-md">
          <div>
            <h3 id="picker-modal-title" class="font-headline text-headline-md text-on-surface">Escolher Revista</h3>
            <p class="font-body text-body-md text-on-surface-variant">Toque na opção desejada para adicionar ao pedido</p>
          </div>
          <button id="close-picker-btn" type="button" aria-label="Fechar opções" class="inline-flex items-center justify-center w-11 h-11 rounded bg-surface-container-lowest text-on-surface-variant border border-outline-variant hover:bg-surface-container-low hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary shrink-0">
            ${icon("close", "text-[20px]")}
          </button>
        </div>
        <div id="picker-options-list" class="flex flex-col gap-gutter-sm"></div>
      </div>
    </div>`;

  const listEl = container.querySelector("#magazines-list");
  const emptyEl = container.querySelector("#empty-magazines");
  const totalEl = container.querySelector("#sticky-total");
  const feedback = container.querySelector("#public-feedback");
  const feedbackText = container.querySelector("#public-feedback-text");
  const pickerModal = container.querySelector("#magazine-picker-modal");
  const pickerList = container.querySelector("#picker-options-list");

  // Um item por entrada de catálogo (classe + edição), com preço de venda.
  const magazines = catalogo.map((c) => ({
    catalogoId: c.id,
    title: `${c.classe} - ${c.edicao}`,
    classe: c.classe,
    edicao: c.edicao,
    price: Number(c.valorAluno) || 0,
    qty: 0
  }));

  function updateTotal() {
    let count = 0;
    let sum = 0;
    magazines.forEach((m) => {
      count += m.qty;
      sum += m.qty * m.price;
    });
    totalEl.textContent =
      "Total: " + count + (count === 1 ? " revista" : " revistas") + " • " + formatBRL(sum);
  }

  function renderSelected() {
    const selected = magazines.filter((m) => m.qty > 0);
    listEl.innerHTML = "";
    emptyEl.classList.toggle("hidden", selected.length > 0);
    if (selected.length === 0) return;

    selected.forEach((mag) => {
      const card = document.createElement("article");
      card.className =
        "bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md shadow-sm flex items-center justify-between gap-gutter-sm";
      card.innerHTML = `
        <div class="min-w-0 flex-1 flex flex-col gap-gutter-xs">
          <h3 class="font-title text-title-md text-on-surface leading-snug">${escapeHtml(mag.title)}</h3>
          <span class="font-mono text-mono-md text-primary tabular-nums">${formatBRL(mag.price)} cada</span>
        </div>
        <div class="shrink-0 inline-flex items-center rounded border border-outline-variant bg-surface-container-low p-gutter-xs gap-gutter-xs">
          <button type="button" data-step="-1" aria-label="Remover uma ${escapeHtml(mag.title)}" class="w-10 h-10 rounded-sm bg-surface-container-lowest text-on-surface hover:bg-surface-container flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">−</button>
          <span class="w-7 text-center font-headline text-title-md text-on-surface tabular-nums">${mag.qty}</span>
          <button type="button" data-step="1" aria-label="Adicionar uma ${escapeHtml(mag.title)}" class="w-10 h-10 rounded-sm bg-primary text-on-primary hover:bg-on-primary-container flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">${icon("add", "text-[18px]")}</button>
        </div>`;
      card.querySelectorAll("[data-step]").forEach((btn) => {
        btn.addEventListener("click", () => {
          mag.qty = Math.max(0, mag.qty + Number(btn.getAttribute("data-step")));
          renderSelected();
          updateTotal();
        });
      });
      listEl.appendChild(card);
    });
  }

  function renderPicker() {
    pickerList.innerHTML = "";
    if (magazines.length === 0) {
      pickerList.innerHTML = `<p class="font-body text-body-md text-on-surface-variant">Catálogo vazio. Cadastre as revistas em Configurações.</p>`;
      return;
    }
    magazines.forEach((mag) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "w-full min-h-12 px-gutter-md py-gutter-sm rounded-md border border-outline-variant bg-surface-container-low hover:border-primary hover:bg-primary-container text-on-surface flex items-center justify-between gap-gutter-sm transition-colors duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";
      btn.innerHTML = `
        <span class="font-title text-title-md text-left">${escapeHtml(mag.title)}</span>
        <span class="inline-flex items-center gap-gutter-xs font-mono text-mono-md text-primary tabular-nums shrink-0">
          ${formatBRL(mag.price)} ${icon("add", "text-[18px]")}
        </span>`;
      btn.addEventListener("click", () => {
        mag.qty += 1;
        pickerModal.classList.add("hidden");
        renderSelected();
        updateTotal();
      });
      pickerList.appendChild(btn);
    });
  }

  container.querySelector("#open-picker-btn").addEventListener("click", () => {
    renderPicker();
    pickerModal.classList.remove("hidden");
  });
  container.querySelector("#close-picker-btn").addEventListener("click", () => {
    pickerModal.classList.add("hidden");
  });

  container.querySelector("#send-wa-btn").addEventListener("click", async () => {
    const nome = container.querySelector("#member-name").value.trim();
    const telefone = container.querySelector("#member-whatsapp").value.trim();
    const observacao = container.querySelector("#order-notes").value.trim();
    const selecionados = magazines.filter((m) => m.qty > 0);

    if (selecionados.length === 0) {
      alert("Escolha pelo menos uma revista.");
      return;
    }

    const linhas = selecionados.map((m) => `- ${m.qty}x ${m.title} (${formatBRL(m.price)})`).join("\n");
    const total = selecionados.reduce((s, m) => s + m.qty * m.price, 0);
    const mensagem =
      `*Pedido de Revistas EBD*\n` +
      `Nome: ${nome || "Irmão(ã)"}\n` +
      (telefone ? `WhatsApp: ${telefone}\n` : "") +
      (observacao ? `Observação: ${observacao}\n` : "") +
      `${linhas}\nTotal: ${formatBRL(total)}`;

    // Persiste o pedido público no estado local (membro + pedido + itens).
    try {
      let pessoa = state.pessoas.find((p) => p.nome === nome && nome);
      if (!pessoa) {
        pessoa = novaPessoa(nome || "Irmão(ã)", selecionados[0].classe, null, null, telefone || null);
        state.pessoas.push(pessoa);
      }
      const pedido = novoPedido(
        pessoa.id,
        telefone ? [telefone] : null,
        selecionados.map((m) => ({
          catalogoId: m.catalogoId,
          classe: m.classe,
          edicao: m.edicao,
          quantidade: m.qty,
          preco: m.price
        })),
        0
      );
      pedido.pagamento = "Pendente";
      if (trimestre) pedido.trimestreId = trimestre.id;
      state.pedidos.push(pedido);
      await store.save();
    } catch (err) {
      console.error("Falha ao salvar pedido público:", err);
    }

    feedbackText.textContent =
      `Pedido de ${nome || "Irmão(ã)"} (${totalEl.textContent}) pronto para envio no WhatsApp!`;
    feedback.classList.remove("hidden");

    const destino = telefone ? `https://wa.me/55${telefone.replace(/\D/g, "")}?text=${encodeURIComponent(mensagem)}` : "";
    if (destino) {
      window.open(destino, "_blank");
    } else {
      navigator.clipboard
        ?.writeText(mensagem)
        .then(() => alert("Pedido salvo e resumo copiado. Cole no WhatsApp da igreja."))
        .catch(() => prompt("Copie o resumo do pedido:", mensagem));
    }
  });

  renderSelected();
  updateTotal();

  // Mantém o total em sincronia com o cálculo oficial quando houver catálogo.
  const totais = calcularTotais(state);
  if (totais.totalRevistas === 0 && magazines.length === 0) {
    emptyEl.classList.remove("hidden");
  }
}

main();
