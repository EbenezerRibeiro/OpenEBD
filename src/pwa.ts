/** Registra o uso sem internet, só na versão web: no Tauri os arquivos já estão no aparelho. */
export function registrarOffline(): void {
  // Uma aba aberta durante a publicação de uma versão nova pode pedir uma tela que não existe mais.
  window.addEventListener('vite:preloadError', (e) => {
    const CHAVE = 'openebd_recarga';
    try {
      if (Date.now() - Number(sessionStorage.getItem(CHAVE)) < 60_000) return;
      sessionStorage.setItem(CHAVE, String(Date.now()));
    } catch {
      return;
    }
    e.preventDefault();
    window.location.reload();
  });

  if (!import.meta.env.PROD || '__TAURI_INTERNALS__' in window) return;
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((err) => {
      console.warn('[OpenEBD] Uso sem internet indisponível:', err);
    });
  });
}
