import React, { useRef, useState } from 'react';
import { Cloud, Copy, Download, ExternalLink, GitMerge, QrCode, Save, Upload } from 'lucide-react';
import { exportJSON, importJSON, isCatalogoAtivo } from '../domain/business.ts';
import { importarEMesclarPacote } from '../domain/sync.ts';
import { copyTextToClipboard, exportOrShareJson } from '../utils/platform.ts';
import { useApp } from '../context/AppContext.tsx';
import { saveAppState } from '../storage/db.ts';

export function BackupPage() {
  const { state, trimestreAtivo, updateState } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const syncInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'err'; msg: string } | null>(null);

  // Colar JSON de sincronização (útil no celular/WhatsApp)
  const [showColarSync, setShowColarSync] = useState(false);
  const [textoPacote, setTextoPacote] = useState('');

  // BYOB Config (Opcional)
  const [showByob, setShowByob] = useState(false);
  const [byobUrl, setByobUrl] = useState(state.byobSync?.url ?? '');
  const [byobKey, setByobKey] = useState(state.byobSync?.anonKey ?? '');

  const handleExport = async () => {
    const json = exportJSON(state);
    const nomeArquivo = `openebd-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const modo = await exportOrShareJson(nomeArquivo, json, 'Backup OpenEBD');
    setFeedback({
      tipo: 'ok',
      msg:
        modo === 'shared'
          ? 'Backup compartilhado!'
          : modo === 'downloaded'
            ? 'Arquivo de backup (.json) exportado!'
            : 'Backup JSON copiado para a área de transferência!',
    });
  };

  const handleCopiarBackup = async () => {
    const ok = await copyTextToClipboard(exportJSON(state));
    setFeedback(
      ok
        ? { tipo: 'ok', msg: 'JSON do backup copiado! Você pode colar no WhatsApp ou Drive.' }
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
      setFeedback({ tipo: 'ok', msg: 'Backup completo restaurado com sucesso!' });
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
        `Sincronização concluída (${resumo.tipo}): ` +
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
      setFeedback({ tipo: 'err', msg: 'Falha ao processar pacote de sincronização.' });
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

  const salvarByob = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateState((prev) => ({
      ...prev,
      byobSync: {
        provider: byobUrl.trim() && byobKey.trim() ? 'supabase' : 'none',
        url: byobUrl.trim(),
        anonKey: byobKey.trim(),
        lastSyncAt: prev.byobSync?.lastSyncAt,
      },
    }));
    setFeedback({ tipo: 'ok', msg: 'Configuração BYOB salva localmente.' });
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

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-gutter-lg">
      {feedback && (
        <div
          className={`p-gutter-md rounded-md font-label text-label-md ${
            feedback.tipo === 'ok'
              ? 'bg-success-container text-on-success-container'
              : 'bg-error-container text-on-error-container'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* Sincronização LWW por Micro-Pacotes de Domingo */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <span className="w-10 h-10 rounded-full bg-success-container text-on-success-container flex items-center justify-center">
            <GitMerge className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Sincronizar Chamada de Domingo (Sem Conflito)
            </h2>
            <p className="font-body text-label-md text-on-surface-variant">
              Importe o arquivo <code>chamada-*.json</code> exportado do celular do professor. Mescla por UUID v4 + data mais recente sem duplicar nem apagar outros dados.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-gutter-sm">
          <button
            type="button"
            onClick={() => syncInputRef.current?.click()}
            className="min-h-12 px-gutter-lg rounded bg-success text-white font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm"
          >
            <GitMerge className="w-5 h-5" /> Importar Arquivo (.json)
          </button>

          <button
            type="button"
            onClick={() => setShowColarSync((v) => !v)}
            className="min-h-12 px-gutter-lg rounded border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md inline-flex items-center justify-center gap-gutter-sm hover:bg-surface-container"
          >
            {showColarSync ? 'Ocultar campo' : 'Colar texto JSON'}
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
          <form onSubmit={handleMergeColado} className="flex flex-col gap-gutter-sm">
            <textarea
              rows={5}
              value={textoPacote}
              onChange={(e) => setTextoPacote(e.target.value)}
              placeholder='Cole aqui o conteúdo JSON copiado do WhatsApp...'
              className="w-full rounded border border-outline-variant bg-surface-container-lowest p-gutter-sm font-mono text-label-sm"
            />
            <button
              type="submit"
              className="min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-md self-end"
            >
              Mesclar Agora
            </button>
          </form>
        )}
      </section>

      {/* Backup Completo */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <h2 className="font-headline text-headline-md text-on-surface">
          Backup Completo (.JSON)
        </h2>
        <p className="font-body text-body-md text-on-surface-variant">
          Seus dados ficam salvos 100% offline neste dispositivo (SQLite/IndexedDB). Exporte regularmente um arquivo <code>.json</code> para guardar no Google Drive ou enviar no WhatsApp.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="min-h-12 px-gutter-md rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center justify-center gap-gutter-xs"
          >
            <Download className="w-5 h-5 shrink-0" /> Exportar / Compartilhar
          </button>

          <button
            type="button"
            onClick={() => void handleCopiarBackup()}
            className="min-h-12 px-gutter-md rounded border border-primary text-primary font-label text-label-md inline-flex items-center justify-center gap-gutter-xs hover:bg-primary-container/25"
          >
            <Copy className="w-4 h-4 shrink-0" /> Copiar JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-12 px-gutter-md rounded border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md inline-flex items-center justify-center gap-gutter-xs hover:bg-surface-container"
          >
            <Upload className="w-5 h-5 shrink-0" /> Restaurar (.json)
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

      {/* Página Pública */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <span className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center">
            <QrCode className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Página Pública de Pedidos (QR Code)
            </h2>
            <p className="font-body text-label-md text-on-surface-variant">
              Página leve gerada em <code>public.html</code> para hospedar no GitHub Pages ou Vercel.
            </p>
          </div>
        </div>

        <a
          href={publicPageHref}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-11 px-gutter-lg rounded border border-primary text-primary font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm self-start hover:bg-primary-container/30"
        >
          <ExternalLink className="w-4 h-4" /> Testar Página Pública com Catálogo Atual
        </a>
      </section>

      {/* BYOB Opcional */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <Cloud className="w-5 h-5 text-on-surface-variant" />
            <div>
              <h2 className="font-headline text-title-md text-on-surface">
                Conexão Nuvem BYOB (Opcional — Supabase)
              </h2>
              <p className="font-body text-label-sm text-on-surface-variant">
                Traga seu próprio banco gratuito caso queira configurar sincronização futura na nuvem.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowByob((v) => !v)}
            className="min-h-10 px-3 rounded border border-outline-variant font-label text-label-sm"
          >
            {showByob ? 'Ocultar' : 'Configurar'}
          </button>
        </div>

        {showByob && (
          <form onSubmit={salvarByob} className="flex flex-col gap-gutter-sm pt-gutter-xs border-t border-outline-variant">
            <input
              type="url"
              value={byobUrl}
              onChange={(e) => setByobUrl(e.target.value)}
              placeholder="URL do Projeto Supabase (https://xxx.supabase.co)"
              className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-mono text-label-md"
            />
            <input
              type="text"
              value={byobKey}
              onChange={(e) => setByobKey(e.target.value)}
              placeholder="Anon / Public Key"
              className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-mono text-label-md"
            />
            <button
              type="submit"
              className="min-h-11 px-gutter-md rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-gutter-xs self-end"
            >
              <Save className="w-4 h-4" /> Salvar Credenciais
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
