import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { initTheme } from './utils/theme.ts';
import { App } from './App.tsx';

initTheme();

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
