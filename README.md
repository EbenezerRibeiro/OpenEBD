<div align="center">
  <img src="./public/icon-512.png" alt="Logo OpenEBD" width="96" height="96" />
  <h1>OpenEBD</h1>
  <p>
    <strong>Sistema completo, gratuito, open source e 100% offline-first para gestão da Escola Bíblica Dominical (EBD)</strong>
  </p>
  <p>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/licença-MIT-1E3A8A?style=flat-square" alt="Licença MIT" /></a>
    <img src="https://img.shields.io/badge/Tauri-v2-059669?style=flat-square" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/React-19%20%2B%20TypeScript-1E3A8A?style=flat-square" alt="React 19 + TypeScript" />
    <img src="https://img.shields.io/badge/Plataformas-Windows%20.exe%20%7C%20Android%20.apk%20%7C%20PWA-D97706?style=flat-square" alt="Plataformas" />
  </p>
</div>

---

## Por que o OpenEBD?

Igrejas locais precisam gerenciar muito mais do que pedidos de revistas: no domingo, professores fazem chamada em papel, secretários perdem o controle de quem já pagou ou recebeu a revista, visitantes somem sem acompanhamento e a compra do próximo trimestre acaba sendo feita "no escuro".

O **OpenEBD** resolve o ciclo inteiro da Escola Bíblica Dominical sem servidor, sem mensalidade e sem depender de internet dentro do templo:

- **100% Local-First:** Grava instantaneamente em **SQLite nativo** (`sqlite:openebd.db`) no Windows e Android, com fallback automático para **IndexedDB (`Dexie.js`)** no navegador/PWA.
- **Custo Zero de Infraestrutura:** Sem login pago nem backend obrigatório. Comunicação direta via links universais do WhatsApp (`wa.me`) e sincronização sem conflitos entre celulares de professores e o PC da secretaria.
- **Mesma base para Desktop, Mobile e Web:** Compilado via **Tauri v2** para **Windows (`.exe`)**, **Android (`.apk`)** e **Web/PWA**.

---

## Funcionalidades Completas

### 1. Cadastro Único & Vínculo Familiar
- Cadastro centralizado de **Classes**, **Alunos**, **Professores** e **Visitantes** (`PessoasPage`).
- **Vínculo de Responsável Financeiro:** Dependentes (ex.: esposa e filhos) frequentam suas próprias turmas na chamada de domingo, mas ao pedir revistas tudo cai automaticamente na conta do responsável familiar (`NovoPedidoPage`).

### 2. Chamada de Domingo Mobile-First & Inteligência de Dados
- **Chamada em 1 toque (`ChamadaPage`):** Marcação rápida de **Presente**, **Trouxe Bíblia**, **Trouxe Revista**, **Oferta da Turma** e **Falta Justificada** (com motivo rápido: *Doente*, *Viagem*, *Trabalho*, *Missão*, *Outro*).
- **Cruzamento Inteligente com Revistas:** Se um aluno pediu revista e ainda não recebeu, a tela de chamada exibe um alerta âmbar (`Entregar revista pendente`) com botão de baixa imediata.
- **Visitantes:** Cadastro rápido no domingo com sugestão automática de conversão para aluno regular após 2+ presenças.
- **Alerta de Evasão:** Identifica alunos com 3+ faltas não justificadas seguidas e oferece botão direto de WhatsApp (`"Sentimos sua falta na EBD!"`).
- **Relatório Dominical Consolidado (Superintendente):** Fecha automaticamente matriculados, presentes, justificados, ausentes, visitantes, Bíblias, revistas e oferta total do dia — pronto para copiar e enviar no grupo dos professores.

### 3. Gestão de Revistas, Pedidos e Catálogo Padrão CBAD
- **Catálogo Padrão CBAD (33 itens):** Tabela pré-carregada com revistas de *Adultos*, *Jovens*, *Juvenis*, *Adolescentes*, *Pré-Adolescentes*, *Juniores*, *Primário*, *Jardim da Infância*, *Maternal*, *Berçário*, *Discipulado*, *Caderneta de Chamada* e *Relatório Geral*.
- **Controle Flexível:** Adicione itens customizados, edite custo e repasse direto na linha ou desabilite opções (`Ativa / Inativa`) sem apagar o histórico.
- **Operação de Domingo (`DashboardPage` + `OrderDrawer`):** Busca instantânea, filtros rápidos (*Pendentes*, *Parciais*, *Não Entregues*, *Tardios*, *Cancelados*), edição de itens/quantidades e dados do responsável, baixa parcial por revista, pagamento em 1 toque (**PIX**, **Dinheiro**, **Parcial**, **Subsidiado**, **Cancelado**) e **3 botões de WhatsApp** (*Confirmação*, *Cobrança PIX* e *Chegaram!*) com registro da última mensagem enviada.

