<div align="center">
  <img src="./public/icon-512.png" alt="Logo OpenEBD" width="96" height="96" />
  <h1>OpenEBD v1.2</h1>
  <p>
    <strong>Sistema completo, gratuito, open source e local-first para gestão da Escola Bíblica Dominical (EBD)</strong>
  </p>
  <p>
    <a href="https://github.com/EbenezerRibeiro/OpenEBD/releases/latest">
      <img src="https://img.shields.io/github/v/release/EbenezerRibeiro/OpenEBD?label=Baixar%20%C3%9Altima%20Vers%C3%A3o&color=0058BC&style=for-the-badge" alt="Baixar Última Versão" />
    </a>
  </p>
  <p>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-0058BC?style=flat-square" alt="Licença MIT" /></a>
    <img src="https://img.shields.io/badge/Tauri-v2-1B873F?style=flat-square" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/React-19%20%2B%20TypeScript-0058BC?style=flat-square" alt="React 19 + TypeScript" />
    <img src="https://img.shields.io/badge/Plataformas-Windows%20.exe%20%7C%20Android%20.apk%20%7C%20PWA-A65600?style=flat-square" alt="Plataformas" />
  </p>
</div>

---

## Baixar o OpenEBD (Windows & Android)

Não precisa saber programar nem compilar nada! Basta acessar a página de **Releases** e baixar o instalador do seu dispositivo:

