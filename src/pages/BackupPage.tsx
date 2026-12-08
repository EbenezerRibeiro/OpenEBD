import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  GitMerge,
  HardDriveUpload,
  LogIn,
  MessageCircle,
  QrCode,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  concluirLoginGoogleDrive,
  getDefaultGoogleClientId,
  getDefaultRedirectUri,
  isTauriRuntime,
  loadGoogleDriveAuth,
  montarUrlLoginGoogleDrive,
  restaurarBackupDoGoogleDrive,
  salvarBackupNoGoogleDrive,
  saveGoogleDriveAuth,
  type GoogleDriveAuthState,
} from '../domain/googleDrive.ts';
import {
  buildWhatsAppUrl,
  createId,
  exportJSON,
  importJSON,
  isCatalogoAtivo,
  isNotDeleted,
} from '../domain/business.ts';
import { importarEMesclarPacote } from '../domain/sync.ts';
import {
  gerarLinkConvite,
  gerarMensagemWhatsAppConvite,
  type ConviteEquipePayload,
} from '../domain/invite.ts';
import { sincronizarComTurso, testarConexaoTurso } from '../domain/turso.ts';
import type { CargoEquipe, MembroEquipe } from '../domain/types.ts';
import {
  copyTextToClipboard,
  exportOrShareJson,
  openExternalUrl,
} from '../utils/platform.ts';
import { useApp } from '../context/AppContext.tsx';
import { saveAppState } from '../storage/db.ts';
import type { PerfilAcesso } from './WelcomeProfilePage.tsx';

type AbaBackup = 'equipe' | 'nuvem' | 'copia';

