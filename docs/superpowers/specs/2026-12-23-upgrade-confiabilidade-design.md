# Upgrade de confiabilidade e desempenho

**Status:** aprovado em 23/12/2026.
**Motivo:** a chamada de domingo precisa funcionar sempre, sem perder dados.

## O que muda

1. **Unir trimestres iguais.** Trimestres com o mesmo ano e número viram um só ao carregar ou
   receber dados. Chamadas, ofertas, pedidos, catálogo e movimentações passam para o que fica.
   A escolha é a mesma em todos os aparelhos, seja qual for a ordem da sincronização.
2. **Cópias automáticas no aparelho.** Uma por dia (últimos 7 dias) e uma antes de cada
   restauração ou importação. Restauração por data em Equipe & Backup, com confirmação.
3. **Abertura mais leve.** Telas e biblioteca de Excel carregadas só quando usadas.
4. **Versão web sem internet.** Service worker próprio, somente na web (nunca no Tauri).

## Fora do escopo

Mudança visual, biblioteca nova e troca da arquitetura de sincronização.

## Abordagens consideradas

- **Trimestres:** unir automaticamente (escolhida) ou só avisar, deixando a correção manual.
- **Offline:** service worker próprio (escolhido) ou `vite-plugin-pwa`, que traria dependências.
- **Cópias:** IndexedDB já usado pelo app (escolhido) ou arquivos em disco, que exigiriam novas
  permissões no Android e no Windows.

## Limites

As cópias ficam no próprio aparelho: não protegem contra perda ou limpeza dele. Para isso
continuam o Google Drive e a nuvem.
