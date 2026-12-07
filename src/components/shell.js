/* OpenEBD — shell compartilhado (header sticky + navegação inferior).
   Equivalente ao header/nav repetidos nas telas estáticas. */

import { icon } from "./icons.js";
import { getNomeIgreja, getLogoSource } from "../lib/logo-config.js";

const NAV_ITEMS = {
  padrao: [
    { href: "./dashboard.html", label: "Início", icon: "dashboard" },
    { href: "./configurar-prazos.html", label: "Trimestre", icon: "calendar_month" },
    { href: "./backup.html", label: "Backup", icon: "shield" }
  ],
  domingo: [
    { href: "../index.html", label: "Início", icon: "dashboard" },
    { href: "./distribuicao-domingo.html", label: "Domingo", icon: "inventory_2" },
    { href: "./novo-pedido.html", label: "Novo", icon: "add_shopping_cart" }
  ],
  novo: [
    { href: "../index.html", label: "Início", icon: "dashboard" },
    { href: "./distribuicao-domingo.html", label: "Domingo", icon: "inventory_2" },
    { href: "./backup.html", label: "Backup", icon: "shield" }
  ]
};

export function logoMarkup() {
  const src = getLogoSource();
  if (src) {
    return `<img src="${src}" alt="Logo da igreja" class="w-10 h-10 rounded-full object-cover border-2 border-primary">`;
  }
  const nome = getNomeIgreja() || "Igreja";
  const iniciais = nome
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || "")
    .join("")
    .toUpperCase();
  return `<span class="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-headline text-headline-md" aria-hidden="true">${iniciais || "E"}</span>`;
}

export function renderHeader(titulo, { subtitulo = "", trimestreId = "", trimestreNome = "", extra = "" } = {}) {
  return `
    <header class="bg-surface-container-lowest border-b border-outline-variant sticky top-0 z-20">
      <div class="mx-auto px-gutter-md md:px-gutter-xl py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <div class="flex items-center gap-gutter-md">
          ${logoMarkup()}
          <div>
            <h1 class="font-headline text-headline-lg text-on-surface leading-tight">${titulo}</h1>
            ${subtitulo ? `<p class="font-body text-label-md text-on-surface-variant">${subtitulo}</p>` : ""}
          </div>
        </div>
        <div class="flex items-center gap-gutter-md">
          ${trimestreId ? `
            <label class="sr-only" for="quarter-select">Trimestre</label>
            <select id="quarter-select" data-trimestre-select class="min-h-11 pl-gutter-md pr-10 py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-label text-label-lg focus:border-primary focus:ring-2 focus:ring-primary-container">
              <option value="${trimestreId}" selected>${trimestreNome || "Trimestre"}</option>
            </select>` : ""}
          ${extra}
        </div>
      </div>
    </header>`;
}

export function renderNav(variante = "padrao", ativo = "") {
  const itens = NAV_ITEMS[variante] || NAV_ITEMS.padrao;
  const html = itens
    .map((item) => {
      const ativoClass = item.label === ativo ? "text-primary bg-secondary-container" : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface";
      return `
        <li>
          <a href="${item.href}" class="w-full min-h-14 flex flex-col items-center justify-center gap-gutter-xs rounded ${ativoClass}">
            ${icon(item.icon, "text-[22px]")}
            <span class="font-label text-label-sm font-bold">${item.label}</span>
          </a>
        </li>`;
    })
    .join("");
  return `
    <nav class="sticky bottom-0 bg-surface-container-lowest border-t border-outline-variant" aria-label="Navegação principal">
      <ul class="grid grid-cols-3 gap-gutter-xs max-w-5xl mx-auto">${html}</ul>
    </nav>`;
}

export function mountShell({ container, titulo, subtitulo, nav = "padrao", ativo = "", trimestreId = "", trimestreNome = "", extra = "" }) {
  container.innerHTML = `
    ${renderHeader(titulo, { subtitulo, trimestreId, trimestreNome, extra })}
    <main class="flex-1 mx-auto w-full max-w-7xl px-gutter-md md:px-gutter-xl py-gutter-lg flex flex-col gap-section" data-view></main>
    ${renderNav(nav, ativo)}`;
  return container.querySelector("[data-view]");
}

export function formatBRL(valor) {
  const numero = Number(valor);
  const seguro = Number.isFinite(numero) ? numero : 0;
  return "R$ " + seguro.toFixed(2).replace(".", ",");
}

export function formatBRLCompact(valor) {
  const numero = Number(valor);
  const seguro = Number.isFinite(numero) ? numero : 0;
  return "R$ " + seguro.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export function escapeHtml(valor) {
  const MAP = { "&": "&#38;", "<": "&#60;", ">": "&#62;", '"': "&#34;", "'": "'" };
  return String(valor ?? "").replace(/[&<>"']/g, (c) => MAP[c]);
}
