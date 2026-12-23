import type { ReactNode } from 'react';
import { ArrowLeftRight, ChevronRight, Moon, Sun } from 'lucide-react';
import type { AppRoute, NavItem } from '../components/AppShell.tsx';
import { useApp } from '../context/AppContext.tsx';
import { useTemaEfetivo } from '../utils/theme.ts';
import { APP_VERSION } from '../utils/updater.ts';

/** Aba "Mais" do celular: telas que não cabem na barra de baixo, tema e perfil. */
export function MaisPage({
  itens,
  perfilNome,
  onNavigate,
  onSwitchProfile,
}: {
  itens: NavItem[];
  perfilNome: string;
  onNavigate: (r: AppRoute) => void;
  onSwitchProfile: () => void;
}) {
  const { state } = useApp();
  const [tema, alternarTema] = useTemaEfetivo();

  return (
    <div className="flex flex-col gap-6 max-w-xl">
      <div className="px-1">
        <p className="font-title text-title-md text-on-surface">
          {state.igreja.nome || 'Minha Igreja EBD'}
        </p>
        <p className="font-body text-body-md text-on-surface-variant">{perfilNome}</p>
      </div>

      <Grupo>
        {itens.map(({ id, label, icon: Icone }) => (
          <Linha
            key={id}
            icone={<Icone className="w-5 h-5" />}
            texto={label}
            onClick={() => onNavigate(id)}
            fim={<ChevronRight className="w-5 h-5 text-outline" />}
          />
        ))}
      </Grupo>

      <Grupo>
        <Linha
          icone={tema === 'dark' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
          texto="Tema"
          onClick={alternarTema}
          fim={
            <span className="font-body text-body-md text-on-surface-variant">
              {tema === 'dark' ? 'Escuro' : 'Claro'}
            </span>
          }
        />
        <Linha
          icone={<ArrowLeftRight className="w-5 h-5" />}
          texto="Trocar perfil"
          onClick={onSwitchProfile}
        />
      </Grupo>

      <p className="text-center font-body text-body-sm text-on-surface-variant tabular-nums">
        OpenEBD {APP_VERSION}
      </p>
    </div>
  );
}

function Grupo({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant divide-y divide-outline-variant/60 overflow-hidden">
      {children}
    </div>
  );
}

function Linha({
  icone,
  texto,
  fim,
  onClick,
}: {
  icone: ReactNode;
  texto: string;
  fim?: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="linha-toque w-full min-h-14 px-4 flex items-center gap-4 text-left transition-colors hover:bg-surface-container-low active:bg-surface-container"
    >
      <span className="text-primary shrink-0">{icone}</span>
      <span className="flex-1 font-body text-[16px] leading-6 text-on-surface">{texto}</span>
      {fim}
    </button>
  );
}
