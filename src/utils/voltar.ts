import { useEffect, useRef } from 'react';
import { isTauriEnv } from './platform.ts';

/**
 * Botão voltar do Android: fecha a janela de cima, depois volta de tela.
 * Sem nada para voltar o app não escuta o botão, e o Android sai do app como de costume.
 */
type Acao = () => void;

const camadas: { fechar: Acao }[] = [];
let voltarRota: Acao | null = null;

export function temParaOndeVoltar(): boolean {
  return camadas.length > 0 || voltarRota !== null;
}

/** Retorna false quando não há nada para fechar nem tela anterior. */
export function voltar(): boolean {
  const topo = camadas.at(-1);
  if (topo) {
    topo.fechar();
    return true;
  }
  if (voltarRota) {
    voltarRota();
    return true;
  }
  return false;
}

export function registrarCamada(fechar: Acao): Acao {
  const camada = { fechar };
  camadas.push(camada);
  aoMudar();
  return () => {
    const i = camadas.indexOf(camada);
    if (i >= 0) camadas.splice(i, 1);
    aoMudar();
  };
}

export function definirVoltarRota(acao: Acao | null): void {
  voltarRota = acao;
  aoMudar();
}

function aoMudar(): void {
  if (typeof document !== 'undefined') {
    document.documentElement.toggleAttribute('data-janela-aberta', camadas.length > 0);
  }
  if (isTauriEnv()) agendarEscuta();
}

// O registro é assíncrono: a fila evita que ligar e desligar se cruzem.
let escuta: { unregister: () => Promise<void> } | null = null;
let fila: Promise<void> = Promise.resolve();

function agendarEscuta(): void {
  fila = fila
    .then(async () => {
      if (temParaOndeVoltar() === (escuta !== null)) return;
      if (escuta) {
        const antiga = escuta;
        escuta = null;
        await antiga.unregister();
      } else {
        const { onBackButtonPress } = await import('@tauri-apps/api/app');
        escuta = await onBackButtonPress(() => void voltar());
      }
    })
    .catch(() => {
      // Só o Android tem botão voltar: nos outros sistemas não há o que escutar.
    });
}

/** Enquanto `aberta`, o botão voltar chama `fechar`. */
export function useCamadaVoltar(aberta: boolean, fechar: Acao): void {
  const ref = useRef(fechar);
  ref.current = fechar;
  useEffect(() => {
    if (!aberta) return;
    return registrarCamada(() => ref.current());
  }, [aberta]);
}

/** Próximo histórico ao navegar: sem repetições, e vazio ao chegar na tela inicial. */
export function avancarHistorico<R>(historico: R[], atual: R, proxima: R, inicial: R): R[] {
  if (proxima === atual) return historico;
  if (proxima === inicial) return [];
  return [...historico.filter((r) => r !== atual && r !== proxima), atual];
}
