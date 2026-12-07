import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = fileURLToPath(new URL('.', import.meta.url))

// Entradas multi-page: index.html (raiz) + todas as views em src/views/*.html.
// Sem isto o Vite só empacota a entry raiz e as telas não entram no build.
const views = [
  'dashboard',
  'pedido-publico',
  'fazer-pedido',
  'novo-pedido',
  'detalhes-pedido',
  'contato-membro',
  'distribuicao-domingo',
  'prestacao-contas',
  'resumo-compra',
  'catalogo-precos',
  'configurar-trimestre',
  'configurar-prazos',
  'backup',
]

export default defineConfig({
  plugins: [tailwindcss()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(rootDir, 'index.html'),
        ...Object.fromEntries(
          views.map((name) => [name, resolve(rootDir, 'src/views', `${name}.html`)]),
        ),
      },
    },
  },
  test: {
    globals: true,
    environment: 'node',
  },
})
