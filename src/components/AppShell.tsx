import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ChevronsUpDown,
  ClipboardCheck,
  Cloud,
  Download,
  Home,
  Menu,
  Moon,
  PlusCircle,
  Settings,
  ShoppingBag,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import logoUrl from '../assets/openebd_mark.png';
import { diasAteDataLimite, formatDataBR, isNotDeleted } from '../domain/business.ts';
import { useTemaEfetivo } from '../utils/theme.ts';
import { useTecladoAberto } from '../utils/useTecladoAberto.ts';
import { openExternalUrl } from '../utils/platform.ts';
import {
  APP_VERSION,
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
  | 'backup'
  | 'mais';

export const ALLOWED_ROUTES_BY_PROFILE: Record<PerfilAcesso, AppRoute[]> = {
  membro: ['novo-pedido'],
  professor: ['chamada', 'pessoas', 'novo-pedido', 'backup', 'mais'],
  secretaria: [
    'inicio',
    'dashboard',
    'chamada',
    'pessoas',
    'novo-pedido',
    'financeiro',
    'configuracao',
    'backup',
    'mais',
  ],
};

export const PROFILE_LABEL: Record<PerfilAcesso, string> = {
  membro: 'Modo Pedido',
  professor: 'Área do Professor',
  secretaria: 'Secretaria & Gestão',
};

export interface NavItem {
  id: AppRoute;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'inicio', label: 'Início', shortLabel: 'Início', icon: Home },
  { id: 'dashboard', label: 'Pedidos', shortLabel: 'Pedidos', icon: ShoppingBag },
  { id: 'chamada', label: 'Chamada', shortLabel: 'Chamada', icon: ClipboardCheck },
  { id: 'pessoas', label: 'Pessoas & Classes', shortLabel: 'Pessoas', icon: Users },
  { id: 'novo-pedido', label: 'Novo Pedido', shortLabel: 'Pedir', icon: PlusCircle },
  { id: 'financeiro', label: 'Livraria & Finanças', shortLabel: 'Finanças', icon: Wallet },
  { id: 'configuracao', label: 'Catálogo & Ajustes', shortLabel: 'Ajustes', icon: Settings },
  { id: 'backup', label: 'Equipe & Backup', shortLabel: 'Equipe', icon: Cloud },
  { id: 'mais', label: 'Mais', shortLabel: 'Mais', icon: Menu },
];

/** Barra de baixo do celular. O que não está nela aparece na aba Mais. */
const ABAS_CELULAR: Record<PerfilAcesso, AppRoute[]> = {
  membro: [],
  professor: ['chamada', 'pessoas', 'novo-pedido', 'mais'],
  secretaria: ['inicio', 'dashboard', 'chamada', 'pessoas', 'mais'],
};

export function itensDaAbaMais(perfil: PerfilAcesso): NavItem[] {
  return NAV_ITEMS.filter(
    (i) =>
      ALLOWED_ROUTES_BY_PROFILE[perfil].includes(i.id) &&
      !ABAS_CELULAR[perfil].includes(i.id) &&
      !(perfil === 'secretaria' && i.id === 'novo-pedido'),
  );
}

const ROUTES_WITH_DEADLINE_BANNER: ReadonlyArray<AppRoute> = ['inicio'];

