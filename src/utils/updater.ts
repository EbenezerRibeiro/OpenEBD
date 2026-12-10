import { isAndroidRuntime } from '../domain/googleDrive.ts';

export const APP_VERSION = '1.2.0';
const GITHUB_LATEST_RELEASE_API =
  'https://api.github.com/repos/EbenezerRibeiro/OpenEBD/releases/latest';
const CHECK_CACHE_KEY = 'openebd_update_check_v1';
const DISMISSED_VERSION_KEY = 'openebd_update_dismissed_v1';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas

export interface UpdateInfo {
  versaoAtual: string;
  novaVersao: string;
  downloadUrl: string;
  releaseUrl: string;
}

export function normalizarVersao(v: string): [number, number, number] {
  const clean = v.trim().replace(/^v/i, '').split('-')[0] ?? '0.0.0';
  const parts = clean.split('.').map((n) => Number(n) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

/**
 * Retorna > 0 se `remota` for mais nova que `atual`, 0 se igual, < 0 se mais antiga.
 */
export function compararSemver(remota: string, atual: string): number {
  const [rMaj, rMin, rPat] = normalizarVersao(remota);
  const [aMaj, aMin, aPat] = normalizarVersao(atual);
  if (rMaj !== aMaj) return rMaj - aMaj;
  if (rMin !== aMin) return rMin - aMin;
  return rPat - aPat;
}

export function dispensarVersao(versao: string): void {
  try {
    localStorage.setItem(DISMISSED_VERSION_KEY, versao);
  } catch {
    // ignore
  }
}

function foiDispensada(versao: string): boolean {
  try {
    return localStorage.getItem(DISMISSED_VERSION_KEY) === versao;
  } catch {
    return false;
  }
}

interface CachedUpdateResult {
  checkedAt: number;
  appVersion?: string;
  info: UpdateInfo | null;
}

export async function verificarAtualizacaoOpenEBD(
  force = false,
): Promise<UpdateInfo | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  if (!force) {
    try {
      const raw = localStorage.getItem(CHECK_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as CachedUpdateResult;
        if (
          cached.appVersion === APP_VERSION &&
          Date.now() - cached.checkedAt < CACHE_TTL_MS
        ) {
          if (cached.info && foiDispensada(cached.info.novaVersao)) return null;
          return cached.info;
        }
      }
    } catch {
      // ignore cache errors
    }
  }

  try {
    const res = await fetch(GITHUB_LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    const tag = data.tag_name?.trim();
    const releaseUrl =
      data.html_url || 'https://github.com/EbenezerRibeiro/OpenEBD/releases/latest';

    if (!tag || compararSemver(tag, APP_VERSION) <= 0) {
      try {
        localStorage.setItem(
          CHECK_CACHE_KEY,
          JSON.stringify({
            checkedAt: Date.now(),
            appVersion: APP_VERSION,
            info: null,
          } satisfies CachedUpdateResult),
        );
      } catch {
        // ignore
      }
      return null;
    }

    const assets = data.assets ?? [];
    let downloadUrl = releaseUrl;

    if (isAndroidRuntime()) {
      const apkRelease = assets.find(
        (a) =>
          a.name?.toLowerCase().endsWith('.apk') &&
          !a.name.toLowerCase().includes('debug'),
      );
      const apkAny = assets.find((a) => a.name?.toLowerCase().endsWith('.apk'));
      downloadUrl =
        apkRelease?.browser_download_url || apkAny?.browser_download_url || releaseUrl;
    } else if (typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent)) {
      const exe = assets.find((a) => a.name?.toLowerCase().endsWith('.exe'));
      downloadUrl = exe?.browser_download_url || releaseUrl;
    }

    const info: UpdateInfo = {
      versaoAtual: APP_VERSION,
      novaVersao: tag,
      downloadUrl,
      releaseUrl,
    };

    try {
      localStorage.setItem(
        CHECK_CACHE_KEY,
        JSON.stringify({
          checkedAt: Date.now(),
          appVersion: APP_VERSION,
          info,
        } satisfies CachedUpdateResult),
      );
    } catch {
      // ignore
    }

    if (!force && foiDispensada(info.novaVersao)) return null;
    return info;
  } catch {
    return null;
  }
}
