import { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { AppShell, type AppRoute } from './components/AppShell.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { NovoPedidoPage } from './pages/NovoPedidoPage.tsx';
import { ChamadaPage } from './pages/ChamadaPage.tsx';
import { PessoasPage } from './pages/PessoasPage.tsx';
import { FinanceiroPage } from './pages/FinanceiroPage.tsx';
import { ConfiguracaoPage } from './pages/ConfiguracaoPage.tsx';
import { BackupPage } from './pages/BackupPage.tsx';

function MainRouter() {
  const { loading } = useApp();
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [preselectedResponsavelId, setPreselectedResponsavelId] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface text-on-surface-variant font-body text-body-lg">
        Carregando OpenEBD...
      </div>
    );
  }

  const handleNavigate = (nextRoute: AppRoute) => {
    if (nextRoute !== 'novo-pedido') {
      setPreselectedResponsavelId(null);
    }
    setRoute(nextRoute);
  };

  const handlePedirParaPessoa = (pessoaId: string) => {
    setPreselectedResponsavelId(pessoaId);
    setRoute('novo-pedido');
  };

  return (
    <AppShell route={route} onNavigate={handleNavigate}>
      {route === 'dashboard' && <DashboardPage onNavigate={handleNavigate} />}
      {route === 'novo-pedido' && (
        <NovoPedidoPage
          onNavigate={handleNavigate}
          preselectedResponsavelId={preselectedResponsavelId}
        />
      )}
      {route === 'chamada' && <ChamadaPage onNavigate={handleNavigate} />}
      {route === 'pessoas' && (
        <PessoasPage onPedirRevistas={handlePedirParaPessoa} />
      )}
      {route === 'financeiro' && <FinanceiroPage />}
      {route === 'configuracao' && <ConfiguracaoPage onNavigate={handleNavigate} />}
      {route === 'backup' && <BackupPage />}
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
