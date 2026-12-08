import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Calculator,
  ChevronsUpDown,
  ClipboardCheck,
  Download,
  Home,
  Moon,
  PlusCircle,
  ReceiptText,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Users,
  X,
} from 'lucide-react';
import logoUrl from '../assets/openebd_logo.png';
import { diasAteDataLimite, formatDataBR, isNotDeleted } from '../domain/business.ts';
import {
  getStoredTheme,
  resolveEffectiveTheme,
  toggleLightDark,
} from '../utils/theme.ts';
import { openExternalUrl } from '../utils/platform.ts';
import {
  dispensarVersao,
  verificarAtualizacaoOpenEBD,
  type UpdateInfo,
} from '../utils/updater.ts';
import { useApp } from '../context/AppContext.tsx';
import type { PerfilAcesso } from '../pages/WelcomeProfilePage.tsx';

export type AppRoute =
  | 'inicio'
  | 'dashboard'
  | 'novo-pedido'
  | 'chamada'
  | 'pessoas'
  | 'financeiro'
  | 'configuracao'
  | 'backup';

export const ALLOWED_ROUTES_BY_PROFILE: Record<PerfilAcesso, AppRoute[]> = {
  membro: ['novo-pedido'],
  professor: ['chamada', 'pessoas', 'novo-pedido', 'backup'],
  secretaria: [
    'inicio',
    'dashboard',
    'chamada',
    'pessoas',
    'novo-pedido',
    'financeiro',
    'configuracao',
    'backup',
  ],
};

const PROFILE_LABEL: Record<PerfilAcesso, string> = {
  membro: 'Modo Pedido',
  professor: 'Área do Professor',
  secretaria: 'Secretaria & Gestão',
};

interface NavItem {
  id: AppRoute;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  showInMobileBar?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'inicio', label: 'Início', shortLabel: 'Início', icon: Home, showInMobileBar: true },
  { id: 'dashboard', label: 'Pedidos', shortLabel: 'Pedidos', icon: ReceiptText, showInMobileBar: true },
  { id: 'chamada', label: 'Chamada', shortLabel: 'Chamada', icon: ClipboardCheck, showInMobileBar: true },
  { id: 'pessoas', label: 'Pessoas & Classes', shortLabel: 'Pessoas', icon: Users, showInMobileBar: true },
  { id: 'novo-pedido', label: 'Novo Pedido', shortLabel: 'Pedir', icon: PlusCircle, showInMobileBar: false },
  { id: 'financeiro', label: 'Livraria & Finanças', shortLabel: 'Finanças', icon: Calculator, showInMobileBar: false },
  { id: 'configuracao', label: 'Catálogo & Ajustes', shortLabel: 'Ajustes', icon: SlidersHorizontal, showInMobileBar: true },
  { id: 'backup', label: 'Equipe & Backup', shortLabel: 'Equipe', icon: ShieldCheck, showInMobileBar: false },
];

const ROUTES_WITH_DEADLINE_BANNER: ReadonlyArray<AppRoute> = [
  'inicio',
  'dashboard',
  'novo-pedido',
  'financeiro',
];