👉 **[CLIQUE AQUI PARA BAIXAR A VERSÃO MAIS RECENTE (Releases)](https://github.com/EbenezerRibeiro/OpenEBD/releases/latest)**

| Plataforma | Arquivo na Release | Como instalar |
| :--- | :--- | :--- |
| **Windows (PC / Notebook)** | `OpenEBD_*_x64-setup.exe` | Baixe e dê duplo clique para instalar. |
| **Android (Celular / Tablet)** | `OpenEBD_*_android.apk` | Baixe no celular, abra o arquivo e permita *"Instalar apps desconhecidos"*. |

---

## Por que o OpenEBD?

Igrejas locais precisam gerenciar muito mais do que pedidos de revistas: no domingo, professores fazem chamada em papel, secretários perdem o controle de quem já pagou ou recebeu a revista, visitantes somem sem acompanhamento e o dinheiro das revistas acaba misturado com as ofertas.

O **OpenEBD** resolve o ciclo inteiro da Escola Bíblica Dominical com o design system **OpenEBD Pastoral** (Apple HIG + Material 3, com **Modo Claro e Modo Escuro**), **100% gratuito e sem mensalidade**:

- **Local-First Híbrido:** Funciona 100% offline gravando em **SQLite nativo** (`sqlite:openebd.db`) no Windows e Android (e IndexedDB/Dexie na Web).
- **Backup Automático no Google Drive:** Login em 1 clique com **OAuth 2.0 PKCE** salvando na pasta oculta do app (`drive.appdata`), com backup silencioso automático e restauração direta na tela de configuração inicial.
- **Sincronização Multi-Dispositivo Automática (Turso):** Conecte um banco gratuito **Turso (libSQL)** (que não hiberna após 7 dias) e sincronize secretaria e professores automaticamente (ao abrir o app, ao voltar online e após edições) sem conflitos via *Last-Write-Wins* (UUID v4).
- **Planilhas Excel (`.xlsx`) & Relatório Trimestral PDF:** Importe/exporte alunos, pedidos e financeiro em lote por planilha modelo Excel (100% offline, na aba *Cópia* da Secretaria) e gere o **Relatório Trimestral A4 em PDF** com frequência por turma e prestação de contas dos 2 caixas.
- **Convite de Equipe em 10 segundos (QR Code / WhatsApp):** A secretaria gera um convite com nome, cargo e classe do professor; ele abre o app, toca em *"Entrar com Convite"* e já cai direto na turma dele — sem configurar nada.

---

## Funcionalidades Completas (v1.2.0)

### 1. Configuração Inicial Guiada, Perfis & Isolamento por Classe
- **Assistente em 3 passos** no primeiro uso (Igreja/PIX/PINs → Trimestre com datas calculadas automaticamente → Classes, Catálogo Padrão CBAD e Calendário Anual de 4 trimestres em 1 clique), com atalhos para **Entrar com Convite**, **Restaurar do Google Drive** ou testar com dados de exemplo.
- **3 Perfis de Acesso com PIN opcional (4 dígitos):**
  - **Pedir Revistas:** modo simplificado para alunos/famílias com seleção sob demanda e envio do resumo no WhatsApp.
  - **Área do Professor:** trava a visão na **classe específica do professor** (alunos, chamada, alertas e sincronização), permite consultar histórico de chamadas anteriores em modo somente leitura e alterar apenas a chamada do dia.
  - **Secretaria & Gestão:** acesso completo com **Cockpit Pastoral (Visão Geral)** e edição de histórico de chamadas.
- **Modo Claro e Modo Escuro:** acompanha automaticamente o tema do sistema com botão de alternância rápida (Sol/Lua).

### 2. Cockpit Pastoral (Visão Geral)
- 4 indicadores principais: **Presença Média**, **Alunos & Visitantes**, **Revistas Entregues** e **Caixa Consolidado** (Revistas + Geral).
- **Central de Atenção Pastoral:** lista acionável com pendências de pagamento/entrega, visitantes recorrentes (2+ presenças) prontos para matricular em 1 toque e alertas de evasão (3+ faltas seguidas sem justificativa) com botão de carinho no WhatsApp.
- **Frequência por Classe:** barras visuais de presença média por turma.

### 3. Chamada de Domingo & Cadastro Único Familiar
- **Cadastro Único (`PessoasPage`):** Classes (com ativação/desativação sincronizada com o catálogo), Alunos, Professores, Visitantes e **Não Matriculados** (membros da igreja que frequentam sem matrícula).
- **Professor vinculado a outra turma (`classeLecionaId`):** um membro de *Adultos* que leciona no *Primário* aparece automaticamente na chamada e na sugestão de revista *Mestre* do *Primário*, sem levar falta na turma de origem.
- **Vínculo de Responsável Financeiro:** dependentes fazem chamada na própria turma, mas os pedidos caem na conta da família.
- **Chamada em 1 toque (`ChamadaPage`):** Presente, Bíblia, Revista, Oferta da Turma, **Falta Justificada** (*Doente, Viagem, Trabalho, Missão, Outro*), cadastro rápido opcional de Visitante / Não Matriculado e barra de **Histórico** por data.
- **Cruzamento Inteligente com Revistas:** alerta na chamada quando o aluno tem revista pendente de entrega, com baixa imediata.
- **Relatório Dominical Consolidado:** resumo pronto para copiar e enviar no grupo dos professores/superintendente (contabilizando matriculados, visitantes e não matriculados separadamente).

### 4. Pedidos, Catálogo CBAD, Página Pública & Finanças com 2 Caixas
- **Trimestre Independente para Pedidos e Editora:** receba encomendas antecipadas do próximo trimestre (ex.: *1º Trimestre 2027*) e ajuste preços futuros **sem mexer no trimestre em aula** (*4º Trimestre 2026*).
- **Modal Unificado `+ Novo Pedido`:** seleção de revistas sob demanda, autocomplete para 100+ alunos, preenchimento automático pelo **último pedido** ao digitar o nome e matrícula automática ou em lote na chamada da turma.
- **`OrderDrawer`:** edição de dados/itens, pagamento em 1 toque (**PIX, Dinheiro, Parcial, Subsidiado, Cancelado**) e **4 templates de WhatsApp** (*Confirmação, Cobrança PIX, Pago ✓ [recibo], Chegaram!*).
- **Catálogo & Ajustes em 3 Abas (`Catálogo`, `Trimestres`, `Igreja & PINs`):** catálogo CBAD (33 itens) com toggle por edição e por turma, gerador de **4 trimestres do ano** com datas automáticas, exclusão segura de trimestre e **Gerador de Link Público + código `<iframe>`** para cada igreja incorporar no site e receber pedidos direto no seu WhatsApp.
- **Compra Consolidada com Termômetro Real:** agrupa pedidos + margem de extras + desconto da editora (%) ao lado da média real de presença de cada classe.
- **Livro Caixa com 2 Fundos Separados (`FinanceiroPage`):**
  - **Caixa de Revistas (Fundo Editorial)** e **Caixa Geral da EBD (Ofertas & Atividades)** separados.
  - **Trazer Saldo do Trimestre Anterior:** transporta saldos remanescentes com 1 clique para o novo trimestre.
  - **Total Consolidado na Secretaria:** soma dos dois caixas + cópia pronta da **Prestação de Contas para WhatsApp** e impressão/PDF.

### 5. Equipe, Nuvem & Backup (`BackupPage`)
- Organizado em 3 abas limpas (**Equipe**, **Nuvem**, **Cópia & Chamada**):
  - **Equipe:** geração de QR Code offline + link WhatsApp (`openebd://convite?data=...`) e lista de membros.
  - **Nuvem:** **Google Drive** (OAuth 2.0 PKCE + backup silencioso + verificação automática a cada 48h) e **Turso (libSQL)** com auto-migração (`_schema_version`) e merge LWW.
  - **Cópia & Chamada:** recepção de chamada offline via WhatsApp, cópia de segurança local e **Página Pública de Pedidos** (`public.html` leve para QR Code).

---

## Como Publicar Novas Versões (GitHub Releases Automáticas)

O pipeline em [.github/workflows/build.yml](.github/workflows/build.yml) gera e publica automaticamente a Release oficial (com `.exe` Windows + `.apk` Android assinado) sempre que uma tag `v*` é enviada:

```bash
git tag -a v1.1.0 -m "OpenEBD v1.1.0"
git push origin v1.1.0
```

Em poucos minutos, os instaladores aparecem automaticamente em **[Releases](https://github.com/EbenezerRibeiro/OpenEBD/releases/latest)** marcados como versão mais recente (*Latest*).

---

## Desenvolvimento Local

### Pré-requisitos
- **Node.js 22+** e **npm**
- *(Opcional, apenas para build nativo local)* **Rust** (`rustup`), **Android SDK/NDK** e **Visual Studio Build Tools / WebView2**

### Comandos

```bash
npm install          # Instala dependências
npm run dev          # Inicia servidor local em http://localhost:5173
npm run typecheck    # Verificação estrita TypeScript (tsc --noEmit)
npm run test         # Executa suíte Vitest (22 testes: regras, 2 caixas, chamada, sync LWW, Turso, PKCE, calendário)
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
│   │   ├── types.ts            # Modelos tipados (schema v4, 2 caixas, equipe)
│   │   ├── business.ts         # Pedidos, catálogo CBAD, financeiro 2 caixas, trimestres
│   │   ├── attendance.ts       # Chamada, falta justificada, evasão, visitantes e relatório
│   │   ├── sync.ts             # Mesclagem LWW por UUID v4 e micro-pacotes
│   │   ├── turso.ts            # Cliente HTTP Turso (libSQL) + auto-migração
│   │   ├── googleDrive.ts      # OAuth 2.0 PKCE + backup appDataFolder
│   │   └── invite.ts           # Convites de equipe (QR Code + openebd://convite)
│   ├── storage/db.ts           # Persistência SQLite (Tauri) + Dexie/IndexedDB (Web)
│   ├── utils/                  # platform.ts (opener/share) e theme.ts (Claro/Escuro)
│   ├── context/AppContext.tsx  # Estado global + backup silencioso/periódico 48h
│   ├── components/             # AppShell, OrderDrawer, NovoPedidoModal, CatalogoManager, InviteAcceptModal
│   ├── pages/                  # InitialSetup, WelcomeProfile, Overview, Dashboard, NovoPedido, Chamada, Pessoas, Financeiro, Configuracao, Backup
│   └── public/main.tsx         # Entrada leve da página pública
├── src-tauri/                  # Backend Rust Tauri v2 (SQLite, Opener, Deep Link openebd://)
├── tests/                      # Testes unitários Vitest
├── docs/adr/                   # Architecture Decision Records (ADR-001 a ADR-004)
└── .github/workflows/build.yml # CI/CD automático (Web, Windows .exe, Android .apk e GitHub Release)
```

---

## Licença

Distribuído sob a licença **MIT**. Veja [LICENSE](./LICENSE) para mais detalhes.
