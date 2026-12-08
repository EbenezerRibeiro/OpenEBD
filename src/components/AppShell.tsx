import React from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Calculator,
  ClipboardCheck,
  Clock,
  LayoutDashboard,
  PlusCircle,
  ShieldCheck,
  Users,
} from 'lucide-react';
import logoUrl from '../assets/openebd_logo.png';
import { diasAteDataLimite, formatDataBR } from '../domain/business.ts';
import { useApp } from '../context/AppContext.tsx';

export type AppRoute =
  | 'dashboard'
  | 'novo-pedido'
  | 'chamada'
  | 'pessoas'
  | 'financeiro'
  | 'configuracao'
  | 'backup';

interface NavItem {
  id: AppRoute;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  showInMobileBar?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Pedidos & Entregas', shortLabel: 'Pedidos', icon: LayoutDashboard, showInMobileBar: true },
  { id: 'chamada', label: 'Chamada de Domingo', shortLabel: 'Chamada', icon: ClipboardCheck, showInMobileBar: true },
  { id: 'pessoas', label: 'Membros & Classes', shortLabel: 'Membros', icon: Users, showInMobileBar: true },
  { id: 'novo-pedido', label: 'Novo Pedido', shortLabel: 'Pedir', icon: PlusCircle, showInMobileBar: false },
  { id: 'financeiro', label: 'Compra & Contas', shortLabel: 'Contas', icon: Calculator, showInMobileBar: true },
  { id: 'configuracao', label: 'Trimestres & Catálogo', shortLabel: 'Config', icon: CalendarClock, showInMobileBar: true },
  { id: 'backup', label: 'Backup & Sync', shortLabel: 'Backup', icon: ShieldCheck, showInMobileBar: false },
];

export function AppShell({
  route,
  onNavigate,
  children,
}: {
  route: AppRoute;
  onNavigate: (r: AppRoute) => void;
  children: React.ReactNode;
}) {
  const { state, trimestreAtivo, updateState } = useApp();
  const diasRestantes = trimestreAtivo ? diasAteDataLimite(trimestreAtivo.dataLimitePedido) : null;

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

  const mobileNavItems = NAV_ITEMS.filter((i) => i.showInMobileBar);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface text-on-surface">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-surface-container-lowest border-r border-outline-variant print:hidden">
        <div className="p-gutter-lg border-b border-outline-variant flex items-center gap-gutter-md">
          <img
            src={logoUrl}
            alt="Logo OpenEBD"
            className="w-10 h-10 rounded-full object-cover border border-outline-variant shrink-0"
          />
          <div className="min-w-0">
            <p className="font-headline text-headline-md text-on-surface truncate">OpenEBD</p>
            <p className="font-body text-label-sm text-on-surface-variant truncate">
              {state.igreja.nome || 'Gestão EBD'}
            </p>
          </div>
        </div>

        <nav className="flex-1 p-gutter-md flex flex-col gap-gutter-xs" aria-label="Menu principal">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`min-h-11 px-gutter-md py-gutter-sm rounded flex items-center gap-gutter-sm font-label text-label-lg transition-colors text-left ${
                  active
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-gutter-md border-t border-outline-variant text-label-sm text-on-surface-variant">
          Local-first • Offline • MIT
        </div>
      </aside>

      {/* Área Principal */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Header Superior */}
        <header className="sticky top-0 z-20 bg-surface-container-lowest border-b border-outline-variant print:hidden">
          <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-sm md:py-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm lg:hidden">
              <img
                src={logoUrl}
                alt="Logo OpenEBD"
                className="w-9 h-9 rounded-full object-cover border border-outline-variant shrink-0"
              />
              <div>
                <h1 className="font-headline text-title-md text-on-surface leading-tight">OpenEBD</h1>
                <p className="font-body text-label-sm text-on-surface-variant truncate max-w-[140px]">
                  {state.igreja.nome}
                </p>
              </div>
            </div>

            <div className="hidden lg:block">
              <h1 className="font-headline text-headline-lg text-on-surface">
                {NAV_ITEMS.find((n) => n.id === route)?.label}
              </h1>
            </div>

            <div className="flex items-center gap-gutter-xs ml-auto">
              {state.trimestres.filter((t) => !t.deletedAt).length > 0 && (
                <select
                  aria-label="Selecionar trimestre ativo"
                  value={trimestreAtivo?.id ?? ''}
                  onChange={(e) => handleTrocarTrimestre(e.target.value)}
                  className="min-h-11 px-gutter-sm md:px-gutter-md py-gutter-xs rounded bg-surface-container-lowest border border-outline-variant font-label text-label-md text-on-surface focus:border-primary focus:outline-none max-w-[175px] sm:max-w-none"
                >
                  {state.trimestres
                    .filter((t) => !t.deletedAt)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome}
                        {t.finalizado ? ' (Finalizado)' : ''}
                      </option>
                    ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => onNavigate('backup')}
                aria-label="Backup e Sincronização"
                title="Backup & Sync"
                className={`lg:hidden min-h-11 min-w-11 rounded border flex items-center justify-center ${
                  route === 'backup'
                    ? 'bg-primary-container border-primary text-on-primary-container'
                    : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                <ShieldCheck className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Banner de Contagem Regressiva de Prazo (oculto se trimestre finalizado) */}
          {trimestreAtivo && !trimestreAtivo.finalizado && diasRestantes !== null && (
            <div
              className={`px-gutter-md md:px-gutter-xl py-gutter-xs text-label-md flex items-center justify-center gap-gutter-sm border-t border-outline-variant/60 ${
                diasRestantes < 0
                  ? 'bg-error-container text-on-error-container'
                  : diasRestantes <= 7
                    ? 'bg-warning-container text-on-warning-container'
                    : 'bg-primary-container/60 text-on-primary-container'
              }`}
            >
              {diasRestantes < 0 ? (
                <>
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Prazo encerrado há {Math.abs(diasRestantes)} dia(s) ({formatDataBR(trimestreAtivo.dataLimitePedido)}). Novos pedidos serão marcados como <strong>Tardio / Reserva</strong>.
                  </span>
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>
                    Faltam <strong>{diasRestantes} dia(s)</strong> para fechar o pedido com a livraria ({formatDataBR(trimestreAtivo.dataLimitePedido)}).
                  </span>
                </>
              )}
            </div>
          )}
        </header>

        {/* Conteúdo da Rota */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-lg pb-24 lg:pb-gutter-xl">
          {children}
        </main>

        {/* Bottom Nav Mobile */}
        <nav
          className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-surface-container-lowest border-t border-outline-variant print:hidden"
          aria-label="Navegação mobile"
        >
          <ul className="grid grid-cols-5 gap-1 px-1 py-1">
            {mobileNavItems.map((item) => {
              const Icon = item.icon;
              const active = route === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={`w-full min-h-12 flex flex-col items-center justify-center gap-0.5 rounded px-1 ${
                      active
                        ? 'text-primary bg-secondary-container'
                        : 'text-on-surface-variant hover:bg-surface-container-low'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="font-label text-[11px] font-bold leading-none">
                      {item.shortLabel}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </div>
  );
}
