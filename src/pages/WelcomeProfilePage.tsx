import { useEffect, useState } from 'react';
import {
  ChevronRight,
  ClipboardCheck,
  KeyRound,
  Lock,
  Moon,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from 'lucide-react';
import logoMarkUrl from '../assets/openebd_mark.png';
import { diasAteDataLimite, formatDataBR, isNotDeleted } from '../domain/business.ts';
import type { ConviteEquipePayload } from '../domain/invite.ts';
import { InviteAcceptModal } from '../components/InviteAcceptModal.tsx';
import {
  getStoredTheme,
  resolveEffectiveTheme,
  toggleLightDark,
} from '../utils/theme.ts';
import { APP_VERSION } from '../utils/updater.ts';
import { useApp } from '../context/AppContext.tsx';
import { useCamadaVoltar } from '../utils/voltar.ts';
import type { AppRoute } from '../components/AppShell.tsx';

export type PerfilAcesso = 'membro' | 'professor' | 'secretaria';

export function WelcomeProfilePage({
  onSelectProfile,
  onAcceptInvite,
}: {
  onSelectProfile: (
    perfil: PerfilAcesso,
    rotaInicial: AppRoute,
    lembrar: boolean,
    professorClasseId?: string | null,
  ) => void;
  onAcceptInvite: (convite: ConviteEquipePayload) => void;
}) {
  const { state, trimestreAtivo, carregarDadosExemplo } = useApp();
  const [lembrar, setLembrar] = useState(true);
  const [showClassePicker, setShowClassePicker] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [temaEfetivo, setTemaEfetivo] = useState<'light' | 'dark'>(() =>
    resolveEffectiveTheme(getStoredTheme()),
  );

  useEffect(() => {
    const onTheme = () => setTemaEfetivo(resolveEffectiveTheme(getStoredTheme()));
    window.addEventListener('openebd:theme-changed', onTheme);
    return () => window.removeEventListener('openebd:theme-changed', onTheme);
  }, []);
  const [pinModal, setPinModal] = useState<{
    perfil: PerfilAcesso;
    rota: AppRoute;
    pinEsperado: string;
    titulo: string;
  } | null>(null);
  const [pinDigitado, setPinDigitado] = useState('');
  useCamadaVoltar(showClassePicker, () => setShowClassePicker(false));
  useCamadaVoltar(pinModal !== null, () => setPinModal(null));
  const [pinErro, setPinErro] = useState(false);

  const classesAtivas = state.classes.filter((c) => isNotDeleted(c) && c.ativo);

  const finalizarEntrada = (perfil: PerfilAcesso, rota: AppRoute) => {
    if (perfil === 'professor' && classesAtivas.length > 0) {
      setShowClassePicker(true);
      return;
    }
    onSelectProfile(perfil, rota, lembrar, null);
  };

  const tentarEntrar = (perfil: PerfilAcesso, rota: AppRoute) => {
    const pinEsperado =
      perfil === 'secretaria'
        ? state.igreja.pinSecretaria
        : perfil === 'professor'
          ? state.igreja.pinProfessores
          : undefined;

    if (pinEsperado && pinEsperado.length === 4) {
      setPinDigitado('');
      setPinErro(false);
      setPinModal({
        perfil,
        rota,
        pinEsperado,
        titulo: perfil === 'secretaria' ? 'PIN da Secretaria' : 'PIN dos Professores',
      });
      return;
    }

    finalizarEntrada(perfil, rota);
  };

  const validarPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinModal) return;
    if (pinDigitado === pinModal.pinEsperado) {
      const { perfil, rota } = pinModal;
      setPinModal(null);
      finalizarEntrada(perfil, rota);
    } else {
      setPinErro(true);
      setPinDigitado('');
    }
  };

  const diasRestantes = trimestreAtivo ? diasAteDataLimite(trimestreAtivo.dataLimitePedido) : null;
  const semDados = state.trimestres.length === 0;

  return (
    <main className="min-h-dvh bg-surface text-on-surface flex flex-col items-center justify-center px-4 pt-10 borda-sistema md:px-8 relative">
      <button
        type="button"
        onClick={() => setTemaEfetivo(toggleLightDark())}
        aria-label={temaEfetivo === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
        className="fixed top-4 right-4 min-h-10 min-w-10 rounded-full bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors"
      >
        {temaEfetivo === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <div className="w-full max-w-xl mx-auto flex flex-col items-center gap-8">
        {/* Cabeçalho Centralizado (fiel ao Stitch) */}
        <header className="flex flex-col items-center text-center gap-3">
          <img
            src={logoMarkUrl}
            alt="Logo OpenEBD"
            className="w-16 h-16 rounded-2xl object-contain border border-outline-variant bg-white shadow-xs"
          />

          <div className="space-y-1">
            <h1 className="font-display text-display-md-mobile md:text-display-lg text-on-surface">
              OpenEBD
            </h1>
            <p className="font-body text-body-lg text-on-surface-variant tabular-nums">
              {state.igreja.nome || 'Escola Bíblica Dominical'}
              {trimestreAtivo ? ` • ${trimestreAtivo.nome}` : ''}
            </p>
          </div>

          {/* Soft Status Pill */}
          <div
            role="status"
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-surface-container-lowest border border-outline-variant"
          >
            <span
              className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                trimestreAtivo?.finalizado
                  ? 'bg-success'
                  : diasRestantes !== null && diasRestantes < 0
                    ? 'bg-error'
                    : diasRestantes !== null && diasRestantes <= 7
                      ? 'bg-warning'
                      : 'bg-apple-blue'
              }`}
            />
            <span className="font-label text-label-md text-on-surface tabular-nums">
              {!trimestreAtivo
                ? 'Pronto para configurar o primeiro trimestre'
                : trimestreAtivo.finalizado
                  ? `${trimestreAtivo.nome} finalizado`
                  : diasRestantes !== null && diasRestantes < 0
                    ? `Prazo encerrado em ${formatDataBR(trimestreAtivo.dataLimitePedido)}`
                    : `Pedidos abertos até ${formatDataBR(trimestreAtivo.dataLimitePedido)}`}
            </span>
          </div>
        </header>

        {/* 3 Cards de Perfil (Apple Inset Grouped Style) */}
        <section aria-label="Selecionar perfil de acesso" className="w-full flex flex-col gap-3">
          <button
            type="button"
            onClick={() => tentarEntrar('membro', 'novo-pedido')}
            className="group flex items-center justify-between gap-4 w-full rounded-2xl bg-surface-container-lowest border border-outline-variant px-6 py-5 text-left transition-colors duration-state-change hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue"
          >
            <div className="flex items-center gap-4 min-w-0">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-primary-container text-primary shrink-0">
                <ShoppingBag className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex flex-col gap-0.5">
                <span className="font-title text-title-md text-on-surface">
                  Pedir Revistas
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Para alunos e famílias reservarem suas revistas sem precisar de senha
                </span>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-on-surface-variant shrink-0 group-hover:text-on-surface transition-colors" />
          </button>

          <button
            type="button"
            onClick={() => tentarEntrar('professor', 'chamada')}
            className="group flex items-center justify-between gap-4 w-full rounded-2xl bg-surface-container-lowest border border-outline-variant px-6 py-5 text-left transition-colors duration-state-change hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue"
          >
            <div className="flex items-center gap-4 min-w-0">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-success-container text-on-success-container shrink-0">
                <ClipboardCheck className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex flex-col gap-0.5">
                <span className="font-title text-title-md text-on-surface">
                  Área do Professor
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Chamada dominical, falta justificada, visitantes e entrega de revistas
                </span>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-on-surface-variant shrink-0 group-hover:text-on-surface transition-colors" />
          </button>

          <button
            type="button"
            onClick={() => tentarEntrar('secretaria', 'inicio')}
            className="group flex items-center justify-between gap-4 w-full rounded-2xl bg-surface-container-lowest border border-outline-variant px-6 py-5 text-left transition-colors duration-state-change hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue"
          >
            <div className="flex items-center gap-4 min-w-0">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-surface-container-high text-on-surface shrink-0">
                <SlidersHorizontal className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex flex-col gap-0.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="font-title text-title-md text-on-surface">
                    Secretaria & Gestão
                  </span>
                  <Lock className="w-3.5 h-3.5 text-on-surface-variant" />
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Controle financeiro, catálogo CBAD, compra na livraria e ajustes
                </span>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-on-surface-variant shrink-0 group-hover:text-on-surface transition-colors" />
          </button>
        </section>

        {/* Rodapé com Toggle Lembrar Perfil + Dados de Exemplo */}
        <footer className="w-full flex flex-col items-center gap-4 pt-1">
          <div className="flex items-center justify-between gap-4 w-full max-w-sm px-4 py-2 rounded-full bg-surface-container-lowest border border-outline-variant">
            <label
              htmlFor="remember-profile-toggle"
              className="font-body text-body-sm text-on-surface cursor-pointer select-none pl-1"
            >
              Lembrar meu perfil neste dispositivo
            </label>
            <button
              id="remember-profile-toggle"
              type="button"
              role="switch"
              aria-checked={lembrar}
              onClick={() => setLembrar((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                lembrar ? 'bg-apple-blue' : 'bg-surface-container-highest'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                  lembrar ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowInviteModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-outline-variant bg-surface-container-lowest text-label-md font-label text-primary hover:bg-primary-container/50 transition-colors"
          >
            <KeyRound className="w-4 h-4" />
            Entrar com Convite da Secretaria
          </button>

          {semDados && (
            <button
              type="button"
              onClick={async () => {
                await carregarDadosExemplo();
                onSelectProfile('secretaria', 'inicio', lembrar, null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-label-md font-label text-primary hover:bg-primary-container/60 transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              Testar agora com dados de exemplo
            </button>
          )}

          <p className="font-body text-label-sm text-outline">
            OpenEBD v{APP_VERSION} • 100% Offline & Open Source (MIT)
          </p>
        </footer>
      </div>

      {/* Modal de Seleção de Classe do Professor */}
      {showClassePicker && (
        <div
          className="janela-fundo fixed inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-[2px] px-4"
          onClick={() => setShowClassePicker(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-surface-container-lowest border border-outline-variant p-6 flex flex-col gap-4 shadow-sm max-h-[80vh]"
          >
            <div className="space-y-1">
              <h2 className="font-headline text-headline-md text-on-surface">
                Qual é a sua classe?
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Você verá apenas os alunos, chamadas e alertas da turma selecionada.
              </p>
            </div>

            <div className="overflow-y-auto divide-y divide-outline-variant border border-outline-variant rounded-xl">
              {classesAtivas.map((cls) => (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => {
                    setShowClassePicker(false);
                    onSelectProfile('professor', 'chamada', lembrar, cls.id);
                  }}
                  className="w-full px-4 py-3 text-left flex items-center justify-between hover:bg-surface-container-low transition-colors"
                >
                  <div>
                    <p className="font-title text-title-md text-on-surface">{cls.nome}</p>
                    {cls.faixaEtaria && (
                      <p className="font-body text-label-sm text-on-surface-variant">
                        {cls.faixaEtaria}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-outline" />
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowClassePicker(false)}
              className="min-h-10 rounded-full border border-outline-variant font-label text-label-md text-on-surface-variant"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Modal de PIN (4 dígitos) */}
      {pinModal && (
        <div
          className="janela-fundo fixed inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-[2px] px-4"
          onClick={() => setPinModal(null)}
        >
          <form
            onSubmit={validarPin}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-surface-container-lowest border border-outline-variant p-6 flex flex-col gap-4 shadow-sm"
          >
            <div className="text-center space-y-1">
              <h2 className="font-headline text-headline-md text-on-surface">
                {pinModal.titulo}
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Digite o código de 4 dígitos para continuar.
              </p>
            </div>

            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={pinDigitado}
              onChange={(e) => {
                setPinErro(false);
                setPinDigitado(e.target.value.replace(/\D/g, '').slice(0, 4));
              }}
              placeholder="••••"
              className="w-full min-h-12 px-4 rounded-xl border border-outline-variant bg-surface-container-low text-center font-mono text-headline-md tracking-[0.5em] focus:border-apple-blue focus:outline-none"
            />

            {pinErro && (
              <p className="text-center font-label text-label-md text-error">
                PIN incorreto. Tente novamente.
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPinModal(null)}
                className="flex-1 min-h-10 rounded-full border border-outline-variant font-label text-label-md"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={pinDigitado.length < 4}
                className="flex-1 min-h-10 rounded-full bg-primary text-on-primary font-label text-label-md disabled:opacity-50"
              >
                Entrar
              </button>
            </div>
          </form>
        </div>
      )}
      {showInviteModal && (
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
