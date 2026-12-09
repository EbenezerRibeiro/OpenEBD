import { migrateState, SCHEMA_VERSION } from './business.ts';
import type { AppState, MicroPacoteDomingo, MicroPacoteEntrega } from './types.ts';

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
      const classes = mesclarPorLWW(stateAtual.classes, pkg.classes ?? []);
      const pessoas = mesclarPorLWW(stateAtual.pessoas, pkg.pessoas ?? []);
      const chamadas = mesclarPorLWW(stateAtual.chamadas, pkg.chamadas ?? []);
      const ofertas = mesclarPorLWW(stateAtual.ofertas, pkg.ofertas ?? []);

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

      const next: AppState = {
        ...stateAtual,
        updatedAt: new Date().toISOString(),
        classes,
        pessoas,
        chamadas,
        ofertas,
        pedidos,
      };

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
      const chamadas = mesclarPorLWW(stateAtual.chamadas, remoto.chamadas);
      const ofertas = mesclarPorLWW(stateAtual.ofertas, remoto.ofertas);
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

      const localEhPadrao =
        !stateAtual.igreja.nome ||
        stateAtual.igreja.nome === 'Minha Igreja EBD' ||
        stateAtual.trimestres.length === 0;
      const remotoMaisRecente = toTimestamp(remoto.updatedAt) > toTimestamp(stateAtual.updatedAt);
      const remotoTemIgreja =
        Boolean(remoto.igreja.nome) && remoto.igreja.nome !== 'Minha Igreja EBD';

      const igrejaMesclada =
        (localEhPadrao || remotoMaisRecente) && remotoTemIgreja
          ? {
              ...stateAtual.igreja,
              ...remoto.igreja,
              chavePix: remoto.igreja.chavePix || stateAtual.igreja.chavePix,
              whatsappSecretaria:
                remoto.igreja.whatsappSecretaria || stateAtual.igreja.whatsappSecretaria,
              pinSecretaria: remoto.igreja.pinSecretaria ?? stateAtual.igreja.pinSecretaria,
              pinProfessores: remoto.igreja.pinProfessores ?? stateAtual.igreja.pinProfessores,
            }
          : {
              ...remoto.igreja,
              ...stateAtual.igreja,
              chavePix: stateAtual.igreja.chavePix || remoto.igreja.chavePix,
              whatsappSecretaria:
                stateAtual.igreja.whatsappSecretaria || remoto.igreja.whatsappSecretaria,
              pinSecretaria: stateAtual.igreja.pinSecretaria ?? remoto.igreja.pinSecretaria,
              pinProfessores: stateAtual.igreja.pinProfessores ?? remoto.igreja.pinProfessores,
            };

      return {
        success: true,
        state: {
          ...stateAtual,
          updatedAt: new Date().toISOString(),
          igreja: igrejaMesclada,
          trimestres,
          classes,
          pessoas,
          catalogo,
          pedidos,
          chamadas,
          ofertas,
          movimentacoes,
          equipe,
        },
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
