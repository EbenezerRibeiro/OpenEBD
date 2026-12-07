# OpenEBD-app — Mapa Tela → Rota/View

Migração da UI estática (`/home/bene/OpenBot/OpenEBD`) para o app Tauri.
Destino: `/home/bene/OpenBot/OpenEBD-app/src/views` + `src/components`.

## Convenções (definidas pelo Thomas dev)

- Vanilla JS (sem framework de UI). Navegação por páginas HTML carregadas pelo Vite (multi-page).
- Cada tela: `src/views/<nome>.html` + `src/views/<nome>.js`.
- Dados: `src/lib/core-data.js` (`loadState`, `saveState`, `subscribe`, `novoTrimestre`,
  `novaPessoa`, `novoCatalogo`, `novoPedido`, `calcularTotais`, `exportJSON`, `importJSON`).
- Logo: `src/lib/logo-config.js` (`openebdLogo`, `setNomeIgreja`, `getNomeIgreja`, `getLogoSource`).
- Drive: `src/lib/google-drive-backup.js` (classe `GoogleDriveBackup`, mocks).
- Tailwind v4 via `@tailwindcss/vite` (npm, sem CDN). Tokens em `src/styles.css` (`@theme`).
- Fontes declaradas com fallback de sistema (Albert Sans / PT Sans / Source Code Pro); self-host das
  fontes fica para depois — sem download externo em runtime.
- Ícones Material Symbols substituídos por SVG inline (`src/components/icons.js`) para funcionar offline.

## Mapa

| # | Tela (origem) | Rota/view | Conteúdo e ações | Exports usados |
|---|---|---|---|---|
| 1 | `index.html` (módulos rápidos) | `index.html` (raiz, redireciona) | Entrada do app → dashboard | — |
| 2 | `openebd_dashboard.html` | `src/views/dashboard.html` | KPIs (Total de Revistas, Custo vs Arrecadado + badge pendente, Entregas com % e barra), seletor de trimestre, Exportar WhatsApp, tabela de membros com busca | `loadState`, `calcularTotais`, `setNomeIgreja`, `openebdLogo` |
| 3 | `openebd_pedido_p_blico_de_revistas.html` | `src/views/pedido-publico.html` | Pedido público: nome + WhatsApp opcional, bottom sheet para escolher revistas, observação, barra fixa com total, enviar via WhatsApp | `loadState`, `calcularTotais` (catálogo) |
| 4 | `openebd_fazer_pedido_de_revista.html` | `src/views/fazer-pedido.html` | Responsável (select de membro), adicionar item (classe/edição/preço/qtd), carrinho, total, status Pagamento, salvar | `loadState`, `saveState`, `novoPedido` |
| 5 | `openebd_novo_pedido_de_revistas.html` | `src/views/novo-pedido.html` | Variante multi-revista do carrinho: `carrello-list`, `carrello-total`, `pessoa-select`, `pagamento-select` | `loadState`, `saveState`, `novoPedido` |
| 6 | `openebd_detalhes_do_pedido_do_membro.html` | `src/views/detalhes-pedido.html` | Detalhe do pedido: breakdown de itens, status Pendente/Pago/Entregue, prévia da mensagem WhatsApp | `loadState`, `saveState` |
| 7 | `openebd_contato_membro.html` (+ `openebd_contato_e_a_es_do_membro.html`) | `src/views/contato-membro.html` | Lista de membros, cadastro/edição em modal, botão WhatsApp (`wa.me`), ações rápidas de status | `loadState`, `saveState`, `novaPessoa` |
| 8 | `openebd_distribui_o_domingo.html` | `src/views/distribuicao-domingo.html` | Entregas de domingo: stats, filtro por data, checkbox por item, "Marcar todas como entregues", estado "Tudo entregue!" | `loadState`, `saveState` |
| 9 | `openebd_presta_o_de_contas.html` | `src/views/prestacao-contas.html` | Resumo financeiro: Custo Editora, Arrecadado, Pendente, Subsidiado; totais e saldo | `loadState`, `calcularTotais` |
| 10 | `openebd_resumo_para_compra_na_livraria.html` | `src/views/resumo-compra.html` | Agrupamento classe × edição com quantidade e custo, total geral, exportar JSON | `loadState` |
| 11 | `openebd_cat_logo_pre_os.html` | `src/views/catalogo-precos.html` | Catálogo com busca e filtro por classe, modal novo/editar, excluir com confirmação | `loadState`, `saveState`, `novoCatalogo` |
| 12 | `openebd_configurar_trimestre.html` | `src/views/configurar-trimestre.html` | Dados da igreja (nome, chave PIX) e criação de trimestre | `loadState`, `saveState`, `novoTrimestre` |
| 13 | `openebd_configurar_trimestre_e_prazos.html` | `src/views/configurar-prazos.html` | Prazos: data limite, chegada, 1ª aula, timeline, dias restantes, ativar trimestre | `loadState`, `saveState`, `novoTrimestre` |
| 14 | `openebd_backup_e_seguran_a.html` | `src/views/backup.html` | Exportar/Restaurar JSON, status do Google Drive (conectar, upload, download) | `exportJSON`, `importJSON`, `saveState`, `GoogleDriveBackup` |

`oauth-callback.html` não foi migrada (fluxo OAuth do Drive — fica com o Thomas/infra).

## Componentes compartilhados

- `src/components/shell.js` — header sticky (logo + título + seletor de trimestre) e bottom nav
  (Início / Trimestre / Backup), com variação de 2ª linha para Domingo/Novo.
- `src/components/icons.js` — ícones SVG inline (equivalentes Material Symbols), offline.
- `src/styles.css` — tokens do `openebd_design_system.md`: cores primary/secondary/warning/success/
  error + surfaces, tipografia (display/headline/title/body/label/mono), spacing gutter, radius,
  motion (state-change 120ms, surface-enter 200ms).

## Tokens de design (resumo)

- primary `#1E3A8A`, warning `#D97706`, success `#059669`, error `#BA1A1A`, surface `#FAF8FF`.
- Cards `rounded-md` (12px) com borda `outline-variant` `#C5C5D3` e sombra `0 1px 3px rgba(26,27,33,.06)`.
- Alvos de toque mínimo `min-h-11` (44px). Números com `tabular-nums`, moeda `R$ 1.234,56`.

## Ajustes de build feitos pelo frontend

- `vite.config.ts`: `build.rollupOptions.input` multi-page apontando para `index.html` e todas as
  views em `src/views/*.html` (sem isso o Vite só empacota a entry raiz). Nenhuma alteração em
  `package.json` ou `src-tauri`.
- `index.html` (raiz): redireciona via JS para `/src/views/dashboard.html` (DEV) ou
  `./src/views/dashboard.html` (build). Removeu-se `<meta http-equiv="refresh">` que causava loop
  de redirecionamento relativo (`/views/views/...`).
