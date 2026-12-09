import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Check, Copy, MessageCircle, Minus, Plus, X } from 'lucide-react';
import logoMarkUrl from '../assets/openebd_mark.png';
import '../styles.css';
import { buildWhatsAppUrl, formatBRL } from '../domain/business.ts';

interface PublicCatalogItem {
  c: string;
  e: string;
  v: number;
}

const DEFAULT_CATALOG: PublicCatalogItem[] = [
  { c: 'Adultos', e: 'Aluno', v: 12 },
  { c: 'Adultos', e: 'Mestre', v: 18 },
  { c: 'Jovens', e: 'Aluno', v: 12 },
  { c: 'Adolescentes', e: 'Aluno', v: 11 },
  { c: 'Primário', e: 'Aluno', v: 10 },
];

interface ItemSelecionado {
  quantidade: number;
  paraQuem: string;
}

function PublicOrderApp() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const igreja = params.get('igreja') || 'Igreja Local EBD';
  const trimestre = params.get('tri') || 'Próximo Trimestre';
  const waSecretaria = params.get('wa') || '';
  const chavePix = params.get('pix') || '';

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

  const catalogoAgrupado = useMemo(() => {
    const mapa = new Map<string, Array<{ item: PublicCatalogItem; idx: number }>>();
    catalogo.forEach((item, idx) => {
      const lista = mapa.get(item.c) ?? [];
      lista.push({ item, idx });
      mapa.set(item.c, lista);
    });
    return Array.from(mapa.entries());
  }, [catalogo]);

  const [nome, setNome] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [formaPagamento, setFormaPagamento] = useState<'PIX' | 'Dinheiro'>('PIX');
  const [obs, setObs] = useState('');
  const [selecoes, setSelecoes] = useState<Record<number, ItemSelecionado>>({});
  const [revistaSelect, setRevistaSelect] = useState('');
  const [pixCopiado, setPixCopiado] = useState(false);

  const alterarQtd = (idx: number, delta: number) => {
    setSelecoes((prev) => {
      const atual = prev[idx] ?? { quantidade: 0, paraQuem: '' };
      const prox = Math.max(0, Math.min(50, atual.quantidade + delta));
      if (prox === 0) {
        const copia = { ...prev };
        delete copia[idx];
        return copia;
      }
      return { ...prev, [idx]: { ...atual, quantidade: prox } };
    });
  };

  const alterarParaQuem = (idx: number, valor: string) => {
    setSelecoes((prev) => {
      const atual = prev[idx];
      if (!atual) return prev;
      return { ...prev, [idx]: { ...atual, paraQuem: valor } };
    });
  };

  const itensEscolhidos = useMemo(() => {
    return Object.entries(selecoes)
      .map(([k, sel]) => {
        const idx = Number(k);
        const item = catalogo[idx];
        if (!item || sel.quantidade <= 0) return null;
        return { idx, item, ...sel };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [selecoes, catalogo]);

  const total = itensEscolhidos.reduce((acc, i) => acc + i.item.v * i.quantidade, 0);
  const totalQtd = itensEscolhidos.reduce((acc, i) => acc + i.quantidade, 0);

  const copiarPix = async () => {
    if (!chavePix) return;
    try {
      await navigator.clipboard.writeText(chavePix);
      setPixCopiado(true);
      setTimeout(() => setPixCopiado(false), 2000);
    } catch {
      // ignora erro de clipboard
    }
  };

  const enviarPedido = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || totalQtd === 0) return;

    const linhasItens = itensEscolhidos.map(
      (i) =>
        `• ${i.quantidade}x ${i.item.c} (${i.item.e})${i.paraQuem.trim() ? ` — para ${i.paraQuem.trim()}` : ''} — ${formatBRL(i.item.v * i.quantidade)}`,
    );

    const texto = [
      `*Pedido de Revistas EBD — ${igreja}*`,
      `Trimestre: ${trimestre}`,
      `Responsável: *${nome.trim()}*`,
      whatsapp ? `WhatsApp: ${whatsapp}` : '',
      `Pagamento: ${formaPagamento}`,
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
      <header className="bg-surface-container-lowest/90 backdrop-blur-md border-b border-outline-variant sticky top-0 z-20 px-4 py-3.5">
        <div className="max-w-xl mx-auto flex items-center gap-3">
          <img
            src={logoMarkUrl}
            alt="Logo OpenEBD"
            className="w-10 h-10 rounded-xl object-contain border border-outline-variant bg-white shrink-0"
          />
          <div className="min-w-0">
            <h1 className="font-headline text-title-lg text-on-surface truncate">{igreja}</h1>
            <p className="font-body text-label-md text-on-surface-variant truncate">
              Pedido de Revistas EBD · {trimestre}
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 py-5 flex flex-col gap-5">
        <form id="public-order-form" onSubmit={enviarPedido} className="flex flex-col gap-4">
          {/* 1. Seus Dados */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="font-title text-title-md text-on-surface">Seus Dados</h2>
            <input
              type="text"
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Seu nome completo *"
              className="w-full min-h-11 px-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
            />
            <input
              type="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="Seu WhatsApp com DDD (opcional)"
              className="w-full min-h-11 px-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
            />
          </section>

          {/* 2. Escolha as Revistas (sob demanda, limpo) */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-title text-title-md text-on-surface">Escolha as Revistas</h2>
              <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                {totalQtd} {totalQtd === 1 ? 'exemplar' : 'exemplares'}
              </span>
            </div>

            <select
              aria-label="Selecionar revista para adicionar"
              value={revistaSelect}
              onChange={(e) => {
                if (e.target.value === '') return;
                alterarQtd(Number(e.target.value), 1);
                setRevistaSelect('');
              }}
              className="w-full min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">+ Selecionar revista para adicionar...</option>
              {catalogoAgrupado.map(([classeNome, lista]) => (
                <optgroup key={classeNome} label={classeNome}>
                  {lista.map(({ item, idx }) => (
                    <option key={idx} value={idx}>
                      {item.c} ({item.e}) — {formatBRL(item.v)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            {itensEscolhidos.length === 0 ? (
              <p className="rounded-xl border border-dashed border-outline-variant bg-surface-container-low/40 p-4 text-center font-body text-body-sm text-on-surface-variant">
                Selecione acima as revistas desejadas para você ou sua família.
              </p>
            ) : (
              <div className="rounded-xl border border-outline-variant divide-y divide-outline-variant overflow-hidden">
                {itensEscolhidos.map(({ idx, item, quantidade, paraQuem }) => (
                  <div key={idx} className="p-3.5 bg-primary-container/10 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-title text-body-md text-on-surface truncate">
                          {item.c}{' '}
                          <span className="font-body text-body-sm text-on-surface-variant">
                            ({item.e})
                          </span>
                        </p>
                        <p className="font-body text-label-sm text-on-surface-variant tabular-nums">
                          {formatBRL(item.v)} cada ·{' '}
                          <strong className="text-on-surface">
                            {formatBRL(item.v * quantidade)}
                          </strong>
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <div className="inline-flex items-center rounded-lg border border-outline-variant bg-surface-container-lowest p-0.5">
                          <button
                            type="button"
                            onClick={() => alterarQtd(idx, -1)}
                            className="w-8 h-8 rounded-md flex items-center justify-center text-on-surface hover:bg-surface-container"
                            aria-label="Diminuir"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="w-7 text-center font-title text-title-md tabular-nums">
                            {quantidade}
                          </span>
                          <button
                            type="button"
                            onClick={() => alterarQtd(idx, 1)}
                            className="w-8 h-8 rounded-md flex items-center justify-center text-primary hover:bg-primary-container/40"
                            aria-label="Aumentar"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => alterarQtd(idx, -quantidade)}
                          aria-label="Remover"
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-error"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={paraQuem}
                      onChange={(e) => alterarParaQuem(idx, e.target.value)}
                      placeholder="Para quem é esta revista? (opcional, ex: nome do filho)"
                      className="w-full min-h-9 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 3. Pagamento & Observação */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="font-title text-title-md text-on-surface">Forma de Pagamento</h2>
            <div className="grid grid-cols-2 gap-2">
              {(['PIX', 'Dinheiro'] as const).map((fp) => (
                <button
                  key={fp}
                  type="button"
                  onClick={() => setFormaPagamento(fp)}
                  className={`min-h-10 rounded-xl border font-label text-label-md transition-all ${
                    formaPagamento === fp
                      ? 'bg-primary-container/40 border-primary text-primary font-semibold'
                      : 'bg-surface-container-low border-outline-variant text-on-surface-variant'
                  }`}
                >
                  {fp}
                </button>
              ))}
            </div>

            {formaPagamento === 'PIX' && chavePix && (
              <div className="rounded-xl bg-surface-container-low border border-outline-variant p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-label text-[11px] text-on-surface-variant">Chave PIX da EBD</p>
                  <p className="font-mono text-body-sm text-on-surface truncate">{chavePix}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void copiarPix()}
                  className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest font-label text-label-sm text-primary inline-flex items-center gap-1 shrink-0"
                >
                  {pixCopiado ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                  {pixCopiado ? 'Copiada!' : 'Copiar'}
                </button>
              </div>
            )}

            <input
              type="text"
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Observação (opcional)"
              className="w-full min-h-10 px-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
            />
          </section>
        </form>
      </main>

      {/* Rodapé fixo */}
      <footer className="fixed bottom-0 left-0 right-0 bg-surface-container-lowest/95 backdrop-blur-md border-t border-outline-variant px-4 py-3 z-20">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
          <div>
            <p className="font-label text-label-sm text-on-surface-variant tabular-nums">
              {totalQtd} {totalQtd === 1 ? 'revista' : 'revistas'}
            </p>
            <p className="font-headline text-headline-sm text-on-surface tabular-nums">
              {formatBRL(total)}
            </p>
          </div>
          <button
            type="submit"
            form="public-order-form"
            disabled={!nome.trim() || totalQtd === 0}
            className="min-h-11 px-5 rounded-xl bg-success text-white font-label text-label-lg inline-flex items-center gap-2 hover:opacity-95 active:scale-95 transition-all disabled:opacity-45"
          >
            <MessageCircle className="w-4 h-4" />
            Enviar pelo WhatsApp
          </button>
        </div>
      </footer>
    </div>
  );
}

const rootEl = document.getElementById('public-root');
if (rootEl) {
  createRoot(rootEl).render(<PublicOrderApp />);
}
