/* Backup e Segurança — export/import local (.JSON) + Google Drive (mocks de src/lib). */

import { mountShell, escapeHtml } from "../components/shell.js";
import { icon } from "../components/icons.js";
import { initStore } from "../components/store.js";
import { exportJSON, importJSON, saveState } from "../lib/core-data.js";
import { GoogleDriveBackup } from "../lib/google-drive-backup.js";

// ⚠️ SUBSTITUA pelo Client ID do Google Cloud Console (credencial real fica com o Thomas/infra).
const GOOGLE_CLIENT_ID = "SEU_CLIENT_ID_AQUI";

async function main() {
  const store = await initStore();
  const { state } = store;
  const app = document.getElementById("app");

  const container = mountShell({
    container: app,
    titulo: "Backup e Segurança",
    subtitulo: "Backup local e Google Drive",
    nav: "padrao",
    ativo: "Backup"
  });

  container.innerHTML = `
    <aside role="note" aria-label="Informação sobre salvamento offline" class="rounded-md bg-primary-container text-on-primary-container p-gutter-md flex items-start gap-gutter-md">
      ${icon("shield", "text-[24px] shrink-0 mt-0.5")}
      <div class="flex flex-col gap-gutter-xs">
        <h2 class="font-title text-title-md">Seus dados ficam salvos offline</h2>
        <p class="font-body text-body-md text-pretty">Todas as listas de pedidos e pagamentos são guardadas diretamente neste aparelho, sem depender de internet ou servidores externos.</p>
      </div>
    </aside>

    <article class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
      <header class="flex items-start gap-gutter-md">
        <span class="w-12 h-12 rounded-md bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">${icon("cloud_upload", "text-[24px]")}</span>
        <div class="flex flex-col gap-gutter-xs">
          <h2 class="font-headline text-headline-md text-on-surface">Sincronizar com Google Drive</h2>
          <p class="font-body text-body-md text-on-surface-variant text-pretty">Faça backup automático dos dados na sua conta Google para restaurar em outro aparelho.</p>
        </div>
      </header>

      <button id="drive-connect-btn" type="button" class="w-full inline-flex items-center justify-center gap-gutter-sm min-h-12 px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change">
        ${icon("sync", "text-[20px]")} <span id="drive-connect-label">Conectar Google Drive</span>
      </button>

      <div id="drive-status" class="text-sm font-label text-on-surface-variant mt-gutter-sm">Inicializando...</div>

      <div class="flex items-center justify-between gap-gutter-sm mt-gutter-lg">
        <button id="drive-upload-btn" type="button" class="flex-1 inline-flex items-center justify-center gap-gutter-sm min-h-11 px-gutter-md py-gutter-sm rounded bg-success-container text-on-success-container font-label text-label-md hover:bg-success hover:text-on-success transition-colors duration-state-change">
          ${icon("cloud_upload", "text-[18px]")} Enviar Backup
        </button>
        <button id="drive-download-btn" type="button" class="flex-1 inline-flex items-center justify-center gap-gutter-sm min-h-11 px-gutter-md py-gutter-sm rounded bg-secondary-container text-on-secondary-container font-label text-label-md hover:bg-secondary hover:text-on-secondary transition-colors duration-state-change">
          ${icon("download", "text-[18px]")} Baixar Backup
        </button>
      </div>
    </article>

    <article class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
      <header class="flex items-start gap-gutter-md">
        <span class="w-12 h-12 rounded-md bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">${icon("download", "text-[24px]")}</span>
        <div class="flex flex-col gap-gutter-xs">
          <h2 class="font-headline text-headline-md text-on-surface">Exportar Backup (.JSON)</h2>
          <p class="font-body text-body-md text-on-surface-variant text-pretty">Gere uma cópia de segurança para salvar no Google Drive ou enviar para você mesmo no WhatsApp.</p>
        </div>
      </header>

      <button id="export-backup-btn" type="button" class="w-full inline-flex items-center justify-center gap-gutter-sm min-h-12 px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change">
        ${icon("download", "text-[20px]")} Exportar Backup (.JSON)
      </button>

      <div id="export-status" class="hidden rounded bg-success-container text-on-success-container px-gutter-md py-gutter-sm flex items-center gap-gutter-sm" role="status">
        ${icon("check_circle", "text-[18px] shrink-0")}
        <span class="font-label text-label-md">Backup exportado com sucesso!</span>
      </div>
    </article>

    <article class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
      <header class="flex items-start gap-gutter-md">
        <span class="w-12 h-12 rounded-md bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">${icon("upload", "text-[24px]")}</span>
        <div class="flex flex-col gap-gutter-xs">
          <h2 class="font-headline text-headline-md text-on-surface">Restaurar Backup</h2>
          <p class="font-body text-body-md text-on-surface-variant text-pretty">Recupere os pedidos de um arquivo .JSON salvo anteriormente neste ou em outro aparelho.</p>
        </div>
      </header>

      <label for="restore-file-input" class="w-full min-h-32 p-gutter-lg rounded-md border-2 border-dashed border-outline-variant bg-surface-container-low hover:border-primary hover:bg-secondary-container cursor-pointer flex flex-col items-center justify-center text-center gap-gutter-sm transition-colors duration-state-change">
        ${icon("upload", "text-[32px] text-primary")}
        <span class="font-title text-title-md text-on-surface">Toque para escolher o arquivo .JSON</span>
        <span class="font-body text-label-md text-on-surface-variant">ou arraste e solte o backup aqui</span>
        <input id="restore-file-input" type="file" accept=".json,application/json" class="sr-only">
      </label>

      <div id="restore-status" class="hidden rounded bg-success-container text-on-success-container px-gutter-md py-gutter-sm flex items-center gap-gutter-sm" role="status">
        ${icon("check_circle", "text-[18px] shrink-0")}
        <span id="restore-status-text" class="font-label text-label-md">Backup restaurado com sucesso!</span>
      </div>
    </article>

    <div id="backup-info" class="p-gutter-md rounded bg-surface-container-low border border-outline-variant">
      <p class="font-body text-body-md text-on-surface-variant">Carregando dados...</p>
    </div>`;

  const driveStatus = container.querySelector("#drive-status");
  const connectBtn = container.querySelector("#drive-connect-btn");
  const connectLabel = container.querySelector("#drive-connect-label");

  function showStatus(msg, type) {
    driveStatus.textContent = msg;
    driveStatus.className =
      type === "success"
        ? "text-sm font-label text-on-success-container mt-gutter-sm"
        : type === "error"
        ? "text-sm font-label text-on-error-container mt-gutter-sm"
        : "text-sm font-label text-on-surface-variant mt-gutter-sm";
  }

  function updateDriveUI(connected) {
    if (connected) {
      connectLabel.textContent = "Desconectar Google Drive";
      connectBtn.className =
        "w-full inline-flex items-center justify-center gap-gutter-sm min-h-12 px-gutter-lg py-gutter-sm rounded bg-error text-on-error font-label text-label-lg hover:bg-error-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change";
      showStatus("Conectado ao Google Drive", "success");
    } else {
      connectLabel.textContent = "Conectar Google Drive";
      connectBtn.className =
        "w-full inline-flex items-center justify-center gap-gutter-sm min-h-12 px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change";
      showStatus("Não conectado", "");
    }
  }

  function renderBackupInfo(st) {
    const info = container.querySelector("#backup-info");
    if (!info) return;
    const total = st.pedidos.reduce((s, p) => s + p.itens.reduce((t, i) => t + i.quantidade, 0), 0);
    info.innerHTML = `
      <p class="font-body text-body-md text-on-surface-variant">
        Total de registros: ${st.pedidos.length} pedidos, ${total} revistas, ${st.pessoas.length} pessoas.
        Última atualização: ${new Date(st.updatedAt || Date.now()).toLocaleString("pt-BR")}.
      </p>`;
  }

  const drive = new GoogleDriveBackup(GOOGLE_CLIENT_ID);
  const status = await drive.init();
  updateDriveUI(status.connected);
  renderBackupInfo(state);

  container.querySelector("#export-backup-btn").addEventListener("click", () => {
    const json = exportJSON(state);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "openebd-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    URL.revokeObjectURL(url);
    container.querySelector("#export-status").classList.remove("hidden");
  });

  container.querySelector("#restore-file-input").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = importJSON(text, state);
      if (result.success) {
        Object.keys(state).forEach((k) => delete state[k]);
        Object.assign(state, result.state);
        await saveState(state);
        container.querySelector("#restore-status").classList.remove("hidden");
        renderBackupInfo(state);
      } else {
        alert("Erro ao importar: " + result.error);
      }
    } catch (err) {
      alert("Erro ao ler arquivo: " + err.message);
    }
  });

  connectBtn.addEventListener("click", async () => {
    if (drive.accessToken) {
      drive.disconnect();
      updateDriveUI(false);
      showStatus("Desconectado do Google Drive", "");
      return;
    }
    try {
      const result = await drive.connect();
      if (result.status === "waiting_for_auth") {
        showStatus("Aguardando autenticação...", "");
      }
    } catch (err) {
      showStatus("Erro: " + err.message, "error");
    }
  });

  container.querySelector("#drive-upload-btn").addEventListener("click", async () => {
    if (!drive.accessToken) {
      showStatus("Conecte o Google Drive primeiro", "error");
      return;
    }
    try {
      showStatus("Enviando backup...", "");
      await drive.uploadBackup(state);
      showStatus("Backup salvo no Google Drive ✓", "success");
    } catch (err) {
      showStatus("Erro: " + err.message, "error");
    }
  });

  container.querySelector("#drive-download-btn").addEventListener("click", async () => {
    if (!drive.accessToken) {
      showStatus("Conecte o Google Drive primeiro", "error");
      return;
    }
    try {
      showStatus("Baixando backup...", "");
      const dados = await drive.downloadBackup();
      Object.keys(state).forEach((k) => delete state[k]);
      Object.assign(state, dados.state || dados);
      await saveState(state);
      renderBackupInfo(state);
      showStatus("Backup restaurado do Google Drive ✓", "success");
    } catch (err) {
      showStatus("Erro: " + err.message, "error");
    }
  });

  // Mantém o campo oculto acessível e com rótulo para leitores de tela.
  container.querySelector("#restore-file-input").setAttribute("aria-label", "Arquivo de backup JSON");
}

main();
