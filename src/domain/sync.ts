import {
  chaveChamada,
  chaveOferta,
  deduplicarPorChave,
  filtrarRegistrosValidos,
  migrateState,
  SCHEMA_VERSION,
  unificarTrimestres,
} from './business.ts';
import { trimestreParaData } from './trimestres.ts';
import type {
  AppState,
  ChamadaRegistro,
  ConfigIgreja,
  MicroPacoteDomingo,
  MicroPacoteEntrega,
  OfertaDomingo,
  Trimestre,
} from './types.ts';

function toTimestamp(iso?: string): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function mesclarPorLWW<
  T extends { id: string; updatedAt?: string; createdAt?: string; deletedAt?: string | null },
>(local: T[], remoto: T[]): T[] {
  const mapa = new Map<string, T>();
  for (const item of local) {
    mapa.set(item.id, item);
  }
  for (const item of remoto) {
    const atual = mapa.get(item.id);
    if (!atual) {
      mapa.set(item.id, item);
      continue;
    }
    const tsAtual = Math.max(toTimestamp(atual.updatedAt), toTimestamp(atual.deletedAt ?? undefined), toTimestamp(atual.createdAt));
    const tsRemoto = Math.max(toTimestamp(item.updatedAt), toTimestamp(item.deletedAt ?? undefined), toTimestamp(item.createdAt));
    if (tsRemoto > tsAtual) {
      mapa.set(item.id, item);
    } else if (tsRemoto === tsAtual && item.deletedAt && !atual.deletedAt) {
      mapa.set(item.id, item);
    }
  }
  return Array.from(mapa.values());
}

export function exportarMicroPacoteDomingo(
  state: AppState,
  trimestreId: string,
  dataDomingo: string,
  classeId?: string,
): string {
  const classesFiltradas = state.classes.filter(
    (c) => !classeId || c.id === classeId,
  );
  const chamadasFiltradas = state.chamadas.filter(
    (ch) =>
      ch.trimestreId === trimestreId &&
      ch.dataDomingo === dataDomingo &&
      (!classeId || ch.classeId === classeId),
  );
  const ofertasFiltradas = state.ofertas.filter(
    (o) =>
      o.trimestreId === trimestreId &&
      o.dataDomingo === dataDomingo &&
      (!classeId || o.classeId === classeId),
  );

  const pessoasIds = new Set(chamadasFiltradas.map((c) => c.pessoaId));
  const pessoasFiltradas = state.pessoas.filter(
    (p) =>
      pessoasIds.has(p.id) ||
      (classeId
        ? p.classeId === classeId || (p.papel === 'professor' && p.classeLecionaId === classeId)
        : true),
  );

  const entregas: MicroPacoteEntrega[] = [];
  for (const ped of state.pedidos) {
    if (ped.trimestreId !== trimestreId) continue;
    for (const item of ped.itens) {
      if (item.entregue) {
        entregas.push({
          pedidoId: ped.id,
          itemId: item.id,
          entregue: true,
          atualizadoEm: ped.atualizadoEm,
        });
      }
    }
  }

  const pacote: MicroPacoteDomingo = {
    tipo: 'openebd-micro-pacote',
    schemaVersion: SCHEMA_VERSION,
    exportadoEm: new Date().toISOString(),
    trimestreId,
    trimestre: state.trimestres.find((t) => t.id === trimestreId),
    dataDomingo,
    classeId,
    classes: classesFiltradas,
    pessoas: pessoasFiltradas,
    chamadas: chamadasFiltradas,
    ofertas: ofertasFiltradas,
    entregas,
  };

  return JSON.stringify(pacote, null, 2);
}

