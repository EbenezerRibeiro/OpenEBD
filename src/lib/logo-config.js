// OpenEBD - Configuração do logo da igreja
// Migrado de OpenEBD/logo-config.js para Tauri + Vite + TS

const LOGO_PATH = null; // Deixe null para usar o logo padrão

// Opção 1: Arquivo local (coloque o logo em /public/openebd_logo.png)
// export const openebdLogo = () => 'openebd_logo.png';

// Opção 2: URL web
// export const openebdLogo = () => 'https://seusite.com/logo.png';

// Opção 3: Nome da igreja (mostra avatar com iniciais)
let nomeIgreja = 'Igreja';

export function setNomeIgreja(nome) {
  nomeIgreja = nome;
}

export function getNomeIgreja() {
  return nomeIgreja;
}

export function openebdLogo() {
  return LOGO_PATH;
}

export function getLogoSource() {
  if (LOGO_PATH) return LOGO_PATH;
  return null; // Retorna null para usar texto/avatar padrão
}
