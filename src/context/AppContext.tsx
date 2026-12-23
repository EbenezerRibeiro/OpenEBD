import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  isNotDeleted,
  createEmptyState,
  createId,
  criarPedido,
  criarTrimestre,
  gerarCatalogoPadrao,
  getTrimestreAtivo,
} from '../domain/business.ts';
import {
  criarPessoa,
  gerarClassesPadrao,
  getDomingoAtualISO,
} from '../domain/attendance.ts';
import {
  loadGoogleDriveAuth,
  salvarBackupNoGoogleDrive,
} from '../domain/googleDrive.ts';
import { sincronizarComTurso } from '../domain/turso.ts';
import { reconciliarPosSync } from '../domain/sync.ts';
import type { AppState, Trimestre } from '../domain/types.ts';
import { loadAppState, saveAppState } from '../storage/db.ts';

export interface UpdateStateOptions {
  skipCloudSync?: boolean;
}

interface AppContextValue {
  state: AppState;
  loading: boolean;
  trimestreAtivo: Trimestre | undefined;
  updateState: (
    updater: (prev: AppState) => AppState,
    options?: UpdateStateOptions,
  ) => Promise<void>;
  carregarDadosExemplo: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => createEmptyState());
  const [loading, setLoading] = useState(true);
  const driveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tursoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tursoInFlightRef = useRef(false);
  const tursoPendenteRef = useRef(false);
  const [falhaAoSalvar, setFalhaAoSalvar] = useState(false);
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;

  useEffect(() => {
    const onFalha = () => setFalhaAoSalvar(true);
    window.addEventListener('openebd:storage-error', onFalha);
    return () => window.removeEventListener('openebd:storage-error', onFalha);
  }, []);

  const agendarBackupGoogleDrive = useCallback((nextState: AppState) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (!loadGoogleDriveAuth()) return;
    if (driveTimerRef.current) clearTimeout(driveTimerRef.current);
    driveTimerRef.current = setTimeout(() => {
      void salvarBackupNoGoogleDrive(nextState).then((res) => {
        if (res.success && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('openebd:gdrive-updated'));
        }
      });
    }, 4000);
  }, []);

  const executarSyncTursoSilencioso = useCallback(async (baseState: AppState) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const syncCfg = baseState.byobSync;
    if (syncCfg?.provider !== 'turso' || !syncCfg.url || !syncCfg.authToken) return;
    if (tursoInFlightRef.current) {
      tursoPendenteRef.current = true; // refaz ao terminar a sincronização em curso
      return;
    }

    tursoInFlightRef.current = true;
    try {
      const res = await sincronizarComTurso(baseState, syncCfg.url, syncCfg.authToken);
      if (res.success) {
        setState((atual) => {
          const next = reconciliarPosSync(baseState, atual, res.state);
          void saveAppState(next);
          return next;
        });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('openebd:turso-updated'));
        }
      } else if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('openebd:turso-error', { detail: res.error }),
        );
      }
    } finally {
      tursoInFlightRef.current = false;
      if (tursoPendenteRef.current) {
        tursoPendenteRef.current = false;
        if (tursoTimerRef.current) clearTimeout(tursoTimerRef.current);
        tursoTimerRef.current = setTimeout(() => {
          void executarSyncTursoSilencioso(stateRef.current);
        }, 1000);
      }
    }
  }, []);

  const agendarSyncTurso = useCallback(
    (nextState: AppState) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const syncCfg = nextState.byobSync;
      if (syncCfg?.provider !== 'turso' || !syncCfg.url || !syncCfg.authToken) return;
      if (tursoTimerRef.current) clearTimeout(tursoTimerRef.current);
      tursoTimerRef.current = setTimeout(() => {
        void executarSyncTursoSilencioso(stateRef.current);
      }, 4000);
    },
    [executarSyncTursoSilencioso],
  );

  useEffect(() => {
    return () => {
      if (driveTimerRef.current) clearTimeout(driveTimerRef.current);
      if (tursoTimerRef.current) clearTimeout(tursoTimerRef.current);
    };
  }, []);

  // Auto-sync do Turso ao abrir o app ou voltar a ficar online
  useEffect(() => {
    if (loading) return;
    const syncCfg = state.byobSync;
    if (syncCfg?.provider !== 'turso' || !syncCfg.url || !syncCfg.authToken) return;

    const dispararSync = () => {
      void executarSyncTursoSilencioso(stateRef.current);
    };

    dispararSync();
    window.addEventListener('online', dispararSync);
    return () => window.removeEventListener('online', dispararSync);
  }, [loading, state.byobSync?.provider, state.byobSync?.url, state.byobSync?.authToken, executarSyncTursoSilencioso]);

  // Automação silenciosa: ao abrir o app ou voltar a ficar online, verifica se o último backup
  // no Google Drive tem mais de 48h (~3x/semana) e atualiza automaticamente sem precisar clicar.
  useEffect(() => {
    if (loading) return;
    const temDados = state.trimestres.filter(isNotDeleted).length > 0;
    if (!temDados) return;

    const verificarBackupPeriodico = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const auth = loadGoogleDriveAuth();
      if (!auth) return;

      const QUARENTA_OITO_HORAS_MS = 48 * 60 * 60 * 1000;
      const ultimoMs = auth.lastBackupAt ? Date.parse(auth.lastBackupAt) : 0;
      const expirado = !Number.isFinite(ultimoMs) || Date.now() - ultimoMs >= QUARENTA_OITO_HORAS_MS;

      if (expirado) {
        void salvarBackupNoGoogleDrive(state).then((res) => {
          if (res.success && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('openebd:gdrive-updated'));
          }
        });
      }
    };

    verificarBackupPeriodico();
    window.addEventListener('online', verificarBackupPeriodico);
    return () => window.removeEventListener('online', verificarBackupPeriodico);
  }, [loading, state]);

  useEffect(() => {
    let mounted = true;
    loadAppState()
      .then((loaded) => {
        if (mounted) {
          setState(loaded);
          setLoading(false);
        }
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const updateState = useCallback(
    async (updater: (prev: AppState) => AppState, options?: UpdateStateOptions) => {
      setState((prev) => {
        const next = updater(prev);
        void saveAppState(next);
        if (!options?.skipCloudSync) {
          agendarBackupGoogleDrive(next);
          agendarSyncTurso(next);
        }
        return next;
      });
    },
    [agendarBackupGoogleDrive, agendarSyncTurso],
  );

  const carregarDadosExemplo = useCallback(async () => {
    const base = createEmptyState();
    base.igreja = {
      nome: 'Igreja Batista Esperança',
      chavePix: 'ebd@igrejaesperanca.org.br',
      whatsappSecretaria: '11999990000',
    };

    const hoje = new Date();
    const daqui5Dias = new Date(hoje.getTime() + 5 * 86400000).toISOString().slice(0, 10);
    const daqui20Dias = new Date(hoje.getTime() + 20 * 86400000).toISOString().slice(0, 10);
    const daqui30Dias = new Date(hoje.getTime() + 30 * 86400000).toISOString().slice(0, 10);

    const tri = criarTrimestre({
      nome: '1º Trimestre 2027',
      ano: 2027,
      numero: 1,
      dataLimitePedido: daqui5Dias,
      dataPrevisaoChegada: daqui20Dias,
      dataInicioAulas: daqui30Dias,
      descontoEditoraPercent: 20,
      ativo: true,
    });

    const classes = gerarClassesPadrao();
    const clsAdultos = classes.find((c) => c.nome === 'Adultos')!;
    const clsJovens = classes.find((c) => c.nome === 'Jovens')!;
    const clsPrimario = classes.find((c) => c.nome === 'Primário')!;

    // Cadastro Único com vínculo familiar
    const marcos = criarPessoa({
      nome: 'Marcos Oliveira',
      whatsapp: '11988881111',
      classeId: clsAdultos.id,
      papel: 'aluno',
    });
    const ana = criarPessoa({
      nome: 'Ana Oliveira',
      whatsapp: '11988881111',
      classeId: clsAdultos.id,
      papel: 'aluno',
      responsavelFinanceiroId: marcos.id,
    });
    const lucas = criarPessoa({
      nome: 'Lucas Oliveira',
      whatsapp: '',
      classeId: clsJovens.id,
      papel: 'aluno',
      responsavelFinanceiroId: marcos.id,
    });
    const helena = criarPessoa({
      nome: 'Irmã Helena Souza',
      whatsapp: '11977772222',
      classeId: clsAdultos.id,
      papel: 'professor',
    });
    const pedroFaltoso = criarPessoa({
      nome: 'Pedro Almeida',
      whatsapp: '11966664444',
      classeId: clsJovens.id,
      papel: 'aluno',
    });
    const visitanteGabriel = criarPessoa({
      nome: 'Gabriel Mendes',
      whatsapp: '11955553333',
      classeId: clsJovens.id,
      papel: 'visitante',
    });
    const familiaPereira = criarPessoa({
      nome: 'Família Pereira',
      whatsapp: '11966663333',
      classeId: clsPrimario.id,
      papel: 'aluno',
    });

    const catalogoPadrao = gerarCatalogoPadrao(tri.id);
    const cAdultos = catalogoPadrao.find((c) => c.classe === 'Adultos' && c.edicao === 'Aluno')!;
    const cAdultosProf = catalogoPadrao.find((c) => c.classe === 'Adultos' && c.edicao === 'Mestre')!;
    const cJovens = catalogoPadrao.find((c) => c.classe === 'Jovens' && c.edicao === 'Aluno')!;
    const cCriancas = catalogoPadrao.find((c) => c.classe === 'Primário' && c.edicao === 'Visual')!;

    const p1 = criarPedido({
      trimestre: tri,
      responsavelId: marcos.id,
      responsavelNome: marcos.nome,
      responsavelWhatsapp: marcos.whatsapp,
      formaPagamento: 'PIX',
      statusPagamento: 'Pago',
      itens: [
        { catalogo: cAdultos, quantidade: 2, pessoaId: marcos.id, paraQuem: 'Marcos e Ana' },
        { catalogo: cJovens, quantidade: 1, pessoaId: lucas.id, paraQuem: 'Lucas Oliveira' },
      ],
    });
    p1.itens[0]!.entregue = true; // Lucas fica pendente de entrega para aparecer o alerta na chamada!

    const p2 = criarPedido({
      trimestre: tri,
      responsavelId: helena.id,
      responsavelNome: helena.nome,
      responsavelWhatsapp: helena.whatsapp,
      formaPagamento: 'Dinheiro',
      statusPagamento: 'Parcial',
      valorPago: 10.0,
      itens: [{ catalogo: cAdultosProf, quantidade: 1, pessoaId: helena.id }],
    });

    const p3 = criarPedido({
      trimestre: tri,
      responsavelId: familiaPereira.id,
      responsavelNome: familiaPereira.nome,
      responsavelWhatsapp: familiaPereira.whatsapp,
      formaPagamento: 'Subsidiado',
      itens: [{ catalogo: cCriancas, quantidade: 1, pessoaId: familiaPereira.id, paraQuem: 'Sala Primários' }],
    });

    // 3 domingos de histórico para Termômetro, Evasão (Pedro) e Visitante (Gabriel)
    const domAtual = getDomingoAtualISO(hoje);
    const domBase = new Date(domAtual + 'T12:00:00');
    const domMinus7 = new Date(domBase.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const domMinus14 = new Date(domBase.getTime() - 14 * 86400000).toISOString().slice(0, 10);
    const agora = new Date().toISOString();

    const chamadas = [
      // Domingo -14
      { id: createId(), trimestreId: tri.id, dataDomingo: domMinus14, classeId: clsAdultos.id, pessoaId: marcos.id, presente: true, trouxeBiblia: true, trouxeRevista: true, updatedAt: agora },
      { id: createId(), trimestreId: tri.id, dataDomingo: domMinus14, classeId: clsAdultos.id, pessoaId: ana.id, presente: true, trouxeBiblia: true, trouxeRevista: false, updatedAt: agora },
      { id: createId(), trimestreId: tri.id, dataDomingo: domMinus14, classeId: clsJovens.id, pessoaId: lucas.id, presente: true, trouxeBiblia: true, trouxeRevista: false, updatedAt: agora },
      { id: createId(), trimestreId: tri.id, dataDomingo: domMinus14, classeId: clsJovens.id, pessoaId: pedroFaltoso.id, presente: false, trouxeBiblia: false, trouxeRevista: false, updatedAt: agora },
      { id: createId(), trimestreId: tri.id, dataDomingo: domMinus14, classeId: clsJovens.id, pessoaId: visitanteGabriel.id, presente: true, trouxeBiblia: false, trouxeRevista: false, updatedAt: agora },
      // Domingo -7
      { id: createId(), trimestreId: tri.id, dataDomingo: domMinus7, classeId: clsAdultos.id, pessoaId: marcos.id, presente: true, trouxeBiblia: true, trouxeRevista: true, updatedAt: agora },
      { id: createId(), trimestreId: tri.id, dataDomingo: domMinus7, classeId: clsAdultos.id, pessoaId: ana.id, presente: false, trouxeBiblia: false, trouxeRevista: false, updatedAt: agora },
      { id: createId(), trimestreId: tri.id, dataDomingo: domMinus7, classeId: clsJovens.id, pessoaId: lucas.id, presente: true, trouxeBiblia: true, trouxeRevista: false, updatedAt: agora },
      { id: createId(), trimestreId: tri.id, dataDomingo: domMinus7, classeId: clsJovens.id, pessoaId: pedroFaltoso.id, presente: false, trouxeBiblia: false, trouxeRevista: false, updatedAt: agora },
      { id: createId(), trimestreId: tri.id, dataDomingo: domMinus7, classeId: clsJovens.id, pessoaId: visitanteGabriel.id, presente: true, trouxeBiblia: true, trouxeRevista: false, updatedAt: agora },
      // Domingo atual
      { id: createId(), trimestreId: tri.id, dataDomingo: domAtual, classeId: clsAdultos.id, pessoaId: marcos.id, presente: true, trouxeBiblia: true, trouxeRevista: true, updatedAt: agora },
      { id: createId(), trimestreId: tri.id, dataDomingo: domAtual, classeId: clsAdultos.id, pessoaId: ana.id, presente: true, trouxeBiblia: true, trouxeRevista: true, updatedAt: agora },
      { id: createId(), trimestreId: tri.id, dataDomingo: domAtual, classeId: clsJovens.id, pessoaId: lucas.id, presente: true, trouxeBiblia: true, trouxeRevista: false, updatedAt: agora },
      { id: createId(), trimestreId: tri.id, dataDomingo: domAtual, classeId: clsJovens.id, pessoaId: pedroFaltoso.id, presente: false, trouxeBiblia: false, trouxeRevista: false, updatedAt: agora },
    ];

    const ofertas = [
      { id: createId(), trimestreId: tri.id, dataDomingo: domAtual, classeId: clsAdultos.id, valor: 35.5, updatedAt: agora },
      { id: createId(), trimestreId: tri.id, dataDomingo: domAtual, classeId: clsJovens.id, valor: 18.0, updatedAt: agora },
    ];

    base.trimestres = [tri];
    base.classes = classes;
    base.pessoas = [marcos, ana, lucas, helena, pedroFaltoso, visitanteGabriel, familiaPereira];
    base.catalogo = catalogoPadrao;
    base.pedidos = [p1, p2, p3];
    base.chamadas = chamadas;
    base.ofertas = ofertas;

    await saveAppState(base);
    setState(base);
  }, []);

  const trimestreAtivo = getTrimestreAtivo(state);

  return (
    <AppContext.Provider value={{ state, loading, trimestreAtivo, updateState, carregarDadosExemplo }}>
      {falhaAoSalvar && (
        <div
          role="alert"
          className="fixed top-0 inset-x-0 z-[60] px-4 py-3 bg-error-container text-on-error-container font-label text-label-md text-center print:hidden"
        >
          Não foi possível acessar o armazenamento deste aparelho. Suas alterações podem ser perdidas
          ao fechar o app: libere espaço e guarde uma cópia em Equipe & Backup.
        </div>
      )}
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp deve ser usado dentro de AppProvider');
  return ctx;
}
