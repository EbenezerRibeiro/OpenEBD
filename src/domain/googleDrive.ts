import { exportJSON, importJSON } from './business.ts';
import type { AppState } from './types.ts';

export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const BACKUP_FILE_NAME = 'openebd_backup.json';
const AUTH_STORAGE_KEY = 'openebd_gdrive_auth_v1';
const PKCE_STORAGE_KEY = 'openebd_gdrive_pkce_v1';

export interface GoogleDriveAuthState {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // epoch ms
  clientId: string;
  clientSecret?: string;
  redirectUri: string;
  userEmail?: string;
  userName?: string;
  lastBackupAt?: string;
  lastError?: string;
  /** Já havia um backup na conta: nada é enviado até o usuário escolher restaurar ou substituir. */
  aguardandoDecisao?: boolean;
}

interface PkcePendingSession {
  codeVerifier: string;
  state: string;
  clientId: string;
  clientSecret?: string;
  redirectUri: string;
  createdAt: number;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function gerarPkcePair(): Promise<{
  codeVerifier: string;
  codeChallenge: string;
  state: string;
}> {
  const randomBytes = new Uint8Array(32);
  const stateBytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(randomBytes);
  globalThis.crypto.getRandomValues(stateBytes);

  const codeVerifier = bytesToBase64Url(randomBytes);
  const state = bytesToBase64Url(stateBytes);

  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(codeVerifier),
  );
  const codeChallenge = bytesToBase64Url(new Uint8Array(digest));

  return { codeVerifier, codeChallenge, state };
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__)
  );
}

export function isAndroidRuntime(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent);
}

export function getDefaultGoogleClientId(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  if (isTauriRuntime()) {
    if (isAndroidRuntime()) {
      return (env.VITE_GOOGLE_CLIENT_ID_ANDROID || env.VITE_GOOGLE_CLIENT_ID_DESKTOP || '').trim();
    }
    return (env.VITE_GOOGLE_CLIENT_ID_DESKTOP || env.VITE_GOOGLE_CLIENT_ID_WEB || '').trim();
  }
  return (env.VITE_GOOGLE_CLIENT_ID_WEB || env.VITE_GOOGLE_CLIENT_ID_DESKTOP || '').trim();
}

export function getDefaultGoogleClientSecret(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  if (isTauriRuntime() && !isAndroidRuntime()) {
    return (env.VITE_GOOGLE_CLIENT_SECRET_DESKTOP || '').trim();
  }
  return '';
}

