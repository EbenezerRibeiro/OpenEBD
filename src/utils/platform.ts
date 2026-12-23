/**
 * Endereço da página pública de pedidos usado nos apps instalados, cuja origem é interna
 * (tauri.localhost) e não abre em outros aparelhos. Use só domínios sob controle do projeto.
 */
export const PAGINA_PUBLICA_URL = 'https://openebd.ebenezercode.dev/public.html';

export function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriEnv()) {
    try {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      await openUrl(url);
      return;
    } catch (err) {
      console.warn('[OpenEBD] Falha ao usar plugin-opener, usando fallback window.open:', err);
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Segue para fallback abaixo
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function exportOrShareJson(
  filename: string,
  content: string,
  title = 'OpenEBD',
): Promise<'shared' | 'downloaded' | 'copied'> {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      const file = new File([content], filename, { type: 'application/json' });
      const canShareFiles =
        typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;

      if (canShareFiles) {
        await navigator.share({ title, files: [file] });
        return 'shared';
      }
    }
  } catch (err) {
    // Se usuário cancelou o share nativo, não tenta fallback destrutivo; se falhou por API, cai no download
    if (err instanceof Error && err.name === 'AbortError') {
      return 'shared';
    }
  }

  try {
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return 'downloaded';
  } catch {
    await copyTextToClipboard(content);
    return 'copied';
  }
}
