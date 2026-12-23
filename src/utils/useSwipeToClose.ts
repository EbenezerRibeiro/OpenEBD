import { useCallback, useRef, type TouchEvent } from 'react';
import { useCamadaVoltar } from './voltar.ts';

const SAIDA_MS = 200;
const CURVA = 'cubic-bezier(0.32, 0.72, 0, 1)';

/**
 * Janela que sobe da base no celular: arrastar para baixo, tocar fora ou usar o botão
 * voltar fecham com a mesma animação. Move o elemento direto, sem renderizar a cada toque.
 */
export function useSwipeToClose(onClose: () => void, aberta: boolean, limitePx = 80) {
  const folha = useRef<HTMLElement | null>(null);
  const inicioY = useRef<number | null>(null);
  const inicioEm = useRef(0);
  const arrasto = useRef(0);
  const fechando = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const sheetRef = useCallback((el: HTMLElement | null) => {
    folha.current = el;
  }, []);

  const mover = (y: number, transicao: string) => {
    const el = folha.current;
    if (!el) return;
    el.style.animation = 'none';
    el.style.transition = transicao;
    el.style.transform = y > 0 ? `translateY(${y}px)` : '';
  };

  const fechar = () => {
    if (fechando.current) return;
    const el = folha.current;
    const semAnimacao = window.matchMedia(
      '(min-width: 640px), (prefers-reduced-motion: reduce)',
    ).matches;
    if (!el || semAnimacao) {
      onCloseRef.current();
      return;
    }
    fechando.current = true;
    mover(el.offsetHeight, `transform ${SAIDA_MS}ms ${CURVA}`);
    const fundo = el.parentElement;
    if (fundo) {
      fundo.style.transition = `opacity ${SAIDA_MS}ms ease-out`;
      fundo.style.opacity = '0';
    }
    setTimeout(() => {
      fechando.current = false;
      arrasto.current = 0;
      onCloseRef.current();
    }, SAIDA_MS);
  };

  useCamadaVoltar(aberta, fechar);

  const onTouchStart = (e: TouchEvent) => {
    const toque = e.touches[0];
    if (!toque || fechando.current) return;
    inicioY.current = toque.clientY;
    inicioEm.current = Date.now();
    arrasto.current = 0;
  };

  const onTouchMove = (e: TouchEvent) => {
    const toque = e.touches[0];
    if (inicioY.current === null || !toque) return;
    arrasto.current = Math.max(0, toque.clientY - inicioY.current);
    mover(arrasto.current, 'none');
  };

  const onTouchEnd = () => {
    if (inicioY.current === null) return;
    inicioY.current = null;
    const y = arrasto.current;
    const velocidade = y / Math.max(1, Date.now() - inicioEm.current); // px/ms
    if (y >= limitePx || (y > 36 && velocidade > 0.45)) fechar();
    else if (y > 0) mover(0, `transform 240ms ${CURVA}`);
  };

  return {
    dragHandlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd },
    sheetRef,
    fechar,
  };
}
