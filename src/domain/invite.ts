import type { CargoEquipe } from './types.ts';

export interface ConviteEquipePayload {
  v: 1;
  igreja: string;
  nome: string;
  cargo: CargoEquipe;
  classeId?: string;
  classeNome?: string;
  tursoUrl?: string;
  tursoToken?: string;
}

function utf8ToBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64url: string): string {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function gerarLinkConvite(payload: ConviteEquipePayload): string {
  const limpo: ConviteEquipePayload = {
    v: 1,
    igreja: payload.igreja.trim(),
    nome: payload.nome.trim(),
    cargo: payload.cargo,
    ...(payload.classeId ? { classeId: payload.classeId } : {}),
    ...(payload.classeNome ? { classeNome: payload.classeNome } : {}),
    ...(payload.tursoUrl ? { tursoUrl: payload.tursoUrl.trim() } : {}),
    ...(payload.tursoToken ? { tursoToken: payload.tursoToken.trim() } : {}),
  };
  const encoded = utf8ToBase64Url(JSON.stringify(limpo));
  return `openebd://convite?data=${encoded}`;
}

export function decodificarConvite(
  textoOuLink: string,
): { success: true; convite: ConviteEquipePayload } | { success: false; error: string } {
  try {
    const raw = textoOuLink.trim();
    if (!raw) {
      return { success: false, error: 'Cole o código ou link de convite recebido.' };
    }

    const match = raw.match(/openebd:\/\/convite\?data=([A-Za-z0-9_-]+)/);
    const b64 = match ? match[1]! : raw.replace(/\s+/g, '');
    const jsonText = base64UrlToUtf8(b64);
    const parsed = JSON.parse(jsonText) as Partial<ConviteEquipePayload>;

    if (!parsed || typeof parsed !== 'object' || !parsed.nome || (parsed.cargo !== 'professor' && parsed.cargo !== 'secretaria')) {
      return { success: false, error: 'Código de convite inválido ou incompleto.' };
    }

    return {
      success: true,
      convite: {
        v: 1,
        igreja: String(parsed.igreja || 'Minha Igreja EBD'),
        nome: String(parsed.nome),
        cargo: parsed.cargo,
        classeId: parsed.classeId ? String(parsed.classeId) : undefined,
        classeNome: parsed.classeNome ? String(parsed.classeNome) : undefined,
        tursoUrl: parsed.tursoUrl ? String(parsed.tursoUrl) : undefined,
        tursoToken: parsed.tursoToken ? String(parsed.tursoToken) : undefined,
      },
    };
  } catch {
    return {
      success: false,
      error: 'Não foi possível ler este convite. Confira se copiou o texto completo.',
    };
  }
}

export function gerarMensagemWhatsAppConvite(
  payload: ConviteEquipePayload,
  link: string,
): string {
  const papel =
    payload.cargo === 'secretaria'
      ? 'Secretaria / Gestão'
      : `Professor${payload.classeNome ? ` (${payload.classeNome})` : ''}`;

  return [
    `Olá, *${payload.nome}*! Paz do Senhor!`,
    `Você recebeu um convite para acessar o *OpenEBD* da *${payload.igreja}* como *${papel}*.`,
    '',
    '1. Abra o aplicativo OpenEBD',
    '2. Toque em *"Entrar com Convite"*',
    '3. Cole esta mensagem inteira (ou escaneie o QR Code):',
    '',
    link,
  ].join('\n');
}
