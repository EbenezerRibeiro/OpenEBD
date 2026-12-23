import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  aplicarRestauracao,
  buildWhatsAppUrl,
  calcularDatasTrimestre,
  createEmptyState,
  criarCatalogoItem,
  criarTrimestre,
  exportarCopiaCompartilhavel,
  exportJSON,
  importJSON,
  migrateState,
} from '../src/domain/business.ts';
import {
  calcularRelatorioDominical,
  criarClasse,
  criarPessoa,
  upsertChamada,
} from '../src/domain/attendance.ts';
import { analisarPlanilhaPedidos } from '../src/domain/excel.ts';
import {
  concluirLoginGoogleDrive,
  liberarBackupAutomatico,
  salvarBackupNoGoogleDrive,
} from '../src/domain/googleDrive.ts';
import { importarEMesclarPacote, reconciliarPosSync } from '../src/domain/sync.ts';
import { sincronizarComTurso } from '../src/domain/turso.ts';
import type { AppState } from '../src/domain/types.ts';

const DATA = '2026-12-20';
const ANTES = '2026-01-01T00:00:00.000Z';
const DEPOIS = '2026-02-01T00:00:00.000Z';

function fixture() {
  const state = createEmptyState();
  state.igreja = { nome: 'Igreja X', chavePix: '', whatsappSecretaria: '', pinSecretaria: '4821' };
  const tri = criarTrimestre({ ...calcularDatasTrimestre(2026, 4), ativo: true });
  const cls = criarClasse({ nome: 'Adultos' });
  const ana = criarPessoa({ nome: 'Ana', whatsapp: '', classeId: cls.id, papel: 'aluno' });
  const cat = criarCatalogoItem({
    trimestreId: tri.id, classe: 'Adultos', edicao: 'Aluno', precoCusto: 10, precoVenda: 10,
  });
  state.trimestres = [tri];
  state.classes = [cls];
  state.pessoas = [ana];
  state.catalogo = [cat];
  const chamada = {
    trimestreId: tri.id, dataDomingo: DATA, classeId: cls.id, pessoaId: ana.id,
    presente: true, trouxeBiblia: true, trouxeRevista: false,
  };
  return { state, tri, cls, ana, cat, chamada };
}

function mesclar(local: AppState, remoto: AppState): AppState {
  const res = importarEMesclarPacote(local, exportJSON(remoto));
  if (!res.success) throw new Error(res.error);
  return res.state;
}

afterEach(() => vi.unstubAllGlobals());

describe('Exposição de dados em cópias', () => {
  it('nunca exporta o token da nuvem e remove os PINs da cópia compartilhável', () => {
    const { state } = fixture();
    state.byobSync = { provider: 'turso', url: 'libsql://x', authToken: 'TOKEN_SECRETO' };
    expect(exportJSON(state)).not.toContain('TOKEN_SECRETO');
    const copia = exportarCopiaCompartilhavel(state);
    expect(copia).not.toContain('TOKEN_SECRETO');
    expect(copia).not.toContain('4821');
  });

  it('arquivo importado não redireciona a sincronização para outro servidor', () => {
    const { state } = fixture();
    const malicioso = JSON.stringify({
      ...state,
      byobSync: { provider: 'turso', url: 'https://malicioso.test', authToken: 't' },
    });
    const res = importJSON(malicioso);
    if (!res.success) throw new Error(res.error);
    expect(res.state.byobSync).toBeUndefined();
    expect(mesclar(state, JSON.parse(malicioso)).byobSync).toBeUndefined();
  });

  it('restaurar cópia sem PINs mantém os PINs e a nuvem do aparelho', () => {
    const { state } = fixture();
    state.byobSync = { provider: 'turso', url: 'libsql://x', authToken: 't' };
    const res = importJSON(exportarCopiaCompartilhavel(state));
    if (!res.success) throw new Error(res.error);
    const restaurado = aplicarRestauracao(state, res.state);
    expect(restaurado.igreja.pinSecretaria).toBe('4821');
    expect(restaurado.byobSync).toEqual(state.byobSync);
    // Mesclar (em vez de restaurar) a cópia sem PINs também não pode apagá-los.
    state.igreja.updatedAt = ANTES;
    expect(mesclar(state, res.state).igreja.pinSecretaria).toBe('4821');
  });

  it('recusa enviar dados ao Turso por http', async () => {
    const rede = vi.fn();
    vi.stubGlobal('fetch', rede);
    const res = await sincronizarComTurso(fixture().state, 'http://exemplo.test', 't');
    expect(res.success).toBe(false);
    expect(rede).not.toHaveBeenCalled();
  });
});

