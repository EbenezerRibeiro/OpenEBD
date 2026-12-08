import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, History, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import {
  criarPedido,
  diasAteDataLimite,
  formatBRL,
  isCatalogoAtivo,
  isNotDeleted,
} from '../domain/business.ts';
import { getDependentes } from '../domain/attendance.ts';
import type { FormaPagamento, Pedido, Pessoa } from '../domain/types.ts';
import { useApp } from '../context/AppContext.tsx';
import type { AppRoute } from '../components/AppShell.tsx';

interface DraftItem {
  catalogoId: string;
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

  const catalogoTrimestre = useMemo(
    () =>
      trimestreAtivo
        ? state.catalogo.filter((c) => c.trimestreId === trimestreAtivo.id && isCatalogoAtivo(c))
        : [],
    [state.catalogo, trimestreAtivo],
  );

  const [responsavelId, setResponsavelId] = useState<string | undefined>(undefined);
  const [responsavelNome, setResponsavelNome] = useState('');
  const [responsavelWhatsapp, setResponsavelWhatsapp] = useState('');
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>('PIX');
  const [jaPago, setJaPago] = useState(false);
  const [observacao, setObservacao] = useState('');
  const [itensDraft, setItensDraft] = useState<DraftItem[]>(() =>
    catalogoTrimestre[0]
      ? [{ catalogoId: catalogoTrimestre[0].id, quantidade: 1, paraQuem: '' }]
      : [],
  );
  const [erro, setErro] = useState('');
  const [avisoHistorico, setAvisoHistorico] = useState('');

  const pessoasAtivas = useMemo(
    () => state.pessoas.filter((p) => isNotDeleted(p) && p.ativo),
    [state.pessoas],
  );

  const pessoasPorNome = useMemo(() => {
    const mapa = new Map<string, Pessoa>();
    for (const p of pessoasAtivas) {
      mapa.set(p.nome.trim().toLowerCase(), p);
    }
    return mapa;
  }, [pessoasAtivas]);

  const responsaveisConhecidos = useMemo(() => {
    const mapa = new Map<string, Pedido>();
    const ordenados = [...state.pedidos]
      .filter(isNotDeleted)
      .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
    for (const p of ordenados) {
      const chave = p.responsavelNome.trim().toLowerCase();
      if (chave && !mapa.has(chave)) {
        mapa.set(chave, p);
      }
    }
    return mapa;
  }, [state.pedidos]);

  const preencherPorPessoa = (pessoa: Pessoa) => {
    setResponsavelId(pessoa.id);
    setResponsavelNome(pessoa.nome);
    if (pessoa.whatsapp) setResponsavelWhatsapp(pessoa.whatsapp);

    // 1. Se houver pedido anterior, prioriza ele
    const anterior = responsaveisConhecidos.get(pessoa.nome.trim().toLowerCase());
    if (anterior) {
      setFormaPagamento(anterior.formaPagamento);
      const itensMapeados: DraftItem[] = [];
      for (const itemAnt of anterior.itens) {
        const catAtual = catalogoTrimestre.find(
          (c) =>
            c.classe.toLowerCase() === itemAnt.classe.toLowerCase() &&
            c.edicao.toLowerCase() === itemAnt.edicao.toLowerCase(),
        );
        if (catAtual) {
          itensMapeados.push({
            catalogoId: catAtual.id,
            quantidade: itemAnt.quantidade,
            pessoaId: itemAnt.pessoaId,
            paraQuem: itemAnt.paraQuem ?? '',
          });
        }
      }
      if (itensMapeados.length > 0) {
        setItensDraft(itensMapeados);
        setAvisoHistorico(
          `Revistas preenchidas com base no último pedido de ${anterior.responsavelNome}.`,
        );
        return;
      }
    }

    // 2. Caso contrário, sugere automaticamente revistas pela classe da pessoa + dependentes
    const familia = [pessoa, ...getDependentes(pessoasAtivas, pessoa.id)];
    const itensSugeridos: DraftItem[] = [];
    for (const membro of familia) {
      const clsNome = state.classes.find((c) => c.id === membro.classeId)?.nome ?? '';
      const edicaoAlvo = membro.papel === 'professor' ? 'Mestre' : 'Aluno';
      const cat =
        catalogoTrimestre.find(
          (c) =>
            c.classe.toLowerCase() === clsNome.toLowerCase() &&
            c.edicao.toLowerCase() === edicaoAlvo.toLowerCase(),
        ) ??
        catalogoTrimestre.find((c) => c.classe.toLowerCase() === clsNome.toLowerCase());
      if (cat) {
        itensSugeridos.push({
          catalogoId: cat.id,
          quantidade: 1,
          pessoaId: membro.id,
          paraQuem: membro.nome,
        });
      }
    }
    if (itensSugeridos.length > 0) {
      setItensDraft(itensSugeridos);
      setAvisoHistorico(
        `Sugestão automática pelas classes de ${pessoa.nome}${familia.length > 1 ? ` + ${familia.length - 1} dependente(s)` : ''}.`,
      );
    }
  };

