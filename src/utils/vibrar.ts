import { isAndroidRuntime } from '../domain/googleDrive.ts';
import { isTauriEnv } from './platform.ts';

/** Vibração curta ao marcar algo no app Android. Nunca atrapalha a ação em si. */
export function vibrar(tipo: 'toque' | 'sucesso' = 'toque'): void {
  if (!isTauriEnv() || !isAndroidRuntime()) return;
  void import('@tauri-apps/plugin-haptics')
    .then((h) =>
      tipo === 'sucesso' ? h.notificationFeedback('success') : h.impactFeedback('light'),
    )
    .catch(() => {
      // Aparelho sem motor de vibração.
    });
}