describe('Sincronização entre aparelhos', () => {
  it('não duplica presença nem oferta lançadas em dois aparelhos, inclusive ids antigos', () => {
    const { state, tri, cls, chamada } = fixture();
    const A = structuredClone(state);
    const B = structuredClone(state);
    A.chamadas = [{ ...chamada, id: 'antigo-a', presente: false, updatedAt: ANTES }];
    B.chamadas = [{ ...chamada, id: 'antigo-b', updatedAt: DEPOIS }];
    const oferta = { trimestreId: tri.id, dataDomingo: DATA, classeId: cls.id, valor: 50 };
    A.ofertas = [{ ...oferta, id: 'oa', updatedAt: ANTES }];
    B.ofertas = [{ ...oferta, id: 'ob', updatedAt: ANTES }];
    for (const m of [mesclar(A, B), mesclar(B, A)]) {
      const rel = calcularRelatorioDominical(m, tri.id, DATA);
      expect(m.chamadas.map((c) => c.id)).toEqual(['antigo-b']);
      expect(rel.percentualPresenca).toBe(100);
      expect(rel.ofertasTotal).toBe(50);
      expect(m.ofertas[0]!.id).toBe('oa'); // empate resolvido igual nos dois lados
    }
  });

  it('gera o mesmo id de chamada em qualquer aparelho e limpa duplicatas já salvas', () => {
    const { state, chamada } = fixture();
    expect(upsertChamada([], chamada)[0]!.id).toBe(upsertChamada([], chamada)[0]!.id);
    state.chamadas = [
      { ...chamada, id: 'x', updatedAt: ANTES },
      { ...chamada, id: 'y', updatedAt: DEPOIS },
    ];
    expect(migrateState(state).chamadas.map((c) => c.id)).toEqual(['y']);
  });

  it('preserva o que foi editado enquanto a sincronização estava em curso', async () => {
    const { state: base, chamada } = fixture();
    vi.stubGlobal('fetch', async (_u: string, o: { body: string }) => ({
      ok: true,
      status: 200,
      json: async () => ({ results: JSON.parse(o.body).requests.map(() => ({ type: 'ok' })) }),
    }));
    const emCurso = sincronizarComTurso(base, 'https://x.test', 't');
    const atual = { ...base, chamadas: upsertChamada([], chamada) };
    const res = await emCurso;
    if (!res.success) throw new Error(res.error);
    const final = reconciliarPosSync(base, atual, res.state);
    expect(final.chamadas).toHaveLength(1);
    expect(final.byobSync?.url).toBe('https://x.test');
  });

  it('respeita a desconexão da nuvem feita durante a sincronização', () => {
    const { state } = fixture();
    const base = { ...state, byobSync: { provider: 'turso' as const, url: 'u', authToken: 't' } };
    const atual = { ...base, byobSync: { provider: 'none' as const, url: '' } };
    expect(reconciliarPosSync(base, atual, { ...base }).byobSync?.provider).toBe('none');
  });

  it('propaga a remoção do PIN nos dois sentidos', () => {
    const { state } = fixture();
    const antigo = structuredClone(state);
    antigo.igreja.updatedAt = ANTES;
    const semPin = structuredClone(state);
    semPin.igreja.updatedAt = DEPOIS;
    delete semPin.igreja.pinSecretaria;
    expect(mesclar(semPin, antigo).igreja.pinSecretaria).toBeUndefined();
    expect(mesclar(antigo, semPin).igreja.pinSecretaria).toBeUndefined();
  });

  it('com a nuvem ativa, a restauração vence a versão que está na nuvem', () => {
    const { state } = fixture();
    state.byobSync = { provider: 'turso', url: 'libsql://x', authToken: 't' };
    const nuvem = structuredClone(state);
    nuvem.pessoas[0]!.nome = 'Nome errado';
    nuvem.pessoas[0]!.updatedAt = new Date(Date.now() - 1000).toISOString();
    expect(mesclar(aplicarRestauracao(nuvem, state), nuvem).pessoas[0]!.nome).toBe('Ana');
  });
});