function mesclarIgreja(local: AppState, remoto: AppState): ConfigIgreja {
  // Data no futuro (relógio errado ou arquivo adulterado) venceria toda correção posterior.
  const limite = Date.now() + 24 * 60 * 60 * 1000;
  const instante = (iso?: string) => {
    const ts = toTimestamp(iso);
    return ts > limite ? 0 : ts;
  };
  const tsLocal = instante(local.igreja.updatedAt);
  const tsRemoto = instante(remoto.igreja.updatedAt);
  // A edição mais recente vence por inteiro, o que também propaga a remoção de um PIN.
  if (tsLocal !== tsRemoto) return tsRemoto > tsLocal ? remoto.igreja : local.igreja;

  // Dados de versões antigas, sem data própria.
  const localEhPadrao =
    !local.igreja.nome ||
    local.igreja.nome === 'Minha Igreja EBD' ||
    local.trimestres.length === 0;
  const remotoMaisRecente = toTimestamp(remoto.updatedAt) > toTimestamp(local.updatedAt);
  const remotoTemIgreja =
    Boolean(remoto.igreja.nome) && remoto.igreja.nome !== 'Minha Igreja EBD';
  const [vence, perde] =
    (localEhPadrao || remotoMaisRecente) && remotoTemIgreja
      ? [remoto.igreja, local.igreja]
      : [local.igreja, remoto.igreja];
  return {
    ...perde,
    ...vence,
    chavePix: vence.chavePix || perde.chavePix,
    whatsappSecretaria: vence.whatsappSecretaria || perde.whatsappSecretaria,
    pinSecretaria: vence.pinSecretaria ?? perde.pinSecretaria,
    pinProfessores: vence.pinProfessores ?? perde.pinProfessores,
  };
}

/**
 * Junta o resultado de uma sincronização ao estado atual, preservando o que o usuário
 * editou enquanto a rede respondia.
 */
export function reconciliarPosSync(
  base: AppState,
  atual: AppState,
  sincronizado: AppState,
): AppState {
  if (atual === base) return sincronizado;
  const res = importarEMesclarPacote(atual, JSON.stringify(sincronizado));
  if (!res.success) return atual;
  // Compara os valores: cada sincronização recria o objeto só para atualizar a data.
  const mesmaConexao =
    atual.byobSync?.provider === base.byobSync?.provider &&
    atual.byobSync?.url === base.byobSync?.url &&
    atual.byobSync?.authToken === base.byobSync?.authToken;
  return {
    ...res.state,
    igreja: atual.igreja === base.igreja ? sincronizado.igreja : res.state.igreja,
    // Se a conexão foi trocada ou removida no meio do caminho, a escolha do usuário vale.
    byobSync: mesmaConexao ? sincronizado.byobSync : atual.byobSync,
  };
}

export interface ResultadoMergeSync {
  success: true;
  state: AppState;
  resumo: {
    tipo: 'micro-pacote' | 'backup-completo';
    classesMescladas: number;
    pessoasMescladas: number;
    chamadasMescladas: number;
    ofertasMescladas: number;
    entregasAplicadas: number;
  };
}