  useEffect(() => {
    if (preselectedResponsavelId) {
      const pessoa = pessoasAtivas.find((p) => p.id === preselectedResponsavelId);
      if (pessoa) {
        preencherPorPessoa(pessoa);
      }
    }
  }, [preselectedResponsavelId]);

  const handleNomeChange = (valor: string) => {
    setResponsavelNome(valor);
    const chave = valor.trim().toLowerCase();
    const pessoaCad = pessoasPorNome.get(chave);
    if (pessoaCad) {
      preencherPorPessoa(pessoaCad);
      return;
    }
    setResponsavelId(undefined);

    const anterior = responsaveisConhecidos.get(chave);
    if (!anterior) {
      setAvisoHistorico('');
      return;
    }

    if (anterior.responsavelWhatsapp) {
      setResponsavelWhatsapp(anterior.responsavelWhatsapp);
    }
    setFormaPagamento(anterior.formaPagamento);

    const itensMapeados: DraftItem[] = [];
    for (const itemAnt of anterior.itens) {
      const catAtual = catalogoTrimestre.find(
        (c) =>
          c.classe.toLowerCase() === itemAnt.classe.toLowerCase() &&
          c.edicao.toLowerCase() === itemAnt.edicao.toLowerCase(),
      );
      if (catAtual) {
        itensMapeados.push({
          catalogoId: catAtual.id,
          quantidade: itemAnt.quantidade,
          pessoaId: itemAnt.pessoaId,
          paraQuem: itemAnt.paraQuem ?? '',
        });
      }
    }

    if (itensMapeados.length > 0) {
      setItensDraft(itensMapeados);
      setAvisoHistorico(
        `Revistas preenchidas com base no último pedido de ${anterior.responsavelNome}.`,
      );
    } else {
      setAvisoHistorico('');
    }
  };

