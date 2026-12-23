import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import {
  ALLOWED_ROUTES_BY_PROFILE,
  AppShell,
  itensDaAbaMais,
  PROFILE_LABEL,
  type AppRoute,
} from './components/AppShell.tsx';
import { isNotDeleted } from './domain/business.ts';
import { InviteAcceptModal } from './components/InviteAcceptModal.tsx';
import type { ConviteEquipePayload } from './domain/invite.ts';
import {
  concluirLoginGoogleDrive,
  isTauriRuntime,
  liberarBackupAutomatico,
  restaurarBackupDoGoogleDrive,
  salvarBackupNoGoogleDrive,
} from './domain/googleDrive.ts';
import logoUrl from './assets/openebd_mark.png';
import { avancarHistorico, definirVoltarRota } from './utils/voltar.ts';
import { avisarPronto } from './utils/android.ts';
import { InitialSetupPage } from './pages/InitialSetupPage.tsx';
import { WelcomeProfilePage, type PerfilAcesso } from './pages/WelcomeProfilePage.tsx';

// Cada tela é carregada ao ser aberta, para o app abrir mais rápido.
const OverviewPage = lazy(() =>
  import('./pages/OverviewPage.tsx').then((m) => ({ default: m.OverviewPage })),
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage.tsx').then((m) => ({ default: m.DashboardPage })),
);
const NovoPedidoPage = lazy(() =>
  import('./pages/NovoPedidoPage.tsx').then((m) => ({ default: m.NovoPedidoPage })),
);
const ChamadaPage = lazy(() =>
  import('./pages/ChamadaPage.tsx').then((m) => ({ default: m.ChamadaPage })),
);
const PessoasPage = lazy(() =>
  import('./pages/PessoasPage.tsx').then((m) => ({ default: m.PessoasPage })),
);
const FinanceiroPage = lazy(() =>
  import('./pages/FinanceiroPage.tsx').then((m) => ({ default: m.FinanceiroPage })),
);
const ConfiguracaoPage = lazy(() =>
  import('./pages/ConfiguracaoPage.tsx').then((m) => ({ default: m.ConfiguracaoPage })),
);
const BackupPage = lazy(() =>
  import('./pages/BackupPage.tsx').then((m) => ({ default: m.BackupPage })),
);
const MaisPage = lazy(() =>
  import('./pages/MaisPage.tsx').then((m) => ({ default: m.MaisPage })),
);

const PROFILE_STORAGE_KEY = 'openebd_perfil_lembrado';
const PROF_CLASSE_STORAGE_KEY = 'openebd_professor_classe_id';

function readSavedProfile(): PerfilAcesso | null {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw === 'membro' || raw === 'professor' || raw === 'secretaria') return raw;
  } catch {
    // ignore
  }
  return null;
}

