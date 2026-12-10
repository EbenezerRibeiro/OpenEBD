import { useRef, useState, type CSSProperties, type TouchEvent } from 'react';

/**
 * Hook leve (60fps, zero dependências) para fechar Bottom Sheets no mobile
 * arrastando a alça/cabeçalho para baixo (swipe down) com retorno elástico.
 */
export function useSwipeToClose(onClose: () => void, thresholdPx = 80) {
  const startYRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);

  const onTouchStart = (e: TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    startYRef.current = touch.clientY;
    startTimeRef.current = Date.now();
    setDragging(true);
  };

  const onTouchMove = (e: TouchEvent) => {
    if (startYRef.current === null) return;
    const touch = e.touches[0];
    if (!touch) return;
    const delta = touch.clientY - startYRef.current;
    if (delta > 0) {
      setDragY(delta);
    } else {
      setDragY(0);
    }
  };

  const onTouchEnd = () => {
    if (startYRef.current === null) return;
    const elapsed = Math.max(1, Date.now() - startTimeRef.current);
    const velocity = dragY / elapsed; // px/ms
    const shouldClose = dragY >= thresholdPx || (dragY > 36 && velocity > 0.45);

    startYRef.current = null;
    setDragging(false);

    if (shouldClose) {
      setDragY(420);
      setTimeout(() => {
        setDragY(0);
        onClose();
      }, 150);
    } else {
      setDragY(0);
    }
  };

  const sheetStyle: CSSProperties =
    dragY > 0
      ? {
          transform: `translateY(${dragY}px)`,
          transition: dragging ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
        }
      : {
          transition: dragging ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
        };

  return {
    dragHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
    },
    sheetStyle,
  };
}