  if (!trimestreAtivo) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center">
        <p className="font-body text-body-md text-on-surface-variant mb-gutter-md">
          Crie ou ative um trimestre antes de lançar pedidos.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('configuracao')}
          className="min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg"
        >
          Ir para Trimestres & Catálogo
        </button>
      </div>
    );
  }

  if (catalogoTrimestre.length === 0) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center">
        <p className="font-body text-body-md text-on-surface-variant mb-gutter-md">
          O trimestre <strong>{trimestreAtivo.nome}</strong> ainda não possui revistas no catálogo.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('configuracao')}
          className="min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg"
        >
          Cadastrar Catálogo
        </button>
      </div>
    );
  }

  const diasRestantes = diasAteDataLimite(trimestreAtivo.dataLimitePedido);
  const pedidoSeraTardio = diasRestantes !== null && diasRestantes < 0;

  const adicionarLinha = () => {
    const firstId = catalogoTrimestre[0]?.id ?? '';
    setItensDraft((prev) => [...prev, { catalogoId: firstId, quantidade: 1, paraQuem: '' }]);
  };

  const removerLinha = (idx: number) => {
    setItensDraft((prev) => prev.filter((_, i) => i !== idx));
  };

  const atualizarLinha = (idx: number, patch: Partial<DraftItem>) => {
    setItensDraft((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const totalCarrinho = itensDraft.reduce((acc, d) => {
    const cat = catalogoTrimestre.find((c) => c.id === d.catalogoId);
    return acc + (cat ? cat.precoVenda * d.quantidade : 0);
  }, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');

    if (!responsavelNome.trim()) {
      setErro('Informe o nome do responsável.');
      return;
    }

    const itensValidos = itensDraft
      .map((d) => ({
        catalogo: catalogoTrimestre.find((c) => c.id === d.catalogoId)!,
        quantidade: Number(d.quantidade) || 0,
        pessoaId: d.pessoaId,
        paraQuem: d.paraQuem,
      }))
      .filter((i) => i.catalogo && i.quantidade > 0);

    if (itensValidos.length === 0) {
      setErro('Adicione pelo menos uma revista ao pedido.');
      return;
    }

    const pedido = criarPedido({
      trimestre: trimestreAtivo,
      responsavelId,
      responsavelNome,
      responsavelWhatsapp,
      formaPagamento,
      statusPagamento:
        formaPagamento === 'Subsidiado' ? 'Subsidiado' : jaPago ? 'Pago' : 'Pendente',
      itens: itensValidos,
      observacao,
    });

    await updateState((prev) => ({
      ...prev,
      pedidos: [pedido, ...prev.pedidos],
    }));

    onNavigate('dashboard');
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <header>
        <h1 className="font-display text-display-md-mobile md:text-display-lg text-on-surface">
          Novo Pedido
        </h1>
      </header>

      {pedidoSeraTardio && (
        <div className="p-gutter-md rounded-md bg-warning-container text-on-warning-container border border-warning flex items-center gap-gutter-sm font-label text-label-md">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>
            O prazo de pedidos já encerrou. Este lançamento será marcado automaticamente como <strong>Pedido Tardio / Reserva</strong>.
          </span>
        </div>
      )}

      <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
        <h2 className="font-headline text-headline-md text-on-surface">
          1. Responsável pelo Pedido (Família)
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Nome do Responsável *
            </label>
            <input
              type="text"
              required
              list="responsaveis-conhecidos"
              value={responsavelNome}
              onChange={(e) => handleNomeChange(e.target.value)}
              placeholder="Ex.: Marcos & Ana Oliveira"
              className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md focus:border-primary focus:outline-none"
            />
            <datalist id="responsaveis-conhecidos">
              {Array.from(
                new Set([
                  ...pessoasAtivas.filter((p) => !p.responsavelFinanceiroId).map((p) => p.nome),
                  ...Array.from(responsaveisConhecidos.values()).map((p) => p.responsavelNome),
                ]),
              ).map((nomeItem) => (
                <option key={nomeItem} value={nomeItem} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              WhatsApp (com DDD)
            </label>
            <input
              type="tel"
              value={responsavelWhatsapp}
              onChange={(e) => setResponsavelWhatsapp(e.target.value)}
              placeholder="(11) 99999-0000"
              className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md items-end">
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Forma de Pagamento
            </label>
            <select
              value={formaPagamento}
              onChange={(e) => setFormaPagamento(e.target.value as FormaPagamento)}
              className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md focus:border-primary focus:outline-none"
            >
              <option value="PIX">PIX</option>
              <option value="Dinheiro">Dinheiro</option>
              <option value="Subsidiado">Subsidiado / Doação da Igreja</option>
            </select>
          </div>

          {formaPagamento !== 'Subsidiado' && (
            <label className="min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-low flex items-center gap-gutter-sm cursor-pointer">
              <input
                type="checkbox"
                checked={jaPago}
                onChange={(e) => setJaPago(e.target.checked)}
                className="w-5 h-5 accent-success"
              />
              <span className="font-label text-label-md text-on-surface">
                Já foi pago no ato do pedido
              </span>
            </label>
          )}
        </div>
      </section>

      <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-headline-md text-on-surface">
            2. Revistas do Carrinho
          </h2>
          <button
            type="button"
            onClick={adicionarLinha}
            className="min-h-10 px-gutter-md rounded border border-primary text-primary font-label text-label-md inline-flex items-center gap-1 hover:bg-primary-container/40"
          >
            <Plus className="w-4 h-4" /> Adicionar Revista
          </button>
        </div>

        {avisoHistorico && (
          <div className="p-gutter-sm px-gutter-md rounded bg-primary-container/40 text-on-primary-container font-label text-label-md flex items-center gap-gutter-xs">
            <History className="w-4 h-4 shrink-0" />
            <span>{avisoHistorico}</span>
          </div>
        )}

        <div className="flex flex-col gap-gutter-sm">
          {itensDraft.map((item, idx) => (
            <div
              key={idx}
              className="p-gutter-md rounded border border-outline-variant bg-surface-container-low grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end"
            >
              <div className="md:col-span-5">
                <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                  Revista / Classe
                </label>
                <select
                  value={item.catalogoId}
                  onChange={(e) => atualizarLinha(idx, { catalogoId: e.target.value })}
                  className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md"
                >
                  {catalogoTrimestre.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.classe} ({c.edicao}) — {formatBRL(c.precoVenda)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                  Qtd
                </label>
                <input
                  type="number"
                  min={1}
                  value={item.quantidade}
                  onChange={(e) =>
                    atualizarLinha(idx, { quantidade: Math.max(1, Number(e.target.value)) })
                  }
                  className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest font-mono text-mono-md tabular-nums"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                  Para quem é? (opcional)
                </label>
                <input
                  type="text"
                  value={item.paraQuem}
                  onChange={(e) => atualizarLinha(idx, { paraQuem: e.target.value })}
                  placeholder="Ex.: Esposa, Filho..."
                  className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md"
                />
              </div>

              <div className="md:col-span-1 flex justify-end">
                {itensDraft.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removerLinha(idx)}
                    aria-label="Remover item"
                    className="min-h-11 min-w-11 rounded flex items-center justify-center text-error hover:bg-error-container"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div>
          <label className="block font-label text-label-md text-on-surface-variant mb-1">
            Observação (opcional)
          </label>
          <input
            type="text"
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            placeholder="Ex.: Entregar junto com a classe de Adultos"
            className="w-full min-h-11 px-gutter-md rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md"
          />
        </div>
      </section>

      {erro && (
        <div className="p-gutter-md rounded bg-error-container text-on-error-container font-label text-label-md">
          {erro}
        </div>
      )}

      <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <span className="font-label text-label-md text-on-surface-variant">Total do Pedido</span>
          <p className="font-headline text-headline-lg text-primary tabular-nums">
            {formatBRL(totalCarrinho)}
          </p>
        </div>

        <button
          type="submit"
          className="w-full sm:w-auto min-h-12 px-7 rounded-full bg-primary text-on-primary font-label text-label-lg inline-flex items-center justify-center gap-2 hover:bg-on-primary-container transition-colors"
        >
          <ShoppingCart className="w-5 h-5" />
          Salvar pedido
        </button>
      </div>
    </form>
  );
}