export function importarEMesclarPacote(
  stateAtual: AppState,
  rawJson: string,
): ResultadoMergeSync | { success: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return { success: false, error: 'Arquivo JSON inválido.' };
    }

    if (parsed.tipo === 'openebd-micro-pacote') {
      const pkg = parsed as MicroPacoteDomingo;
      const classes = mesclarPorLWW(stateAtual.classes, filtrarRegistrosValidos(pkg.classes));
      const pessoas = mesclarPorLWW(stateAtual.pessoas, filtrarRegistrosValidos(pkg.pessoas));

      // O aparelho do professor pode ter criado o próprio trimestre ao começar sem internet.
      const conhecido = stateAtual.trimestres.some((t) => t.id === pkg.trimestreId);
      const [triRecebido] = filtrarRegistrosValidos<Trimestre>([pkg.trimestre]);
      const adicionar =
        !conhecido && triRecebido?.id === pkg.trimestreId && !triRecebido.deletedAt;
      const trimestres = adicionar
        ? [...stateAtual.trimestres, { ...triRecebido!, ativo: false, unidoEm: undefined }]
        : stateAtual.trimestres;
      const destino =
        conhecido || adicionar
          ? undefined
          : trimestreParaData(stateAtual.trimestres, String(pkg.dataDomingo ?? ''))?.id;
      const noTrimestreLocal = <T extends { trimestreId: string }>(lista: T[]): T[] =>
        destino
          ? lista.map((i) => (i.trimestreId === pkg.trimestreId ? { ...i, trimestreId: destino } : i))
          : lista;

      const chamadas = deduplicarPorChave(
        mesclarPorLWW(
          stateAtual.chamadas,
          noTrimestreLocal(filtrarRegistrosValidos<ChamadaRegistro>(pkg.chamadas)),
        ),
        chaveChamada,
      );
      const ofertas = deduplicarPorChave(
        mesclarPorLWW(
          stateAtual.ofertas,
          noTrimestreLocal(filtrarRegistrosValidos<OfertaDomingo>(pkg.ofertas)),
        ),
        chaveOferta,
      );

      let entregasAplicadas = 0;
      const pedidos = stateAtual.pedidos.map((ped) => {
        const entregasDoPedido = (pkg.entregas ?? []).filter((e) => e.pedidoId === ped.id);
        if (entregasDoPedido.length === 0) return ped;
        let mudou = false;
        const itens = ped.itens.map((it) => {
          const match = entregasDoPedido.find((e) => e.itemId === it.id);
          if (match && match.entregue && !it.entregue) {
            mudou = true;
            entregasAplicadas++;
            return { ...it, entregue: true };
          }
          return it;
        });
        return mudou ? { ...ped, itens, atualizadoEm: new Date().toISOString() } : ped;
      });

      const next: AppState = unificarTrimestres({
        ...stateAtual,
        updatedAt: new Date().toISOString(),
        trimestres,
        classes,
        pessoas,
        chamadas,
        ofertas,
        pedidos,
      });

      return {
        success: true,
        state: next,
        resumo: {
          tipo: 'micro-pacote',
          classesMescladas: pkg.classes?.length ?? 0,
          pessoasMescladas: pkg.pessoas?.length ?? 0,
          chamadasMescladas: pkg.chamadas?.length ?? 0,
          ofertasMescladas: pkg.ofertas?.length ?? 0,
          entregasAplicadas,
        },
      };
    }

    if (Array.isArray(parsed.trimestres) && Array.isArray(parsed.pedidos)) {
      const remoto = migrateState(parsed);
      const trimestres = mesclarPorLWW(stateAtual.trimestres, remoto.trimestres);
      const classes = mesclarPorLWW(stateAtual.classes, remoto.classes);
      const pessoas = mesclarPorLWW(stateAtual.pessoas, remoto.pessoas);
      const catalogo = mesclarPorLWW(stateAtual.catalogo, remoto.catalogo);
      const chamadas = deduplicarPorChave(
        mesclarPorLWW(stateAtual.chamadas, remoto.chamadas),
        chaveChamada,
      );
      const ofertas = deduplicarPorChave(
        mesclarPorLWW(stateAtual.ofertas, remoto.ofertas),
        chaveOferta,
      );
      const movimentacoes = mesclarPorLWW(
        stateAtual.movimentacoes ?? [],
        remoto.movimentacoes ?? [],
      );
      const equipe = mesclarPorLWW(
        stateAtual.equipe ?? [],
        remoto.equipe ?? [],
      );

      const pedidosLocalAdaptado = stateAtual.pedidos.map((p) => ({ ...p, updatedAt: p.atualizadoEm }));
      const pedidosRemotoAdaptado = remoto.pedidos.map((p) => ({ ...p, updatedAt: p.atualizadoEm }));
      const pedidos = mesclarPorLWW(pedidosLocalAdaptado, pedidosRemotoAdaptado).map(
        ({ updatedAt: _u, ...rest }) => rest,
      );

      return {
        success: true,
        state: unificarTrimestres({
          ...stateAtual,
          updatedAt: new Date().toISOString(),
          igreja: mesclarIgreja(stateAtual, remoto),
          trimestres,
          classes,
          pessoas,
          catalogo,
          pedidos,
          chamadas,
          ofertas,
          movimentacoes,
          equipe,
        }),
        resumo: {
          tipo: 'backup-completo',
          classesMescladas: remoto.classes.length,
          pessoasMescladas: remoto.pessoas.length,
          chamadasMescladas: remoto.chamadas.length,
          ofertasMescladas: remoto.ofertas.length,
          entregasAplicadas: 0,
        },
      };
    }

    return {
      success: false,
      error: 'Formato de pacote não reconhecido (esperado micro-pacote ou backup OpenEBD).',
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erro ao ler JSON de sincronização.',
    };
  }
}