describe('Dados da igreja na nuvem', () => {
  function nuvemCom(remoto: AppState) {
    vi.stubGlobal('fetch', async (_u: string, o: { body: string }) => ({
      ok: true,
      status: 200,
      json: async () => ({
        results: JSON.parse(o.body).requests.map((r: { stmt?: { sql: string } }) => ({
          type: 'ok',
          response: {
            type: 'execute',
            result: {
              rows: r.stmt?.sql.startsWith('SELECT payload')
                ? [[{ type: 'text', value: exportJSON(remoto) }]]
                : [],
            },
          },
        })),
      }),
    }));
  }

  it('aparelho novo não apaga nome, PIX e PINs da nuvem, nem se o usuário editar algo no meio', async () => {
    const { state: remoto, chamada } = fixture();
    remoto.igreja.chavePix = 'pix-da-igreja';
    remoto.updatedAt = ANTES;
    nuvemCom(remoto);
    for (const updatedAt of [new Date().toISOString(), undefined]) {
      const { state: novo } = fixture();
      novo.igreja = { nome: 'Outra', chavePix: '', whatsappSecretaria: '', updatedAt };
      const res = await sincronizarComTurso(novo, 'https://x.test', 't');
      if (!res.success) throw new Error(res.error);
      const editado = { ...novo, chamadas: upsertChamada([], chamada) };
      for (const s of [res.state, reconciliarPosSync(novo, editado, res.state)]) {
        expect(s.igreja).toMatchObject({
          nome: 'Igreja X', chavePix: 'pix-da-igreja', pinSecretaria: '4821',
        });
      }
    }
  });

  it('aparelho já conectado continua podendo alterar os dados da igreja', async () => {
    const { state: remoto } = fixture();
    nuvemCom(remoto);
    const local = structuredClone(remoto);
    local.byobSync = {
      provider: 'turso', url: 'libsql://x.test', authToken: 't', lastSyncAt: ANTES,
    };
    local.igreja = { ...local.igreja, nome: 'Nome novo', updatedAt: new Date().toISOString() };
    const res = await sincronizarComTurso(local, 'https://x.test', 't');
    expect(res.success && res.state.igreja.nome).toBe('Nome novo');
  });

  it('ignora data futura forjada nos dados da igreja', () => {
    const { state } = fixture();
    state.igreja.updatedAt = ANTES;
    const forjado = structuredClone(state);
    forjado.igreja = { ...forjado.igreja, chavePix: 'golpe', updatedAt: '2999-01-01T00:00:00Z' };
    expect(mesclar(state, forjado).igreja.chavePix).toBe('');
  });

  it('troca de servidor vale mesmo se outra sincronização atualizou a data da conexão', () => {
    const { state } = fixture();
    const conexao = { provider: 'turso' as const, url: 'https://a.test', authToken: 'a' };
    const base = { ...state, byobSync: conexao };
    const atual = { ...base, byobSync: { ...conexao, lastSyncAt: DEPOIS } };
    const novo = { ...base, byobSync: { ...conexao, url: 'https://b.test' } };
    expect(reconciliarPosSync(base, atual, novo).byobSync?.url).toBe('https://b.test');
  });
});