export function getDefaultRedirectUri(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  if (env.VITE_GOOGLE_REDIRECT_URI?.trim()) {
    return env.VITE_GOOGLE_REDIRECT_URI.trim();
  }
  if (isTauriRuntime()) {
    return isAndroidRuntime()
      ? 'dev.openebd.app:/oauth2redirect'
      : 'http://127.0.0.1/callback (automático)';
  }
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${window.location.pathname}`;
  }
  return 'http://127.0.0.1/callback';
}

export function loadGoogleDriveAuth(): GoogleDriveAuthState | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleDriveAuthState>;
    if (!parsed.accessToken || !parsed.clientId) return null;
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      expiresAt: Number(parsed.expiresAt) || 0,
      clientId: parsed.clientId,
      clientSecret: parsed.clientSecret,
      redirectUri: parsed.redirectUri || getDefaultRedirectUri(),
      userEmail: parsed.userEmail,
      userName: parsed.userName,
      lastBackupAt: parsed.lastBackupAt,
      lastError: parsed.lastError,
      aguardandoDecisao: parsed.aguardandoDecisao === true,
    };
  } catch {
    return null;
  }
}

export function saveGoogleDriveAuth(auth: GoogleDriveAuthState | null): void {
  try {
    if (!auth) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
    }
  } catch {
    // ignore storage quota errors
  }
}

export async function montarUrlLoginGoogleDrive(
  clientIdOverride?: string,
  redirectUriOverride?: string,
  clientSecretOverride?: string,
): Promise<{ url: string; state: string; redirectUri: string }> {
  const clientId = (clientIdOverride || getDefaultGoogleClientId()).trim();
  const clientSecret = (clientSecretOverride || getDefaultGoogleClientSecret()).trim() || undefined;
  if (!clientId) {
    throw new Error(
      'Client ID do Google Cloud não configurado. Informe nas variáveis de build ou nas opções avançadas.',
    );
  }
  let redirectUri = (redirectUriOverride || '').trim();
  if (!redirectUri) {
    if (isTauriRuntime() && !isAndroidRuntime()) {
      const { invoke } = await import('@tauri-apps/api/core');
      redirectUri = await invoke<string>('start_oauth_loopback');
    } else {
      redirectUri = getDefaultRedirectUri();
    }
  }
  const { codeVerifier, codeChallenge, state } = await gerarPkcePair();

  const pending: PkcePendingSession = {
    codeVerifier,
    state,
    clientId,
    clientSecret,
    redirectUri,
    createdAt: Date.now(),
  };
  try {
    localStorage.setItem(PKCE_STORAGE_KEY, JSON.stringify(pending));
  } catch {
    // ignore
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GOOGLE_DRIVE_SCOPE,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    access_type: 'offline',
    prompt: 'consent',
    state,
  });

  return {
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    state,
    redirectUri,
  };
}

export function extrairCodigoOAuthDeUrl(urlStr: string): { code: string; state?: string } | null {
  try {
    const trimmed = urlStr.trim();
    if (!trimmed) return null;
    // Aceita URL completa ou apenas o parâmetro code colado
    if (!trimmed.includes('://') && !trimmed.includes('?')) {
      return { code: trimmed };
    }
    const queryIdx = trimmed.indexOf('?');
    if (queryIdx < 0) return null;
    const params = new URLSearchParams(trimmed.slice(queryIdx + 1));
    const code = params.get('code');
    if (!code) return null;
    return { code, state: params.get('state') ?? undefined };
  } catch {
    return null;
  }
}

async function buscarUsuarioGoogleDrive(
  accessToken: string,
): Promise<{ email?: string; name?: string }> {
  try {
    const res = await fetch(
      'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)',
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!res.ok) return {};
    const data = (await res.json()) as {
      user?: { emailAddress?: string; displayName?: string };
    };
    return {
      email: data.user?.emailAddress,
      name: data.user?.displayName,
    };
  } catch {
    return {};
  }
}

export async function concluirLoginGoogleDrive(
  urlOuCodigo: string,
): Promise<{ success: true; auth: GoogleDriveAuthState } | { success: false; error: string }> {
  try {
    const extracted = extrairCodigoOAuthDeUrl(urlOuCodigo);
    if (!extracted) {
      return { success: false, error: 'Código de autorização do Google não encontrado.' };
    }

    const rawPending = localStorage.getItem(PKCE_STORAGE_KEY);
    if (!rawPending) {
      return {
        success: false,
        error: 'Sessão de login expirada. Clique em "Conectar Google Drive" novamente.',
      };
    }

    const pending = JSON.parse(rawPending) as PkcePendingSession;
    // Só o código puro, colado à mão, dispensa o state. Em uma URL ele é obrigatório.
    const veioDeUrl = urlOuCodigo.includes('?');
    if ((veioDeUrl || extracted.state) && extracted.state !== pending.state) {
      return { success: false, error: 'Validação de segurança (state) não confere. Tente novamente.' };
    }

    const body = new URLSearchParams({
      client_id: pending.clientId,
      code: extracted.code,
      code_verifier: pending.codeVerifier,
      grant_type: 'authorization_code',
      redirect_uri: pending.redirectUri,
    });
    const secret = pending.clientSecret || getDefaultGoogleClientSecret();
    if (secret) {
      body.set('client_secret', secret);
    }

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      return {
        success: false,
        error: `Falha ao autenticar no Google (HTTP ${res.status})${errTxt ? `: ${errTxt.slice(0, 140)}` : ''}`,
      };
    }

    const tokens = (await res.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    };

    const expiresAt = Date.now() + Math.max(60, Number(tokens.expires_in) || 3600) * 1000 - 30000;
    const prev = loadGoogleDriveAuth();
    const userInfo = await buscarUsuarioGoogleDrive(tokens.access_token);
    const reconexaoDaMesmaConta =
      Boolean(prev?.lastBackupAt) &&
      !prev?.aguardandoDecisao &&
      Boolean(userInfo.email) &&
      userInfo.email === prev?.userEmail;
    // Se a consulta falhar, assume que há backup: melhor perguntar do que sobrescrever.
    const aguardandoDecisao =
      !reconexaoDaMesmaConta &&
      (await localizarArquivoBackup(tokens.access_token).then(Boolean, () => true));
    const auth: GoogleDriveAuthState = {
      aguardandoDecisao,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || prev?.refreshToken,
      expiresAt,
      clientId: pending.clientId,
      clientSecret: secret || prev?.clientSecret,
      redirectUri: pending.redirectUri,
      userEmail: userInfo.email || prev?.userEmail,
      userName: userInfo.name || prev?.userName,
      lastBackupAt: prev?.lastBackupAt,
    };

    saveGoogleDriveAuth(auth);
    localStorage.removeItem(PKCE_STORAGE_KEY);
    return { success: true, auth };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erro ao concluir login do Google Drive.',
    };
  }
}

export async function garantirAccessTokenValido(
  auth: GoogleDriveAuthState,
): Promise<GoogleDriveAuthState> {
  if (auth.expiresAt > Date.now() + 60_000) {
    return auth;
  }
  if (!auth.refreshToken) {
    throw new Error('Sessão do Google Drive expirou. Reconecte sua conta Google.');
  }

  const body = new URLSearchParams({
    client_id: auth.clientId,
    refresh_token: auth.refreshToken,
    grant_type: 'refresh_token',
  });
  const secret = auth.clientSecret || getDefaultGoogleClientSecret();
  if (secret) {
    body.set('client_secret', secret);
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error('Não foi possível renovar a sessão do Google Drive. Reconecte sua conta.');
  }

  const data = (await res.json()) as { access_token: string; expires_in?: number };
  const atualizado: GoogleDriveAuthState = {
    ...auth,
    accessToken: data.access_token,
    expiresAt: Date.now() + Math.max(60, Number(data.expires_in) || 3600) * 1000 - 30000,
    lastError: undefined,
  };
  saveGoogleDriveAuth(atualizado);
  return atualizado;
}

/** Registra que o usuário já decidiu o que fazer com o backup existente na conta. */
export function liberarBackupAutomatico(): void {
  const auth = loadGoogleDriveAuth();
  if (auth?.aguardandoDecisao) saveGoogleDriveAuth({ ...auth, aguardandoDecisao: false });
}

async function localizarArquivoBackup(accessToken: string): Promise<string | null> {
  const q = encodeURIComponent(`name='${BACKUP_FILE_NAME}' and trashed=false`);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&orderBy=modifiedTime desc&fields=files(id,modifiedTime)`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) {
    throw new Error(`Falha ao consultar Google Drive (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  return data.files?.[0]?.id ?? null;
}

export async function salvarBackupNoGoogleDrive(
  state: AppState,
): Promise<{ success: true; backedUpAt: string } | { success: false; error: string }> {
  const current = loadGoogleDriveAuth();
  if (!current) {
    return { success: false, error: 'Google Drive não conectado.' };
  }
  if (current.aguardandoDecisao) {
    return {
      success: false,
      error:
        'Já existe um backup nesta conta do Google. Em Equipe & Backup > Nuvem, escolha restaurar ou substituir.',
    };
  }

  try {
    const auth = await garantirAccessTokenValido(current);
    const existingId = await localizarArquivoBackup(auth.accessToken);
    const jsonPayload = exportJSON(state);

    const metadata = existingId
      ? { name: BACKUP_FILE_NAME }
      : { name: BACKUP_FILE_NAME, parents: ['appDataFolder'] };

    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('file', new Blob([jsonPayload], { type: 'application/json' }));

    const uploadUrl = existingId
      ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart`
      : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

    const res = await fetch(uploadUrl, {
      method: existingId ? 'PATCH' : 'POST',
      headers: { Authorization: `Bearer ${auth.accessToken}` },
      body: form,
    });

    if (!res.ok) {
      throw new Error(`Falha ao enviar backup para o Google Drive (HTTP ${res.status}).`);
    }

    const backedUpAt = new Date().toISOString();
    const userInfo = auth.userEmail ? {} : await buscarUsuarioGoogleDrive(auth.accessToken);
    saveGoogleDriveAuth({
      ...auth,
      userEmail: auth.userEmail || userInfo.email,
      userName: auth.userName || userInfo.name,
      lastBackupAt: backedUpAt,
      lastError: undefined,
    });
    return { success: true, backedUpAt };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao enviar backup para o Google Drive.';
    saveGoogleDriveAuth({ ...current, lastError: msg });
    return { success: false, error: msg };
  }
}

export async function restaurarBackupDoGoogleDrive(): Promise<
  { success: true; state: AppState; geradoEm: string } | { success: false; error: string }
> {
  const current = loadGoogleDriveAuth();
  if (!current) {
    return { success: false, error: 'Conecte sua conta Google Drive primeiro.' };
  }

  try {
    const auth = await garantirAccessTokenValido(current);
    const fileId = await localizarArquivoBackup(auth.accessToken);
    if (!fileId) {
      return {
        success: false,
        error: 'Nenhum backup do OpenEBD foi encontrado nesta conta do Google Drive.',
      };
    }

    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
      { headers: { Authorization: `Bearer ${auth.accessToken}` } },
    );
    if (!res.ok) {
      return { success: false, error: `Falha ao baixar backup (HTTP ${res.status}).` };
    }

    const rawText = await res.text();
    const parsed = importJSON(rawText);
    if (!parsed.success) {
      return { success: false, error: parsed.error };
    }
    return { success: true, state: parsed.state, geradoEm: parsed.geradoEm };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erro ao restaurar backup do Google Drive.',
    };
  }
}
