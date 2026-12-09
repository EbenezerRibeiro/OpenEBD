import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  History,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  buildWhatsAppUrl,
  criarPedido,
  diasAteDataLimite,
  formatBRL,
  isCatalogoAtivo,
  isNotDeleted,
} from '../domain/business.ts';
import { getDependentes } from '../domain/attendance.ts';
import type { FormaPagamento, Pedido, Pessoa } from '../domain/types.ts';
import { openExternalUrl } from '../utils/platform.ts';
import { useApp } from '../context/AppContext.tsx';
import type { AppRoute } from '../components/AppShell.tsx';

interface SelecaoRevista {
  quantidade: number;
  pessoaId?: string;
  paraQuem: string;
}

export function NovoPedidoPage({
  onNavigate,
  preselectedResponsavelId,
}: {
  onNavigate: (r: AppRoute) => void;
  preselectedResponsavelId?: string | null;
}) {
  const { state, trimestreAtivo, updateState } = useApp();

  const trimestresDisponiveis = useMemo(
    () =>
      state.trimestres
        .filter(isNotDeleted)
        .sort((a, b) => b.ano - a.ano || b.numero - a.numero),
    [state.trimestres],
  );

  const [trimestreSelecionadoId, setTrimestreSelecionadoId] = useState<string>('');
  const trimestreAlvo = useMemo(() => {
    if (trimestreSelecionadoId) {
      const enc = trimestresDisponiveis.find((t) => t.id === trimestreSelecionadoId);
      if (enc) return enc;
    }
    return trimestreAtivo ?? trimestresDisponiveis[0];
  }, [trimestreSelecionadoId, trimestresDisponiveis, trimestreAtivo]);

  const catalogoTrimestre = useMemo(
    () =>
      trimestreAlvo
        ? state.catalogo.filter((c) => c.trimestreId === trimestreAlvo.id && isCatalogoAtivo(c))
        : [],
    [state.catalogo, trimestreAlvo],
  );

  const catalogoAgrupado = useMemo(() => {
    const mapa = new Map<string, typeof catalogoTrimestre>();
    for (const cat of catalogoTrimestre) {
      const lista = mapa.get(cat.classe) ?? [];
      lista.push(cat);
      mapa.set(cat.classe, lista);
    }
    return Array.from(mapa.entries());
  }, [catalogoTrimestre]);

  const pessoasAtivas = useMemo(
    () => state.pessoas.filter((p) => isNotDeleted(p) && p.ativo).sort((a, b) => a.nome.localeCompare(b.nome)),
    [state.pessoas],
  );

  const responsaveisConhecidos = useMemo(() => {
    const mapa = new Map<string, Pedido>();
    const ordenados = [...state.pedidos]
      .filter(isNotDeleted)
      .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
    for (const p of ordenados) {
      const chave = p.responsavelNome.trim().toLowerCase();
      if (chave && !mapa.has(chave)) mapa.set(chave, p);
    }
    return mapa;
  }, [state.pedidos]);

  const [responsavelId, setResponsavelId] = useState<string | undefined>(undefined);
  const [responsavelNome, setResponsavelNome] = useState('');
  const [responsavelWhatsapp, setResponsavelWhatsapp] = useState('');
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>('PIX');
  const [observacao, setObservacao] = useState('');
  const [selecoes, setSelecoes] = useState<Record<string, SelecaoRevista>>({});
  const [revistaSelect, setRevistaSelect] = useState('');
  const [erro, setErro] = useState('');
  const [avisoHistorico, setAvisoHistorico] = useState('');
  const [pedidoSalvo, setPedidoSalvo] = useState<Pedido | null>(null);

  const aplicarPedidoAnterior = (anterior: Pedido, pessoa?: Pessoa) => {
    setResponsavelId(pessoa?.id ?? anterior.responsavelId);
    setResponsavelNome(pessoa?.nome ?? anterior.responsavelNome);
    setResponsavelWhatsapp(pessoa?.whatsapp || anterior.responsavelWhatsapp || '');
    setFormaPagamento(anterior.formaPagamento);

    const mapa: Record<string, SelecaoRevista> = {};
    for (const itemAnt of anterior.itens) {
      const catAtual = catalogoTrimestre.find(
        (c) =>
          c.classe.toLowerCase() === itemAnt.classe.toLowerCase() &&
          c.edicao.toLowerCase() === itemAnt.edicao.toLowerCase(),
      );
      if (catAtual) {
        const atual = mapa[catAtual.id];
        mapa[catAtual.id] = {
          quantidade: (atual?.quantidade ?? 0) + itemAnt.quantidade,
          pessoaId: itemAnt.pessoaId ?? pessoa?.id,
          paraQuem: atual?.paraQuem || itemAnt.paraQuem || '',
        };
      }
    }
    setSelecoes(mapa);
    setAvisoHistorico(`Preenchido com base no último pedido de ${anterior.responsavelNome}.`);
  };

  const preencherPorPessoa = (pessoa: Pessoa) => {
    const anterior = responsaveisConhecidos.get(pessoa.nome.trim().toLowerCase());
    if (anterior) {
      aplicarPedidoAnterior(anterior, pessoa);
      return;
    }

    setResponsavelId(pessoa.id);
    setResponsavelNome(pessoa.nome);
    if (pessoa.whatsapp) setResponsavelWhatsapp(pessoa.whatsapp);

    const familia = [pessoa, ...getDependentes(pessoasAtivas, pessoa.id)];
    const mapa: Record<string, SelecaoRevista> = {};
    for (const membro of familia) {
      const turmaEfetivaId =
        membro.papel === 'professor' && membro.classeLecionaId
          ? membro.classeLecionaId
          : membro.classeId;
      const clsNome = state.classes.find((c) => c.id === turmaEfetivaId)?.nome ?? '';
      const edicaoAlvo = membro.papel === 'professor' ? 'Mestre' : 'Aluno';
      const cat =
        catalogoTrimestre.find(
          (c) =>
            c.classe.toLowerCase() === clsNome.toLowerCase() &&
            c.edicao.toLowerCase() === edicaoAlvo.toLowerCase(),
        ) ?? catalogoTrimestre.find((c) => c.classe.toLowerCase() === clsNome.toLowerCase());
      if (cat) {
        const atual = mapa[cat.id];
        mapa[cat.id] = {
          quantidade: (atual?.quantidade ?? 0) + 1,
          pessoaId: membro.id,
          paraQuem: atual?.paraQuem ? `${atual.paraQuem}, ${membro.nome}` : membro.nome,
        };
      }
    }
    setSelecoes(mapa);
    if (Object.keys(mapa).length > 0) {
      setAvisoHistorico(`Sugestão automática para ${pessoa.nome}.`);
    }
  };

  useEffect(() => {
    if (!preselectedResponsavelId) return;
    const p = pessoasAtivas.find((x) => x.id === preselectedResponsavelId);
    if (p) preencherPorPessoa(p);
  }, [preselectedResponsavelId]);

  const alterarQtd = (catId: string, delta: number) => {
    setSelecoes((prev) => {
      const atual = prev[catId] ?? { quantidade: 0, paraQuem: '' };
      const prox = Math.max(0, Math.min(50, atual.quantidade + delta));
      if (prox === 0) {
        const copia = { ...prev };
        delete copia[catId];
        return copia;
      }
      return { ...prev, [catId]: { ...atual, quantidade: prox } };
    });
  };

  const alterarParaQuem = (catId: string, paraQuem: string) => {
    setSelecoes((prev) => {
      const atual = prev[catId];
      if (!atual) return prev;
      return { ...prev, [catId]: { ...atual, paraQuem } };
    });
  };

  const itensSelecionados = useMemo(() => {
    return catalogoTrimestre
      .map((cat) => {
        const sel = selecoes[cat.id];
        if (!sel || sel.quantidade <= 0) return null;
        return { cat, ...sel };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [catalogoTrimestre, selecoes]);

  const totalRevistas = itensSelecionados.reduce((acc, i) => acc + i.quantidade, 0);
  const totalValor = itensSelecionados.reduce((acc, i) => acc + i.quantidade * i.cat.precoVenda, 0);

  const pedidoAnteriorDoNome = useMemo(() => {
    const norm = responsavelNome.trim().toLowerCase();
    return norm ? responsaveisConhecidos.get(norm) : undefined;
  }, [responsavelNome, responsaveisConhecidos]);

  if (!trimestreAlvo) {
    return (
      <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant p-8 text-center space-y-3 max-w-xl mx-auto">
        <p className="font-body text-body-md text-on-surface-variant">
          Nenhum trimestre configurado ainda.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('configuracao')}
          className="min-h-10 px-5 rounded-xl bg-primary text-on-primary font-label text-label-md"
        >
          Ir para Catálogo & Ajustes
        </button>
      </div>
    );
  }

  const diasRestantes = diasAteDataLimite(trimestreAlvo.dataLimitePedido);
  const pedidoTardio = diasRestantes !== null && diasRestantes < 0;

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    if (!responsavelNome.trim()) {
      setErro('Informe o nome do responsável pelo pedido.');
      return;
    }
    if (itensSelecionados.length === 0) {
      setErro('Selecione pelo menos 1 revista.');
      return;
    }

    const novo = criarPedido({
      trimestre: trimestreAlvo,
      responsavelId,
      responsavelNome: responsavelNome.trim(),
      responsavelWhatsapp,
      formaPagamento,
      statusPagamento: formaPagamento === 'Subsidiado' ? 'Subsidiado' : 'Pendente',
      observacao,
      itens: itensSelecionados.map((i) => ({
        catalogo: i.cat,
        quantidade: i.quantidade,
        pessoaId: i.pessoaId,
        paraQuem: i.paraQuem || undefined,
      })),
    });

    await updateState((prev) => ({
      ...prev,
      pedidos: [novo, ...prev.pedidos],
    }));
    setPedidoSalvo(novo);
  };

  const enviarSalvoNoWhatsApp = () => {
    if (!pedidoSalvo) return;
    const linhas = [
      `*Pedido de Revistas EBD — ${state.igreja.nome}*`,
      `Trimestre: ${trimestreAlvo.nome}`,
      `Responsável: *${pedidoSalvo.responsavelNome}*`,
      `Pagamento: ${pedidoSalvo.formaPagamento}`,
      '',
      ...pedidoSalvo.itens.map(
        (i) =>
          `• ${i.quantidade}x ${i.classe} (${i.edicao})${i.paraQuem ? ` — ${i.paraQuem}` : ''} — ${formatBRL(i.precoVendaUnitario * i.quantidade)}`,
      ),
      '',
      `Total: *${formatBRL(totalValor)}*`,
    ];
    const destino = state.igreja.whatsappSecretaria || pedidoSalvo.responsavelWhatsapp;
    void openExternalUrl(buildWhatsAppUrl(destino, linhas.join('\n')));
  };

  if (pedidoSalvo) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl bg-surface-container-lowest border border-outline-variant p-6 sm:p-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-success-container text-on-success-container flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-7 h-7" />
        </div>
        <div className="space-y-1">
          <h1 className="font-headline text-headline-md text-on-surface">
            Pedido registrado com sucesso!
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            {pedidoSalvo.responsavelNome} · {trimestreAlvo.nome} ·{' '}
            <strong className="text-on-surface tabular-nums">{formatBRL(totalValor)}</strong>
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5 pt-2 justify-center">
          {(state.igreja.whatsappSecretaria || pedidoSalvo.responsavelWhatsapp) && (
            <button
              type="button"
              onClick={enviarSalvoNoWhatsApp}
              className="min-h-11 px-5 rounded-xl bg-success text-white font-label text-label-lg inline-flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4" /> Enviar resumo no WhatsApp
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPedidoSalvo(null);
              setResponsavelNome('');
              setResponsavelWhatsapp('');
              setResponsavelId(undefined);
              setSelecoes({});
              setObservacao('');
              setAvisoHistorico('');
            }}
            className="min-h-11 px-5 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md"
          >
            Fazer outro pedido
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-5">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-primary-container/60 text-primary flex items-center justify-center shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </span>
          <div>
            <h1 className="font-display text-display-md-mobile md:text-headline-lg text-on-surface">
              Pedir Revistas
            </h1>
            <p className="font-body text-body-sm text-on-surface-variant">
              {state.igreja.nome} · {trimestreAlvo.nome}
            </p>
          </div>
        </div>

        {trimestresDisponiveis.length > 1 && (
          <select
            aria-label="Escolher trimestre"
            value={trimestreAlvo.id}
            onChange={(e) => {
              setTrimestreSelecionadoId(e.target.value);
              setSelecoes({});
              setAvisoHistorico('');
            }}
            className="min-h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-label text-label-md text-on-surface"
          >
            {trimestresDisponiveis.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
                {t.ativo ? ' (Em aula)' : ''}
              </option>
            ))}
          </select>
        )}
      </header>

      {pedidoTardio && (
        <div className="rounded-xl bg-warning-container/45 border border-warning/30 px-4 py-3 flex items-center gap-2.5 text-on-warning-container">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <p className="font-body text-body-sm">
            Prazo regular encerrado — o pedido será marcado como <strong>tardio</strong> para a secretaria.
          </p>
        </div>
      )}

      {erro && (
        <div className="rounded-xl bg-error-container text-on-error-container px-4 py-3 font-label text-label-md">
          {erro}
        </div>
      )}

      <form onSubmit={(e) => void handleSalvar(e)} className="space-y-4">
        {/* 1. Responsável */}
        <section className="rounded-2xl bg-surface-container-lowest border border-outline-variant p-5 space-y-3">
          <h2 className="font-title text-title-md text-on-surface">Seus Dados</h2>
          <div className="relative">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              required
              value={responsavelNome}
              onChange={(e) => {
                setResponsavelNome(e.target.value);
                setResponsavelId(undefined);
              }}
              placeholder="Seu nome completo *"
              className="w-full min-h-11 pl-9 pr-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
            />
          </div>
          <input
            type="tel"
            value={responsavelWhatsapp}
            onChange={(e) => setResponsavelWhatsapp(e.target.value)}
            placeholder="WhatsApp com DDD (opcional)"
            className="w-full min-h-11 px-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
          />

          {pedidoAnteriorDoNome && totalRevistas === 0 && catalogoTrimestre.length > 0 && (
            <button
              type="button"
              onClick={() => aplicarPedidoAnterior(pedidoAnteriorDoNome)}
              className="w-full px-3.5 py-2 rounded-xl border border-primary/30 bg-primary-container/25 text-primary font-label text-label-sm inline-flex items-center justify-center gap-1.5"
            >
              <History className="w-4 h-4" />
              Puxar último pedido de {pedidoAnteriorDoNome.responsavelNome}
            </button>
          )}

          {avisoHistorico && (
            <p className="font-body text-label-sm text-primary inline-flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" /> {avisoHistorico}
            </p>
          )}
        </section>

        {/* 2. Revistas */}
        <section className="rounded-2xl bg-surface-container-lowest border border-outline-variant p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-title text-title-md text-on-surface">Revistas do Pedido</h2>
            <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
              {totalRevistas} selecionada(s)
            </span>
          </div>

          <select
            aria-label="Selecionar revista"
            value={revistaSelect}
            onChange={(e) => {
              if (!e.target.value) return;
              alterarQtd(e.target.value, 1);
              setRevistaSelect('');
            }}
            className="w-full min-h-11 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface"
          >
            <option value="">+ Selecionar revista para adicionar...</option>
            {catalogoAgrupado.map(([clsNome, lista]) => (
              <optgroup key={clsNome} label={clsNome}>
                {lista.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.classe} ({cat.edicao}) — {formatBRL(cat.precoVenda)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          {itensSelecionados.length === 0 ? (
            <p className="rounded-xl border border-dashed border-outline-variant bg-surface-container-low/40 p-4 text-center font-body text-body-sm text-on-surface-variant">
              Escolha acima as revistas para você ou sua família.
            </p>
          ) : (
            <div className="rounded-xl border border-outline-variant divide-y divide-outline-variant overflow-hidden">
              {itensSelecionados.map(({ cat, quantidade, paraQuem }) => (
                <div key={cat.id} className="p-3.5 bg-primary-container/10 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-title text-body-md text-on-surface truncate">
                        {cat.classe}{' '}
                        <span className="font-body text-body-sm text-on-surface-variant">
                          ({cat.edicao})
                        </span>
                      </p>
                      <p className="font-body text-label-sm text-on-surface-variant tabular-nums">
                        {formatBRL(cat.precoVenda)} cada ·{' '}
                        <strong className="text-on-surface">
                          {formatBRL(cat.precoVenda * quantidade)}
                        </strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <div className="inline-flex items-center rounded-lg border border-outline-variant bg-surface-container-lowest p-0.5">
                        <button
                          type="button"
                          onClick={() => alterarQtd(cat.id, -1)}
                          className="w-8 h-8 rounded-md flex items-center justify-center"
                          aria-label="Diminuir"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-7 text-center font-title text-title-md tabular-nums">
                          {quantidade}
                        </span>
                        <button
                          type="button"
                          onClick={() => alterarQtd(cat.id, 1)}
                          className="w-8 h-8 rounded-md flex items-center justify-center text-primary"
                          aria-label="Aumentar"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => alterarQtd(cat.id, -quantidade)}
                        aria-label="Remover"
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-error"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={paraQuem}
                    onChange={(e) => alterarParaQuem(cat.id, e.target.value)}
                    placeholder="Para quem? (opcional)"
                    className="w-full min-h-9 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 3. Pagamento + Confirmar */}
        <section className="rounded-2xl bg-surface-container-lowest border border-outline-variant p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            {(['PIX', 'Dinheiro'] as const).map((fp) => (
              <button
                key={fp}
                type="button"
                onClick={() => setFormaPagamento(fp)}
                className={`min-h-10 rounded-xl border font-label text-label-md transition-all ${
                  formaPagamento === fp
                    ? 'bg-primary-container/40 border-primary text-primary font-semibold'
                    : 'bg-surface-container-low border-outline-variant text-on-surface-variant'
                }`}
              >
                {fp}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            placeholder="Observação (opcional)"
            className="w-full min-h-10 px-3.5 rounded-xl border border-outline-variant bg-surface-container-lowest font-body text-body-sm text-on-surface"
          />

          <div className="pt-2 border-t border-outline-variant flex items-center justify-between gap-3">
            <div>
              <p className="font-label text-label-sm text-on-surface-variant tabular-nums">
                {totalRevistas} {totalRevistas === 1 ? 'revista' : 'revistas'}
              </p>
              <p className="font-headline text-headline-sm text-on-surface tabular-nums">
                {formatBRL(totalValor)}
              </p>
            </div>
            <button
              type="submit"
              disabled={!responsavelNome.trim() || totalRevistas === 0}
              className="min-h-11 px-6 rounded-xl bg-primary text-on-primary font-label text-label-lg hover:opacity-95 active:scale-95 transition-all disabled:opacity-45"
            >
              Confirmar Pedido
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
