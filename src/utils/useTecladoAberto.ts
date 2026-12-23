import { useEffect, useState } from 'react';

/** Verdadeiro enquanto o teclado do celular ocupa parte da tela. */
export function useTecladoAberto(): boolean {
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !window.matchMedia('(pointer: coarse)').matches) return;
    let largura = vv.width;
    let maior = vv.height;
    const medir = () => {
      // Girar o aparelho muda a largura: recomeça a medida. Zoom com os dedos não é teclado.
      if (vv.scale > 1.05) return;
      if (Math.abs(vv.width - largura) > 1) {
        largura = vv.width;
        maior = vv.height;
      }
      maior = Math.max(maior, vv.height);
      setAberto(maior - vv.height > 150);
    };
    vv.addEventListener('resize', medir);
    return () => vv.removeEventListener('resize', medir);
  }, []);
  return aberto;
}