function formatarHoraSync(iso?: string): string {
  if (!iso) return 'Nunca sincronizado';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function BackupPage({ perfil = 'secretaria' }: { perfil?: PerfilAcesso }) {
  const { state, trimestreAtivo, updateState } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const syncInputRef = useRef<HTMLInputElement | null>(null);
  const [abaAtiva, setAbaAtiva] = useState<AbaBackup>('equipe');
  const [confirmarRemoverMembroId, setConfirmarRemoverMembroId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'err'; msg: string } | null>(null);

  // Colar código de chamada recebido no WhatsApp
  const [showColarSync, setShowColarSync] = useState(false);
  const [textoPacote, setTextoPacote] = useState('');

  // Equipe & Convites por QR Code
  const classesAtivas = state.classes.filter((c) => isNotDeleted(c) && c.ativo);
  const equipeAtiva = (state.equipe ?? []).filter(isNotDeleted);
  const [nomeConvite, setNomeConvite] = useState('');
  const [cargoConvite, setCargoConvite] = useState<CargoEquipe>('professor');
  const [classeIdConvite, setClasseIdConvite] = useState(classesAtivas[0]?.id ?? '');
  const [conviteGerado, setConviteGerado] = useState<{
    payload: ConviteEquipePayload;
    link: string;
    qrDataUrl: string;
  } | null>(null);
  const [linkCopiado, setLinkCopiado] = useState(false);

  // Turso (libSQL) Multi-Dispositivo
  const [showTurso, setShowTurso] = useState(state.byobSync?.provider === 'turso');
  const [tursoUrl, setTursoUrl] = useState(
    state.byobSync?.provider === 'turso' ? state.byobSync.url : '',
  );
  const [tursoToken, setTursoToken] = useState(
    state.byobSync?.provider === 'turso' ? (state.byobSync.authToken ?? '') : '',
  );
  const [syncEmAndamento, setSyncEmAndamento] = useState(false);

  // Google Drive Backup Automático (OAuth 2.0 PKCE + appDataFolder)
  const [driveAuth, setDriveAuth] = useState<GoogleDriveAuthState | null>(() =>
    loadGoogleDriveAuth(),
  );
  const [driveBusy, setDriveBusy] = useState(false);
  const [showDriveAvancado, setShowDriveAvancado] = useState(false);
  const [driveClientIdManual, setDriveClientIdManual] = useState(() =>
    getDefaultGoogleClientId(),
  );
  const [driveCodigoManual, setDriveCodigoManual] = useState('');

  useEffect(() => {
    const onDriveUpdate = () => setDriveAuth(loadGoogleDriveAuth());
    window.addEventListener('openebd:gdrive-updated', onDriveUpdate);
    return () => window.removeEventListener('openebd:gdrive-updated', onDriveUpdate);
  }, []);

  const handleConectarGoogleDrive = async () => {
    setFeedback(null);
    try {
      const { url } = await montarUrlLoginGoogleDrive(
        driveClientIdManual.trim() || undefined,
      );
      if (isTauriRuntime()) {
        await openExternalUrl(url);
        setFeedback({
          tipo: 'ok',
          msg: 'Navegador aberto para login no Google. Após autorizar, o OpenEBD receberá a confirmação automaticamente.',
        });
      } else {
        window.location.href = url;
      }
    } catch (err) {
      setShowDriveAvancado(true);
      setFeedback({
        tipo: 'err',
        msg: err instanceof Error ? err.message : 'Configure o Client ID do Google primeiro.',
      });
    }
  };

  const handleConcluirDriveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driveCodigoManual.trim()) return;
    setDriveBusy(true);
    try {
      const res = await concluirLoginGoogleDrive(driveCodigoManual);
      if (!res.success) {
        setFeedback({ tipo: 'err', msg: res.error });
        return;
      }
      setDriveAuth(res.auth);
      setDriveCodigoManual('');
      setFeedback({ tipo: 'ok', msg: 'Google Drive conectado com sucesso!' });
    } finally {
      setDriveBusy(false);
    }
  };

  const handleBackupGoogleDriveAgora = async () => {
    setDriveBusy(true);
    try {
      const res = await salvarBackupNoGoogleDrive(state);
      setDriveAuth(loadGoogleDriveAuth());
      if (!res.success) {
        setFeedback({ tipo: 'err', msg: res.error });
        return;
      }
      setFeedback({
        tipo: 'ok',
        msg: 'Backup salvo na pasta oculta do OpenEBD no seu Google Drive!',
      });
    } finally {
      setDriveBusy(false);
    }
  };

  const handleRestaurarGoogleDrive = async () => {
    setDriveBusy(true);
    try {
      const res = await restaurarBackupDoGoogleDrive();
      if (!res.success) {
        setFeedback({ tipo: 'err', msg: res.error });
        return;
      }
      await saveAppState(res.state);
      await updateState(() => res.state);
      setFeedback({
        tipo: 'ok',
        msg: 'Dados restaurados com sucesso a partir do seu Google Drive!',
      });
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDesconectarGoogleDrive = () => {
    saveGoogleDriveAuth(null);
    setDriveAuth(null);
    setFeedback({ tipo: 'ok', msg: 'Conta do Google Drive desconectada deste aparelho.' });
  };

  useEffect(() => {
    if (!classeIdConvite && classesAtivas[0]) {
      setClasseIdConvite(classesAtivas[0].id);
    }
  }, [classesAtivas, classeIdConvite]);

  const tursoConfigurado =
    state.byobSync?.provider === 'turso' &&
    Boolean(state.byobSync.url) &&
    Boolean(state.byobSync.authToken);

  const handleGerarConvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const nome = nomeConvite.trim();
    if (!nome) {
      setFeedback({ tipo: 'err', msg: 'Informe o nome da pessoa para gerar o convite.' });
      return;
    }

    const classeSelecionada =
      cargoConvite === 'professor'
        ? classesAtivas.find((c) => c.id === classeIdConvite)
        : undefined;

    const payload: ConviteEquipePayload = {
      v: 1,
      igreja: state.igreja.nome || 'Minha Igreja EBD',
      nome,
      cargo: cargoConvite,
      classeId: classeSelecionada?.id,
      classeNome: classeSelecionada?.nome,
      tursoUrl: tursoConfigurado ? state.byobSync?.url : undefined,
      tursoToken: tursoConfigurado ? state.byobSync?.authToken : undefined,
    };

    const link = gerarLinkConvite(payload);
    const qrDataUrl = await QRCode.toDataURL(link, {
      width: 240,
      margin: 2,
      color: { dark: '#1D1D1F', light: '#FFFFFF' },
    });

    const agora = new Date().toISOString();
    const membro: MembroEquipe = {
      id: createId('eqp'),
      nome,
      cargo: cargoConvite,
      classeId: classeSelecionada?.id,
      classeNome: classeSelecionada?.nome,
      createdAt: agora,
      updatedAt: agora,
    };

    await updateState((prev) => ({
      ...prev,
      equipe: [...(prev.equipe ?? []), membro],
    }));

    setConviteGerado({ payload, link, qrDataUrl });
    setNomeConvite('');
    setFeedback({
      tipo: 'ok',
      msg: `Convite gerado para ${nome}! Envie no WhatsApp ou mostre o QR Code.`,
    });
  };

  const handleRemoverMembro = (id: string) => {
    if (confirmarRemoverMembroId !== id) {
      setConfirmarRemoverMembroId(id);
      return;
    }
    setConfirmarRemoverMembroId(null);
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      equipe: (prev.equipe ?? []).map((m) =>
        m.id === id ? { ...m, deletedAt: agora, updatedAt: agora } : m,
      ),
    }));
  };

  const handleCopiarLinkConvite = async () => {
    if (!conviteGerado) return;
    const msg = gerarMensagemWhatsAppConvite(conviteGerado.payload, conviteGerado.link);
    const ok = await copyTextToClipboard(msg);
    if (ok) {
      setLinkCopiado(true);
      setTimeout(() => setLinkCopiado(false), 2500);
    }
  };

  const handleEnviarConviteWhatsApp = () => {
    if (!conviteGerado) return;
    const msg = gerarMensagemWhatsAppConvite(conviteGerado.payload, conviteGerado.link);
    void openExternalUrl(buildWhatsAppUrl('', msg));
  };

  const handleSalvarTurso = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = tursoUrl.trim();
    const token = tursoToken.trim();
    await updateState((prev) => ({
      ...prev,
      byobSync: {
        provider: url && token ? 'turso' : 'none',
        url,
        authToken: token,
        lastSyncAt: prev.byobSync?.lastSyncAt,
      },
    }));
    setFeedback({
      tipo: 'ok',
      msg: url && token
        ? 'Conexão Turso salva! Clique em "Testar Conexão" ou "Sincronizar Agora".'
        : 'Conexão Turso removida.',
    });
  };

  const handleTestarTurso = async () => {
    if (!tursoUrl.trim() || !tursoToken.trim()) {
      setFeedback({ tipo: 'err', msg: 'Preencha a URL e o Auth Token do Turso primeiro.' });
      return;
    }
    setSyncEmAndamento(true);
    try {
      const res = await testarConexaoTurso(tursoUrl, tursoToken);
      setFeedback(
        res.ok
          ? { tipo: 'ok', msg: 'Conexão com o Turso confirmada e tabela pronta!' }
          : { tipo: 'err', msg: res.error },
      );
    } finally {
      setSyncEmAndamento(false);
    }
  };

  const handleSincronizarTurso = async () => {
    const url = tursoUrl.trim() || state.byobSync?.url || '';
    const token = tursoToken.trim() || state.byobSync?.authToken || '';
    if (!url || !token) {
      setFeedback({ tipo: 'err', msg: 'Configure a URL e o Auth Token do Turso primeiro.' });
      return;
    }
    setSyncEmAndamento(true);
    try {
      const res = await sincronizarComTurso(state, url, token);
      if (!res.success) {
        setFeedback({ tipo: 'err', msg: res.error });
        return;
      }
      await saveAppState(res.state);
      await updateState(() => res.state);
      setFeedback({
        tipo: 'ok',
        msg: res.tinhaRemoto
          ? 'Sincronização concluída! Dados locais e da nuvem mesclados sem conflito.'
          : 'Primeira cópia enviada para o Turso com sucesso!',
      });
    } finally {
      setSyncEmAndamento(false);
    }
  };

  const handleExport = async () => {
    const json = exportJSON(state);
    const nomeArquivo = `openebd-copia-${new Date().toISOString().slice(0, 10)}.json`;
    const modo = await exportOrShareJson(nomeArquivo, json, 'Cópia de Segurança OpenEBD');
    setFeedback({
      tipo: 'ok',
      msg:
        modo === 'shared'
          ? 'Cópia de segurança compartilhada!'
          : modo === 'downloaded'
            ? 'Cópia de segurança salva no dispositivo!'
            : 'Cópia de segurança copiada para a área de transferência!',
    });
  };

  const handleCopiarBackup = async () => {
    const ok = await copyTextToClipboard(exportJSON(state));
    setFeedback(
      ok
        ? { tipo: 'ok', msg: 'Cópia de segurança copiada! Você pode colar no WhatsApp ou Drive.' }
        : { tipo: 'err', msg: 'Não foi possível copiar automaticamente neste dispositivo.' },
    );
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = importJSON(text);
      if (!res.success) {
        setFeedback({ tipo: 'err', msg: res.error });
        return;
      }
      await saveAppState(res.state);
      await updateState(() => res.state);
      setFeedback({ tipo: 'ok', msg: 'Cópia de segurança restaurada com sucesso!' });
    } catch {
      setFeedback({ tipo: 'err', msg: 'Falha ao ler o arquivo selecionado.' });
    } finally {
      e.target.value = '';
    }
  };

  const processarMerge = async (rawText: string) => {
    const res = importarEMesclarPacote(state, rawText);
    if (!res.success) {
      setFeedback({ tipo: 'err', msg: res.error });
      return false;
    }
    await saveAppState(res.state);
    await updateState(() => res.state);
    const { resumo } = res;
    setFeedback({
      tipo: 'ok',
      msg:
        `Sincronização concluída: ` +
        `${resumo.chamadasMescladas} chamada(s), ${resumo.pessoasMescladas} pessoa(s), ` +
        `${resumo.ofertasMescladas} oferta(s), ${resumo.entregasAplicadas} entrega(s) aplicada(s).`,
    });
    return true;
  };

  const handleMergePacote = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await processarMerge(text);
    } catch {
      setFeedback({ tipo: 'err', msg: 'Falha ao processar o arquivo de chamada.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleMergeColado = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textoPacote.trim()) return;
    const ok = await processarMerge(textoPacote.trim());
    if (ok) {
      setTextoPacote('');
      setShowColarSync(false);
    }
  };

  const catalogoAtual = trimestreAtivo
    ? state.catalogo.filter((c) => c.trimestreId === trimestreAtivo.id && isCatalogoAtivo(c))
    : [];

  const publicUrlParams = new URLSearchParams({
    igreja: state.igreja.nome,
    wa: state.igreja.whatsappSecretaria,
    tri: trimestreAtivo?.nome ?? '',
    cat: JSON.stringify(
      catalogoAtual.map((c) => ({
        c: c.classe,
        e: c.edicao,
        v: c.precoVenda,
      })),
    ),
  });
  const publicPageHref = `./public.html?${publicUrlParams.toString()}`;

  // Visão simplificada e segura para Professor (sem expor tokens nem convites da Secretaria)
  if (perfil === 'professor') {
    return (
      <div className="flex flex-col gap-6">
        <header>
          <h1 className="font-display text-display-md-mobile md:text-display-lg text-on-surface">
            Sincronização
          </h1>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            Mantenha suas chamadas e alunos sincronizados com a secretaria da igreja.
          </p>
        </header>

        {feedback && (
          <div
            className={`p-4 rounded-xl font-label text-label-md ${
              feedback.tipo === 'ok'
                ? 'bg-success-container text-on-success-container'
                : 'bg-error-container text-on-error-container'
            }`}
          >
            {feedback.msg}
          </div>
        )}

        <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-primary-container text-primary flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Sincronizar com a Secretaria
              </h2>
              <p className="font-body text-label-md text-on-surface-variant">
                {tursoConfigurado
                  ? `Conectado à nuvem da igreja • Última sincronização: ${formatarHoraSync(state.byobSync?.lastSyncAt)}`
                  : 'Modo offline ativo. Para enviar a chamada do domingo, use o botão na tela de Chamada.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {tursoConfigurado && (
              <button
                type="button"
                disabled={syncEmAndamento}
                onClick={() => void handleSincronizarTurso()}
                className="min-h-11 px-5 rounded-full bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-2 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${syncEmAndamento ? 'animate-spin' : ''}`} />
                {syncEmAndamento ? 'Sincronizando...' : 'Sincronizar Agora'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleExport()}
              className="min-h-11 px-5 rounded-full border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md inline-flex items-center gap-2 hover:bg-surface-container"
            >
              <Download className="w-4 h-4" /> Guardar Cópia Local
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="font-display text-display-md-mobile md:text-display-lg text-on-surface">
          Equipe & Backup
        </h1>

        {/* Apple Segmented Control — 3 abas limpas */}
        <div
          role="tablist"
          aria-label="Seções de Equipe, Nuvem e Cópia"
          className="inline-flex rounded-full bg-surface-container p-1 border border-outline-variant self-start sm:self-auto"
        >
          {(
            [
              { id: 'equipe', label: 'Equipe' },
              { id: 'nuvem', label: 'Nuvem' },
              { id: 'copia', label: 'Cópia & Chamada' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={abaAtiva === tab.id}
              onClick={() => setAbaAtiva(tab.id)}
              className={`px-4 py-2 rounded-full font-label text-label-md transition-colors ${
                abaAtiva === tab.id
                  ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {feedback && (
        <div
          className={`p-4 rounded-xl font-label text-label-md ${
            feedback.tipo === 'ok'
              ? 'bg-success-container text-on-success-container'
              : 'bg-error-container text-on-error-container'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* ABA 1: Equipe & Convites por QR Code / WhatsApp */}
      {abaAtiva === 'equipe' && (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-full bg-primary-container text-primary flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Equipe & Convites (QR Code / WhatsApp)
            </h2>
            <p className="font-body text-label-md text-on-surface-variant">
              Convide professores e secretários em 10 segundos. O professor entra direto na turma dele sem configurar nada.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleGerarConvite}
          className="rounded-xl bg-surface-container-low border border-outline-variant p-4 grid grid-cols-1 md:grid-cols-12 gap-3"
        >
          <label className="md:col-span-4 flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Nome da pessoa *</span>
            <input
              type="text"
              required
              placeholder="Ex.: Prof. Carlos"
              value={nomeConvite}
              onChange={(e) => setNomeConvite(e.target.value)}
              className="min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
            />
          </label>

          <label className="md:col-span-3 flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Cargo</span>
            <select
              value={cargoConvite}
              onChange={(e) => setCargoConvite(e.target.value as CargoEquipe)}
              className="min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
            >
              <option value="professor">Professor (apenas 1 classe)</option>
              <option value="secretaria">Secretaria (acesso total)</option>
            </select>
          </label>

          {cargoConvite === 'professor' ? (
            <label className="md:col-span-3 flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">Classe</span>
              <select
                value={classeIdConvite}
                onChange={(e) => setClasseIdConvite(e.target.value)}
                className="min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
              >
                {classesAtivas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="md:col-span-3 flex items-end pb-2">
              <span className="font-body text-label-sm text-on-surface-variant">
                Acesso completo à gestão e finanças
              </span>
            </div>
          )}

          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              className="w-full min-h-11 px-4 rounded-xl bg-primary text-on-primary font-label text-label-md inline-flex items-center justify-center gap-1.5 hover:bg-on-primary-container transition-colors"
            >
              <UserPlus className="w-4 h-4" /> Gerar QR
            </button>
          </div>
        </form>

        {conviteGerado && (
          <div className="rounded-2xl border border-primary/30 bg-primary-container/25 p-5 flex flex-col sm:flex-row items-center gap-5">
            <img
              src={conviteGerado.qrDataUrl}
              alt="QR Code de Convite OpenEBD"
              className="w-44 h-44 rounded-xl border border-outline-variant bg-white p-2 shrink-0"
            />
            <div className="flex flex-col gap-2.5 text-center sm:text-left">
              <div>
                <p className="font-title text-title-md text-on-surface">
                  Convite para {conviteGerado.payload.nome}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {conviteGerado.payload.cargo === 'secretaria'
                    ? 'Perfil: Secretaria & Gestão'
                    : `Perfil: Professor • Classe ${conviteGerado.payload.classeNome ?? ''}`}
                  {conviteGerado.payload.tursoUrl
                    ? ' • Sincronização na nuvem incluída ✓'
                    : ' • Modo offline (conecte o Turso abaixo para sync automático)'}
                </p>
              </div>
              <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                <button
                  type="button"
                  onClick={handleEnviarConviteWhatsApp}
                  className="min-h-10 px-4 rounded-full bg-success text-white font-label text-label-md inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4" /> Enviar no WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopiarLinkConvite()}
                  className="min-h-10 px-4 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md inline-flex items-center gap-1.5"
                >
                  {linkCopiado ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
                  {linkCopiado ? 'Mensagem copiada!' : 'Copiar convite'}
                </button>
              </div>
            </div>
          </div>
        )}

        {equipeAtiva.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
              Membros convidados ({equipeAtiva.length})
            </h3>
            <div className="rounded-xl border border-outline-variant divide-y divide-outline-variant overflow-hidden">
              {equipeAtiva.map((m) => (
                <div
                  key={m.id}
                  className="px-4 py-3 bg-surface-container-lowest flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-title text-title-md text-on-surface">{m.nome}</p>
                    <p className="font-body text-label-sm text-on-surface-variant">
                      {m.cargo === 'secretaria'
                        ? 'Secretaria & Gestão'
                        : `Professor • ${m.classeNome ?? 'Classe'}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoverMembro(m.id)}
                    onBlur={() => {
                      if (confirmarRemoverMembroId === m.id) setConfirmarRemoverMembroId(null);
                    }}
                    aria-label={`Remover ${m.nome}`}
                    className={`min-h-9 rounded-lg border inline-flex items-center justify-center transition-colors ${
                      confirmarRemoverMembroId === m.id
                        ? 'px-3 bg-error text-on-error border-error font-label text-label-sm'
                        : 'min-w-9 border-outline-variant text-on-surface-variant hover:text-error hover:border-error/40'
                    }`}
                  >
                    {confirmarRemoverMembroId === m.id ? (
                      'Confirmar?'
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        </section>
      )}

      {/* ABA 2: Nuvem (Google Drive + Turso) */}
      {abaAtiva === 'nuvem' && (
        <>
          {/* 1.5. Backup Automático no Google Drive (OAuth 2.0 PKCE + drive.appdata) */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
              <HardDriveUpload className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Backup Automático no Google Drive
              </h2>
              <p className="font-body text-label-md text-on-surface-variant">
                Salva uma cópia silenciosa na pasta oculta do aplicativo (<code>drive.appdata</code>) sem bagunçar seus arquivos pessoais.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {!driveAuth ? (
              <button
                type="button"
                disabled={driveBusy}
                onClick={() => void handleConectarGoogleDrive()}
                className="min-h-10 px-4 rounded-full bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <LogIn className="w-4 h-4" /> Entrar com Google
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={driveBusy}
                  onClick={() => void handleBackupGoogleDriveAgora()}
                  className="min-h-10 px-4 rounded-full bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${driveBusy ? 'animate-spin' : ''}`} />
                  {driveBusy ? 'Enviando...' : 'Fazer Backup Agora'}
                </button>
                <button
                  type="button"
                  disabled={driveBusy}
                  onClick={() => void handleRestaurarGoogleDrive()}
                  className="min-h-10 px-4 rounded-full border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md disabled:opacity-50"
                >
                  Restaurar do Drive
                </button>
                <button
                  type="button"
                  onClick={handleDesconectarGoogleDrive}
                  className="min-h-10 px-3 rounded-full border border-outline-variant text-on-surface-variant hover:text-error font-label text-label-sm inline-flex items-center gap-1"
                >
                  <CloudOff className="w-3.5 h-3.5" /> Sair
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setShowDriveAvancado((v) => !v)}
              className="min-h-10 px-3 rounded-full border border-outline-variant font-label text-label-sm text-on-surface-variant"
            >
              {showDriveAvancado ? 'Ocultar' : 'Avançado'}
            </button>
          </div>
        </div>

        {driveAuth && (
          <p className="font-label text-label-sm text-success">
            ● Google Drive conectado • Último backup: {formatarHoraSync(driveAuth.lastBackupAt)}
          </p>
        )}

        {driveAuth?.lastError && (
          <p className="font-label text-label-sm text-error">
            Último aviso do Drive: {driveAuth.lastError}
          </p>
        )}

        {showDriveAvancado && (
          <div className="pt-3 border-t border-outline-variant flex flex-col gap-3">
            <p className="font-body text-label-sm text-on-surface-variant">
              Redirect URI ativo neste dispositivo: <code>{getDefaultRedirectUri()}</code>
            </p>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Google OAuth Client ID (opcional se já configurado no build)
              </span>
              <input
                type="text"
                value={driveClientIdManual}
                onChange={(e) => setDriveClientIdManual(e.target.value)}
                placeholder="1234567890-xxxx.apps.googleusercontent.com"
                className="w-full min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-low font-mono text-label-sm"
              />
            </label>

            {!driveAuth && (
              <form onSubmit={handleConcluirDriveManual} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={driveCodigoManual}
                  onChange={(e) => setDriveCodigoManual(e.target.value)}
                  placeholder="Se o navegador não redirecionou sozinho, cole a URL de retorno ou o código aqui"
                  className="flex-1 min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-low font-mono text-label-sm"
                />
                <button
                  type="submit"
                  disabled={driveBusy || !driveCodigoManual.trim()}
                  className="min-h-10 px-4 rounded-xl bg-primary text-on-primary font-label text-label-sm disabled:opacity-50"
                >
                  Confirmar Código
                </button>
              </form>
            )}
          </div>
        )}
      </section>

      {/* 2. Sincronização Multi-Dispositivo via Turso (libSQL) */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-primary-container text-primary flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Nuvem Multi-Dispositivo (Turso — Gratuito)
              </h2>
              <p className="font-body text-label-md text-on-surface-variant">
                Sincronize secretaria e professores automaticamente. Não pausa após 7 dias e cria as tabelas sozinho.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {tursoConfigurado && (
              <button
                type="button"
                disabled={syncEmAndamento}
                onClick={() => void handleSincronizarTurso()}
                className="min-h-10 px-4 rounded-full bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${syncEmAndamento ? 'animate-spin' : ''}`} />
                {syncEmAndamento ? 'Sincronizando...' : 'Sincronizar Agora'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowTurso((v) => !v)}
              className="min-h-10 px-3.5 rounded-full border border-outline-variant font-label text-label-sm text-on-surface"
            >
              {showTurso ? 'Ocultar' : 'Configurar'}
            </button>
          </div>
        </div>

        {tursoConfigurado && (
          <p className="font-label text-label-sm text-success">
            ● Conectado ao Turso • Última sincronização: {formatarHoraSync(state.byobSync?.lastSyncAt)}
          </p>
        )}

        {showTurso && (
          <form
            onSubmit={handleSalvarTurso}
            className="flex flex-col gap-3 pt-3 border-t border-outline-variant"
          >
            <p className="font-body text-label-sm text-on-surface-variant">
              Crie um banco gratuito em <strong>turso.tech</strong>, copie a <strong>Database URL</strong> e o <strong>Auth Token</strong> abaixo. O OpenEBD cria e atualiza o banco automaticamente.
            </p>
            <input
              type="text"
              value={tursoUrl}
              onChange={(e) => setTursoUrl(e.target.value)}
              placeholder="Database URL (ex.: libsql://openebd-igreja.turso.io)"
              className="w-full min-h-11 px-3.5 rounded-xl border border-outline-variant bg-surface-container-low font-mono text-label-md"
            />
            <input
              type="password"
              value={tursoToken}
              onChange={(e) => setTursoToken(e.target.value)}
              placeholder="Auth Token (eyJhbGciOi...)"
              className="w-full min-h-11 px-3.5 rounded-xl border border-outline-variant bg-surface-container-low font-mono text-label-md"
            />
            <div className="flex flex-wrap gap-2 justify-end">
              <button
                type="button"
                disabled={syncEmAndamento}
                onClick={() => void handleTestarTurso()}
                className="min-h-10 px-4 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md disabled:opacity-50"
              >
                Testar Conexão
              </button>
              <button
                type="submit"
                className="min-h-10 px-4 rounded-xl bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" /> Salvar Conexão
              </button>
            </div>
          </form>
        )}
      </section>
        </>
      )}

      {/* ABA 3: Cópia de Segurança Local, Chamada Offline e Página Pública */}
      {abaAtiva === 'copia' && (
        <>
          {/* 3. Receber Chamada de Domingo (Offline / WhatsApp) */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <GitMerge className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Receber Chamada de Domingo (Modo Offline)
            </h2>
            <p className="font-body text-label-md text-on-surface-variant">
              Para professores sem nuvem: importe o arquivo ou cole a mensagem enviada no WhatsApp sem apagar nem duplicar dados.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => syncInputRef.current?.click()}
            className="min-h-11 px-5 rounded-xl bg-success text-white font-label text-label-md inline-flex items-center justify-center gap-2"
          >
            <GitMerge className="w-4 h-4" /> Importar Arquivo de Chamada
          </button>

          <button
            type="button"
            onClick={() => setShowColarSync((v) => !v)}
            className="min-h-11 px-5 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md inline-flex items-center justify-center gap-2 hover:bg-surface-container"
          >
            {showColarSync ? 'Ocultar campo' : 'Colar texto do WhatsApp'}
          </button>
        </div>

        <input
          ref={syncInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleMergePacote}
          className="hidden"
        />

        {showColarSync && (
          <form onSubmit={handleMergeColado} className="flex flex-col gap-2">
            <textarea
              rows={4}
              value={textoPacote}
              onChange={(e) => setTextoPacote(e.target.value)}
              placeholder="Cole aqui o texto copiado do WhatsApp..."
              className="w-full rounded-xl border border-outline-variant bg-surface-container-low p-3 font-mono text-label-sm"
            />
            <button
              type="submit"
              className="min-h-10 px-5 rounded-xl bg-primary text-on-primary font-label text-label-md self-end"
            >
              Mesclar Agora
            </button>
          </form>
        )}
      </section>

      {/* 4. Cópia de Segurança Local */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
        <h2 className="font-headline text-headline-md text-on-surface">
          Cópia de Segurança (Backup)
        </h2>
        <p className="font-body text-body-md text-on-surface-variant">
          Todos os dados ficam salvos neste dispositivo. Guarde uma cópia regularmente no Google Drive ou no seu próprio WhatsApp.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="min-h-11 px-4 rounded-xl bg-primary text-on-primary font-label text-label-md inline-flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4 shrink-0" /> Guardar Cópia
          </button>

          <button
            type="button"
            onClick={() => void handleCopiarBackup()}
            className="min-h-11 px-4 rounded-xl border border-primary text-primary font-label text-label-md inline-flex items-center justify-center gap-1.5 hover:bg-primary-container/25"
          >
            <Copy className="w-4 h-4 shrink-0" /> Copiar Texto
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-11 px-4 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md inline-flex items-center justify-center gap-1.5 hover:bg-surface-container"
          >
            <Upload className="w-4 h-4 shrink-0" /> Recuperar Cópia
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImport}
            className="hidden"
          />
        </div>
      </section>

      {/* 5. Página Pública de Pedidos */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-full bg-primary-container text-primary flex items-center justify-center shrink-0">
            <QrCode className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Página Pública de Pedidos (QR Code)
            </h2>
            <p className="font-body text-label-md text-on-surface-variant">
              Página leve para alunos pedirem revistas pelo celular e enviarem direto no WhatsApp da secretaria.
            </p>
          </div>
        </div>

        <a
          href={publicPageHref}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-11 px-5 rounded-xl border border-primary text-primary font-label text-label-md inline-flex items-center justify-center gap-2 self-start hover:bg-primary-container/30"
        >
          <ExternalLink className="w-4 h-4" /> Testar Página Pública com Catálogo Atual
        </a>
      </section>
        </>
      )}
    </div>
  );
}
