# OpenEBD — Gestão Local-First de Revistas e Chamada EBD

Aplicativo gratuito, open source (licença MIT) e **100% offline-first** para gestão de pedidos de revistas, chamada dominical, finanças e entregas da Escola Bíblica Dominical (EBD), focado em igrejas locais.

Compilado a partir da mesma base para **Windows (`.exe`)**, **Android (`.apk`)** e **Web/PWA**.

---

## Stack Tecnológica

- **App Multiplataforma:** Tauri v2 (`@tauri-apps/cli`, `plugin-sql`, `plugin-opener`)
- **Frontend:** React 19 + TypeScript + Tailwind CSS v4 (`@tailwindcss/vite`) + Lucide Icons
- **Banco Local Offline:** SQLite nativo (`sqlite:openebd.db`) no `.exe`/`.apk` com fallback automático para IndexedDB (`Dexie.js`) no navegador
- **Empacotamento & Testes:** Vite 8 + Vitest
- **CI/CD:** GitHub Actions ([build.yml](.github/workflows/build.yml)) gerando automaticamente builds Web, Windows `.exe` e Android `.apk`

---

## Funcionalidades Principais

1. **Pedidos & Operação de Domingo (`DashboardPage` + `OrderDrawer`):**
   - KPIs de revistas, custo vs. arrecadado e entregas, busca instantânea e filtros (`Todos`, `Pendentes`, `Parciais`, `Não Entregues`, `Tardios`, `Cancelados`).
   - Gaveta rápida com alteração de dados do responsável, **edição de itens/quantidades**, baixa parcial por revista, pagamento em 1 toque (`PIX`, `Dinheiro`, `Parcial`, `Subsidiado`, `Cancelado`) e **3 botões de WhatsApp** (`Confirmação`, `Cobrança PIX`, `Chegaram!`).
2. **Cadastro Único & Vínculo Familiar (`PessoasPage` + `NovoPedidoPage`):**
   - Cadastro de classes e pessoas (`aluno`, `professor`, `visitante`) com **Responsável Financeiro**, preenchendo automaticamente WhatsApp e revistas da família em novos pedidos.
3. **Chamada de Domingo & Inteligência (`ChamadaPage`):**
   - Marcação em 1 toque (*Presente*, *Bíblia*, *Revista*), oferta da turma, alerta de entrega de revista pendente direto na chamada, registro rápido de visitantes (sugerindo matrícula após 2+ presenças), alerta de evasão (3+ faltas seguidas com botão WhatsApp) e **Relatório Dominical Consolidado** copiável.
4. **Compra Consolidada & Prestação de Contas (`FinanceiroPage`):**
   - Agrupamento por classe/edição com **Termômetro Real de Presença** (matriculados × média), margem de segurança (`+X extras`), **desconto da editora (%)**, cópia da lista da editora e **Prestação de Contas (Bate-Caixa)** copiável para WhatsApp ou impressão/PDF.
5. **Trimestres & Catálogo Padrão CBAD (`ConfiguracaoPage` + `CatalogoManager`):**
   - Cronograma com 3 datas-chave + alerta regressivo (oculto em trimestres finalizados), cadastro de trimestres anteriores/históricos, **Virada de Trimestre Inteligente** e **Catálogo Padrão CBAD (33 itens)** com opção de desabilitar itens sem apagar o histórico.
6. **Sincronização LWW, Backup & Página Pública (`BackupPage` + `public.html`):**
   - IDs **UUID v4** + `updatedAt` + soft delete (`deletedAt`) para mesclar micro-pacotes de chamada de domingo (`.json`) sem conflitos.
   - Exportação/compartilhamento compatível com Android, configuração opcional **BYOB (Supabase)** e página pública estática leve (`public.html`) para pedidos via QR Code.

---

## Estrutura do Projeto

```text
OpenEBD/
├── index.html                  # Entrada do App principal
├── public.html                 # Entrada isolada da Página Pública (QR Code)
├── public/                     # Manifesto PWA e ícone 512px
├── src/
│   ├── domain/                 # Tipos, regras de negócio, chamada e sync LWW
│   ├── storage/                # Persistência SQLite (Tauri) + Dexie (Web)
│   ├── utils/                  # Helpers multiplataforma (opener, share, clipboard)
│   ├── context/                # Estado global e dados de exemplo
│   ├── components/             # AppShell, OrderDrawer, CatalogoManager
│   ├── pages/                  # Telas principais (Dashboard, Chamada, Pessoas, etc.)
│   └── public/                 # App leve da página pública
├── src-tauri/                  # Backend Rust Tauri v2 (Windows + Android)
├── tests/                      # Suítes Vitest (regras de negócio, chamada e sync)
└── .github/workflows/build.yml # Pipeline Windows (.exe) e Android (.apk)
```

---

## Comandos Locais

```bash
npm install          # Instala dependências
npm run dev          # Servidor local Vite (http://localhost:5173)
npm run typecheck    # Validação estrita TypeScript (tsc --noEmit)
npm run test         # Testes unitários Vitest
npm run build        # Typecheck + build de produção (dist/)
```