export function AppShell({
  route,
  perfil = 'secretaria',
  professorClasseNome,
  onNavigate,
  onSwitchProfile,
  children,
}: {
  route: AppRoute;
  perfil?: PerfilAcesso;
  professorClasseNome?: string;
  onNavigate: (r: AppRoute) => void;
  onSwitchProfile?: () => void;
  children: React.ReactNode;
}) {
  const { state, trimestreAtivo, updateState } = useApp();
  const [temaEfetivo, setTemaEfetivo] = useState<'light' | 'dark'>(() =>
    resolveEffectiveTheme(getStoredTheme()),
  );
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);

  useEffect(() => {
    const onTheme = () => setTemaEfetivo(resolveEffectiveTheme(getStoredTheme()));
    window.addEventListener('openebd:theme-changed', onTheme);
    return () => window.removeEventListener('openebd:theme-changed', onTheme);
  }, []);

  useEffect(() => {
    let ativo = true;
    void verificarAtualizacaoOpenEBD().then((info) => {
      if (ativo && info) setUpdateInfo(info);
    });
    return () => {
      ativo = false;
    };
  }, []);

  const handleToggleTema = () => {
    setTemaEfetivo(toggleLightDark());
  };

  const diasRestantes = trimestreAtivo ? diasAteDataLimite(trimestreAtivo.dataLimitePedido) : null;

  const allowedRoutes = ALLOWED_ROUTES_BY_PROFILE[perfil];
  const visibleNavItems = NAV_ITEMS.filter((i) => allowedRoutes.includes(i.id));

  const trimestresVisiveis = state.trimestres.filter(isNotDeleted);
  const pedidosAtivosCount = trimestreAtivo
    ? state.pedidos.filter(
        (p) =>
          p.trimestreId === trimestreAtivo.id &&
          isNotDeleted(p) &&
          p.statusPagamento !== 'Cancelado',
      ).length
    : 0;

  const handleTrocarTrimestre = (trimestreId: string) => {
    void updateState((prev) => ({
      ...prev,
      trimestres: prev.trimestres.map((t) => ({
        ...t,
        ativo: t.id === trimestreId,
        updatedAt: new Date().toISOString(),
      })),
    }));
  };

  const mobileNavItems = visibleNavItems.filter((i) => i.showInMobileBar || perfil !== 'secretaria');

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-surface text-on-surface">
      {/* Left Translucent Sidebar (240px — Apple HIG + Linear) */}
      <aside className="hidden md:flex md:flex-col md:w-60 md:shrink-0 md:fixed md:inset-y-0 bg-surface-bright/80 backdrop-blur-xl border-r border-outline-variant px-4 py-6 justify-between print:hidden">
        <div className="space-y-6">
          {/* Brand Mark */}
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={logoUrl}
                alt="Logo OpenEBD"
                className="w-7 h-7 rounded-lg object-cover border border-outline-variant shrink-0"
              />
              <span className="font-title text-title-md text-on-surface truncate">OpenEBD</span>
            </div>
            <span className="font-mono text-label-sm text-on-surface-variant">v1.0</span>
          </div>

          {/* Minimal Quarter Selector Dropdown */}
          {trimestresVisiveis.length > 0 && (
            <div className="relative">
              <label htmlFor="sidebar-quarter-select" className="sr-only">
                Selecionar trimestre
              </label>
              <select
                id="sidebar-quarter-select"
                value={trimestreAtivo?.id ?? ''}
                onChange={(e) => handleTrocarTrimestre(e.target.value)}
                className="w-full appearance-none rounded-lg bg-surface-container border border-outline-variant px-3 py-2 pr-8 font-label text-label-lg text-on-surface tabular-nums focus:border-apple-blue focus:outline-none focus:ring-2 focus:ring-apple-blue/20 cursor-pointer transition-colors"
              >
                {trimestresVisiveis.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                    {t.finalizado ? ' (Finalizado)' : ''}
                  </option>
                ))}
              </select>
              <ChevronsUpDown className="w-4 h-4 text-on-surface-variant pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>
          )}

          {/* Primary Navigation */}
          <nav aria-label="Navegação principal">
            <ul className="space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      className={`w-full min-h-10 flex items-center justify-between px-3 py-2 rounded-lg font-label text-label-lg transition-colors duration-state-change text-left ${
                        active
                          ? 'bg-primary-container text-primary'
                          : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.id === 'dashboard' && pedidosAtivosCount > 0 && (
                        <span
                          className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full font-label text-label-sm tabular-nums ${
                            active
                              ? 'bg-primary text-on-primary'
                              : 'bg-surface-container-high text-on-surface-variant'
                          }`}
                        >
                          {pedidosAtivosCount}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        {/* Subtle Church Context Footer */}
        <div className="pt-4 border-t border-outline-variant px-2 flex flex-col gap-2">
          <div className="min-w-0">
            <p className="font-label text-label-md text-on-surface truncate">
              {state.igreja.nome || 'Minha Igreja EBD'}
            </p>
            <p className="font-body text-label-sm text-on-surface-variant truncate">
              {perfil === 'professor' && professorClasseNome
                ? `Prof. • ${professorClasseNome}`
                : PROFILE_LABEL[perfil]}
            </p>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            {onSwitchProfile ? (
              <button
                type="button"
                onClick={onSwitchProfile}
                className="inline-flex items-center gap-1.5 text-label-sm font-label text-on-surface-variant hover:text-primary transition-colors"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" /> Trocar perfil
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={handleToggleTema}
              aria-label={temaEfetivo === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
              title={temaEfetivo === 'dark' ? 'Modo claro' : 'Modo escuro'}
              className="w-8 h-8 rounded-lg border border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors"
            >
              {temaEfetivo === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col md:pl-60 min-w-0">
        {/* Mobile Sticky Frosted Header */}
        <header className="md:hidden sticky top-0 z-20 flex items-center justify-between gap-2 bg-surface-bright/85 backdrop-blur-xl border-b border-outline-variant px-4 py-2.5 print:hidden">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={logoUrl}
              alt="Logo OpenEBD"
              className="w-7 h-7 rounded-lg object-cover border border-outline-variant shrink-0"
            />
            <span className="font-title text-title-md text-on-surface truncate">OpenEBD</span>
          </div>

          <div className="flex items-center gap-1.5">
            {trimestresVisiveis.length > 0 && (
              <select
                aria-label="Selecionar trimestre ativo"
                value={trimestreAtivo?.id ?? ''}
                onChange={(e) => handleTrocarTrimestre(e.target.value)}
                className="min-h-9 px-2.5 py-1 rounded-lg bg-surface-container border border-outline-variant font-label text-label-md text-on-surface max-w-[155px]"
              >
                {trimestresVisiveis.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                    {t.finalizado ? ' (Fim)' : ''}
                  </option>
                ))}
              </select>
            )}
            {perfil === 'secretaria' && (
              <button
                type="button"
                onClick={() => onNavigate('financeiro')}
                aria-label="Livraria e Finanças"
                className={`min-h-9 min-w-9 rounded-lg border flex items-center justify-center ${
                  route === 'financeiro'
                    ? 'bg-primary-container border-primary text-primary'
                    : 'border-outline-variant text-on-surface-variant'
                }`}
              >
                <Calculator className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('backup')}
              aria-label="Equipe e Backup"
              className={`min-h-9 min-w-9 rounded-lg border flex items-center justify-center ${
                route === 'backup'
                  ? 'bg-primary-container border-primary text-primary'
                  : 'border-outline-variant text-on-surface-variant'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToggleTema}
              aria-label={temaEfetivo === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
              className="min-h-9 min-w-9 rounded-lg border border-outline-variant text-on-surface-variant flex items-center justify-center"
            >
              {temaEfetivo === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
            {onSwitchProfile && (
              <button
                type="button"
                onClick={onSwitchProfile}
                aria-label="Trocar perfil"
                className="min-h-9 min-w-9 rounded-lg border border-outline-variant text-on-surface-variant flex items-center justify-center"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace (Centered max-w-4xl Reading Column) */}
        <main className="flex-1 min-w-0 px-4 py-6 md:px-8 md:py-8 pb-24 md:pb-10">
          <div className="max-w-4xl mx-auto flex flex-col gap-6">
            {/* Banner discreto de Nova Versão Disponível (GitHub Releases) */}
            {updateInfo && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary-container/60 border border-primary/40 px-4 py-3 print:hidden">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Download className="w-4 h-4 text-primary shrink-0" />
                  <p className="font-label text-label-md text-on-primary-container">
                    Nova versão do OpenEBD disponível ({updateInfo.novaVersao})!
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(updateInfo.downloadUrl)}
                    className="min-h-8 px-3.5 rounded-full bg-primary text-on-primary font-label text-label-sm hover:bg-on-primary-container transition-colors"
                  >
                    Atualizar agora
                  </button>
                  <button
                    type="button"
                    aria-label="Lembrar depois"
                    onClick={() => {
                      dispensarVersao(updateInfo.novaVersao);
                      setUpdateInfo(null);
                    }}
                    className="w-8 h-8 rounded-full text-on-primary-container/80 hover:bg-primary-container flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Subtle Inline Status Banner (apenas nas telas de pedidos/finanças) */}
            {trimestreAtivo &&
              !trimestreAtivo.finalizado &&
              diasRestantes !== null &&
              ROUTES_WITH_DEADLINE_BANNER.includes(route) && (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-lowest border border-outline-variant px-4 py-3 print:hidden">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    role="status"
                    className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                      diasRestantes < 0
                        ? 'bg-error'
                        : diasRestantes <= 7
                          ? 'bg-warning'
                          : 'bg-apple-blue'
                    }`}
                  />
                  <p className="font-body text-body-md text-on-surface tabular-nums">
                    {diasRestantes < 0 ? (
                      <>
                        Prazo encerrado em {formatDataBR(trimestreAtivo.dataLimitePedido)} •{' '}
                        <span className="text-on-surface-variant">
                          Novos pedidos entram como Tardio / Reserva
                        </span>
                      </>
                    ) : (
                      <>
                        Pedidos abertos até {formatDataBR(trimestreAtivo.dataLimitePedido)} •{' '}
                        <span className="text-on-surface-variant">
                          Faltam {diasRestantes} dia(s)
                        </span>
                      </>
                    )}
                  </p>
                </div>
                <span className="hidden sm:inline font-label text-label-md text-primary shrink-0">
                  {trimestreAtivo.nome}
                </span>
              </div>
            )}

            {children}
          </div>
        </main>

        {/* Mobile Frosted Bottom Tab Bar */}
        {mobileNavItems.length > 1 && (
          <nav
            className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-surface-bright/90 backdrop-blur-xl border-t border-outline-variant print:hidden"
            aria-label="Navegação mobile"
          >
            <ul
              className="grid gap-1 px-2 py-1.5"
              style={{ gridTemplateColumns: `repeat(${mobileNavItems.length}, minmax(0, 1fr))` }}
            >
              {mobileNavItems.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      className={`w-full min-h-12 flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors ${
                        active
                          ? 'text-primary bg-primary-container/70'
                          : 'text-on-surface-variant hover:bg-surface-container'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span className="font-label text-[11px] leading-none">
                        {item.shortLabel}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>
    </div>
  );
}
