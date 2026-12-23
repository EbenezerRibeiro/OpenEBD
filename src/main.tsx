import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { initTheme } from './utils/theme.ts';
import { registrarOffline } from './pwa.ts';
import { acompanharMargens } from './utils/android.ts';
import { App } from './App.tsx';

initTheme();
acompanharMargens();
registrarOffline();

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
