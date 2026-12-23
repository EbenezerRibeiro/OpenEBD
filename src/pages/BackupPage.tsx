import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  GitMerge,
  HardDriveUpload,
  LogIn,
  MessageCircle,
  QrCode,
  RefreshCw,
  Save,
  Upload,
  X,
} from 'lucide-react';
import {
  concluirLoginGoogleDrive,
  getDefaultGoogleClientId,
  getDefaultRedirectUri,
  isTauriRuntime,
  liberarBackupAutomatico,
  loadGoogleDriveAuth,
  montarUrlLoginGoogleDrive,
  restaurarBackupDoGoogleDrive,
  salvarBackupNoGoogleDrive,
  saveGoogleDriveAuth,
  type GoogleDriveAuthState,
} from '../domain/googleDrive.ts';
import {
  aplicarRestauracao,
  migrateState,
  buildWhatsAppUrl,
  createId,
  exportarCopiaCompartilhavel,
  formatDataBR,
  importJSON,
  isCatalogoAtivo,
  isNotDeleted,
} from '../domain/business.ts';
import { importarEMesclarPacote, reconciliarPosSync } from '../domain/sync.ts';
import {
  gerarLinkConvite,
  gerarMensagemWhatsAppConvite,
  type ConviteEquipePayload,
} from '../domain/invite.ts';
import { sincronizarComTurso, testarConexaoTurso } from '../domain/turso.ts';
import { guardarCopiaAntes, listarCopias, type CopiaLocalCompleta } from '../storage/db.ts';
import type { AppState, CargoEquipe, MembroEquipe } from '../domain/types.ts';
import {
  copyTextToClipboard,
  exportOrShareJson,
  openExternalUrl,
} from '../utils/platform.ts';
import { useApp } from '../context/AppContext.tsx';
import type { PerfilAcesso } from './WelcomeProfilePage.tsx';

