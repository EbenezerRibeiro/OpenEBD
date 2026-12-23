# App Android com comportamento nativo

**Status:** aprovado em 23/12/2026. As três etapas estão implementadas.
**Motivo:** o APK funciona, mas parece um site dentro de um app.

## Etapas

1. **Comportamento.** O botão voltar fecha a janela aberta, depois volta de tela e só então sai do
   app. Resposta ao toque, vibração na chamada e teclado adequado a cada campo.
2. **Navegação e visual.** Um título por tela, aba "Mais", janelas que sobem e descem, controles
   de 44 px na Chamada e posição da lista mantida ao voltar.
3. **Acabamento Android.** Tela de abertura, ícone adaptável, ícones da barra de status conforme o
   tema e APK de release otimizado.

## Abordagens consideradas

- **Melhorar o app Tauri atual (escolhida):** mantém um código só para Windows, web e Android.
- **React Native ou Kotlin:** um pouco mais fluido, mas reescreve todas as telas e duplica a
  manutenção.

## Decisões

- O app só escuta o botão voltar quando há algo para fechar ou voltar (`src/utils/voltar.ts`).
  Sem isso, o próprio Android cuida da saída.
- A transição de tela usa só opacidade: `transform` prenderia as janelas `fixed` dentro da página.
- Dependências novas, só no celular: `@tauri-apps/plugin-haptics` e `androidx.core:core-splashscreen`.
- O projeto Android (`src-tauri/gen/android`) passa a ser versionado: a abertura, o tema e a ponte
  `OpenEBDAndroid` ficam em `MainActivity.kt`, e `tauri android init` não roda mais no CI.
- Ícones do Android: `npx tauri icon src-tauri/icons/fonte/icones.json`.
- O APK publicado traz só as arquiteturas de celular (arm64 e armv7).
