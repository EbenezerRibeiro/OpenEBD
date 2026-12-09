import React, { useState } from 'react';
import {
  Building2,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  calcularDatasTrimestre,
  criarTrimestre,
  gerarTrimestresDoAno,
  isCatalogoAtivo,
  isNotDeleted,
  virarTrimestre,
} from '../domain/business.ts';
import { copyTextToClipboard, openExternalUrl } from '../utils/platform.ts';
import { useApp } from '../context/AppContext.tsx';
import { CatalogoManager } from '../components/CatalogoManager.tsx';
import type { AppRoute } from '../components/AppShell.tsx';

type AbaAjustes = 'catalogo' | 'trimestres' | 'igreja';

export function ConfiguracaoPage({ onNavigate }: { onNavigate?: (r: AppRoute) => void }) {
  const { state, trimestreAtivo, updateState } = useApp();
  const [abaAtiva, setAbaAtiva] = useState<AbaAjustes>(trimestreAtivo ? 'catalogo' : 'trimestres');

  // Igreja
  const [nomeIgreja, setNomeIgreja] = useState(state.igreja.nome);
  const [chavePix, setChavePix] = useState(state.igreja.chavePix);
  const [whatsappSec, setWhatsappSec] = useState(state.igreja.whatsappSecretaria);
  const [pinSecretaria, setPinSecretaria] = useState(state.igreja.pinSecretaria ?? '');
  const [pinProfessores, setPinProfessores] = useState(state.igreja.pinProfessores ?? '');
  const [salvoIgreja, setSalvoIgreja] = useState(false);

  // Novo Trimestre / Virada (preenchido automaticamente com as datas do próximo trimestre)
  const [showVirada, setShowVirada] = useState(!trimestreAtivo);
  const anoSugeridoInicial = trimestreAtivo
    ? trimestreAtivo.numero >= 4
      ? trimestreAtivo.ano + 1
      : trimestreAtivo.ano
    : new Date().getFullYear();
  const numSugeridoInicial = trimestreAtivo
    ? trimestreAtivo.numero >= 4
      ? 1
      : trimestreAtivo.numero + 1
    : Math.floor(new Date().getMonth() / 3) + 1;
  const datasIniciais = calcularDatasTrimestre(anoSugeridoInicial, numSugeridoInicial);

  const [triNome, setTriNome] = useState(datasIniciais.nome);
  const [triAno, setTriAno] = useState(datasIniciais.ano);
  const [triNumero, setTriNumero] = useState<number>(datasIniciais.numero);
  const [dataLimite, setDataLimite] = useState(datasIniciais.dataLimitePedido);
  const [dataChegada, setDataChegada] = useState(datasIniciais.dataPrevisaoChegada);
  const [dataAulas, setDataAulas] = useState(datasIniciais.dataInicioAulas);
  const [clonarCatalogo, setClonarCatalogo] = useState(true);
  const [importarRecorrentes, setImportarRecorrentes] = useState(true);
  const [ativarNovoTrimestre, setAtivarNovoTrimestre] = useState(true);
  const [anoCalendario, setAnoCalendario] = useState(2027);
  const [calendarioGeradoMsg, setCalendarioGeradoMsg] = useState('');
  const [confirmExcluirTriId, setConfirmExcluirTriId] = useState<string | null>(null);
  const [trimestreLinkPublicoId, setTrimestreLinkPublicoId] = useState('');
  const [linkPublicoCopiado, setLinkPublicoCopiado] = useState(false);
  const [iframeCopiado, setIframeCopiado] = useState(false);

  const aplicarDatasAutomaticas = (ano: number, numero: number) => {
    const d = calcularDatasTrimestre(ano, numero);
    setTriAno(d.ano);
    setTriNumero(d.numero);
    setTriNome(d.nome);
    setDataLimite(d.dataLimitePedido);
    setDataChegada(d.dataPrevisaoChegada);
    setDataAulas(d.dataInicioAulas);
  };

  const gerarCalendarioAno = async () => {
    let qtdCriados = 0;
    await updateState((prev) => {
      const novos = gerarTrimestresDoAno(
        anoCalendario,
        prev.trimestres,
        trimestreAtivo?.descontoEditoraPercent ?? 20,
      );
      qtdCriados = novos.length;
      if (novos.length === 0) return prev;
      return {
        ...prev,
        trimestres: [...prev.trimestres, ...novos],
      };
    });
    setCalendarioGeradoMsg(
      qtdCriados > 0
        ? `${qtdCriados} trimestre(s) de ${anoCalendario} gerado(s) com datas!`
        : `Todos os 4 trimestres de ${anoCalendario} já existem.`,
    );
    setTimeout(() => setCalendarioGeradoMsg(''), 3500);
  };

  const salvarIgreja = async (e: React.FormEvent) => {
    e.preventDefault();
    const pSec = pinSecretaria.replace(/\D/g, '').slice(0, 4);
    const pProf = pinProfessores.replace(/\D/g, '').slice(0, 4);
    await updateState((prev) => ({
      ...prev,
      igreja: {
        nome: nomeIgreja.trim() || 'Minha Igreja EBD',
        chavePix: chavePix.trim(),
        whatsappSecretaria: whatsappSec.replace(/\D/g, ''),
        pinSecretaria: pSec.length === 4 ? pSec : undefined,
        pinProfessores: pProf.length === 4 ? pProf : undefined,
      },
    }));
    setPinSecretaria(pSec);
    setPinProfessores(pProf);
    setSalvoIgreja(true);
    setTimeout(() => setSalvoIgreja(false), 2200);
  };

  const handleCriarOuVirarTrimestre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!triNome.trim() || !dataLimite) return;

    if (!trimestreAtivo) {
      const novo = criarTrimestre({
        nome: triNome,
        ano: triAno,
        numero: triNumero,
        dataLimitePedido: dataLimite,
        dataPrevisaoChegada: dataChegada,
        dataInicioAulas: dataAulas,
        ativo: true,
      });
      await updateState((prev) => ({
        ...prev,
        trimestres: [novo],
      }));
    } else {
      await updateState((prev) =>
        virarTrimestre(
          prev,
          {
            nome: triNome,
            ano: triAno,
            numero: triNumero,
            dataLimitePedido: dataLimite,
            dataPrevisaoChegada: dataChegada,
            dataInicioAulas: dataAulas,
          },
          {
            origemTrimestreId: trimestreAtivo.id,
            clonarCatalogo,
            importarPedidosRecorrentes: importarRecorrentes,
            ativarNovo: ativarNovoTrimestre,
            finalizado: !ativarNovoTrimestre,
          },
        ),
      );
    }
    setShowVirada(false);
  };

  const ativarTrimestreExistente = (id: string) => {
    setConfirmExcluirTriId(null);
    void updateState((prev) => ({
      ...prev,
      trimestres: prev.trimestres.map((t) => ({ ...t, ativo: t.id === id })),
    }));
  };

  const excluirTrimestre = (id: string) => {
    if (confirmExcluirTriId !== id) {
      setConfirmExcluirTriId(id);
      return;
    }
    const agora = new Date().toISOString();
    void updateState((prev) => {
      const restantes = prev.trimestres.filter((t) => isNotDeleted(t) && t.id !== id);
      const precisaNovoAtivo = prev.trimestres.some((t) => t.id === id && t.ativo);
      const novoAtivoId = precisaNovoAtivo ? restantes[0]?.id : undefined;

      return {
        ...prev,
        trimestres: prev.trimestres.map((t) => {
          if (t.id === id) {
            return { ...t, ativo: false, deletedAt: agora, updatedAt: agora };
          }
          if (novoAtivoId && t.id === novoAtivoId) {
            return { ...t, ativo: true, updatedAt: agora };
          }
          return t;
        }),
      };
    });
    setConfirmExcluirTriId(null);
  };

  const toggleFinalizado = () => {
    if (!trimestreAtivo) return;
    void updateState((prev) => ({
      ...prev,
      trimestres: prev.trimestres.map((t) =>
        t.id === trimestreAtivo.id ? { ...t, finalizado: !t.finalizado } : t,
      ),
    }));
  };

  const trimestresOrdenados = [...state.trimestres]
    .filter(isNotDeleted)
    .sort((a, b) => b.ano - a.ano || b.numero - a.numero);

  const trimestreLinkAlvo =
    trimestresOrdenados.find((t) => t.id === trimestreLinkPublicoId) ??
    trimestreAtivo ??
    trimestresOrdenados[0];

  const montarLinkPublico = (): string => {
    const origem =
      typeof window !== 'undefined' && window.location.origin.startsWith('http')
        ? `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '').replace(/\/$/, '')}/public.html`
        : 'https://openebd.app/public.html';
    const params = new URLSearchParams();
    params.set('igreja', nomeIgreja.trim() || state.igreja.nome || 'Minha Igreja EBD');
    if (trimestreLinkAlvo) params.set('tri', trimestreLinkAlvo.nome);
    const waLimpo = whatsappSec.replace(/\D/g, '') || state.igreja.whatsappSecretaria;
    if (waLimpo) params.set('wa', waLimpo);
    const pixFinal = chavePix.trim() || state.igreja.chavePix;
    if (pixFinal) params.set('pix', pixFinal);
    if (trimestreLinkAlvo) {
      const catAtivo = state.catalogo
        .filter((c) => c.trimestreId === trimestreLinkAlvo.id && isCatalogoAtivo(c))
        .map((c) => ({ c: c.classe, e: c.edicao, v: c.precoVenda }));
      if (catAtivo.length > 0) {
        params.set('cat', JSON.stringify(catAtivo));
      }
    }
    return `${origem}?${params.toString()}`;
  };

  const handleCopiarLinkPublico = async () => {
    const ok = await copyTextToClipboard(montarLinkPublico());
    if (ok) {
      setLinkPublicoCopiado(true);
      setTimeout(() => setLinkPublicoCopiado(false), 2400);
    }
  };

  const handleCopiarIframePublico = async () => {
    const url = montarLinkPublico();
    const codigo = `<iframe src="${url}" width="100%" height="760" style="border:0;border-radius:16px;" loading="lazy" title="Pedido de Revistas EBD"></iframe>`;
    const ok = await copyTextToClipboard(codigo);
    if (ok) {
      setIframeCopiado(true);
      setTimeout(() => setIframeCopiado(false), 2400);
    }
  };

  const atualizarCampoTrimestre = (
    campo: 'dataLimitePedido' | 'dataPrevisaoChegada' | 'dataInicioAulas',
    valor: string,
  ) => {
    if (!trimestreAtivo) return;
    void updateState((prev) => ({
      ...prev,
      trimestres: prev.trimestres.map((t) =>
        t.id === trimestreAtivo.id
          ? { ...t, [campo]: valor, updatedAt: new Date().toISOString() }
          : t,
      ),
    }));
  };

  const atualizarDescontoEditora = (valorStr: string) => {
    if (!trimestreAtivo) return;
    const pct = Math.min(100, Math.max(0, Number(valorStr.replace(',', '.')) || 0));
    void updateState((prev) => ({
      ...prev,
      trimestres: prev.trimestres.map((t) =>
        t.id === trimestreAtivo.id
          ? { ...t, descontoEditoraPercent: pct, updatedAt: new Date().toISOString() }
          : t,
      ),
    }));
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header + Segmented Control (Catálogo | Trimestres | Igreja & PINs) */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-display-md-mobile md:text-display-lg text-on-surface">
              Catálogo & Ajustes
            </h1>
            <p className="hidden sm:block font-body text-body-sm text-on-surface-variant mt-0.5">
              Revistas do trimestre, calendário, dados da igreja e PINs de acesso
            </p>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('backup')}
              className="md:hidden min-h-9 px-3 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-sm inline-flex items-center gap-1.5 shrink-0"
            >
              <ShieldCheck className="w-4 h-4 text-primary" /> Backup
            </button>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Seções de Catálogo e Ajustes"
          className="grid grid-cols-3 sm:inline-flex rounded-xl bg-surface-container p-1 border border-outline-variant w-full sm:w-auto"
        >
          {(
            [
              { id: 'catalogo', label: 'Catálogo' },
              { id: 'trimestres', label: 'Trimestres' },
              { id: 'igreja', label: 'Igreja & PINs' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={abaAtiva === tab.id}
              onClick={() => setAbaAtiva(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg font-label text-label-md transition-all active:scale-95 whitespace-nowrap ${
                abaAtiva === tab.id
                  ? 'bg-surface-container-lowest text-primary font-semibold border border-outline-variant/60 shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* ABA 1: CATÁLOGO */}
      {abaAtiva === 'catalogo' && <CatalogoManager />}

      {/* ABA 2: TRIMESTRES */}
      {abaAtiva === 'trimestres' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Coluna Esquerda (5 cols): Trimestre Ativo */}
          <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Trimestre Ativo
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  {trimestreAtivo ? trimestreAtivo.nome : 'Nenhum trimestre ativo'}
                </p>
              </div>
              <Calendar className="w-5 h-5 text-primary shrink-0" />
            </div>

            {trimestreAtivo ? (
              <div className="space-y-3.5">
                <div>
                  <label className="block font-label text-label-md text-on-surface-variant mb-1">
                    Data Limite de Pedidos *
                  </label>
                  <input
                    type="date"
                    value={trimestreAtivo.dataLimitePedido}
                    onChange={(e) => atualizarCampoTrimestre('dataLimitePedido', e.target.value)}
                    className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-mono text-body-sm text-on-surface"
                  />
                </div>

                <div>
                  <label className="block font-label text-label-md text-on-surface-variant mb-1">
                    Previsão de Chegada
                  </label>
                  <input
                    type="date"
                    value={trimestreAtivo.dataPrevisaoChegada}
                    onChange={(e) => atualizarCampoTrimestre('dataPrevisaoChegada', e.target.value)}
                    className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-mono text-body-sm text-on-surface"
                  />
                </div>

                <div>
                  <label className="block font-label text-label-md text-on-surface-variant mb-1">
                    1ª Aula do Trimestre
                  </label>
                  <input
                    type="date"
                    value={trimestreAtivo.dataInicioAulas}
                    onChange={(e) => atualizarCampoTrimestre('dataInicioAulas', e.target.value)}
                    className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-mono text-body-sm text-on-surface"
                  />
                </div>

                <div>
                  <label className="block font-label text-label-md text-on-surface-variant mb-1">
                    Desconto da Editora (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={trimestreAtivo.descontoEditoraPercent ?? 0}
                    onChange={(e) => atualizarDescontoEditora(e.target.value)}
                    className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-mono text-body-sm text-on-surface tabular-nums"
                  />
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={toggleFinalizado}
                    className={`w-full min-h-10 px-4 rounded-xl border font-label text-label-md inline-flex items-center justify-center gap-2 transition-colors ${
                      trimestreAtivo.finalizado
                        ? 'bg-success-container border-success/30 text-on-success-container'
                        : 'border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {trimestreAtivo.finalizado ? 'Trimestre Finalizado (Reabrir)' : 'Marcar como Finalizado'}
                  </button>
                </div>
              </div>
            ) : (
              <p className="font-body text-body-sm text-on-surface-variant">
                Crie o primeiro trimestre ao lado para começar a registrar pedidos e chamadas.
              </p>
            )}
          </section>

          {/* Coluna Direita (7 cols): Virada + Histórico de Trimestres */}
          <div className="lg:col-span-7 space-y-4">
            <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="font-title text-title-md text-on-surface">
                    Trimestres Cadastrados ({trimestresOrdenados.length})
                  </h2>
                  <p className="font-body text-label-sm text-on-surface-variant">
                    Alterne o trimestre ativo ou faça a virada para o próximo período
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center rounded-xl border border-outline-variant bg-surface-container-low p-1 gap-1">
                    <select
                      aria-label="Ano para gerar calendário"
                      value={anoCalendario}
                      onChange={(e) => setAnoCalendario(Number(e.target.value))}
                      className="min-h-8 px-2 rounded-lg bg-surface-container-lowest font-mono text-label-md text-on-surface border border-outline-variant/60"
                    >
                      {[2026, 2027, 2028, 2029].map((ano) => (
                        <option key={ano} value={ano}>
                          {ano}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void gerarCalendarioAno()}
                      className="min-h-8 px-3 rounded-lg text-primary hover:bg-primary-container/30 font-label text-label-sm inline-flex items-center gap-1 transition-colors"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" /> Gerar 4 trimestres
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowVirada((v) => !v)}
                    className="min-h-10 px-4 rounded-xl bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1.5 hover:opacity-95 active:scale-95 transition-all"
                  >
                    {trimestreAtivo ? (
                      <>
                        <RefreshCw className="w-4 h-4" /> Virar / Novo Trimestre
                      </>
                    ) : (
                      <>
                        <CalendarPlus className="w-4 h-4" /> Novo Trimestre
                      </>
                    )}
                  </button>
                </div>
              </div>

              {calendarioGeradoMsg && (
                <div className="px-5 py-2.5 bg-success-container/60 border-b border-success/20 font-label text-label-md text-on-success-container">
                  {calendarioGeradoMsg}
                </div>
              )}

              {showVirada && (
                <form
                  onSubmit={(e) => void handleCriarOuVirarTrimestre(e)}
                  className="p-5 bg-primary-container/15 border-b border-outline-variant space-y-4"
                >
                  <h3 className="font-title text-title-md text-on-surface">
                    {trimestreAtivo ? 'Criar Novo Trimestre (Virada Inteligente)' : 'Criar Primeiro Trimestre'}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={triNome}
                      onChange={(e) => setTriNome(e.target.value)}
                      placeholder="Ex.: 2º Trimestre 2027"
                      className="min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-sm"
                    />
                    <input
                      type="number"
                      value={triAno}
                      onChange={(e) => {
                        const novoAno = Number(e.target.value);
                        if (novoAno >= 2020 && novoAno <= 2100) {
                          aplicarDatasAutomaticas(novoAno, triNumero);
                        } else {
                          setTriAno(novoAno);
                        }
                      }}
                      placeholder="Ano"
                      className="min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-mono text-body-sm"
                    />
                    <select
                      value={triNumero}
                      onChange={(e) => aplicarDatasAutomaticas(triAno, Number(e.target.value))}
                      className="min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-sm"
                    >
                      <option value={1}>1º Trimestre</option>
                      <option value={2}>2º Trimestre</option>
                      <option value={3}>3º Trimestre</option>
                      <option value={4}>4º Trimestre</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                        Limite Pedidos *
                      </label>
                      <input
                        type="date"
                        required
                        value={dataLimite}
                        onChange={(e) => setDataLimite(e.target.value)}
                        className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-mono text-body-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                        Previsão Chegada
                      </label>
                      <input
                        type="date"
                        value={dataChegada}
                        onChange={(e) => setDataChegada(e.target.value)}
                        className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-mono text-body-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                        1ª Aula
                      </label>
                      <input
                        type="date"
                        value={dataAulas}
                        onChange={(e) => setDataAulas(e.target.value)}
                        className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-mono text-body-sm"
                      />
                    </div>
                  </div>

                  {trimestreAtivo && (
                    <div className="space-y-2 pt-1">
                      <label className="flex items-center gap-2 font-body text-body-sm text-on-surface cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ativarNovoTrimestre}
                          onChange={(e) => setAtivarNovoTrimestre(e.target.checked)}
                          className="w-4 h-4 accent-primary"
                        />
                        Definir este trimestre como ativo agora (desmarque para lançar histórico anterior)
                      </label>
                      <label className="flex items-center gap-2 font-body text-body-sm text-on-surface cursor-pointer">
                        <input
                          type="checkbox"
                          checked={clonarCatalogo}
                          onChange={(e) => setClonarCatalogo(e.target.checked)}
                          className="w-4 h-4 accent-primary"
                        />
                        Clonar catálogo de preços do trimestre atual
                      </label>
                      <label className="flex items-center gap-2 font-body text-body-sm text-on-surface cursor-pointer">
                        <input
                          type="checkbox"
                          checked={importarRecorrentes}
                          onChange={(e) => setImportarRecorrentes(e.target.checked)}
                          disabled={!clonarCatalogo}
                          className="w-4 h-4 accent-primary"
                        />
                        Importar famílias recorrentes (zerando pagamento e entrega)
                      </label>
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowVirada(false)}
                      className="min-h-10 px-4 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="min-h-10 px-5 rounded-xl bg-primary text-on-primary font-label text-label-md"
                    >
                      {ativarNovoTrimestre ? 'Ativar Novo Trimestre' : 'Salvar Trimestre'}
                    </button>
                  </div>
                </form>
              )}

              {trimestresOrdenados.length === 0 ? (
                <div className="p-8 text-center font-body text-body-md text-on-surface-variant">
                  Nenhum trimestre cadastrado ainda.
                </div>
              ) : (
                <ul className="divide-y divide-outline-variant/60">
                  {trimestresOrdenados.map((t) => (
                    <li
                      key={t.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-surface-container-low/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-title text-title-md text-on-surface truncate">
                            {t.nome}
                          </p>
                          {t.ativo && (
                            <span className="px-2 py-0.5 rounded-full bg-primary-container text-primary font-label text-[11px]">
                              Ativo
                            </span>
                          )}
                          {t.finalizado && (
                            <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-[11px]">
                              Finalizado
                            </span>
                          )}
                        </div>
                        <p className="font-body text-label-sm text-on-surface-variant mt-0.5 tabular-nums">
                          {t.numero}º Trimestre · {t.ano}
                          {t.descontoEditoraPercent ? ` · Desconto editora: ${t.descontoEditoraPercent}%` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!t.ativo && (
                          <button
                            type="button"
                            onClick={() => ativarTrimestreExistente(t.id)}
                            className="min-h-9 px-3.5 rounded-full border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-sm hover:border-primary/40 hover:text-primary active:scale-95 transition-all"
                          >
                            Ativar
                          </button>
                        )}

                        {confirmExcluirTriId === t.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setConfirmExcluirTriId(null)}
                              className="min-h-9 px-2.5 rounded-lg border border-outline-variant font-label text-label-sm text-on-surface-variant"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => excluirTrimestre(t.id)}
                              className="min-h-9 px-3 rounded-lg bg-error text-on-error font-label text-label-sm active:scale-95 transition-transform"
                            >
                              Confirmar exclusão
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => excluirTrimestre(t.id)}
                            title={`Excluir ${t.nome}`}
                            aria-label={`Excluir ${t.nome}`}
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-error-container/60 active:scale-95 transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ABA 3: IGREJA & PINS */}
      {abaAtiva === 'igreja' && (
        <form
          onSubmit={(e) => void salvarIgreja(e)}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          {/* Coluna Esquerda (7 cols): Dados da Igreja & PIX */}
          <section className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-primary shrink-0" />
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Dados da Igreja & PIX
                </h2>
              </div>
              {salvoIgreja && (
                <span className="px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                  Salvo ✓
                </span>
              )}
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block font-label text-label-md text-on-surface-variant mb-1">
                  Nome da Igreja / Congregação
                </label>
                <input
                  type="text"
                  value={nomeIgreja}
                  onChange={(e) => setNomeIgreja(e.target.value)}
                  className="w-full min-h-11 px-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
                />
              </div>

              <div>
                <label className="block font-label text-label-md text-on-surface-variant mb-1">
                  Chave PIX oficial (para cobranças no WhatsApp)
                </label>
                <input
                  type="text"
                  value={chavePix}
                  onChange={(e) => setChavePix(e.target.value)}
                  placeholder="CNPJ, e-mail, telefone ou chave aleatória"
                  className="w-full min-h-11 px-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
                />
              </div>

              <div>
                <label className="block font-label text-label-md text-on-surface-variant mb-1">
                  WhatsApp da Secretaria (Página Pública)
                </label>
                <input
                  type="tel"
                  value={whatsappSec}
                  onChange={(e) => setWhatsappSec(e.target.value)}
                  placeholder="11999990000"
                  className="w-full min-h-11 px-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
                />
              </div>
            </div>
          </section>

          {/* Coluna Direita (5 cols): Segurança e PINs */}
          <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <Lock className="w-5 h-5 text-primary shrink-0" />
              <h2 className="font-headline text-headline-sm text-on-surface">
                Segurança e PINs
              </h2>
            </div>

            <p className="font-body text-body-sm text-on-surface-variant">
              Defina PINs de 4 dígitos para proteger o acesso no modo Secretaria ou Professores. Deixe em branco para desativar.
            </p>

            <div className="space-y-3.5">
              <div>
                <label className="block font-label text-label-md text-on-surface-variant mb-1">
                  PIN da Secretaria (4 dígitos)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinSecretaria}
                  onChange={(e) => setPinSecretaria(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full min-h-11 px-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest font-mono tracking-widest text-on-surface"
                />
              </div>

              <div>
                <label className="block font-label text-label-md text-on-surface-variant mb-1">
                  PIN dos Professores (4 dígitos)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinProfessores}
                  onChange={(e) => setPinProfessores(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full min-h-11 px-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest font-mono tracking-widest text-on-surface"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-11 px-4 rounded-xl bg-primary text-on-primary font-label text-label-lg inline-flex items-center justify-center gap-2 hover:opacity-95 active:scale-95 transition-all"
            >
              <Save className="w-4 h-4" /> Salvar Alterações
            </button>
          </section>

          {/* Card Completo (12 cols): Link Público de Pedidos para Site / WhatsApp */}
          <section className="lg:col-span-12 bg-surface-container-lowest border border-outline-variant rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Link2 className="w-5 h-5 text-primary shrink-0" />
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Página Pública de Pedidos (Site & WhatsApp)
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Cada igreja tem seu próprio link: o aluno escolhe as revistas com seus preços e envia direto para o seu WhatsApp.
                  </p>
                </div>
              </div>

              {trimestresOrdenados.length > 0 && trimestreLinkAlvo && (
                <select
                  aria-label="Trimestre do link público"
                  value={trimestreLinkAlvo.id}
                  onChange={(e) => setTrimestreLinkPublicoId(e.target.value)}
                  className="min-h-9 px-3 rounded-xl border border-outline-variant bg-surface-container-low font-label text-label-md text-on-surface shrink-0"
                >
                  {trimestresOrdenados.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {!whatsappSec.replace(/\D/g, '') && !state.igreja.whatsappSecretaria && (
              <p className="rounded-xl bg-warning-container/45 border border-warning/30 px-3.5 py-2.5 font-body text-body-sm text-on-warning-container">
                Preencha o <strong>WhatsApp da Secretaria</strong> acima para que os pedidos enviados pela página pública cheguem direto no seu número.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopiarLinkPublico()}
                className="min-h-10 px-4 rounded-xl bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-2 hover:opacity-95 active:scale-95 transition-all"
              >
                {linkPublicoCopiado ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {linkPublicoCopiado ? 'Link copiado ✓' : 'Copiar Link Público'}
              </button>

              <button
                type="button"
                onClick={() => void handleCopiarIframePublico()}
                className="min-h-10 px-4 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md inline-flex items-center gap-2 hover:bg-surface-container active:scale-95 transition-all"
              >
                {iframeCopiado ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
                {iframeCopiado ? 'Código iframe copiado ✓' : 'Copiar código p/ Site (iframe)'}
              </button>

              <button
                type="button"
                onClick={() => void openExternalUrl(montarLinkPublico())}
                className="min-h-10 px-4 rounded-xl border border-outline-variant bg-surface-container-lowest text-primary font-label text-label-md inline-flex items-center gap-1.5 hover:bg-primary-container/20 active:scale-95 transition-all"
              >
                <ExternalLink className="w-4 h-4" /> Testar página pública
              </button>
            </div>
          </section>
        </form>
      )}
    </div>
  );
}
