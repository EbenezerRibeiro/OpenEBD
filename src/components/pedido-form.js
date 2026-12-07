/* Formulário de pedido (Novo Pedido / Fazer Pedido): membro + itens + pagamento. */

import { mountShell, formatBRL, escapeHtml } from "../components/shell.js";
import { createCart } from "../components/carrinho.js";
import { novoPedido } from "../lib/core-data.js";

export async function mountPedido({ store, titulo, nav, ativo, subtitulo, onSalvo }) {
  const { state } = store;
  const app = document.getElementById("app");
  const trimestre = store.trimestreAtivo();

  const container = mountShell({ container: app, titulo, subtitulo, nav, ativo });
  const cart = createCart();

  container.innerHTML = `
    ${!trimestre ? `
      <div class="bg-warning-container text-on-warning-container rounded-md p-gutter-md font-body text-body-md">
        Crie um trimestre primeiro em Configurações.
      </div>` : ""}
    <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg">
      <label class="font-label text-label-md text-on-surface-variant mb-gutter-sm block" for="pessoa-select">Responsável pelo Pedido</label>
      <select id="pessoa-select" class="w-full min-h-11 px-gutter-md rounded bg-surface border border-outline-variant text-on-surface">
        <option value="">Selecionar membro...</option>
        ${state.pessoas.map((p) => `<option value="${p.id}">${escapeHtml(p.nome)}</option>`).join("")}
      </select>
    </div>

    <div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg">
      <h2 class="font-headline text-headline-md text-on-surface mb-gutter-md">Adicionar Revistas</h2>
      <div class="grid grid-cols-1 md:grid-cols-4 gap-gutter-md">
        <input id="add-classe" type="text" placeholder="Classe (ex: Adultos)" class="w-full min-h-11 px-gutter-md rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md">
        <input id="add-edicao" type="text" placeholder="Edição (ex: Aluno)" class="w-full min-h-11 px-gutter-md rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md">
        <input id="add-qtd" type="number" min="1" placeholder="Qtd" class="w-full min-h-11 px-gutter-md rounded bg-surface border border-outline-variant text-on-surface font-mono text-mono-md">
        <button id="add-item" class="min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg">Adicionar</button>
      </div>
    </div>

    <div>
      <h2 class="font-headline text-headline-md text-on-surface mb-gutter-sm">Seu Carrinho</h2>
      <div id="carrello-list"></div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-md border-t border-outline-variant">
      <div>
        <p class="font-label text-label-md text-on-surface-variant">Total</p>
        <p id="carrello-total" class="font-headline text-headline-lg text-on-surface">R$ 0,00</p>
      </div>
      <select id="pagamento-select" class="min-h-11 px-gutter-md rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md">
        <option value="Pendente">Pendente</option>
        <option value="Pago">Pago</option>
        <option value="Subsidiado">Subsidiado</option>
      </select>
      <button id="salvar-pedido" class="min-h-11 px-gutter-xl rounded bg-primary text-on-primary font-label text-label-lg">Salvar Pedido</button>
    </div>`;

  const list = container.querySelector("#carrello-list");
  const totalEl = container.querySelector("#carrello-total");
  const render = () => cart.render({ container: list, totalEl, onChange: render });
  render();

  container.querySelector("#add-item").addEventListener("click", () => {
    const classe = container.querySelector("#add-classe").value.trim();
    const edicao = container.querySelector("#add-edicao").value.trim();
    const qtd = Number(container.querySelector("#add-qtd").value) || 0;

    if (!classe || !edicao || qtd < 1) {
      alert("Preencha classe, edição e quantidade");
      return;
    }

    const cat = state.catalogo.find(
      (c) => (c.classe || "").toLowerCase() === classe.toLowerCase() && (c.edicao || "").toLowerCase() === edicao.toLowerCase()
    );

    let preco = cat ? Number(cat.valorAluno) : null;
    let catalogoId = cat ? cat.id : "temp_" + Date.now();
    if (!cat) {
      const informado = prompt("Preço não encontrado. Defina o preço de venda (R$):", "15.00");
      if (!informado) return;
      preco = Number(informado);
    }

    cart.adicionar({ catalogoId, classe, edicao, quantidade: qtd, preco });
    container.querySelector("#add-classe").value = "";
    container.querySelector("#add-edicao").value = "";
    container.querySelector("#add-qtd").value = "";
    render();
  });

  container.querySelector("#salvar-pedido").addEventListener("click", async () => {
    if (cart.vazio()) {
      alert("Adicione revistas ao carrinho primeiro");
      return;
    }
    const responsavelId = container.querySelector("#pessoa-select").value;
    if (!responsavelId) {
      alert("Selecione ou crie um membro");
      return;
    }
    const pagamento = container.querySelector("#pagamento-select").value || "Pendente";
    const itens = cart.itens.map((i) => ({
      catalogoId: i.catalogoId,
      classe: i.classe,
      edicao: i.edicao,
      quantidade: i.quantidade,
      preco: i.preco
    }));
    const pedido = novoPedido(responsavelId, null, itens, 0);
    pedido.pagamento = pagamento;
    if (trimestre) pedido.trimestreId = trimestre.id;
    state.pedidos.push(pedido);
    await store.save();
    cart.limpar();
    render();
    if (onSalvo) onSalvo(pedido);
    else alert("Pedido salvo com sucesso!");
  });

  return { container, cart, store };
}