describe('Google Drive', () => {
  function prepararLogin(temBackup: boolean) {
    const dados = new Map<string, string>([
      ['openebd_gdrive_pkce_v1', JSON.stringify({
        codeVerifier: 'v', state: 'certo', clientId: 'c', redirectUri: 'http://127.0.0.1/callback',
      })],
    ]);
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => dados.get(k) ?? null,
      setItem: (k: string, v: string) => void dados.set(k, v),
      removeItem: (k: string) => void dados.delete(k),
    });
    const rede = vi.fn(async (url: string, _init?: { method?: string }) => ({
      ok: true,
      status: 200,
      json: async () =>
        url.includes('/token')
          ? { access_token: 'a', refresh_token: 'r', expires_in: 3600 }
          : url.includes('/about')
            ? { user: { emailAddress: 'x@y.test' } }
            : { files: temBackup ? [{ id: 'f1' }] : [] },
    }));
    vi.stubGlobal('fetch', rede);
    return rede;
  }
  const envios = (rede: ReturnType<typeof prepararLogin>) =>
    rede.mock.calls.filter(([url]) => url.includes('/upload/')).length;

  it('não sobrescreve um backup existente antes da escolha do usuário', async () => {
    const rede = prepararLogin(true);
    const login = await concluirLoginGoogleDrive('http://127.0.0.1/callback?code=abc&state=certo');
    expect(login.success && login.auth.aguardandoDecisao).toBe(true);
    expect((await salvarBackupNoGoogleDrive(fixture().state)).success).toBe(false);
    expect(envios(rede)).toBe(0);
    liberarBackupAutomatico();
    expect((await salvarBackupNoGoogleDrive(fixture().state)).success).toBe(true);
    expect(envios(rede)).toBe(1);
  });

  it('libera o backup direto quando a conta está vazia', async () => {
    prepararLogin(false);
    const login = await concluirLoginGoogleDrive('http://127.0.0.1/callback?code=abc&state=certo');
    expect(login.success && login.auth.aguardandoDecisao).toBe(false);
  });

  it('recusa retorno de login sem state ou com state errado', async () => {
    const rede = prepararLogin(false);
    for (const q of ['code=abc', 'code=abc&state=errado']) {
      expect((await concluirLoginGoogleDrive(`http://127.0.0.1/callback?${q}`)).success).toBe(false);
    }
    expect(rede).not.toHaveBeenCalled();
  });
});

describe('Entradas inválidas', () => {
  it('recusa backup com itens corrompidos e descarta-os ao mesclar', () => {
    const { state } = fixture();
    const ruim = JSON.stringify({ ...state, pedidos: [null] });
    expect(importJSON(ruim).success).toBe(false);
    expect(mesclar(state, JSON.parse(ruim)).pedidos).toEqual([]);
  });

  it('interpreta status e quantidade da planilha sem marcar dívida como paga', () => {
    const { state, tri } = fixture();
    const ler = (Status: string, Quantidade: unknown = 1) =>
      analisarPlanilhaPedidos(state, tri.id, [
        { Responsável: 'Z', Classe: 'Adultos', Edição: 'Aluno', Quantidade, Pagamento: 'PIX', Status },
      ]).linhas[0]!;
    const casos = {
      'Não pago': 'Pendente', 'A ser pago': 'Pendente', 'A pagar': 'Pendente',
      'Parcialmente pago': 'Parcial', Cancelado: 'Cancelado', Pago: 'Pago', ok: 'Pago', '': 'Pendente',
    };
    for (const [texto, esperado] of Object.entries(casos)) {
      expect(ler(texto).statusPagamento, texto).toBe(esperado);
    }
    expect(ler('Pago', 0).status).toBe('invalido');
    expect(ler('Pago', 'dois').status).toBe('invalido');
    expect(ler('Pago', '').quantidade).toBe(1);
  });

  it('monta o link do WhatsApp para DDD 55 e sem destinatário', () => {
    expect(buildWhatsAppUrl('55999991234', 'x')).toBe('https://wa.me/5555999991234?text=x');
    expect(buildWhatsAppUrl('5511999991234', 'x')).toBe('https://wa.me/5511999991234?text=x');
    expect(buildWhatsAppUrl('', 'x')).toBe('https://wa.me/?text=x');
  });
});