export function AppShell({
  route,
  perfil = 'secretaria',
  professorClasseNome,
  onNavigate,
  onSwitchProfile,
  onVoltar,
  children,
}: {
  route: AppRoute;
  perfil?: PerfilAcesso;
  professorClasseNome?: string;
  onNavigate: (r: AppRoute) => void;
  onSwitchProfile?: () => void;
  /** Volta à tela anterior; ausente quando não há para onde voltar. */
  onVoltar?: () => void;
  children: React.ReactNode;
}) {
  const { state, trimestreAtivo, updateState } = useApp();
  const [temaEfetivo, handleToggleTema] = useTemaEfetivo();
  const tecladoAberto = useTecladoAberto();
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [checandoUpdate, setChecandoUpdate] = useState(false);

  useEffect(() => {
    let ativo = true;
    const checar = () => {
      void verificarAtualizacaoOpenEBD().then((info) => {
        if (ativo && info) setUpdateInfo(info);
      });
    };
    checar();
    window.addEventListener('online', checar);
    return () => {
      ativo = false;
      window.removeEventListener('online', checar);
    };
  }, []);

  const handleChecarUpdateManual = async () => {
    if (checandoUpdate) return;
    setChecandoUpdate(true);
    try {
      const info = await verificarAtualizacaoOpenEBD(true);
      if (info) setUpdateInfo(info);
    } finally {
      setChecandoUpdate(false);
    }
  };

  const diasRestantes = trimestreAtivo ? diasAteDataLimite(trimestreAtivo.dataLimitePedido) : null;

  const allowedRoutes = ALLOWED_ROUTES_BY_PROFILE[perfil];
  const visibleNavItems = NAV_ITEMS.filter((i) => {
    if (!allowedRoutes.includes(i.id) || i.id === 'mais') return false;
    // Na Secretaria Desktop, "Novo Pedido" já tem CTA pill no topo de Início e Pedidos
    if (perfil === 'secretaria' && i.id === 'novo-pedido') return false;
    return true;
  });

  const primaryDesktopNav = visibleNavItems.filter((i) =>
    ['inicio', 'dashboard', 'chamada', 'pessoas', 'novo-pedido'].includes(i.id),
  );
  const managementDesktopNav = visibleNavItems.filter((i) =>
    ['financeiro', 'backup', 'configuracao'].includes(i.id),
  );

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

  const abas = ABAS_CELULAR[perfil];
  const mobileNavItems = abas.map((id) => NAV_ITEMS.find((i) => i.id === id)!);
  const telaInterna = abas.length > 0 && !abas.includes(route);
  // Telas internas mantêm acesa a aba de onde fazem parte.
  const abaAtiva = !telaInterna ? route : route === 'novo-pedido' ? 'dashboard' : 'mais';
  const currentNavLabel =
    route === 'pessoas' && professorClasseNome
      ? `Pessoas · ${professorClasseNome}`
      : (NAV_ITEMS.find((i) => i.id === route)?.label ?? 'OpenEBD');

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-surface text-on-surface">
      {/* Left Clean Sidebar (256px — estilo Stitch Desktop) */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:shrink-0 md:fixed md:inset-y-0 bg-surface-container-lowest border-r border-outline-variant/60 px-4 py-6 justify-between print:hidden">
        <div>
          {/* Brand Mark + Seletor de Trimestre Integrado */}
          <div className="flex items-center gap-3 px-3 mb-7">
            <img
              src={logoUrl}
              alt="Logo OpenEBD"
              className="w-9 h-9 rounded-xl object-cover border border-outline-variant/70 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-title text-title-md text-on-surface font-bold tracking-tight truncate">
                  OpenEBD
                </span>
                <button
                  type="button"
                  onClick={() => void handleChecarUpdateManual()}
                  title="Clique para verificar atualizações"
                  className="font-mono text-[10px] text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                >
                  {checandoUpdate ? '...' : `v${APP_VERSION}`}
                </button>
              </div>
              {trimestresVisiveis.length > 0 && (
                <div className="relative inline-flex items-center mt-0.5 max-w-full">
                  <label htmlFor="sidebar-quarter-select" className="sr-only">
                    Selecionar trimestre
                  </label>
                  <select
                    id="sidebar-quarter-select"
                    value={trimestreAtivo?.id ?? ''}
                    onChange={(e) => handleTrocarTrimestre(e.target.value)}
                    className="appearance-none bg-transparent pr-4 font-label text-label-sm text-primary hover:underline cursor-pointer focus:outline-none truncate max-w-[165px] tabular-nums"
                  >
                    {trimestresVisiveis.map((t) => (
                      <option key={t.id} value={t.id} className="bg-surface-container-lowest text-on-surface">
                        {t.nome}
                        {t.finalizado ? ' (Fim)' : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronsUpDown className="w-3 h-3 text-primary pointer-events-none absolute right-0" />
                </div>
              )}
            </div>
          </div>

          {/* Primary Navigation (Agrupada e limpa) */}
          <nav aria-label="Navegação principal" className="space-y-5">
            <ul className="space-y-1">
              {primaryDesktopNav.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      className={`w-full min-h-10 flex items-center justify-between px-3 py-2.5 rounded-xl font-label text-label-lg transition-colors duration-state-change text-left ${
                        active
                          ? 'bg-primary-container/70 text-primary font-semibold'
                          : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon className="w-5 h-5 shrink-0" />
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

            {managementDesktopNav.length > 0 && (
              <div className="space-y-1.5 pt-3 border-t border-outline-variant/50">
                <span className="block px-3 font-label text-[11px] uppercase tracking-wider text-outline">
                  Gestão
                </span>
                <ul className="space-y-1">
                  {managementDesktopNav.map((item) => {
                    const Icon = item.icon;
                    const active = route === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onNavigate(item.id)}
                          className={`w-full min-h-10 flex items-center gap-3 px-3 py-2.5 rounded-xl font-label text-label-lg transition-colors duration-state-change text-left ${
                            active
                              ? 'bg-primary-container/70 text-primary font-semibold'
                              : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                          }`}
                        >
                          <Icon className="w-5 h-5 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </nav>
        </div>

        {/* Subtle Pastoral Footer Card estilo Stitch */}
        <div className="rounded-xl bg-surface-container-low px-3.5 py-3 flex flex-col gap-2.5">
          <div className="min-w-0">
            <p className="font-label text-label-md text-on-surface font-semibold truncate">
              {perfil === 'professor' && professorClasseNome
                ? `Prof. • ${professorClasseNome}`
                : PROFILE_LABEL[perfil]}
            </p>
            <p className="font-body text-label-sm text-on-surface-variant truncate">
              {state.igreja.nome || 'Minha Igreja EBD'}
            </p>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-outline-variant/50">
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
              className="w-8 h-8 rounded-lg border border-outline-variant/70 bg-surface-container-lowest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors"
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
      <div className="flex-1 flex flex-col md:pl-64 min-w-0">
        {/* Mobile Sticky Frosted Header (limpo estilo Stitch + Safe Area Android 15) */}
        <header className="md:hidden sticky top-0 z-20 safe-top bg-surface-bright/85 backdrop-blur-xl border-b border-outline-variant/70 print:hidden">
          <div className="flex items-center justify-between gap-2 px-4 pb-3">
            <div className="flex items-center gap-2.5 min-w-0 min-h-11">
              {telaInterna && onVoltar ? (
                <button
                  type="button"
                  onClick={onVoltar}
                  aria-label="Voltar"
                  className="w-11 h-11 -ml-2.5 -mr-1 rounded-full text-on-surface flex items-center justify-center shrink-0 active:bg-surface-container"
                >
                  <ArrowLeft className="w-6 h-6" />
                </button>
              ) : (
                <img
                  src={logoUrl}
                  alt=""
                  className="w-8 h-8 rounded-lg object-contain border border-outline-variant/60 bg-white shrink-0"
                />
              )}
              <h1 className="font-headline text-headline-md text-on-surface truncate">
                {currentNavLabel}
              </h1>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {trimestresVisiveis.length > 0 && (
                <div className="relative">
                  <select
                    aria-label="Selecionar trimestre ativo"
                    value={trimestreAtivo?.id ?? ''}
                    onChange={(e) => handleTrocarTrimestre(e.target.value)}
                    className="seletor-compacto appearance-none min-h-10 pl-3 pr-7 py-1 rounded-full bg-surface-container-low border border-outline-variant/80 font-label text-label-md text-on-surface max-w-[140px] tabular-nums"
                  >
                    {trimestresVisiveis.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome}
                        {t.finalizado ? ' (Fim)' : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronsUpDown className="w-3.5 h-3.5 text-on-surface-variant pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                </div>
              )}
              {/* Nos perfis com barra de baixo, tema e perfil ficam na aba Mais. */}
              {abas.length === 0 && (
              <button
                type="button"
                onClick={handleToggleTema}
                aria-label={temaEfetivo === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
                className="w-11 h-11 rounded-full border border-outline-variant/80 bg-surface-container-low text-on-surface-variant flex items-center justify-center active:scale-95 transition-transform"
              >
                {temaEfetivo === 'dark' ? (
                  <Sun className="w-3.5 h-3.5" />
                ) : (
                  <Moon className="w-3.5 h-3.5" />
                )}
              </button>
              )}
              {abas.length === 0 && onSwitchProfile && (
                <button
                  type="button"
                  onClick={onSwitchProfile}
                  aria-label="Trocar perfil"
                  className="w-11 h-11 rounded-full border border-outline-variant/80 bg-surface-container-low text-on-surface-variant flex items-center justify-center active:scale-95 transition-transform"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace (Desktop max-w-6xl estilo Stitch) */}
        <main className="flex-1 min-w-0 px-4 py-4 md:px-8 md:py-8 main-mobile-safe-pad md:pb-12">
          <div className="max-w-6xl mx-auto flex flex-col gap-6">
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

        {/* Mobile Frosted Bottom Tab Bar (com Safe Area p/ gestos/botões Android) */}
        {mobileNavItems.length > 1 && !tecladoAberto && (
          <nav
            className="md:hidden fixed bottom-0 inset-x-0 z-20 safe-bottom bg-surface-bright/92 backdrop-blur-xl border-t border-outline-variant print:hidden"
            aria-label="Navegação mobile"
          >
            <ul
              className="grid gap-1 px-2 py-1.5"
              style={{ gridTemplateColumns: `repeat(${mobileNavItems.length}, minmax(0, 1fr))` }}
            >
              {mobileNavItems.map((item) => {
                const Icon = item.icon;
                const active = abaAtiva === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-current={active ? 'page' : undefined}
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
