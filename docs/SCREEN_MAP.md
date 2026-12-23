# OpenEBD — Mapa de Telas e Rotas (v0.3.0)

Aplicação **SPA** em **React 19 + TypeScript + Tailwind CSS v4**, empacotada para **Windows (`.exe`)**, **Android (`.apk`)** e **Web/PWA**, com uma entrada estática isolada (`public.html`) para pedidos via QR Code.

## Convenções Atuais

- **UI & Design System:** *Trustworthy Civic Ledger* (`src/styles.css` com tokens `@theme`, offline-first, alvos mínimos `44px`, números com `tabular-nums`, ícones `lucide-react`).
- **Domínio Puro (`src/domain/`):**
  - `types.ts` — Schemas v4 com **UUID v4**, `updatedAt` e soft delete (`deletedAt`).
  - `business.ts` — Trimestres, virada inteligente, catálogo padrão CBAD (33 itens), pedidos, desconto da editora (%), pagamento `Parcial` / `Cancelado`, compra consolidada, bate-caixa e backup JSON.
  - `attendance.ts` — Classes padrão CBAD, cadastro único, vínculo familiar, chamada de domingo, falta justificada, cruzamento de revista pendente, termômetro de presença, alerta de evasão, conversão de visitantes e relatório dominical.
  - `sync.ts` — Micro-pacotes de domingo (`.json`) e mesclagem sem conflitos via *Last-Write-Wins* (`mesclarPorLWW`).
- **Persistência (`src/storage/db.ts`):** SQLite nativo (`@tauri-apps/plugin-sql`) no Tauri + fallback IndexedDB (`Dexie.js`) na Web, com `migrateState` automático.
- **Helpers Multiplataforma (`src/utils/platform.ts`):** `@tauri-apps/plugin-opener` para `wa.me`, `navigator.share` para arquivos no Android e fallback de clipboard.

## Mapa de Rotas e Telas

| Rota (`AppRoute`) | Componente | Finalidade e Ações Principais |
|---|---|---|
| `dashboard` | `src/pages/DashboardPage.tsx` + `src/components/OrderDrawer.tsx` | KPIs, busca e filtros (`Todos`, `Pendentes`, `Parciais`, `Não Entregues`, `Tardios`, `Cancelados`), gaveta com edição de dados/itens, baixa de entrega, pagamento em 1 toque e 3 botões WhatsApp |
| `novo-pedido` | `src/pages/NovoPedidoPage.tsx` | Carrinho familiar multi-revista; autopreenche WhatsApp, histórico de pedidos e dependentes do Cadastro Único |
| `chamada` | `src/pages/ChamadaPage.tsx` | Chamada mobile-first (Presente, Bíblia, Revista, Justificar c/ motivo), oferta da turma, alerta de revista pendente, visitante rápido, alertas de evasão, conversão de visitantes, relatório dominical e exportação de micro-pacote |
| `pessoas` | `src/pages/PessoasPage.tsx` | Gestão de classes CBAD + Cadastro Único (`aluno`, `professor`, `visitante`) com vínculo familiar (`responsavelFinanceiroId`) e atalho *"Pedir Revistas"* |
| `financeiro` | `src/pages/FinanceiroPage.tsx` | Compra Consolidada com **Termômetro Real**, margem de segurança e desconto da editora; Prestação de Contas (Bate-Caixa) com ofertas e cópia p/ WhatsApp |
| `configuracao` | `src/pages/ConfiguracaoPage.tsx` + `src/components/CatalogoManager.tsx` | Dados da igreja/PIX, cronograma de 3 datas-chave, desconto da editora (%), trimestre finalizado/anterior, virada inteligente e catálogo agrupado estilo Stitch |
| `backup` | `src/pages/BackupPage.tsx` | Importação/mesclagem de micro-pacotes LWW (arquivo ou texto colado), backup completo `.json`, link da página pública e nuvem multi-dispositivo (Turso) |
| `mais` | `src/pages/MaisPage.tsx` | Aba "Mais" do celular: telas fora da barra de baixo, tema e troca de perfil |
| `public.html` | `src/public/main.tsx` | Entrada estática isolada e leve para hospedagem externa (QR Code): membro seleciona revistas e envia pedido pronto via WhatsApp |
