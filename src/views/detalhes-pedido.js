import { mountShell, formatBRL, escapeHtml } from "../components/shell.js";
import { icon } from "../components/icons.js";
import { initStore } from "../components/store.js";

async function main() {
  const store = await initStore();
  const { state } = store;

  const app = document.getElementById("app");
  const trimestre = store.trimestreAtivo();

  const params = new URLSearchParams(window.location.search);
  const pedidoId = params.get("id");
  const pedido = pedidoId ? state.pedidos.find((p) => p.id === pedidoId) : null;
  const responsavel = pedido ? state.pessoas.find((p) => p.id === pedido.responsavelId) : null;

  const container = mountShell({
    container: app,
    titulo: "Detalhes do Pedido",
    subtitulo: responsavel ? `Membro: ${responsavel.nome}` : "",
    nav: "padrao",
    ativo: "",
    trimestreId: trimestre ? trimestre.id : "",
    trimestreNome: trimestre ? trimestre.nome : ""
  });

  if (!pedido) {
    container.innerHTML = `
      <div class="text-center py-gutter-xl text-on-surface-variant">
        ${icon("menu_book", "text-[28px]")}
        <h3 class="font-headline text-headline-md mb-gutter-sm">Pedido não encontrado</h3>
        <p class="font-body text-body-md">O pedido solicitado não existe.</p>
      </div>`;
    return;
  }

  // Calcular totais do pedido
  let totalPedido = 0;
  const itensHtml = pedido.itens.map((item) => {
    const cat = state.catalogo.find((c) => c.id === item.catalogoId);
    const preco = cat ? Number(cat.valorAluno) : Number(item.preco);
    const quantidade = Number(item.quantidade);
    const subtotal = preco * quantidade;
    totalPedido += subtotal;
    const entregue = pedido.entrega && pedido.entrega[item.catalogoId];
    return `
      <div class="border border-outline-variant rounded-md p-gutter-md mb-gutter-sm">
        <div class="flex items-center justify-between mb-gutter-sm">
          <h4 class="font-title text-title-md text-on-surface">${escapeHtml(item.classe)} — ${escapeHtml(item.edicao)}</h4>
          <span class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full ${entregue ? "bg-success-container text-on-success-container" : "bg-warning-container text-on-warning-container"} font-label text-label-md">
            ${entregue ? icon("check_circle", "text-[14px]") + " Entregue" : icon("schedule", "text-[14px]") + " Pendente"}
          </span>
        </div>
        <p class="font-body text-body-md text-on-surface-variant">${quantidade}x ${formatBRL(preco)} = ${formatBRL(subtotal)}</p>
      </div>`;
  }).join("");

  const statusHtml = `
    <div class="flex items-center justify-between mb-gutter-md">
      <h4 class="font-title text-title-md text-on-surface">Status do Pagamento</h4>
      <span class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full ${pedido.pagamento === "Pago" ? "bg-success-container text-on-success-container" : pedido.pagamento === "Pendente" ? "bg-warning-container text-on-warning-container" : "bg-primary-container text-on-primary-container"} font-label text-label-lg">
        ${icon(pedido.pagamento === "Pago" ? "check_circle" : pedido.pagamento === "Pendente" ? "schedule" : "payments", "text-[18px]")} ${pedido.pagamento}
      </span>
    </div>`;

  // Prévia da mensagem WhatsApp
  const mensagem = `*Pedido EBD*\nMembro: ${escapeHtml(responsavel?.nome || "—")}\n${pedido.itens.map((i) => `${i.quantidade}x ${i.classe} — ${i.edicao}`).join("\n")}\nTotal: ${formatBRL(totalPedido)}\nStatus: ${pedido.pagamento}`;
  const whatsappUrl = responsavel?.telefone ? `https://wa.me/55${responsavel.telefone.replace(/\D/g, "")}?text=${encodeURIComponent(mensagem)}` : "";

  container.innerHTML = `
    <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg">
      <h2 class="font-headline text-headline-md text-on-surface mb-gutter-md">Itens do Pedido</h2>
      <div>${itensHtml}</div>
      <div class="pt-gutter-md border-t border-outline-variant flex items-center justify-between">
        <p class="font-label text-label-md text-on-surface-variant">Total do Pedido</p>
        <p class="font-headline text-headline-lg text-on-surface tabular-nums">${formatBRL(totalPedido)}</p>
      </div>
    </div>

    <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg mt-gutter-md">
      ${statusHtml}
    </div>

    <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg mt-gutter-md">
      <h3 class="font-headline text-headline-md text-on-surface mb-gutter-md">Prévia WhatsApp</h3>
      <pre class="bg-surface-container-low border border-outline-variant rounded p-gutter-md font-mono text-mono-md text-on-surface whitespace-pre-wrap">${escapeHtml(mensagem)}</pre>
      ${whatsappUrl ? `
        <a href="${whatsappUrl}" target="_blank" class="mt-gutter-md inline-flex items-center justify-center gap-gutter-sm min-h-11 px-gutter-lg rounded bg-success text-on-success font-label text-label-lg">${icon("chat", "text-[18px]")} Abrir WhatsApp</a>` : `
        <p class="mt-gutter-md font-body text-body-md text-on-surface-variant">Membro sem WhatsApp cadastrado.</p>`}
    </div>`;
}

main();
