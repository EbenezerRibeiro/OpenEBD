import Dexie, { type Table } from 'dexie';
import { createEmptyState, migrateState } from '../domain/business.ts';
import type { AppState } from '../domain/types.ts';

interface StateRecord {
  id: string;
  payload: AppState;
  updatedAt: string;
}

class OpenEbdDexie extends Dexie {
  kv!: Table<StateRecord, string>;

  constructor() {
    super('openebd_db');
    this.version(1).stores({
      kv: 'id, updatedAt',
    });
  }
}

const dexieDb = new OpenEbdDexie();
const STATE_RECORD_ID = 'app_state';

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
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

export async function loadAppState(): Promise<AppState> {
  if (isTauriRuntime()) {
    const sqliteState = await loadFromSqlite();
    if (sqliteState) return migrateState(sqliteState);
  }

  try {
    const record = await dexieDb.kv.get(STATE_RECORD_ID);
    if (record?.payload) return migrateState(record.payload);
  } catch {
    // Fallback final caso IndexedDB esteja indisponível (ex.: ambiente restrito)
  }

  return createEmptyState();
}

export async function saveAppState(state: AppState): Promise<AppState> {
  const next: AppState = {
    ...state,
    updatedAt: new Date().toISOString(),
  };

  if (isTauriRuntime()) {
    await saveToSqlite(next);
  }

  try {
    await dexieDb.kv.put({
      id: STATE_RECORD_ID,
      payload: next,
      updatedAt: next.updatedAt,
    });
  } catch {
    // Ignora caso IndexedDB não esteja disponível
  }

  return next;
}
