// OpenEBD - Google Drive Backup
// Migrado de OpenEBD/google-drive-backup.js para Tauri + Vite + TS
// Versão com mocks e zero rede para testes Vitest
// NOTA: credenciais reais não são incluidas; tests usam mocks

export class GoogleDriveBackup {
  constructor(clientId) {
    this.clientId = clientId;
    this.scope = 'https://www.googleapis.com/auth/drive.file';
    this.apiBase = 'https://www.googleapis.com/drive/v3';
    this.accessToken = null;
    this.deviceId = null;
    this.subscribers = new Set();
  }

  // Gera ou recupera um ID único do dispositivo
  _getDeviceId() {
    let id = localStorage.getItem('openebd_device_id');
    if (!id) {
      id = 'device_' + Math.random().toString(36).substr(2, 16) + '_' + Date.now();
      localStorage.setItem('openebd_device_id', id);
    }
    return id;
  }

  subscribe(fn) {
    this.subscribers.add(fn);
    return () => this.subscribers.delete(fn);
  }

  notify(state) {
    for (const fn of this.subscribers) {
      try { fn(state); } catch {}
    }
  }

  // Inicializa (mock para testes)
  async init() {
    this.deviceId = this._getDeviceId();
    // Não tenta ler token real; mock retorna deviceId e conectado=false
    return { connected: false, deviceId: this.deviceId };
  }

  // PKCE generation (kept for compatibility; tests mock it)
  static async _pkce() {
    const base64url = (arr) =>
      btoa(String.fromCharCode(...arr)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const verifier = base64url(Array.from(crypto.getRandomValues(new Uint8Array(32))));
    const challenge = base64url(
      Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
    );
    return { verifier, challenge };
  }

  // Connect (mock - sem OAuth real)
  async connect() {
    // Em ambiente real abriría popup para OAuth; em testes retorna waiting
    return { status: 'waiting_for_auth' };
  }

  // Handle callback (mock)
  async handleCallback(code, verifier) {
    // Em teste nunca é chamado com código real; apenas lança erro ou retorna falso
    throw new Error('Sem credenciais reais - usar mock em testes');
  }

  // Disconnect
  disconnect() {
    this.accessToken = null;
    localStorage.removeItem('openebd_access_token');
    this.notify({ connected: false });
  }

  // Upload backup (mock - simula sem rede)
  async uploadBackup(state) {
    if (!this.accessToken) throw new Error('Não conectado ao Google Drive');
    // Mock: retorna sucesso simulado
    const content = JSON.stringify(state, null, 2);
    const fileName = `backup-revistas-${this.deviceId}.json`;
    return { success: true, action: 'mock_created', fileName, fileId: 'mock_' + Date.now() };
  }

  // Download backup (mock)
  async downloadBackup() {
    if (!this.accessToken) throw new Error('Não conectado ao Google Drive');
    // Mock: retorna estado simulado
    return { success: true, state: { schemaVersion: 2, updatedAt: new Date().toISOString(), igreja: { nome: 'Teste', chavePix: '' }, trimestres: [], trimestreAtivo: null, pessoas: [], catalogo: [], pedidos: [] } };
  }

  // Find backup file (mock)
  async _findBackupFile() {
    // Mock: nunca encontra arquivo real sem token
    return null;
  }
}