### 4. Ciclo Trimestral, Termômetro Real e Prestação de Contas
- **Cronograma de 3 Datas-Chave:** *Data Limite de Pedido*, *Previsão de Chegada* e *1ª Aula*, com contagem regressiva no topo (oculta ao marcar o trimestre como **Finalizado**).
- **Trimestres Anteriores & Virada Inteligente:** Cadastre trimestres históricos ou crie o próximo trimestre clonando catálogo e importando famílias recorrentes (zerando pagamento e entrega).
- **Compra Consolidada com Termômetro Real (`FinanceiroPage`):** Agrupa pedidos por classe/edição + margem de segurança (`+X extras`), exibe ao lado **matriculados vs. média de presença** do trimestre e aplica o **% de desconto da editora**.
- **Prestação de Contas (Bate-Caixa):** Compara Custo da Editora (bruto e líquido), Recebido via PIX, Recebido em Dinheiro, Pendente, Subsidiado, Saldo Líquido e **Ofertas de Domingo** — pronto para copiar no WhatsApp ou imprimir/salvar PDF.

### 5. Sincronização sem Conflitos (UUID v4 + LWW) & Página Pública QR Code
- **Regra de Ouro no Banco:** Todos os registros utilizam **UUID v4** (`crypto.randomUUID()`), `updatedAt` e soft delete (`deletedAt`).
- **Micro-Pacotes de Domingo:** Professores exportam/compartilham a chamada do dia (`chamada-YYYY-MM-DD.json`) e a secretaria importa/mescla no PC por *Last-Write-Wins* sem duplicar nem sobrescrever outros dados.
- **BYOB Opcional:** Espaço reservado em configurações para informar credenciais próprias do Supabase caso a igreja queira sincronização em nuvem no futuro.
- **Página Pública Leve (`public.html`):** Build isolado (~5 kB gzip) para hospedar no GitHub Pages/Vercel e gerar QR Code na igreja: o membro escolhe as revistas da família e envia o pedido pronto para o WhatsApp da secretaria.

---

## Como Gerar / Baixar o `.exe` (Windows) e `.apk` (Android)

O repositório já possui pipeline automatizado no GitHub Actions em [build.yml](.github/workflows/build.yml):

1. A cada `push` ou `workflow_dispatch`, o GitHub Actions executa:
   - **`test-and-web`:** `npm run typecheck`, `npm run test` e `npm run build` (publica `openebd-web-dist`).
   - **`build-windows`:** gera o instalador NSIS em `openebd-windows-exe` (`.exe`).
   - **`build-android`:** inicializa o projeto Android do Tauri, aplica a logo oficial e compila o APK em `openebd-android-apk` (`.apk`).
2. Basta acessar a aba **Actions** do repositório no GitHub, abrir a execução mais recente e baixar os artefatos em **Artifacts**.

---

## Desenvolvimento Local

### Pré-requisitos
- **Node.js 20+** e **npm**
- *(Opcional, apenas para compilar binários nativos localmente)* **Rust** (`rustup`), **Android SDK/NDK** (para `.apk`) e **Visual Studio Build Tools / WebView2** (para `.exe`)

### Comandos

```bash
npm install          # Instala dependências
npm run dev          # Inicia servidor Vite em http://localhost:5173
npm run typecheck    # Verificação estrita TypeScript (tsc --noEmit)
npm run test         # Executa suíte Vitest (regras de negócio, chamada e sync LWW)
npm run build        # Typecheck + build de produção em dist/
```

---

## Estrutura do Projeto

```text
OpenEBD/
├── index.html                  # App principal (SPA)
├── public.html                 # Página pública isolada de pedidos (QR Code)
├── public/                     # Manifesto PWA e ícone 512x512
├── src/
│   ├── domain/
│   │   ├── types.ts            # Modelos tipados (schema v4)
│   │   ├── business.ts         # Pedidos, catálogo CBAD, financeiro, trimestres e migração
│   │   ├── attendance.ts       # Chamada, falta justificada, evasão, visitantes e relatório
│   │   └── sync.ts             # Mesclagem LWW por UUID v4 e micro-pacotes de domingo
│   ├── storage/db.ts           # Persistência SQLite (Tauri) + Dexie/IndexedDB (Web)
│   ├── utils/platform.ts       # Opener nativo (wa.me), share/download e clipboard
│   ├── context/AppContext.tsx  # Estado global + dados de exemplo completos
│   ├── components/             # AppShell, OrderDrawer, CatalogoManager
│   ├── pages/                  # Dashboard, NovoPedido, Chamada, Pessoas, Financeiro, Config, Backup
│   └── public/main.tsx         # Entrada leve da página pública
├── src-tauri/                  # Backend Rust Tauri v2 (SQLite, Opener, ícones Windows/Android)
├── tests/                      # Testes unitários Vitest
├── docs/adr/                   # Architecture Decision Records (ADRs)
└── .github/workflows/build.yml # CI/CD automático para Web, Windows (.exe) e Android (.apk)
```

---

## Licença

Distribuído sob a licença **MIT**. Veja [LICENSE](./LICENSE) para mais detalhes.
