import { exportJSON, migrateState } from './business.ts';
import { importarEMesclarPacote } from './sync.ts';
import type { AppState } from './types.ts';

interface TursoArg {
  type: 'text' | 'integer';
  value: string;
}

interface TursoStmt {
  sql: string;
  args?: TursoArg[];
}

interface TursoPipelineResponse {
  results?: Array<{
    type: 'ok' | 'error';
    response?: {
      type: string;
      result?: {
        cols?: Array<{ name: string }>;
        rows?: Array<Array<{ type: string; value?: string | null }>>;
      };
    };
    error?: { message?: string };
  }>;
}

export function normalizarTursoHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('libsql://')) {
    return `https://${trimmed.slice('libsql://'.length)}`;
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

/** O token e os dados só trafegam cifrados (exceção: servidor libSQL na própria máquina). */
function conexaoSegura(httpBase: string): boolean {
  try {
    const { protocol, hostname } = new URL(httpBase);
    return protocol === 'https:' || hostname === 'localhost' || hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

async function executarPipelineTurso(
  url: string,
  authToken: string,
  statements: TursoStmt[],
): Promise<TursoPipelineResponse> {
  const httpBase = normalizarTursoHttpUrl(url);
  if (!httpBase) {
    throw new Error('URL do banco Turso inválida.');
  }
  if (!conexaoSegura(httpBase)) {
    throw new Error('Use um endereço https:// ou libsql:// para o Turso.');
  }

  const res = await fetch(`${httpBase}/v2/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${authToken.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: [
        ...statements.map((stmt) => ({ type: 'execute', stmt })),
        { type: 'close' },
      ],
    }),
  });

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error('Token do Turso inválido ou sem permissão.');
    }
    throw new Error(`Falha ao conectar no Turso (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as TursoPipelineResponse;
  const erro = data.results?.find((r) => r.type === 'error');
  if (erro) {
    throw new Error(erro.error?.message || 'Erro SQL no Turso.');
  }
  return data;
}

const MIGRATIONS_TURSO: ReadonlyArray<string> = [
  `CREATE TABLE IF NOT EXISTS openebd_sync (
    id TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );`,
];

/**
 * Garante que a tabela de versão e as tabelas de sincronização existam no banco Turso do usuário.
 */
export async function garantirSchemaTurso(url: string, authToken: string): Promise<void> {
  const initRes = await executarPipelineTurso(url, authToken, [
    {
      sql: `CREATE TABLE IF NOT EXISTS _schema_version (
        version INTEGER PRIMARY KEY
      );`,
    },
    { sql: 'SELECT MAX(version) AS v FROM _schema_version;' },
  ]);

  const rawVal = initRes.results?.[1]?.response?.result?.rows?.[0]?.[0]?.value;
  const versaoAtual = Number(rawVal ?? 0) || 0;

  if (versaoAtual >= MIGRATIONS_TURSO.length) return;

  const pendentes: TursoStmt[] = [];
  for (let i = versaoAtual; i < MIGRATIONS_TURSO.length; i++) {
    pendentes.push({ sql: MIGRATIONS_TURSO[i]! });
    pendentes.push({
      sql: 'INSERT OR IGNORE INTO _schema_version (version) VALUES (?);',
      args: [{ type: 'integer', value: String(i + 1) }],
    });
  }
  await executarPipelineTurso(url, authToken, pendentes);
}

export async function testarConexaoTurso(
  url: string,
  authToken: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await garantirSchemaTurso(url, authToken);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível conectar ao Turso.',
    };
  }
}

export interface ResultadoSyncTurso {
  success: true;
  state: AppState;
  tinhaRemoto: boolean;
  syncedAt: string;
}

/**
 * Sincronização bidirecional segura (Pull -> Merge LWW -> Push) no Turso do usuário.
 */
export async function sincronizarComTurso(
  stateAtual: AppState,
  url: string,
  authToken: string,
): Promise<ResultadoSyncTurso | { success: false; error: string }> {
  try {
    await garantirSchemaTurso(url, authToken);

    const leitura = await executarPipelineTurso(url, authToken, [
      { sql: "SELECT payload, updated_at FROM openebd_sync WHERE id = 'main';" },
    ]);

    const row = leitura.results?.[0]?.response?.result?.rows?.[0];
    const remotePayload = row?.[0]?.value ?? null;

    let estadoFinal = stateAtual;
    let tinhaRemoto = false;

    if (remotePayload && typeof remotePayload === 'string') {
      tinhaRemoto = true;
      const merged = importarEMesclarPacote(stateAtual, remotePayload);
      if (!merged.success) {
        return {
          success: false,
          error: `Os dados na nuvem Turso não puderam ser lidos (${merged.error}). Sincronização cancelada para proteger os dados remotos.`,
        };
      }
      estadoFinal = merged.state;

      // Ao entrar em uma nuvem que já existe, os dados da igreja (nome, PIX, PINs) são os dela:
      // um aparelho recém-configurado não pode apagá-los para todos.
      const anterior = stateAtual.byobSync;
      const primeiraVez =
        !anterior?.lastSyncAt || normalizarTursoHttpUrl(anterior.url) !== normalizarTursoHttpUrl(url);
      const igrejaRemota = migrateState(JSON.parse(remotePayload)).igreja;
      if (primeiraVez && igrejaRemota.nome && igrejaRemota.nome !== 'Minha Igreja EBD') {
        estadoFinal = { ...estadoFinal, igreja: igrejaRemota };
      }
    }

    const syncedAt = new Date().toISOString();
    const estadoComSync: AppState = {
      ...estadoFinal,
      updatedAt: syncedAt,
      byobSync: {
        provider: 'turso',
        url: url.trim(),
        authToken: authToken.trim(),
        lastSyncAt: syncedAt,
      },
    };

    const payloadParaEnviar = exportJSON(estadoComSync);

    await executarPipelineTurso(url, authToken, [
      {
        sql: `INSERT OR REPLACE INTO openebd_sync (id, payload, updated_at) VALUES ('main', ?, ?);`,
        args: [
          { type: 'text', value: payloadParaEnviar },
          { type: 'text', value: syncedAt },
        ],
      },
    ]);

    return {
      success: true,
      state: estadoComSync,
      tinhaRemoto,
      syncedAt,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erro ao sincronizar com o Turso.',
    };
  }
}
