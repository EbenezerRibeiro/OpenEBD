import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = fileURLToPath(new URL('.', import.meta.url))

/** Gera o sw.js com a lista de arquivos desta versão, para a web abrir sem internet. */
function serviceWorkerOffline(): Plugin {
  const publicos = ['icon-512.png', 'manifest.webmanifest']
  return {
    name: 'openebd-offline',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_opcoes, bundle) {
        const versao = createHash('sha256')
        const arquivos = Object.keys(bundle).sort()
        for (const nome of arquivos) {
          const item = bundle[nome]!
          versao.update(nome).update(item.type === 'chunk' ? item.code : item.source)
        }
        for (const nome of publicos) versao.update(readFileSync(resolve(rootDir, 'public', nome)))
        const modelo = readFileSync(resolve(rootDir, 'src/sw.template.js'), 'utf8')
        versao.update(modelo)
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: modelo
            .replace('__VERSAO__', versao.digest('hex').slice(0, 12))
            .replace("'__ARQUIVOS__'", JSON.stringify([...arquivos, ...publicos])),
        })
      },
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorkerOffline()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(rootDir, 'index.html'),
        public: resolve(rootDir, 'public.html'),
      },
    },
  },
  test: {
    globals: true,
    environment: 'node',
  },
})