function readSavedProfessorClasse(): string | null {
  try {
    return localStorage.getItem(PROF_CLASSE_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

function defaultRouteFor(perfil: PerfilAcesso): AppRoute {
  if (perfil === 'membro') return 'novo-pedido';
  if (perfil === 'professor') return 'chamada';
  return 'inicio';
}

function MainRouter() {
  const { state, loading, updateState } = useApp();
  const savedProfile = readSavedProfile();
  const [perfil, setPerfil] = useState<PerfilAcesso>(savedProfile ?? 'secretaria');
  const [professorClasseId, setProfessorClasseId] = useState<string | null>(() =>
    savedProfile === 'professor' ? readSavedProfessorClasse() : null,
  );
  const [showWelcome, setShowWelcome] = useState<boolean>(savedProfile === null);
  const [route, setRoute] = useState<AppRoute>(
    savedProfile ? defaultRouteFor(savedProfile) : 'inicio',
  );
  const [historico, setHistorico] = useState<AppRoute[]>([]);
  const rolagens = useRef(new Map<AppRoute, number>());
  const rolagemAlvo = useRef(0);
  const [linkConvite, setLinkConvite] = useState<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const routeRef = useRef(route);
  routeRef.current = route;

  const voltarTela = useCallback(() => {
    const anterior = historico.at(-1);
    if (!anterior) return;
    rolagemAlvo.current = rolagens.current.get(anterior) ?? 0;
    setHistorico(historico.slice(0, -1));
    setRoute(anterior);
  }, [historico]);

  useEffect(() => {
    if (!loading) avisarPronto();
  }, [loading]);

  const podeVoltar = historico.length > 0 && !showWelcome;
  useEffect(() => {
    definirVoltarRota(podeVoltar ? voltarTela : null);
    return () => definirVoltarRota(null);
  }, [podeVoltar, voltarTela]);

  // Tela nova começa no topo; ao voltar, retoma onde a pessoa estava.
  useLayoutEffect(() => {
    window.scrollTo(0, rolagemAlvo.current);
    rolagemAlvo.current = 0;
  }, [route]);

  const handleSelectProfile = useCallback(
    (
      nextPerfil: PerfilAcesso,
      rotaInicial: AppRoute,
      lembrar: boolean,
      classeId?: string | null,
    ) => {
      const profCls = nextPerfil === 'professor' ? (classeId ?? null) : null;
      try {
        if (lembrar) {
          localStorage.setItem(PROFILE_STORAGE_KEY, nextPerfil);
          if (profCls) {
            localStorage.setItem(PROF_CLASSE_STORAGE_KEY, profCls);
          } else {
            localStorage.removeItem(PROF_CLASSE_STORAGE_KEY);
          }
        } else {
          localStorage.removeItem(PROFILE_STORAGE_KEY);
          localStorage.removeItem(PROF_CLASSE_STORAGE_KEY);
        }
      } catch {
        // ignore
      }
      setPerfil(nextPerfil);
      setProfessorClasseId(profCls);
      setRoute(rotaInicial);
      setHistorico([]);
      setShowWelcome(false);
    },
    [],
  );

  const handleAcceptInvite = useCallback(
    (convite: ConviteEquipePayload) => {
      const nextPerfil: PerfilAcesso =
        convite.cargo === 'secretaria' ? 'secretaria' : 'professor';
      const nextRoute: AppRoute = defaultRouteFor(nextPerfil);
      handleSelectProfile(nextPerfil, nextRoute, true, convite.classeId ?? null);
    },
    [handleSelectProfile],
  );

  // Listener global de Deep Link (openebd://auth/callback, dev.openebd.app:/oauth2redirect, openebd://convite) e callback OAuth na Web
  useEffect(() => {
    const processarUrlExterna = async (rawUrl: string) => {
      if (!rawUrl) return;
      if (rawUrl.includes('code=') || rawUrl.includes('error=')) {
        if (rawUrl.includes('error=') && !rawUrl.includes('code=')) {
          window.dispatchEvent(
            new CustomEvent('openebd:gdrive-error', {
              detail: 'Login no Google cancelado ou negado pelo usuário.',
            }),
          );
          return;
        }
        const res = await concluirLoginGoogleDrive(rawUrl);
        if (res.success) {
          window.dispatchEvent(new CustomEvent('openebd:gdrive-updated'));
          const temDadosLocais =
            stateRef.current.trimestres.filter(isNotDeleted).length > 0;
          if (res.auth.aguardandoDecisao && temDadosLocais) {
            // Já há um backup na conta: a tela de Backup pergunta se restaura ou substitui.
            if (routeRef.current === 'inicio') {
              setRoute('backup');
              setHistorico(['inicio']);
            }
          } else if (temDadosLocais) {
            void salvarBackupNoGoogleDrive(stateRef.current).then((bRes) => {
              if (!bRes.success) {
                window.dispatchEvent(
                  new CustomEvent('openebd:gdrive-error', { detail: bRes.error }),
                );
              }
              window.dispatchEvent(new CustomEvent('openebd:gdrive-updated'));
            });
          } else {
            const restored = await restaurarBackupDoGoogleDrive();
            if (restored.success) {
              await updateState(() => restored.state);
              liberarBackupAutomatico();
              window.dispatchEvent(new CustomEvent('openebd:gdrive-updated'));
            }
          }
        } else {
          window.dispatchEvent(
            new CustomEvent('openebd:gdrive-error', { detail: res.error }),
          );
        }
        return;
      }
      if (rawUrl.includes('openebd://convite')) {
        setLinkConvite(rawUrl);
      }
    };

    // Web OAuth callback (?code=... na barra de endereço)
    if (typeof window !== 'undefined' && window.location.search.includes('code=')) {
      const fullUrl = window.location.href;
      window.history.replaceState({}, document.title, window.location.pathname);
      void processarUrlExterna(fullUrl);
    }

    if (!isTauriRuntime()) return;

    let unlistenDeepLink: (() => void) | undefined;
    let unlistenOAuth: (() => void) | undefined;

    void import('@tauri-apps/api/event')
      .then(async ({ listen }) => {
        unlistenOAuth = await listen<string>('oauth-callback', (event) => {
          void processarUrlExterna(event.payload);
        });
      })
      .catch(() => {
        // Evento indisponível fora do Tauri
      });

    void import('@tauri-apps/plugin-deep-link')
      .then(async ({ getCurrent, onOpenUrl }) => {
        const initial = await getCurrent();
        if (initial && initial.length > 0) {
          for (const u of initial) {
            await processarUrlExterna(u);
          }
        }
        unlistenDeepLink = await onOpenUrl((urls) => {
          for (const u of urls) {
            void processarUrlExterna(u);
          }
        });
      })
      .catch(() => {
        // Plugin indisponível fora do runtime Tauri
      });

    return () => {
      if (unlistenDeepLink) unlistenDeepLink();
      if (unlistenOAuth) unlistenOAuth();
    };
  }, [updateState]);

  // Links podem vir de qualquer site ou mensagem: nada é sincronizado antes da confirmação.
  const modalConvite = linkConvite && !loading && (
    <InviteAcceptModal
      key={linkConvite}
      textoInicial={linkConvite}
      onClose={() => setLinkConvite(null)}
      onAccepted={(convite) => {
        setLinkConvite(null);
        handleAcceptInvite(convite);
      }}
    />
  );

  if (loading) {
    return (
      <div
        role="status"
        aria-label="Carregando OpenEBD"
        className="min-h-dvh flex items-center justify-center bg-surface"
      >
        <img src={logoUrl} alt="" className="w-24 h-24 rounded-3xl" />
      </div>
    );
  }

  const semTrimestres = state.trimestres.filter(isNotDeleted).length === 0;
  if (semTrimestres) {
    return (
      <>
        {modalConvite}
        <InitialSetupPage
          onFinish={() => {
            setPerfil('secretaria');
            setProfessorClasseId(null);
            setRoute('inicio');
            setHistorico([]);
            setShowWelcome(false);
          }}
          onAcceptInvite={handleAcceptInvite}
        />
      </>
    );
  }

  const handleSwitchProfile = () => {
    try {
      localStorage.removeItem(PROFILE_STORAGE_KEY);
      localStorage.removeItem(PROF_CLASSE_STORAGE_KEY);
    } catch {
      // ignore
    }
    setProfessorClasseId(null);
    setShowWelcome(true);
  };

  if (showWelcome) {
    return (
      <>
        {modalConvite}
        <WelcomeProfilePage
          onSelectProfile={handleSelectProfile}
          onAcceptInvite={handleAcceptInvite}
        />
      </>
    );
  }

  const lockedClasseId = perfil === 'professor' ? professorClasseId : null;
  const professorClasseNome = lockedClasseId
    ? state.classes.find((c) => c.id === lockedClasseId && isNotDeleted(c))?.nome
    : undefined;

  const handleNavigate = (nextRoute: AppRoute) => {
    const allowed = ALLOWED_ROUTES_BY_PROFILE[perfil];
    const safeRoute = allowed.includes(nextRoute) ? nextRoute : defaultRouteFor(perfil);
    if (safeRoute === route) {
      // Tocar de novo na aba atual leva ao topo, como nos apps do sistema.
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    rolagens.current.set(route, window.scrollY);
    setHistorico(avancarHistorico(historico, route, safeRoute, defaultRouteFor(perfil)));
    setRoute(safeRoute);
  };

  return (
    <AppShell
      route={route}
      perfil={perfil}
      professorClasseNome={professorClasseNome}
      onNavigate={handleNavigate}
      onSwitchProfile={handleSwitchProfile}
      onVoltar={podeVoltar ? voltarTela : undefined}
    >
      {modalConvite}
      <Suspense
        fallback={
          <p role="status" className="py-10 text-center font-body text-body-md text-on-surface-variant">
            Carregando...
          </p>
        }
      >
      <div key={route} className="tela-entra">
      {route === 'inicio' && <OverviewPage onNavigate={handleNavigate} />}
      {route === 'dashboard' && <DashboardPage onNavigate={handleNavigate} />}
      {route === 'novo-pedido' && (
        <NovoPedidoPage
          onNavigate={handleNavigate}
        />
      )}
      {route === 'chamada' && (
        <ChamadaPage
          onNavigate={handleNavigate}
          lockedClasseId={lockedClasseId}
          perfil={perfil}
        />
      )}
      {route === 'pessoas' && (
        <PessoasPage
          lockedClasseId={lockedClasseId}
        />
      )}
      {route === 'financeiro' && <FinanceiroPage />}
      {route === 'configuracao' && <ConfiguracaoPage />}
      {route === 'backup' && <BackupPage perfil={perfil} />}
      {route === 'mais' && (
        <MaisPage
          itens={itensDaAbaMais(perfil)}
          perfilNome={
            professorClasseNome ? `Professor · ${professorClasseNome}` : PROFILE_LABEL[perfil]
          }
          onNavigate={handleNavigate}
          onSwitchProfile={handleSwitchProfile}
        />
      )}
      </div>
      </Suspense>
    </AppShell>
  );
}

export function App() {
  return (
    <AppProvider>
      <MainRouter />
    </AppProvider>
  );
}

export default App;
