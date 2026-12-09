import { useCallback, useEffect, useRef, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import {
  ALLOWED_ROUTES_BY_PROFILE,
  AppShell,
  type AppRoute,
} from './components/AppShell.tsx';
import { isNotDeleted } from './domain/business.ts';
import { decodificarConvite, type ConviteEquipePayload } from './domain/invite.ts';
import {
  concluirLoginGoogleDrive,
  isTauriRuntime,
  restaurarBackupDoGoogleDrive,
  salvarBackupNoGoogleDrive,
} from './domain/googleDrive.ts';
import { sincronizarComTurso } from './domain/turso.ts';
import { saveAppState } from './storage/db.ts';
import { InitialSetupPage } from './pages/InitialSetupPage.tsx';
import { WelcomeProfilePage, type PerfilAcesso } from './pages/WelcomeProfilePage.tsx';
import { OverviewPage } from './pages/OverviewPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { NovoPedidoPage } from './pages/NovoPedidoPage.tsx';
import { ChamadaPage } from './pages/ChamadaPage.tsx';
import { PessoasPage } from './pages/PessoasPage.tsx';
import { FinanceiroPage } from './pages/FinanceiroPage.tsx';
import { ConfiguracaoPage } from './pages/ConfiguracaoPage.tsx';
import { BackupPage } from './pages/BackupPage.tsx';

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
  const [preselectedResponsavelId, setPreselectedResponsavelId] = useState<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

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
          if (temDadosLocais) {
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
              await saveAppState(restored.state);
              await updateState(() => restored.state);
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
        const decoded = decodificarConvite(rawUrl);
        if (!decoded.success) return;
        const convite = decoded.convite;
        if (convite.tursoUrl && convite.tursoToken) {
          const synced = await sincronizarComTurso(
            stateRef.current,
            convite.tursoUrl,
            convite.tursoToken,
          );
          if (synced.success) {
            await saveAppState(synced.state);
            await updateState(() => synced.state);
          }
        }
        handleAcceptInvite(convite);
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
  }, [handleAcceptInvite, updateState]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface text-on-surface-variant font-body text-body-lg">
        Carregando OpenEBD...
      </div>
    );
  }

  const semTrimestres = state.trimestres.filter(isNotDeleted).length === 0;
  if (semTrimestres) {
    return (
      <InitialSetupPage
        onFinish={() => {
          setPerfil('secretaria');
          setProfessorClasseId(null);
          setRoute('inicio');
          setShowWelcome(false);
        }}
        onAcceptInvite={handleAcceptInvite}
      />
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
      <WelcomeProfilePage
        onSelectProfile={handleSelectProfile}
        onAcceptInvite={handleAcceptInvite}
      />
    );
  }

  const lockedClasseId = perfil === 'professor' ? professorClasseId : null;
  const professorClasseNome = lockedClasseId
    ? state.classes.find((c) => c.id === lockedClasseId && isNotDeleted(c))?.nome
    : undefined;

  const handleNavigate = (nextRoute: AppRoute) => {
    const allowed = ALLOWED_ROUTES_BY_PROFILE[perfil];
    const safeRoute = allowed.includes(nextRoute) ? nextRoute : defaultRouteFor(perfil);
    if (safeRoute !== 'novo-pedido') {
      setPreselectedResponsavelId(null);
    }
    setRoute(safeRoute);
  };

  const handlePedirParaPessoa = (pessoaId: string) => {
    setPreselectedResponsavelId(pessoaId);
    setRoute('novo-pedido');
  };

  return (
    <AppShell
      route={route}
      perfil={perfil}
      professorClasseNome={professorClasseNome}
      onNavigate={handleNavigate}
      onSwitchProfile={handleSwitchProfile}
    >
      {route === 'inicio' && <OverviewPage onNavigate={handleNavigate} />}
      {route === 'dashboard' && <DashboardPage onNavigate={handleNavigate} />}
      {route === 'novo-pedido' && (
        <NovoPedidoPage
          onNavigate={handleNavigate}
          preselectedResponsavelId={preselectedResponsavelId}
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
          onPedirRevistas={handlePedirParaPessoa}
          lockedClasseId={lockedClasseId}
        />
      )}
      {route === 'financeiro' && <FinanceiroPage />}
      {route === 'configuracao' && <ConfiguracaoPage onNavigate={handleNavigate} />}
      {route === 'backup' && <BackupPage perfil={perfil} />}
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
