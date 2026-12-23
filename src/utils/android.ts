/** Ponte com o código nativo em MainActivity.kt. Só existe no app Android. */
interface PonteAndroid {
  pronto(): void;
  tema(escuro: boolean): void;
  margemTopo(): number;
  margemBase(): number;
}

function ponte(): PonteAndroid | undefined {
  return (globalThis as { OpenEBDAndroid?: PonteAndroid }).OpenEBDAndroid;
}

/** Encerra a tela de abertura. */
export function avisarPronto(): void {
  ponte()?.pronto();
}

export function avisarTema(escuro: boolean): void {
  ponte()?.tema(escuro);
}

/** Espaço das barras do sistema, para WebViews antigos que informam safe-area zerada. */
export function acompanharMargens(): void {
  const p = ponte();
  if (!p) return;
  const aplicar = () => {
    const raiz = document.documentElement.style;
    raiz.setProperty('--margem-topo', `${p.margemTopo()}px`);
    raiz.setProperty('--margem-base', `${p.margemBase()}px`);
  };
  aplicar();
  window.addEventListener('resize', aplicar);
}
