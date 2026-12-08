import React, { useState } from 'react';
import { CalendarPlus, CheckCircle2, RefreshCw, Save, ShieldCheck } from 'lucide-react';
import { criarTrimestre, isNotDeleted, virarTrimestre } from '../domain/business.ts';
import { useApp } from '../context/AppContext.tsx';
import { CatalogoManager } from '../components/CatalogoManager.tsx';
import type { AppRoute } from '../components/AppShell.tsx';

export function ConfiguracaoPage({ onNavigate }: { onNavigate?: (r: AppRoute) => void }) {
  const { state, trimestreAtivo, updateState } = useApp();

  // Igreja
  const [nomeIgreja, setNomeIgreja] = useState(state.igreja.nome);
  const [chavePix, setChavePix] = useState(state.igreja.chavePix);
  const [whatsappSec, setWhatsappSec] = useState(state.igreja.whatsappSecretaria);
  const [pinSecretaria, setPinSecretaria] = useState(state.igreja.pinSecretaria ?? '');
  const [pinProfessores, setPinProfessores] = useState(state.igreja.pinProfessores ?? '');
  const [salvoIgreja, setSalvoIgreja] = useState(false);

  // Novo Trimestre / Virada
  const [showVirada, setShowVirada] = useState(!trimestreAtivo);
  const [triNome, setTriNome] = useState('1º Trimestre 2027');
  const [triAno, setTriAno] = useState(new Date().getFullYear());
  const [triNumero, setTriNumero] = useState(1);
  const [dataLimite, setDataLimite] = useState('');
  const [dataChegada, setDataChegada] = useState('');
  const [dataAulas, setDataAulas] = useState('');
  const [clonarCatalogo, setClonarCatalogo] = useState(true);
  const [importarRecorrentes, setImportarRecorrentes] = useState(true);
  const [ativarNovoTrimestre, setAtivarNovoTrimestre] = useState(true);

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
    setTimeout(() => setSalvoIgreja(false), 2000);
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
    void updateState((prev) => ({
      ...prev,
      trimestres: prev.trimestres.map((t) => ({ ...t, ativo: t.id === id })),
    }));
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
    <div className="flex flex-col gap-6">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="font-display text-display-md-mobile md:text-display-lg text-on-surface">
          Catálogo & Ajustes
        </h1>
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('backup')}
            className="min-h-10 px-4 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md inline-flex items-center gap-2 hover:bg-surface-container transition-colors self-start sm:self-auto md:hidden"
          >
            <ShieldCheck className="w-4 h-4 text-primary" /> Backup & Sync
          </button>
        )}
      </header>

      {/* Dados da Igreja & PIX */}
      <form
        onSubmit={salvarIgreja}
        className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4"
      >
        <div className="flex items-center justify-between flex-wrap gap-gutter-sm">
          <h2 className="font-headline text-headline-md text-on-surface">
            Igreja & Chave PIX Oficial
          </h2>
          {salvoIgreja && (
            <span className="px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
              Salvo!
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Nome da Igreja / Congregação
            </label>
            <input
              type="text"
              value={nomeIgreja}
              onChange={(e) => setNomeIgreja(e.target.value)}
              className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Chave PIX (para cobranças)
            </label>
            <input
              type="text"
              value={chavePix}
              onChange={(e) => setChavePix(e.target.value)}
              placeholder="CNPJ, e-mail, telefone ou aleatória"
              className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md"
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
              className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              PIN da Secretaria (4 dígitos — deixe vazio para desativar)
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinSecretaria}
              onChange={(e) => setPinSecretaria(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-mono tracking-widest"
            />
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              PIN dos Professores (4 dígitos — deixe vazio para desativar)
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinProfessores}
              onChange={(e) => setPinProfessores(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-mono tracking-widest"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg inline-flex items-center gap-gutter-xs"
          >
            <Save className="w-4 h-4" /> Salvar Dados da Igreja
          </button>
        </div>
      </form>

      {/* Trimestre Ativo & Virada */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Cronograma do Trimestre (3 Datas-Chave)
            </h2>
            <p className="font-body text-label-md text-on-surface-variant">
              {trimestreAtivo
                ? `Ativo: ${trimestreAtivo.nome}`
                : 'Nenhum trimestre cadastrado ainda.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            {trimestreAtivo && (
              <button
                type="button"
                onClick={toggleFinalizado}
                className={`min-h-11 px-gutter-md rounded border font-label text-label-md inline-flex items-center gap-gutter-xs ${
                  trimestreAtivo.finalizado
                    ? 'bg-success-container border-success text-on-success-container'
                    : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {trimestreAtivo.finalizado ? 'Finalizado (Reabrir)' : 'Marcar como Finalizado'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowVirada((v) => !v)}
              className="min-h-11 px-gutter-md rounded border border-primary text-primary font-label text-label-md inline-flex items-center gap-gutter-xs hover:bg-primary-container/30"
            >
              {trimestreAtivo ? (
                <>
                  <RefreshCw className="w-4 h-4" /> Virada de Trimestre
                </>
              ) : (
                <>
                  <CalendarPlus className="w-4 h-4" /> Novo Trimestre
                </>
              )}
            </button>
          </div>
        </div>

        {trimestreAtivo && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-gutter-md">
            <div>
              <label className="block font-label text-label-md text-on-surface-variant mb-1">
                Data Limite de Pedidos *
              </label>
              <input
                type="date"
                value={trimestreAtivo.dataLimitePedido}
                onChange={(e) => atualizarCampoTrimestre('dataLimitePedido', e.target.value)}
                className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-mono text-mono-md"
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
                className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-mono text-mono-md"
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
                className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-mono text-mono-md"
              />
            </div>
            <div>
              <label className="block font-label text-label-md text-on-surface-variant mb-1">
                Desconto Editora (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={trimestreAtivo.descontoEditoraPercent ?? 0}
                onChange={(e) => atualizarDescontoEditora(e.target.value)}
                className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-mono text-mono-md tabular-nums"
              />
            </div>
          </div>
        )}

        {showVirada && (
          <form
            onSubmit={handleCriarOuVirarTrimestre}
            className="p-gutter-md rounded-md border border-primary/40 bg-primary-container/20 flex flex-col gap-gutter-md mt-gutter-xs"
          >
            <h3 className="font-title text-title-md text-on-surface">
              {trimestreAtivo ? 'Criar Novo Trimestre (Virada Inteligente)' : 'Criar Primeiro Trimestre'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
              <input
                type="text"
                required
                value={triNome}
                onChange={(e) => setTriNome(e.target.value)}
                placeholder="Ex.: 2º Trimestre 2027"
                className="min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
              />
              <input
                type="number"
                value={triAno}
                onChange={(e) => setTriAno(Number(e.target.value))}
                placeholder="Ano"
                className="min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
              />
              <select
                value={triNumero}
                onChange={(e) => setTriNumero(Number(e.target.value))}
                className="min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
              >
                <option value={1}>1º Trimestre</option>
                <option value={2}>2º Trimestre</option>
                <option value={3}>3º Trimestre</option>
                <option value={4}>4º Trimestre</option>
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
              <div>
                <label className="block font-label text-label-sm mb-1">Data Limite Pedidos *</label>
                <input
                  type="date"
                  required
                  value={dataLimite}
                  onChange={(e) => setDataLimite(e.target.value)}
                  className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Previsão Chegada</label>
                <input
                  type="date"
                  value={dataChegada}
                  onChange={(e) => setDataChegada(e.target.value)}
                  className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">1ª Aula</label>
                <input
                  type="date"
                  value={dataAulas}
                  onChange={(e) => setDataAulas(e.target.value)}
                  className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
                />
              </div>
            </div>

            {trimestreAtivo && (
              <div className="flex flex-col gap-gutter-xs">
                <label className="flex items-center gap-2 font-label text-label-md cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ativarNovoTrimestre}
                    onChange={(e) => setAtivarNovoTrimestre(e.target.checked)}
                    className="w-4 h-4 accent-primary"
                  />
                  Definir este trimestre como ativo agora (desmarque para inserir um trimestre anterior/histórico)
                </label>
                <div className="flex flex-col sm:flex-row gap-gutter-md">
                  <label className="flex items-center gap-2 font-label text-label-md cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clonarCatalogo}
                      onChange={(e) => setClonarCatalogo(e.target.checked)}
                      className="w-4 h-4 accent-primary"
                    />
                    Clonar catálogo de preços do trimestre atual
                  </label>
                  <label className="flex items-center gap-2 font-label text-label-md cursor-pointer">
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
              </div>
            )}

            <div className="flex justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setShowVirada(false)}
                className="min-h-11 px-gutter-md rounded border border-outline-variant font-label text-label-md"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg"
              >
                {ativarNovoTrimestre ? 'Ativar Novo Trimestre' : 'Salvar Trimestre Anterior'}
              </button>
            </div>
          </form>
        )}

        {trimestresOrdenados.length > 0 && (
          <div className="pt-gutter-sm border-t border-outline-variant/70 flex flex-wrap gap-gutter-xs">
            {trimestresOrdenados.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => ativarTrimestreExistente(t.id)}
                className={`min-h-10 px-3 rounded-full font-label text-label-sm border transition-colors ${
                  t.ativo
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:bg-surface-container'
                }`}
              >
                {t.nome} {t.ativo ? '• Ativo' : ''} {t.finalizado ? '(Finalizado)' : ''}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Catálogo agrupado estilo Stitch */}
      <CatalogoManager />
    </div>
  );
}