// A biblioteca de planilhas é pesada: só é carregada quando usada.
const ExcelImportModal = lazy(() =>
  import('../components/ExcelImportModal.tsx').then((m) => ({ default: m.ExcelImportModal })),
);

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
  const [abaAtiva, setAbaAtiva] = useState<AbaBackup>(() =>
    loadGoogleDriveAuth()?.aguardandoDecisao ? 'nuvem' : 'equipe',
  );
  const [restauracao, setRestauracao] = useState<{
    origem: 'drive' | 'arquivo';
    state: AppState;
    geradoEm: string;
  } | null>(null);
  const [copias, setCopias] = useState<CopiaLocalCompleta[]>([]);
  const [confirmarSubstituirDrive, setConfirmarSubstituirDrive] = useState(false);
  const [confirmarRemoverMembroId, setConfirmarRemoverMembroId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'err'; msg: string } | null>(null);

  // Colar código de chamada recebido no WhatsApp
  const [showColarSync, setShowColarSync] = useState(false);
  const [textoPacote, setTextoPacote] = useState('');

  // Planilhas Excel (exclusivo Secretaria)
  const [excelModo, setExcelModo] = useState<'pessoas' | 'pedidos' | null>(null);
  const [trimestreExcelId, setTrimestreExcelId] = useState('');
  const trimestresOrdenados = [...state.trimestres]
    .filter(isNotDeleted)
    .sort((a, b) => b.ano - a.ano || b.numero - a.numero);
  const trimestreExcelAlvo =
    trimestresOrdenados.find((t) => t.id === trimestreExcelId) ??
    trimestreAtivo ??
    trimestresOrdenados[0];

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

  useEffect(() => {
    if (state.byobSync?.provider === 'turso') {
      setTursoUrl(state.byobSync.url || '');
      setTursoToken(state.byobSync.authToken || '');
      setShowTurso(true);
    }
  }, [state.byobSync?.provider, state.byobSync?.url, state.byobSync?.authToken]);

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
    const onDriveUpdate = () => {
      const updated = loadGoogleDriveAuth();
      setDriveAuth(updated);
      if (updated?.aguardandoDecisao) {
        setAbaAtiva('nuvem');
        setFeedback(null);
      } else if (updated) {
        setFeedback({
          tipo: 'ok',
          msg: updated.lastBackupAt
            ? 'Google Drive conectado e backup sincronizado com sucesso!'
            : 'Google Drive conectado com sucesso!',
        });
      }
    };
    const onDriveError = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      setDriveAuth(loadGoogleDriveAuth());
      setFeedback({
        tipo: 'err',
        msg: detail || 'Falha ao concluir a conexão com o Google Drive.',
      });
    };
    window.addEventListener('openebd:gdrive-updated', onDriveUpdate);
    window.addEventListener('openebd:gdrive-error', onDriveError);
    return () => {
      window.removeEventListener('openebd:gdrive-updated', onDriveUpdate);
      window.removeEventListener('openebd:gdrive-error', onDriveError);
    };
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
      if (!res.auth.aguardandoDecisao) {
        setFeedback({ tipo: 'ok', msg: 'Google Drive conectado com sucesso!' });
      }
    } finally {
      setDriveBusy(false);
    }
  };

  const handleBackupGoogleDriveAgora = async () => {
    if (driveAuth?.aguardandoDecisao) {
      if (!confirmarSubstituirDrive) {
        setConfirmarSubstituirDrive(true);
        return;
      }
      liberarBackupAutomatico();
    }
    setConfirmarSubstituirDrive(false);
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
      setFeedback(null);
      setRestauracao({ origem: 'drive', state: res.state, geradoEm: res.geradoEm });
    } finally {
      setDriveBusy(false);
    }
  };

  const confirmarRestauracao = async () => {
    if (!restauracao) return;
    const guardou = await guardarCopiaAntes(state);
    await updateState((prev) => aplicarRestauracao(prev, restauracao.state));
    if (restauracao.origem === 'drive') {
      liberarBackupAutomatico();
      setDriveAuth(loadGoogleDriveAuth());
    }
    setRestauracao(null);
    void listarCopias().then(setCopias);
    setFeedback({
      tipo: 'ok',
      msg: guardou
        ? 'Cópia de segurança restaurada! Se precisar desfazer, os dados anteriores estão em Cópias Automáticas.'
        : 'Cópia de segurança restaurada com sucesso!',
    });
  };

  useEffect(() => {
    if (abaAtiva === 'copia') void listarCopias().then(setCopias);
  }, [abaAtiva]);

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
    if (tursoConfigurado) {
      setFeedback({
        tipo: 'ok',
        msg: 'Pessoa removida da lista. Para cancelar o acesso dela à nuvem, gere um novo token no painel do Turso, invalide o antigo e reenvie os convites.',
      });
    }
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
        lastSyncAt: prev.byobSync?.url === url ? prev.byobSync.lastSyncAt : undefined,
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
      await updateState((atual) => reconciliarPosSync(state, atual, res.state), {
        skipCloudSync: true,
      });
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
    const json = exportarCopiaCompartilhavel(state);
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
    const ok = await copyTextToClipboard(exportarCopiaCompartilhavel(state));
    setFeedback(
      ok
        ? { tipo: 'ok', msg: 'Cópia de segurança copiada! Guarde em um local só seu: ela contém dados pessoais.' }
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
      setFeedback(null);
      setRestauracao({ origem: 'arquivo', state: res.state, geradoEm: res.geradoEm });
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
    await guardarCopiaAntes(state);
    void listarCopias().then(setCopias);
    await updateState((prev) => {
      const atualizado = importarEMesclarPacote(prev, rawText);
      // Um pacote recebido nunca altera nome, PIX ou PINs da igreja.
      return atualizado.success ? { ...atualizado.state, igreja: prev.igreja } : prev;
    });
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
          <h1 className="hidden md:block font-display text-display-lg text-on-surface">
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
        <h1 className="hidden md:block font-display text-display-lg text-on-surface">
          Equipe & Backup
        </h1>

        {/* Apple Segmented Control — 3 abas limpas (estilo Stitch) */}
        <div
          role="tablist"
          aria-label="Seções de Equipe, Nuvem e Cópia"
          className="grid grid-cols-3 sm:inline-flex rounded-xl bg-surface-container p-1 border border-outline-variant w-full sm:w-auto"
        >
          {(
            [
              { id: 'equipe', label: 'Equipe' },
              { id: 'nuvem', label: 'Nuvem' },
              { id: 'copia', label: 'Cópia' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={abaAtiva === tab.id}
              onClick={() => setAbaAtiva(tab.id)}
              className={`px-4 py-1.5 rounded-lg font-label text-label-md transition-all active:scale-95 ${
                abaAtiva === tab.id
                  ? 'bg-surface-container-lowest text-on-surface font-semibold border border-outline-variant/60 shadow-xs'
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

      {restauracao && (
        <section
          role="alertdialog"
          aria-labelledby="restaurar-titulo"
          className="rounded-2xl border border-outline-variant bg-warning-container text-on-warning-container p-5 flex flex-col gap-3"
        >
          <h2 id="restaurar-titulo" className="font-title text-title-md">
            Substituir os dados deste aparelho?
          </h2>
          <p className="font-body text-body-sm">
            A cópia{restauracao.geradoEm ? ` de ${formatDataBR(restauracao.geradoEm.slice(0, 10))}` : ''}{' '}
            tem {restauracao.state.pessoas.filter(isNotDeleted).length} pessoa(s),{' '}
            {restauracao.state.pedidos.filter(isNotDeleted).length} pedido(s) e{' '}
            {restauracao.state.chamadas.filter(isNotDeleted).length} registro(s) de chamada. Este
            aparelho tem {state.pessoas.filter(isNotDeleted).length} pessoa(s),{' '}
            {state.pedidos.filter(isNotDeleted).length} pedido(s) e{' '}
            {state.chamadas.filter(isNotDeleted).length} registro(s) de chamada.
            {tursoConfigurado
              ? ' A versão da cópia também vai para os outros aparelhos ligados à nuvem. O que foi criado depois dela e já está na nuvem será mantido.'
              : ' O que foi registrado depois da cópia será perdido.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void confirmarRestauracao()}
              className="min-h-10 px-5 rounded-full bg-primary text-on-primary font-label text-label-md"
            >
              Restaurar cópia
            </button>
            <button
              type="button"
              onClick={() => setRestauracao(null)}
              className="min-h-10 px-5 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md"
            >
              Cancelar
            </button>
          </div>
        </section>
      )}

      {/* ABA 1: Equipe & Convites por QR Code / WhatsApp (Layout 2 colunas fiel ao Stitch) */}
      {abaAtiva === 'equipe' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Coluna Esquerda (7 cols Desktop) */}
          <div className="lg:col-span-7 space-y-5">
            {/* Card 1: Convidar Professor ou Secretaria */}
            <section className="bg-surface-container-lowest rounded-2xl border border-outline-variant p-5 sm:p-6">
              <h2 className="font-headline text-headline-md text-on-surface mb-4">
                Convidar Professor ou Secretaria
              </h2>

              <form onSubmit={handleGerarConvite} className="space-y-4">
                <div>
                  <label
                    htmlFor="convite-nome"
                    className="block font-label text-label-md text-on-surface-variant mb-1.5"
                  >
                    Nome da pessoa
                  </label>
                  <input
                    id="convite-nome"
                    type="text"
                    required
                    placeholder="Ex.: Prof. Carlos"
                    value={nomeConvite}
                    onChange={(e) => setNomeConvite(e.target.value)}
                    className="w-full min-h-11 px-3.5 py-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="convite-cargo"
                      className="block font-label text-label-md text-on-surface-variant mb-1.5"
                    >
                      Cargo
                    </label>
                    <select
                      id="convite-cargo"
                      value={cargoConvite}
                      onChange={(e) => setCargoConvite(e.target.value as CargoEquipe)}
                      className="w-full min-h-11 px-3.5 py-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
                    >
                      <option value="professor">Professor (1 classe)</option>
                      <option value="secretaria">Secretaria (acesso total)</option>
                    </select>
                  </div>

                  {cargoConvite === 'professor' ? (
                    <div>
                      <label
                        htmlFor="convite-classe"
                        className="block font-label text-label-md text-on-surface-variant mb-1.5"
                      >
                        Classe
                      </label>
                      <select
                        id="convite-classe"
                        value={classeIdConvite}
                        onChange={(e) => setClasseIdConvite(e.target.value)}
                        className="w-full min-h-11 px-3.5 py-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
                      >
                        {classesAtivas.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nome}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="flex items-end pb-2.5">
                      <span className="font-body text-label-md text-on-surface-variant">
                        Acesso completo à gestão e finanças
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-1">
                  <button
                    type="submit"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-primary hover:opacity-95 text-on-primary font-label text-label-lg px-5 py-2.5 rounded-lg active:scale-95 transition-all"
                  >
                    <QrCode className="w-[18px] h-[18px]" />
                    <span>Gerar Convite QR</span>
                  </button>
                </div>
              </form>
            </section>

            {/* Card 2: Membros convidados */}
            <section className="bg-surface-container-lowest rounded-2xl border border-outline-variant overflow-hidden">
              <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between">
                <h2 className="font-title text-title-md text-on-surface">
                  Membros convidados ({equipeAtiva.length})
                </h2>
              </div>

              {equipeAtiva.length === 0 ? (
                <div className="px-5 py-6 text-center font-body text-body-sm text-on-surface-variant">
                  Nenhum membro convidado ainda. Gere um convite acima para adicionar professores ou secretários.
                </div>
              ) : (
                <ul className="divide-y divide-outline-variant">
                  {equipeAtiva.map((m) => {
                    const iniciais = m.nome
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() ?? '')
                      .join('');
                    return (
                      <li
                        key={m.id}
                        className="flex items-center justify-between px-5 py-3.5 hover:bg-surface-container-low/60 transition-colors gap-3"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-full flex items-center justify-center font-label text-label-md shrink-0 ${
                              m.cargo === 'secretaria'
                                ? 'bg-warning-container text-on-warning-container'
                                : 'bg-primary-container text-on-primary-container'
                            }`}
                          >
                            {iniciais || 'EB'}
                          </span>
                          <div className="min-w-0">
                            <p className="font-title text-title-md text-on-surface truncate">
                              {m.nome}
                            </p>
                            <p className="font-body text-body-sm text-on-surface-variant truncate">
                              {m.cargo === 'secretaria'
                                ? 'Secretaria'
                                : m.classeNome ?? 'Professor'}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoverMembro(m.id)}
                          onBlur={() => {
                            if (confirmarRemoverMembroId === m.id) setConfirmarRemoverMembroId(null);
                          }}
                          aria-label={`Remover ${m.nome}`}
                          className={`min-h-8 rounded-lg inline-flex items-center justify-center transition-colors active:scale-95 shrink-0 ${
                            confirmarRemoverMembroId === m.id
                              ? 'px-3 bg-error text-on-error font-label text-label-sm'
                              : 'w-8 h-8 text-on-surface-variant hover:text-error hover:bg-error-container/40'
                          }`}
                        >
                          {confirmarRemoverMembroId === m.id ? (
                            'Confirmar?'
                          ) : (
                            <X className="w-[18px] h-[18px]" />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Card 3: Sync Status Footer Card */}
            <section
              onClick={() => setAbaAtiva('nuvem')}
              className="bg-surface-container-lowest rounded-2xl border border-outline-variant px-5 py-4 cursor-pointer hover:bg-surface-container-low/60 transition-colors"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      driveAuth ? 'bg-success' : 'bg-outline'
                    }`}
                  />
                  <span className="font-body text-body-sm text-on-surface">
                    <span className="font-label text-label-lg">Google Drive: </span>
                    <span className="text-on-surface-variant">
                      {driveAuth
                        ? `${driveAuth.userEmail ? `${driveAuth.userEmail} · ` : ''}Último backup ${formatarHoraSync(driveAuth.lastBackupAt)}`
                        : 'Não conectado'}
                    </span>
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      tursoConfigurado ? 'bg-success' : 'bg-outline'
                    }`}
                  />
                  <span className="font-body text-body-sm text-on-surface">
                    <span className="font-label text-label-lg">Turso: </span>
                    <span className="text-on-surface-variant">
                      {tursoConfigurado ? 'Sincronizado' : 'Modo offline'}
                    </span>
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* Coluna Direita (5 cols Desktop): Card Convite pronto (sticky) */}
          <div className="lg:col-span-5">
            <section className="bg-surface-container-lowest rounded-2xl border border-outline-variant p-5 sm:p-6 lg:sticky lg:top-8">
              <div className="flex items-center justify-between gap-3 mb-6">
                <h2 className="font-headline text-headline-md text-on-surface">Convite pronto</h2>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                  {conviteGerado ? 'Pronto para envio' : 'Aguardando'}
                </span>
              </div>

              {conviteGerado ? (
                <>
                  {/* QR Code centralizado */}
                  <div className="flex justify-center my-4">
                    <div className="p-4 bg-white rounded-2xl border border-outline-variant">
                      <img
                        src={conviteGerado.qrDataUrl}
                        alt="Código QR do convite OpenEBD"
                        className="w-44 h-44 object-contain"
                      />
                    </div>
                  </div>

                  {/* Resumo centralizado */}
                  <p className="text-center font-body text-body-sm text-on-surface-variant mt-4 mb-6">
                    {conviteGerado.payload.nome} •{' '}
                    {conviteGerado.payload.cargo === 'secretaria'
                      ? 'Secretaria'
                      : `Classe ${conviteGerado.payload.classeNome ?? ''}`}{' '}
                    •{' '}
                    {conviteGerado.payload.tursoUrl ? 'Nuvem incluída ✓' : 'Modo offline'}
                  </p>

                  {/* Botões de Ação */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={handleEnviarConviteWhatsApp}
                      className="inline-flex items-center justify-center gap-2 bg-success hover:opacity-95 text-white font-label text-label-lg px-4 py-2.5 rounded-lg active:scale-95 transition-all"
                    >
                      <MessageCircle className="w-[18px] h-[18px]" />
                      <span>Enviar no WhatsApp</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopiarLinkConvite()}
                      className="inline-flex items-center justify-center gap-2 bg-surface-container-low hover:bg-surface-container text-on-surface border border-outline-variant font-label text-label-lg px-4 py-2.5 rounded-lg active:scale-95 transition-all"
                    >
                      {linkCopiado ? (
                        <Check className="w-[18px] h-[18px] text-success" />
                      ) : (
                        <Copy className="w-[18px] h-[18px]" />
                      )}
                      <span>{linkCopiado ? 'Copiado!' : 'Copiar convite'}</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="py-10 flex flex-col items-center justify-center text-center gap-3">
                  <div className="w-20 h-20 rounded-2xl bg-surface-container-low border border-outline-variant flex items-center justify-center text-on-surface-variant">
                    <QrCode className="w-10 h-10 opacity-60" />
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant max-w-xs">
                    Preencha o nome e o cargo ao lado e clique em{' '}
                    <strong className="text-on-surface">Gerar Convite QR</strong> para exibir o
                    código aqui.
                  </p>
                </div>
              )}
            </section>
          </div>
        </div>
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
                  {driveBusy
                    ? 'Aguarde...'
                    : confirmarSubstituirDrive
                      ? 'Confirmar substituição'
                      : driveAuth.aguardandoDecisao
                        ? 'Substituir backup do Drive'
                        : 'Fazer Backup Agora'}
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
          <div className="rounded-xl bg-success-container/35 border border-success/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-label-md text-success inline-flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-success shrink-0" />
              {driveAuth.userEmail ? (
                <>
                  Conectado como <strong>{driveAuth.userEmail}</strong>
                </>
              ) : (
                'Google Drive conectado'
              )}
            </span>
            <span className="font-body text-label-sm text-on-surface-variant tabular-nums">
              Último backup: {formatarHoraSync(driveAuth.lastBackupAt)}
            </span>
          </div>
        )}

        {driveAuth?.aguardandoDecisao && (
          <p
            role="status"
            className="rounded-xl bg-warning-container text-on-warning-container px-3.5 py-3 font-body text-body-sm"
          >
            Esta conta do Google já tem um backup do OpenEBD. O backup automático fica pausado até
            você escolher: restaurar esse backup ou substituí-lo pelos dados deste aparelho.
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
                autoCapitalize="none"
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
                  autoCapitalize="none"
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
              autoCapitalize="none"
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

      {/* ABA 3: Cópia de Segurança Local, Planilhas Excel, Chamada Offline e Página Pública */}
      {abaAtiva === 'copia' && (
        <>
          {/* Planilhas Excel (.xlsx / .csv) — Exclusivo Secretaria */}
          {perfil === 'secretaria' && (
            <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-5 h-5" />
                  </span>
                  <div>
                    <h2 className="font-headline text-headline-md text-on-surface">
                      Planilhas Excel (.xlsx / .csv)
                    </h2>
                    <p className="font-body text-label-md text-on-surface-variant">
                      Baixe a planilha modelo, importe alunos/pedidos em massa com prévia segura ou exporte relatórios em Excel.
                    </p>
                  </div>
                </div>

                {trimestresOrdenados.length > 1 && trimestreExcelAlvo && (
                  <select
                    aria-label="Trimestre para planilhas Excel"
                    value={trimestreExcelAlvo.id}
                    onChange={(e) => setTrimestreExcelId(e.target.value)}
                    className="min-h-9 px-3 rounded-xl border border-outline-variant bg-surface-container-low font-label text-label-md text-on-surface shrink-0 self-start sm:self-auto"
                  >
                    {trimestresOrdenados.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome}
                        {t.ativo ? ' (Em aula)' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setExcelModo('pessoas')}
                  className="min-h-11 px-4 rounded-xl bg-primary text-on-primary font-label text-label-md inline-flex items-center justify-center gap-1.5 hover:opacity-95 active:scale-95 transition-all"
                >
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  Pessoas &amp; Classes
                </button>

                <button
                  type="button"
                  disabled={!trimestreExcelAlvo}
                  onClick={() => setExcelModo('pedidos')}
                  className="min-h-11 px-4 rounded-xl border border-primary text-primary font-label text-label-md inline-flex items-center justify-center gap-1.5 hover:bg-primary-container/25 active:scale-95 transition-all disabled:opacity-45"
                >
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  Pedidos de Revistas
                </button>

                <button
                  type="button"
                  disabled={!trimestreExcelAlvo}
                  onClick={() =>
                    trimestreExcelAlvo &&
                    void import('../domain/excel.ts')
                      .then((m) => m.exportarFinanceiroXlsx(state, trimestreExcelAlvo))
                      .catch(() =>
                        setFeedback({ tipo: 'err', msg: 'Não foi possível gerar a planilha.' }),
                      )
                  }
                  className="min-h-11 px-4 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md inline-flex items-center justify-center gap-1.5 hover:bg-surface-container active:scale-95 transition-all disabled:opacity-45"
                >
                  <Download className="w-4 h-4 shrink-0 text-success" />
                  Exportar Financeiro
                </button>
              </div>
            </section>
          )}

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
          Todos os dados ficam salvos neste dispositivo. Guarde uma cópia regularmente no Google Drive ou em um local só seu. O arquivo tem nomes, telefones e finanças, mas não inclui os PINs nem o acesso à nuvem.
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

      {/* Cópias automáticas guardadas neste aparelho */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
        <h2 className="font-headline text-headline-md text-on-surface">Cópias Automáticas</h2>
        <p className="font-body text-body-md text-on-surface-variant">
          O app guarda uma cópia por dia, dos últimos 7 dias com uso, e outra antes de cada importação ou restauração. Elas ficam só neste aparelho: se ele for perdido, elas também serão.
        </p>
        {copias.length === 0 ? (
          <p className="font-body text-label-md text-on-surface-variant">Nenhuma cópia guardada ainda.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-outline-variant">
            {copias.map((c) => (
              <li key={c.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-label text-label-md text-on-surface tabular-nums">
                    {formatarHoraSync(c.criadoEm)}
                  </p>
                  <p className="font-body text-label-sm text-on-surface-variant">
                    {c.motivo === 'diaria' ? 'Cópia do dia' : 'Antes de importar ou restaurar'} ·{' '}
                    {c.payload.pessoas.filter(isNotDeleted).length} pessoa(s) ·{' '}
                    {c.payload.chamadas.filter(isNotDeleted).length} chamada(s)
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Restaurar cópia de ${formatarHoraSync(c.criadoEm)}`}
                  onClick={() => {
                    setFeedback(null);
                    setRestauracao({
                      origem: 'arquivo',
                      state: migrateState(c.payload),
                      geradoEm: c.criadoEm,
                    });
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="min-h-11 px-4 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md shrink-0 hover:bg-surface-container"
                >
                  Restaurar
                </button>
              </li>
            ))}
          </ul>
        )}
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
      {excelModo && (
        <Suspense fallback={null}>
          <ExcelImportModal
            open
            modo={excelModo}
            trimestre={trimestreExcelAlvo}
            onClose={() => setExcelModo(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
