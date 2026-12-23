// Gerado no build a partir de src/sw.template.js.
const PREFIXO = 'openebd-offline-';
const CACHE = PREFIXO + '__VERSAO__';
const ARQUIVOS = '__ARQUIVOS__';
const noEscopo = (nome) => new URL(nome, self.registration.scope).href;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      c.addAll(ARQUIVOS.map((nome) => new Request(noEscopo(nome), { cache: 'reload' }))),
    ),
  );
});

// Só assume quando as abas da versão anterior fecham, para não misturar arquivos das duas.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((nomes) =>
        Promise.all(
          nomes.filter((n) => n.startsWith(PREFIXO) && n !== CACHE).map((n) => caches.delete(n)),
        ),
      ),
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const semParametros = url.origin + url.pathname;

  if (request.mode === 'navigate') {
    const pagina =
      semParametros === noEscopo('public.html')
        ? 'public.html'
        : semParametros === noEscopo('./') || semParametros === noEscopo('index.html')
          ? 'index.html'
          : null;
    if (!pagina) return;
    e.respondWith(
      fetch(request).catch(async () => {
        const salva = await caches.match(noEscopo(pagina), { cacheName: CACHE });
        return salva ?? Response.error();
      }),
    );
    return;
  }

  if (ARQUIVOS.some((nome) => noEscopo(nome) === semParametros)) {
    e.respondWith(
      caches.match(semParametros, { cacheName: CACHE }).then((salvo) => salvo ?? fetch(request)),
    );
  }
});
