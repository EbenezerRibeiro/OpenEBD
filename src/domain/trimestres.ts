import type { AppState, CatalogoItem, Trimestre } from './types.ts';

interface Unificavel {
  id: string;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string | null;
  unidoEm?: string;
}

const instante = (iso?: string) => Date.parse(iso ?? '') || 0;

/** Ordem que não muda entre aparelhos: o mais antigo primeiro, com desempate por id. */
function maisAntigoPrimeiro(a: Unificavel, b: Unificavel): number {
  return instante(a.createdAt) - instante(b.createdAt) || (a.id < b.id ? -1 : 1);
}

/** Segue `unidoEm` até o registro que ficou no lugar. */
function criarResolvedor(lista: Unificavel[]): (id: string) => string {
  const porId = new Map(lista.map((i) => [i.id, i]));
  return (id) => {
    const vistos = new Set<string>();
    let atual = id;
    while (!vistos.has(atual)) {
      vistos.add(atual);
      const item = porId.get(atual);
      const destino = item?.deletedAt ? item.unidoEm : undefined;
      if (!destino || !porId.has(destino)) break;
      atual = destino;
    }
    return atual;
  };
}

/**
 * Dois aparelhos podem ter unido o mesmo par em sentidos opostos antes de se falarem.
 * Sem isto, ambos ficariam marcados como excluídos e os dados sumiriam das telas.
 */
function desfazerCiclos<T extends Unificavel>(lista: T[], agora: string): T[] {
  const porId = new Map(lista.map((i) => [i.id, i]));
  const reviver = new Set<string>();
  for (const inicio of lista) {
    const caminho: T[] = [];
    let atual: T | undefined = inicio;
    while (atual?.deletedAt && atual.unidoEm && !caminho.includes(atual)) {
      caminho.push(atual);
      atual = porId.get(atual.unidoEm);
    }
    if (atual && caminho.includes(atual)) {
      const ciclo = caminho.slice(caminho.indexOf(atual)).sort(maisAntigoPrimeiro);
      reviver.add(ciclo[0]!.id);
    }
  }
  if (reviver.size === 0) return lista;
  return lista.map((i) =>
    reviver.has(i.id) ? { ...i, deletedAt: null, unidoEm: undefined, updatedAt: agora } : i,
  );
}

const chaveTrimestre = (t: Trimestre) => `${Number(t.ano)}-${Number(t.numero)}`;

const chaveRevista = (c: CatalogoItem) =>
  [c.trimestreId, c.classe, c.edicao].map((s) => String(s ?? '').trim().toLowerCase()).join('|');

/**
 * Une trimestres do mesmo ano e número, criados separadamente em aparelhos diferentes, e leva
 * junto chamadas, ofertas, pedidos, revistas e movimentações. O trimestre unido continua na
 * lista, excluído e com `unidoEm`, para redirecionar dados que ainda cheguem com o id antigo.
 *
 * Quem chama deve deduplicar chamadas e ofertas depois.
 */
export function unirTrimestresDuplicados(state: AppState): AppState {
  const agora = new Date().toISOString();
  let trimestres = desfazerCiclos(state.trimestres, agora);

  const grupos = new Map<string, Trimestre[]>();
  for (const t of trimestres) {
    if (t.deletedAt || !t.ano || !t.numero) continue;
    grupos.set(chaveTrimestre(t), [...(grupos.get(chaveTrimestre(t)) ?? []), t]);
  }

  // O que já tem revistas ou pedidos é o da secretaria; o criado sozinho pelo app não tem.
  const emUso = new Set([...state.catalogo, ...state.pedidos].map((i) => i.trimestreId));
  for (const grupo of grupos.values()) {
    if (grupo.length < 2) continue;
    const fica = [...grupo].sort(
      (a, b) => Number(emUso.has(b.id)) - Number(emUso.has(a.id)) || maisAntigoPrimeiro(a, b),
    )[0]!;
    const ids = new Set(grupo.map((t) => t.id));
    const outroAtivo = trimestres.some((t) => !t.deletedAt && t.ativo && !ids.has(t.id));
    const ativo = fica.ativo || (!outroAtivo && grupo.some((t) => t.ativo));
    trimestres = trimestres.map((t) => {
      if (!ids.has(t.id)) return t;
      if (t.id === fica.id) return t.ativo === ativo ? t : { ...t, ativo, updatedAt: agora };
      return { ...t, ativo: false, deletedAt: agora, updatedAt: agora, unidoEm: fica.id };
    });
  }

  if (!trimestres.some((t) => t.deletedAt && t.unidoEm)) {
    return trimestres === state.trimestres ? state : { ...state, trimestres };
  }

  const resolverTri = criarResolvedor(trimestres);
  const redirecionar = <T extends { trimestreId: string }>(lista: T[]): T[] =>
    lista.map((i) => {
      const trimestreId = resolverTri(i.trimestreId);
      return trimestreId === i.trimestreId ? i : { ...i, trimestreId };
    });

  let catalogo = desfazerCiclos(redirecionar(state.catalogo), agora);
  const destinos = new Set(trimestres.filter((t) => t.unidoEm).map((t) => resolverTri(t.id)));
  const principal = new Map<string, CatalogoItem>();
  for (const c of [...catalogo].sort(maisAntigoPrimeiro)) {
    if (c.deletedAt || !destinos.has(c.trimestreId)) continue;
    if (!principal.has(chaveRevista(c))) principal.set(chaveRevista(c), c);
  }
  catalogo = catalogo.map((c) => {
    const fica = c.deletedAt ? undefined : principal.get(chaveRevista(c));
    return !fica || fica.id === c.id
      ? c
      : { ...c, deletedAt: agora, updatedAt: agora, unidoEm: fica.id };
  });

  const resolverRevista = criarResolvedor(catalogo);
  const pedidos = redirecionar(state.pedidos).map((p) =>
    p.itens.some((i) => resolverRevista(i.catalogoId) !== i.catalogoId)
      ? { ...p, itens: p.itens.map((i) => ({ ...i, catalogoId: resolverRevista(i.catalogoId) })) }
      : p,
  );

  return {
    ...state,
    trimestres,
    catalogo,
    pedidos,
    chamadas: redirecionar(state.chamadas),
    ofertas: redirecionar(state.ofertas),
    movimentacoes: redirecionar(state.movimentacoes ?? []),
  };
}

/** Descobre a qual trimestre local pertence um pacote cujo trimestre este aparelho não conhece. */
export function trimestreParaData(trimestres: Trimestre[], data: string): Trimestre | undefined {
  const [ano, mes] = data.split('-').map(Number);
  const vivos = trimestres.filter((t) => !t.deletedAt);
  return (
    vivos.find((t) => t.ano === ano && t.numero === Math.ceil((mes ?? 0) / 3)) ??
    vivos.find((t) => t.ativo) ??
    vivos[0]
  );
}
