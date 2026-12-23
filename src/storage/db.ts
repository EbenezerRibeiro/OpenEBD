import Dexie, { type Table } from 'dexie';
import { createEmptyState, migrateState } from '../domain/business.ts';
import { copiasExcedentes, diaLocal, type CopiaLocal } from '../domain/copias.ts';
import type { AppState } from '../domain/types.ts';

interface StateRecord {
  id: string;
  payload: AppState;
  updatedAt: string;
}

export interface CopiaLocalCompleta extends CopiaLocal {
  payload: AppState;
}

class OpenEbdDexie extends Dexie {
  kv!: Table<StateRecord, string>;
  copias!: Table<CopiaLocalCompleta, string>;

  constructor() {
    super('openebd_db');
    this.version(1).stores({
      kv: 'id, updatedAt',
    });
    this.version(2).stores({ copias: 'id, criadoEm' });
  }
}

const dexieDb = new OpenEbdDexie();
const STATE_RECORD_ID = 'app_state';

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** Avisa a interface: sem isso o usuário seguiria trabalhando sem nada estar sendo salvo. */
function avisarFalhaArmazenamento(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('openebd:storage-error'));
  }
}

async function loadFromSqlite(): Promise<AppState | null> {
  try {
    const { default: Database } = await import('@tauri-apps/plugin-sql');
    const db = await Database.load('sqlite:openebd.db');
    await db.execute(
      `CREATE TABLE IF NOT EXISTS app_state (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
    );
    const rows = await db.select<Array<{ payload: string }>>(
      'SELECT payload FROM app_state WHERE id = $1',
      [STATE_RECORD_ID],
    );
    if (rows.length > 0 && rows[0]?.payload) {
      return JSON.parse(rows[0].payload) as AppState;
    }
    return null;
  } catch (err) {
    console.warn('[OpenEBD Storage] Falha ao usar SQLite Tauri, usando Dexie:', err);
    return null;
  }
}

async function saveToSqlite(state: AppState): Promise<boolean> {
  try {
    const { default: Database } = await import('@tauri-apps/plugin-sql');
    const db = await Database.load('sqlite:openebd.db');
    await db.execute(
      `CREATE TABLE IF NOT EXISTS app_state (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
    );
    await db.execute(
      `INSERT INTO app_state (id, payload, updated_at)
       VALUES ($1, $2, $3)
       ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
      [STATE_RECORD_ID, JSON.stringify(state), state.updatedAt],
    );
    return true;
  } catch (err) {
    console.warn('[OpenEBD Storage] Falha ao salvar no SQLite Tauri, usando Dexie:', err);
    return false;
  }
}

async function guardarCopia(id: string, motivo: CopiaLocal['motivo'], state: AppState) {
  const { byobSync: _acessoNuvem, ...payload } = state;
  await dexieDb.copias.put({ id, motivo, criadoEm: new Date().toISOString(), payload });
  const resumo: CopiaLocal[] = [];
  await dexieDb.copias.each((c) => {
    resumo.push({ id: c.id, criadoEm: c.criadoEm, motivo: c.motivo });
  });
  await dexieDb.copias.bulkDelete(copiasExcedentes(resumo));
}

let diaDaUltimaCopia = '';

/** Uma cópia por dia, sem nunca impedir o uso do app se falhar. */
async function garantirCopiaDiaria(state: AppState): Promise<void> {
  const dia = diaLocal();
  if (diaDaUltimaCopia === dia || !state.trimestres?.length) return;
  diaDaUltimaCopia = dia;
  try {
    const id = `dia:${dia}`;
    if (!(await dexieDb.copias.get(id))) await guardarCopia(id, 'diaria', state);
  } catch (err) {
    console.warn('[OpenEBD Storage] Falha ao guardar a cópia diária:', err);
  }
}

/** Chamar antes de importar ou restaurar. Retorna false se não foi possível guardar. */
export async function guardarCopiaAntes(state: AppState): Promise<boolean> {
  try {
    await guardarCopia(`antes:${new Date().toISOString()}`, 'antes', state);
    return true;
  } catch (err) {
    console.warn('[OpenEBD Storage] Falha ao guardar cópia de segurança:', err);
    return false;
  }
}

export async function listarCopias(): Promise<CopiaLocalCompleta[]> {
  try {
    return await dexieDb.copias.orderBy('criadoEm').reverse().toArray();
  } catch {
    return [];
  }
}

export async function loadAppState(): Promise<AppState> {
  const sqliteState = isTauriRuntime() ? await loadFromSqlite() : null;
  let dexieState: AppState | null = null;
  try {
    dexieState = (await dexieDb.kv.get(STATE_RECORD_ID))?.payload ?? null;
  } catch {
    if (!sqliteState) avisarFalhaArmazenamento();
  }

  // Se uma gravação falhou em um dos bancos, o outro tem a versão mais nova.
  const candidatos = [sqliteState, dexieState].filter((s): s is AppState => s !== null);
  candidatos.sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
  if (!candidatos[0]) return createEmptyState();
  await garantirCopiaDiaria(candidatos[0]); // antes de qualquer migração
  return migrateState(candidatos[0]);
}

let filaGravacao: Promise<unknown> = Promise.resolve();

/** Grava uma alteração por vez, para que uma versão antiga nunca sobrescreva a mais nova. */
export function saveAppState(state: AppState): Promise<AppState> {
  const gravacao = filaGravacao.then(() => gravarEstado(state));
  filaGravacao = gravacao.catch(() => undefined);
  return gravacao;
}

async function gravarEstado(state: AppState): Promise<AppState> {
  const next: AppState = {
    ...state,
    updatedAt: new Date().toISOString(),
  };

  let gravou = isTauriRuntime() ? await saveToSqlite(next) : false;

  try {
    await dexieDb.kv.put({
      id: STATE_RECORD_ID,
      payload: next,
      updatedAt: next.updatedAt,
    });
    gravou = true;
  } catch (err) {
    console.warn('[OpenEBD Storage] Falha ao salvar no IndexedDB:', err);
  }
  if (!gravou) avisarFalhaArmazenamento();
  await garantirCopiaDiaria(next);

  return next;
}
