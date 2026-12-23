import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  HardDriveDownload,
  KeyRound,
  Sparkles,
  Upload,
} from 'lucide-react';
import logoMarkUrl from '../assets/openebd_mark.png';
import {
  calcularDatasTrimestre,
  criarTrimestre,
  gerarCatalogoPadrao,
  gerarTrimestresDoAno,
  importJSON,
} from '../domain/business.ts';
import { gerarClassesPadrao } from '../domain/attendance.ts';
import {
  isTauriRuntime,
  liberarBackupAutomatico,
  loadGoogleDriveAuth,
  montarUrlLoginGoogleDrive,
  restaurarBackupDoGoogleDrive,
} from '../domain/googleDrive.ts';
import { openExternalUrl } from '../utils/platform.ts';
import type { ConviteEquipePayload } from '../domain/invite.ts';
import { InviteAcceptModal } from '../components/InviteAcceptModal.tsx';
import { useApp } from '../context/AppContext.tsx';
import { useCamadaVoltar } from '../utils/voltar.ts';

export function InitialSetupPage({
  onFinish,
  onAcceptInvite,
}: {
  onFinish: () => void;
  onAcceptInvite?: (convite: ConviteEquipePayload) => void;
}) {
  const { updateState, carregarDadosExemplo } = useApp();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  useCamadaVoltar(step > 1, () => setStep((s) => (s === 3 ? 2 : 1)));
  const [erro, setErro] = useState('');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [driveBusy, setDriveBusy] = useState(false);

  useEffect(() => {
    const onDriveUpdated = () => {
      setDriveBusy(false);
    };
    window.addEventListener('openebd:gdrive-updated', onDriveUpdated);
    return () => window.removeEventListener('openebd:gdrive-updated', onDriveUpdated);
  }, []);

  const handleRestaurarGoogleDrive = async () => {
    setErro('');
    setDriveBusy(true);
    try {
      const auth = loadGoogleDriveAuth();
      if (auth) {
        const restored = await restaurarBackupDoGoogleDrive();
        if (!restored.success) {
          setErro(restored.error);
          setDriveBusy(false);
          return;
        }
        await updateState(() => restored.state);
        liberarBackupAutomatico();
        onFinish();
        return;
      }

      const { url } = await montarUrlLoginGoogleDrive();
      if (isTauriRuntime()) {
        await openExternalUrl(url);
      } else {
        window.location.href = url;
      }
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : 'Não foi possível iniciar o login do Google Drive.',
      );
      setDriveBusy(false);
    }
  };

  // Passo 1: Igreja e PINs
  const [nomeIgreja, setNomeIgreja] = useState('');
  const [chavePix, setChavePix] = useState('');
  const [whatsappSec, setWhatsappSec] = useState('');
  const [pinSecretaria, setPinSecretaria] = useState('');
  const [pinProfessores, setPinProfessores] = useState('');

  // Passo 2: 1º Trimestre (preenchido automaticamente com as 3 datas-chave)
  const hoje = new Date();
  const anoAtual = hoje.getFullYear();
  const numTriAtual = Math.floor(hoje.getMonth() / 3) + 1;
  const datasIniciais = calcularDatasTrimestre(anoAtual, numTriAtual);

  const [triNome, setTriNome] = useState(datasIniciais.nome);
  const [triAno, setTriAno] = useState(datasIniciais.ano);
  const [triNumero, setTriNumero] = useState<number>(datasIniciais.numero);
  const [dataLimite, setDataLimite] = useState(datasIniciais.dataLimitePedido);
  const [dataChegada, setDataChegada] = useState(datasIniciais.dataPrevisaoChegada);
  const [dataAulas, setDataAulas] = useState(datasIniciais.dataInicioAulas);
  const [descontoEditora, setDescontoEditora] = useState('20');

  const atualizarDatasTrimestre = (novoAno: number, novoNumero: number) => {
    const d = calcularDatasTrimestre(novoAno, novoNumero);
    setTriAno(d.ano);
    setTriNumero(d.numero);
    setTriNome(d.nome);
    setDataLimite(d.dataLimitePedido);
    setDataChegada(d.dataPrevisaoChegada);
    setDataAulas(d.dataInicioAulas);
  };

  // Passo 3: Padrões CBAD + Calendário Anual
  const [carregarClasses, setCarregarClasses] = useState(true);
  const [carregarCatalogo, setCarregarCatalogo] = useState(true);
  const [carregarAnoInteiro, setCarregarAnoInteiro] = useState(true);

  const limparPin = (v: string) => v.replace(/\D/g, '').slice(0, 4);

  const avancarPasso1 = (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    if (!nomeIgreja.trim()) {
      setErro('Informe o nome da igreja ou congregação.');
      return;
    }
    if (pinSecretaria && pinSecretaria.length < 4) {
      setErro('O PIN da Secretaria deve ter 4 dígitos (ou deixe em branco).');
      return;
    }
    if (pinProfessores && pinProfessores.length < 4) {
      setErro('O PIN dos Professores deve ter 4 dígitos (ou deixe em branco).');
      return;
    }
    setStep(2);
  };

  const avancarPasso2 = (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    if (!triNome.trim() || !dataLimite) {
      setErro('Informe o nome do trimestre e a data limite de pedidos.');
      return;
    }
    setStep(3);
  };

  const concluirSetup = async () => {
    const descPct = Number(descontoEditora.replace(',', '.')) || 0;
    const tri = criarTrimestre({
      nome: triNome,
      ano: triAno,
      numero: triNumero,
      dataLimitePedido: dataLimite,
      dataPrevisaoChegada: dataChegada,
      dataInicioAulas: dataAulas,
      descontoEditoraPercent: descPct,
      ativo: true,
    });

    const extrasAno = carregarAnoInteiro
      ? gerarTrimestresDoAno(triAno, [tri], descPct)
      : [];
    const trimestresIniciais = [tri, ...extrasAno].sort(
      (a, b) => a.ano - b.ano || a.numero - b.numero,
    );

    const classes = carregarClasses ? gerarClassesPadrao() : [];
    const catalogo = carregarCatalogo ? gerarCatalogoPadrao(tri.id) : [];

    await updateState((prev) => ({
      ...prev,
      igreja: {
        nome: nomeIgreja.trim(),
        chavePix: chavePix.trim(),
        whatsappSecretaria: whatsappSec.replace(/\D/g, ''),
        pinSecretaria: pinSecretaria || undefined,
        pinProfessores: pinProfessores || undefined,
        updatedAt: new Date().toISOString(),
      },
      trimestres: trimestresIniciais,
      classes,
      catalogo,
    }));

    onFinish();
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = importJSON(text);
      if (!res.success) {
        setErro(res.error);
        return;
      }
      await updateState(() => res.state);
      onFinish();
    } catch {
      setErro('Falha ao ler o arquivo de backup.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <main className="min-h-dvh bg-surface text-on-surface flex flex-col items-center justify-center px-4 pt-10 borda-sistema">
      <div className="w-full max-w-lg mx-auto flex flex-col items-center gap-6">
        <section
          aria-labelledby="onboarding-title"
          className="w-full rounded-2xl bg-surface-container-lowest border border-outline-variant p-6 sm:p-8 flex flex-col gap-6"
        >
          {/* Stepper Horizontal (fiel ao Stitch) */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { n: 1, label: '1. Igreja & PINs' },
                { n: 2, label: '2. Trimestre' },
                { n: 3, label: '3. Padrões CBAD' },
              ] as const
            ).map((s) => (
              <div key={s.n} className="space-y-1.5">
                <div
                  className={`h-1.5 rounded-full transition-colors ${
                    s.n <= step ? 'bg-primary' : 'bg-surface-container-highest'
                  }`}
                />
                <span
                  className={`block font-label text-[11px] truncate ${
                    s.n === step ? 'text-primary font-semibold' : 'text-on-surface-variant'
                  }`}
                >
                  {s.label}
                </span>
              </div>
            ))}
          </div>

          {/* Header */}
          <header className="space-y-2">
            <img
              src={logoMarkUrl}
              alt="Logo OpenEBD"
              className="w-12 h-12 rounded-2xl object-contain border border-outline-variant bg-white"
            />
            <h1
              id="onboarding-title"
              className="font-display text-headline-lg text-on-surface"
            >
              {step === 1
                ? 'Bem-vindo ao OpenEBD'
                : step === 2
                  ? 'Primeiro Trimestre'
                  : 'Pronto para começar'}
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              {step === 1
                ? 'Configure os dados básicos da sua igreja e PINs opcionais de acesso.'
                : step === 2
                  ? 'Defina o ciclo atual e o prazo de fechamento dos pedidos.'
                  : 'Escolha se deseja carregar as classes e a tabela padrão CBAD automaticamente.'}
            </p>
          </header>

          {erro && (
            <div className="p-3 rounded-xl bg-error-container text-on-error-container font-label text-label-md">
              {erro}
            </div>
          )}

          {/* PASSO 1 */}
          {step === 1 && (
            <form onSubmit={avancarPasso1} className="space-y-4">
              <div className="rounded-xl bg-surface-container-low border border-outline-variant divide-y divide-outline-variant overflow-hidden">
                <div className="px-4 py-3 space-y-1">
                  <label htmlFor="setup-church" className="block font-label text-label-md text-on-surface-variant">
                    Nome da Igreja ou Congregação *
                  </label>
                  <input
                    id="setup-church"
                    type="text"
                    required
                    value={nomeIgreja}
                    onChange={(e) => setNomeIgreja(e.target.value)}
                    placeholder="Ex.: Assembleia de Deus — Sede"
                    className="w-full bg-transparent border-none p-0 font-body text-body-lg text-on-surface placeholder:text-outline focus:outline-none"
                  />
                </div>

                <div className="px-4 py-3 space-y-1">
                  <label htmlFor="setup-pix" className="block font-label text-label-md text-on-surface-variant">
                    Chave PIX (para cobrança de revistas)
                  </label>
                  <input
                    id="setup-pix"
                    type="text"
                    value={chavePix}
                    onChange={(e) => setChavePix(e.target.value)}
                    placeholder="CNPJ, e-mail, telefone ou aleatória"
                    className="w-full bg-transparent border-none p-0 font-body text-body-lg text-on-surface placeholder:text-outline focus:outline-none"
                  />
                </div>

                <div className="px-4 py-3 space-y-1">
                  <label htmlFor="setup-wa" className="block font-label text-label-md text-on-surface-variant">
                    WhatsApp da Secretaria (opcional)
                  </label>
                  <input
                    id="setup-wa"
                    type="tel"
                    value={whatsappSec}
                    onChange={(e) => setWhatsappSec(e.target.value)}
                    placeholder="(11) 99999-0000"
                    className="w-full bg-transparent border-none p-0 font-body text-body-lg text-on-surface placeholder:text-outline focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-surface-container-low border border-outline-variant px-4 py-3 space-y-1 focus-within:border-apple-blue">
                  <label htmlFor="setup-pin-sec" className="block font-label text-label-sm text-on-surface-variant">
                    PIN Secretaria (4 dígitos, opcional)
                  </label>
                  <input
                    id="setup-pin-sec"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pinSecretaria}
                    onChange={(e) => setPinSecretaria(limparPin(e.target.value))}
                    placeholder="••••"
                    className="w-full bg-transparent border-none p-0 font-mono text-title-md text-on-surface tracking-widest tabular-nums focus:outline-none"
                  />
                </div>

                <div className="rounded-xl bg-surface-container-low border border-outline-variant px-4 py-3 space-y-1 focus-within:border-apple-blue">
                  <label htmlFor="setup-pin-prof" className="block font-label text-label-sm text-on-surface-variant">
                    PIN Professores (4 dígitos, opcional)
                  </label>
                  <input
                    id="setup-pin-prof"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pinProfessores}
                    onChange={(e) => setPinProfessores(limparPin(e.target.value))}
                    placeholder="••••"
                    className="w-full bg-transparent border-none p-0 font-mono text-title-md text-on-surface tracking-widest tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-12 rounded-full bg-primary text-on-primary font-label text-label-lg inline-flex items-center justify-center gap-2 hover:bg-on-primary-container transition-colors"
              >
                Continuar <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* PASSO 2 */}
          {step === 2 && (
            <form onSubmit={avancarPasso2} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                    Nome do Trimestre *
                  </label>
                  <input
                    type="text"
                    required
                    value={triNome}
                    onChange={(e) => setTriNome(e.target.value)}
                    className="w-full min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-low"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                    Desconto Editora (%)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="100"
                    step="0.5"
                    value={descontoEditora}
                    onChange={(e) => setDescontoEditora(e.target.value)}
                    className="w-full min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-low font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                    Ano
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={triAno}
                    onChange={(e) => {
                      const novoAno = Number(e.target.value);
                      if (novoAno >= 2020 && novoAno <= 2100) {
                        atualizarDatasTrimestre(novoAno, triNumero);
                      } else {
                        setTriAno(novoAno);
                      }
                    }}
                    className="w-full min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-low font-mono"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                    Número
                  </label>
                  <select
                    value={triNumero}
                    onChange={(e) => atualizarDatasTrimestre(triAno, Number(e.target.value))}
                    className="w-full min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-low"
                  >
                    <option value={1}>1º Trimestre</option>
                    <option value={2}>2º Trimestre</option>
                    <option value={3}>3º Trimestre</option>
                    <option value={4}>4º Trimestre</option>
                  </select>
                </div>
              </div>

              <p className="font-body text-label-sm text-on-surface-variant">
                As datas abaixo são preenchidas automaticamente (1º domingo do trimestre, chegada 1 semana antes e prazo 3 semanas antes). Você pode ajustar se preferir.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                    Data Limite Pedidos *
                  </label>
                  <input
                    type="date"
                    required
                    value={dataLimite}
                    onChange={(e) => setDataLimite(e.target.value)}
                    className="w-full min-h-11 px-2.5 rounded-xl border border-outline-variant bg-surface-container-low font-mono text-label-md"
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
                    className="w-full min-h-11 px-2.5 rounded-xl border border-outline-variant bg-surface-container-low font-mono text-label-md"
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
                    className="w-full min-h-11 px-2.5 rounded-xl border border-outline-variant bg-surface-container-low font-mono text-label-md"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-12 px-5 rounded-full border border-outline-variant font-label text-label-md inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4" /> Voltar
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-12 rounded-full bg-primary text-on-primary font-label text-label-lg inline-flex items-center justify-center gap-2 hover:bg-on-primary-container transition-colors"
                >
                  Continuar <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {/* PASSO 3 */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="rounded-xl bg-surface-container-low border border-outline-variant divide-y divide-outline-variant overflow-hidden">
                <label className="px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="font-title text-title-md text-on-surface">
                      Classes Padrão CBAD (11 turmas)
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Adultos, Jovens, Juvenis, Adolescentes, Juniores, Primário, Berçário...
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={carregarClasses}
                    onChange={(e) => setCarregarClasses(e.target.checked)}
                    className="w-5 h-5 accent-primary shrink-0"
                  />
                </label>

                <label className="px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="font-title text-title-md text-on-surface">
                      Catálogo Padrão CBAD (33 itens)
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Revistas Aluno/Mestre/Gigante/Visual, Caderneta e Relatório Geral.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={carregarCatalogo}
                    onChange={(e) => setCarregarCatalogo(e.target.checked)}
                    className="w-5 h-5 accent-primary shrink-0"
                  />
                </label>

                <label className="px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="font-title text-title-md text-on-surface">
                      Calendário completo de {triAno} (4 trimestres)
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Já deixa todos os trimestres de {triAno} cadastrados com 1ª aula, chegada e prazo de pedido.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={carregarAnoInteiro}
                    onChange={(e) => setCarregarAnoInteiro(e.target.checked)}
                    className="w-5 h-5 accent-primary shrink-0"
                  />
                </label>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-12 px-5 rounded-full border border-outline-variant font-label text-label-md inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4" /> Voltar
                </button>
                <button
                  type="button"
                  onClick={() => void concluirSetup()}
                  className="flex-1 min-h-12 rounded-full bg-primary text-on-primary font-label text-label-lg inline-flex items-center justify-center gap-2 hover:bg-on-primary-container transition-colors"
                >
                  <Check className="w-4 h-4" /> Concluir e abrir OpenEBD
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Atalhos inferiores: Convite, Google Drive, Backup ou Dados de Exemplo */}
        <div className="flex flex-col items-center gap-2.5">
          {onAcceptInvite && (
            <button
              type="button"
              onClick={() => setShowInviteModal(true)}
              className="min-h-10 px-5 rounded-full border border-primary/40 bg-primary-container/40 text-on-primary-container font-label text-label-md inline-flex items-center gap-1.5 hover:bg-primary-container/70 transition-colors"
            >
              <KeyRound className="w-4 h-4" /> Tenho um convite da secretaria (Professor / Equipe)
            </button>
          )}

          <button
            type="button"
            disabled={driveBusy}
            onClick={() => void handleRestaurarGoogleDrive()}
            className="min-h-10 px-5 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md inline-flex items-center gap-1.5 hover:bg-surface-container transition-colors disabled:opacity-50"
          >
            <HardDriveDownload className="w-4 h-4 text-success" />
            {driveBusy ? 'Conectando ao Google Drive...' : 'Restaurar backup do Google Drive'}
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 font-label text-label-sm text-primary hover:underline px-3 py-1"
          >
            <Upload className="w-3.5 h-3.5" /> Recuperar cópia de segurança local
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportBackup}
            className="hidden"
          />

          <button
            type="button"
            onClick={async () => {
              await carregarDadosExemplo();
              onFinish();
            }}
            className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface-variant hover:text-primary px-3 py-1"
          >
            <Sparkles className="w-3.5 h-3.5" /> Pular e testar com dados de exemplo
          </button>
        </div>
      </div>

      {showInviteModal && onAcceptInvite && (
        <InviteAcceptModal
          onClose={() => setShowInviteModal(false)}
          onAccepted={(convite) => {
            setShowInviteModal(false);
            onAcceptInvite(convite);
          }}
        />
      )}
    </main>
  );
}
