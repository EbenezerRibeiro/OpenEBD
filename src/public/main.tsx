import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MessageCircle, Minus, Plus } from 'lucide-react';
import logoUrl from '../assets/openebd_logo.png';
import '../styles.css';
import { buildWhatsAppUrl, formatBRL } from '../domain/business.ts';

interface PublicCatalogItem {
  c: string;
  e: string;
  v: number;
}

const DEFAULT_CATALOG: PublicCatalogItem[] = [
  { c: 'Adultos', e: 'Aluno', v: 16 },
  { c: 'Adultos', e: 'Professor', v: 20 },
  { c: 'Jovens', e: 'Aluno', v: 16 },
  { c: 'Adolescentes', e: 'Aluno', v: 15 },
  { c: 'Crianças', e: 'Aluno', v: 14 },
];

function PublicOrderApp() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const igreja = params.get('igreja') || 'Igreja Local EBD';
  const trimestre = params.get('tri') || 'Próximo Trimestre';
  const waSecretaria = params.get('wa') || '';

  const catalogo = useMemo<PublicCatalogItem[]>(() => {
    const raw = params.get('cat');
    if (!raw) return DEFAULT_CATALOG;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_CATALOG;
    } catch {
      return DEFAULT_CATALOG;
    }
  }, [params]);

  const [nome, setNome] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [obs, setObs] = useState('');
  const [qtds, setQtds] = useState<Record<number, number>>({});

  const alterarQtd = (idx: number, delta: number) => {
    setQtds((prev) => {
      const next = Math.max(0, (prev[idx] ?? 0) + delta);
      return { ...prev, [idx]: next };
    });
  };

  const total = catalogo.reduce((acc, item, idx) => acc + item.v * (qtds[idx] ?? 0), 0);
  const totalQtd = catalogo.reduce((acc, _, idx) => acc + (qtds[idx] ?? 0), 0);

  const enviarPedido = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || totalQtd === 0) return;

    const linhasItens = catalogo
      .map((item, idx) => {
        const q = qtds[idx] ?? 0;
        if (q === 0) return null;
        return `• ${q}x ${item.c} (${item.e}) — ${formatBRL(item.v * q)}`;
      })
      .filter(Boolean);

    const texto = [
      `*Pedido de Revistas EBD — ${igreja}*`,
      `Trimestre: ${trimestre}`,
      `Responsável: *${nome.trim()}*`,
      whatsapp ? `WhatsApp: ${whatsapp}` : '',
      '',
      ...linhasItens,
      '',
      `Total: *${formatBRL(total)}*`,
      obs.trim() ? `Obs.: ${obs.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const destino = waSecretaria || whatsapp;
    window.open(buildWhatsAppUrl(destino, texto), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface pb-28">
      <header className="bg-surface-container-lowest border-b border-outline-variant p-gutter-md">
        <div className="max-w-xl mx-auto flex items-center gap-gutter-sm">
          <img
            src={logoUrl}
            alt="Logo OpenEBD"
            className="w-10 h-10 rounded-full object-cover border border-outline-variant shrink-0"
          />
          <div>
            <h1 className="font-headline text-headline-md text-on-surface">{igreja}</h1>
            <p className="font-body text-label-md text-on-surface-variant">
              Pedido de Revistas EBD • {trimestre}
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto p-gutter-md flex flex-col gap-gutter-lg">
        <form id="public-order-form" onSubmit={enviarPedido} className="flex flex-col gap-gutter-md">
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <h2 className="font-title text-title-md text-on-surface">Seus Dados</h2>
            <input
              type="text"
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Seu nome completo *"
              className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest"
            />
            <input
              type="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="Seu WhatsApp (opcional)"
              className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest"
            />
          </section>

          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <h2 className="font-title text-title-md text-on-surface">Escolha as Revistas</h2>
            <div className="divide-y divide-outline-variant">
              {catalogo.map((item, idx) => {
                const q = qtds[idx] ?? 0;
                return (
                  <div
                    key={idx}
                    className="py-gutter-sm flex items-center justify-between gap-gutter-sm"
                  >
                    <div>
                      <p className="font-title text-title-md text-on-surface">
                        {item.c} ({item.e})
                      </p>
                      <p className="font-mono text-label-md text-primary tabular-nums">
                        {formatBRL(item.v)}
                      </p>
                    </div>
                    <div className="flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        onClick={() => alterarQtd(idx, -1)}
                        className="w-11 h-11 rounded border border-outline-variant flex items-center justify-center bg-surface-container-low"
                        aria-label="Diminuir"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-8 text-center font-mono text-mono-md tabular-nums">
                        {q}
                      </span>
                      <button
                        type="button"
                        onClick={() => alterarQtd(idx, 1)}
                        className="w-11 h-11 rounded border border-primary text-primary flex items-center justify-center bg-primary-container/30"
                        aria-label="Aumentar"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <input
              type="text"
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Observação (ex.: nomes dos filhos)"
              className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest mt-gutter-xs"
            />
          </section>
        </form>
      </main>

      <footer className="fixed bottom-0 inset-x-0 bg-surface-container-lowest border-t border-outline-variant p-gutter-md">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-gutter-md">
          <div>
            <span className="font-label text-label-sm text-on-surface-variant">
              {totalQtd} revista(s)
            </span>
            <p className="font-headline text-headline-md text-primary tabular-nums">
              {formatBRL(total)}
            </p>
          </div>
          <button
            type="submit"
            form="public-order-form"
            disabled={!nome.trim() || totalQtd === 0}
            className="min-h-12 px-gutter-lg rounded bg-success text-white font-label text-label-lg inline-flex items-center gap-gutter-xs disabled:opacity-50"
          >
            <MessageCircle className="w-5 h-5" /> Enviar Pedido
          </button>
        </div>
      </footer>
    </div>
  );
}

createRoot(document.getElementById('public-root')!).render(
  <React.StrictMode>
    <PublicOrderApp />
  </React.StrictMode>,
);
