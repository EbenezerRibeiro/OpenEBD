// OpenEBD - Entry Point
// Inicializa o app Tauri + Vite + Tailwind

import { init, renderAll } from './lib/app.js';
import { GoogleDriveBackup } from './lib/google-drive-backup.js';
import { getNomeIgreja, getLogoSource } from './lib/logo-config.js';

async function main() {
  // Inicializa estado do app
  const state = await init();
  console.log('OpenEBD initialized', { state, nomeIgreja: getNomeIgreja() });

  // Renderiza todas as views (Leo implementará as views reais em src/views/)
  renderAll();

  // Inicializa Google Drive Backup (mock)
  const driveBackup = new GoogleDriveBackup('placeholder-client-id');
  driveBackup.subscribe((status) => {
    console.log('Drive backup status:', status);
  });
  const backupStatus = await driveBackup.init();
  console.log('Drive backup init:', backupStatus);
}

main().catch(console.error);
