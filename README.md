# OpenEBD - App de Revistas Bíblicas

App desktop (Tauri v2) + Vite + TypeScript + Tailwind CSS + Vitest.

## Stack

- **Tauri v2** — wrapper desktop nativo (Windows/Android futuro)
- **Vite** — build e dev server
- **TypeScript** — tipagem estática
- **Tailwind CSS v4** — utilitários CSS via npm (sem CDN)
- **Vitest** — testes unitários

## Estrutura

```
OpenEBD-app/
├── index.html              # Entry HTML
├── package.json            # Deps + scripts
├── vite.config.ts          # Vite + Tailwind plugin
├── tauri.conf.json         # Config Tauri v2
├── src/
│   ├── main.ts             # Entry point JS/TS
│   ├── main.css            # Tailwind CSS entry
│   ├── lib/                # Módulos de lógica
│   │   ├── core-data.js    # Estado, CRUD, cálculos, export/import
│   │   ├── app.js          # App principal, re-exports, render placeholders
│   │   ├── logo-config.js  # Logo da igreja
│   │   └── google-drive-backup.js  # Backup Drive (mocks, zero rede)
│   ├── views/              # Telas HTML (Leo)
│   └── components/         # Componentes reutilizáveis (Leo)
├── tests/                  # Testes Vitest
└── README.md
```

## Comandos

```bash
npm install        # Instala dependências
npm run dev        # Dev server Vite
npm run build      # Build para produção
npm run test       # Vitest (todos os testes)
npm run test:watch # Vitest em watch mode
npm run tauri dev  # Dev Tauri (requer Rust toolchain)
npm run tauri build # Build nativo (requer Rust toolchain)
```

## Módulos (src/lib/)

### core-data.js
- `loadState()` — carrega estado do localStorage
- `saveState(state)` — salva estado no localStorage
- `subscribe(fn)` — subscribe a mudanças de estado
- `novoTrimestre(nome, ano, numero, chavePix, dataLimite, chegada, primeiraAula)` — cria trimestre
- `novaPessoa(nome, classe, papel, preferencia, telefone)` — cria pessoa
- `novoCatalogo(trimestreId, classe, edicao, custoEditora, valorAluno)` — cria item de catálogo
- `novoPedido(responsavelId, telefonesResponsavel, itens, margemSeguranca)` — cria pedido
- `calcularTotais(state)` — calcula KPIs financeiros
- `exportJSON(state)` — serializa estado para JSON
- `importJSON(text, estadoAtual)` — desserializa e faz merge

### app.js
- `init()` — inicializa estado
- `save()` — persiste estado atual
- `getState()` — retorna estado atual
- `getTrimestreAtivoId(state)` — helper para ID do trimestre ativo
- `renderAll()` e `render*()` — placeholders para views do Leo

### logo-config.js
- `openebdLogo()` — retorna path do logo
- `setNomeIgreja(nome)` / `getNomeIgreja()` — nome da igreja
- `getLogoSource()` — fonte do logo

### google-drive-backup.js
- Classe `GoogleDriveBackup` — backup no Drive (versão mock para testes, zero rede)
- `init()` — inicializa
- `connect()` / `disconnect()` — conexão OAuth (mock)
- `uploadBackup(state)` / `downloadBackup()` — sync (mock)

## Testes

Cobertura:
- `calcularTotais` — zeros, pedido pago, pendente+subsidiado
- `novoPedido` — criação com margemSeguranca, múltiplos itens
- `exportJSON`/`importJSON` — roundtrip, JSON inválido
- `loadState`/`saveState` — localStorage mock, estado vazio, dados corrompidos

## Notas

- **Rust toolchain** não está instalado no host (Kai vai instalar). Scaffold frontend está pronto; build nativo (`tauri build`) aguarda Rust.
- Fonte canônica preservada em `/home/bene/OpenBot/OpenEBD` (intacta).
- Sem commit/push — Kai fará após QA.
