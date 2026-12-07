/* Carrinho de revistas compartilhado entre "Novo Pedido" e "Fazer Pedido". */

import { escapeHtml, formatBRL } from "./shell.js";
import { icon } from "./icons.js";

export function createCart() {
  let itens = [];

  return {
    get itens() {
      return itens;
    },
    adicionar(item) {
      const existente = itens.find((i) => i.catalogoId === item.catalogoId);
      if (existente) {
        existente.quantidade += item.quantidade;
      } else {
        itens.push({ ...item });
      }
      return itens;
    },
    atualizarQtd(idx, qtd) {
      if (!itens[idx]) return;
      itens[idx].quantidade = Math.max(1, Number(qtd) || 1);
    },
    remover(idx) {
      itens.splice(idx, 1);
    },
    limpar() {
      itens = [];
    },
    get total() {
      return itens.reduce((s, i) => s + (Number(i.preco) || 0) * (Number(i.quantidade) || 0), 0);
    },
    get totalItens() {
      return itens.reduce((s, i) => s + (Number(i.quantidade) || 0), 0);
    },
    vazio() {
      return itens.length === 0;
    },
    render({ container, totalEl, onChange }) {
      if (!container) return;
      if (itens.length === 0) {
        container.innerHTML = `
          <div class="text-center py-gutter-xl text-on-surface-variant">
            ${icon("shopping_basket", "text-[28px]")}
            <h3 class="font-headline text-headline-md mb-gutter-sm">Seu carrinho está vazio</h3>
            <p class="font-body text-body-md">Adicione revistas usando o botão abaixo.</p>
          </div>`;
        if (totalEl) totalEl.textContent = "R$ 0,00";
        return;
      }
      container.innerHTML = itens.map((item, idx) => `
        <div class="border border-outline-variant rounded-md p-gutter-md flex items-center justify-between gap-gutter-md mb-gutter-sm">
          <div>
            <h4 class="font-title text-title-md text-on-surface">${escapeHtml(item.classe)} — ${escapeHtml(item.edicao)}</h4>
            <p class="font-body text-body-md text-on-surface-variant">${formatBRL(item.preco)}</p>
          </div>
          <div class="flex items-center gap-gutter-sm">
            <label class="sr-only" for="qtd-${idx}">Quantidade</label>
            <input id="qtd-${idx}" type="number" min="1" value="${item.quantidade}" class="w-16 text-center font-mono text-mono-md min-h-11 rounded border border-outline-variant bg-surface-container-lowest text-on-surface">
            <button type="button" data-cart-qty="${idx}" class="min-h-11 w-11 rounded bg-primary text-on-primary flex items-center justify-center" aria-label="Atualizar quantidade">${icon("sync", "text-[18px]")}</button>
            <button type="button" data-cart-remove="${idx}" class="min-h-11 w-11 rounded bg-error text-on-error flex items-center justify-center" aria-label="Remover item">${icon("close", "text-[18px]")}</button>
          </div>
        </div>`).join("");
      if (totalEl) totalEl.textContent = formatBRL(this.total);
      container.querySelectorAll("[data-cart-qty]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.getAttribute("data-cart-qty"));
          const input = container.querySelector("#qtd-" + idx);
          this.atualizarQtd(idx, input ? input.value : 1);
          onChange();
        });
      });
      container.querySelectorAll("[data-cart-remove]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.remover(Number(btn.getAttribute("data-cart-remove")));
          onChange();
        });
      });
    }
  };
}
