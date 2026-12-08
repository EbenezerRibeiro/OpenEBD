import React, { useMemo, useState } from 'react';
import {
  ListPlus,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { isNotDeleted, limparTelefone } from '../domain/business.ts';
import {
  criarClasse,
  criarPessoa,
  gerarClassesPadrao,
  getDependentes,
} from '../domain/attendance.ts';
import type { PapelPessoa, Pessoa } from '../domain/types.ts';
import { useApp } from '../context/AppContext.tsx';

export function PessoasPage({
  onPedirRevistas,
  lockedClasseId,
}: {
  onPedirRevistas: (pessoaId: string) => void;
  lockedClasseId?: string | null;
}) {
  const { state, updateState } = useApp();

  // Classes
  const [novaClasseNome, setNovaClasseNome] = useState('');
  const [novaClasseProf, setNovaClasseProf] = useState('');

  // Pessoas
  const [busca, setBusca] = useState('');
  const [filtroClasseId, setFiltroClasseId] = useState(lockedClasseId || 'todas');
  const [filtroPapel, setFiltroPapel] = useState<'todos' | PapelPessoa>('todos');

  const [editandoPessoa, setEditandoPessoa] = useState<Pessoa | null>(null);
  const [nome, setNome] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [classeId, setClasseId] = useState(lockedClasseId || '');
  const [papel, setPapel] = useState<PapelPessoa>('aluno');
  const [responsavelFinanceiroId, setResponsavelFinanceiroId] = useState('');

  const classesAtivas = useMemo(
    () => state.classes.filter(isNotDeleted),
    [state.classes],
  );

  const pessoasAtivas = useMemo(
    () => state.pessoas.filter(isNotDeleted),
    [state.pessoas],
  );

  const classeTravadaNome = lockedClasseId
    ? classesAtivas.find((c) => c.id === lockedClasseId)?.nome
    : undefined;

  const pessoasFiltradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const classeEfetiva = lockedClasseId || filtroClasseId;
    return pessoasAtivas
      .filter((p) => {
        if (classeEfetiva !== 'todas' && p.classeId !== classeEfetiva) return false;
        if (filtroPapel !== 'todos' && p.papel !== filtroPapel) return false;
        if (!q) return true;
        return p.nome.toLowerCase().includes(q) || p.whatsapp.includes(q);
      })
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }, [pessoasAtivas, busca, filtroClasseId, lockedClasseId, filtroPapel]);

  const carregarClassesPadrao = async () => {
    await updateState((prev) => {
      const novas = gerarClassesPadrao(prev.classes);
      if (novas.length === 0) return prev;
      return { ...prev, classes: [...prev.classes, ...novas] };
    });
  };

  const adicionarClasse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novaClasseNome.trim()) return;
    const cls = criarClasse({
      nome: novaClasseNome,
      professorResponsavel: novaClasseProf,
    });
    await updateState((prev) => ({
      ...prev,
      classes: [...prev.classes, cls],
    }));
    setNovaClasseNome('');
    setNovaClasseProf('');
  };

  const limparFormPessoa = () => {
    setEditandoPessoa(null);
    setNome('');
    setWhatsapp('');
    setClasseId(classesAtivas[0]?.id ?? '');
    setPapel('aluno');
    setResponsavelFinanceiroId('');
  };

  const iniciarEdicao = (p: Pessoa) => {
    setEditandoPessoa(p);
    setNome(p.nome);
    setWhatsapp(p.whatsapp);
    setClasseId(p.classeId);
    setPapel(p.papel);
    setResponsavelFinanceiroId(p.responsavelFinanceiroId ?? '');
  };

  const salvarPessoa = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetClasseId = lockedClasseId || classeId || classesAtivas[0]?.id || '';
    if (!nome.trim() || !targetClasseId) return;

    const agora = new Date().toISOString();
    if (editandoPessoa) {
      await updateState((prev) => ({
        ...prev,
        pessoas: prev.pessoas.map((p) =>
          p.id === editandoPessoa.id
            ? {
                ...p,
                nome: nome.trim(),
                whatsapp: limparTelefone(whatsapp),
                classeId: targetClasseId,
                papel,
                responsavelFinanceiroId: responsavelFinanceiroId || undefined,
                updatedAt: agora,
              }
            : p,
        ),
      }));
    } else {
      const nova = criarPessoa({
        nome,
        whatsapp,
        classeId: targetClasseId,
        papel,
        responsavelFinanceiroId: responsavelFinanceiroId || undefined,
      });
      await updateState((prev) => ({
        ...prev,
        pessoas: [...prev.pessoas, nova],
      }));
    }
    limparFormPessoa();
  };

  const removerPessoa = (id: string) => {
    const agora = new Date().toISOString();
    void updateState((prev) => ({
      ...prev,
      pessoas: prev.pessoas.map((p) =>
        p.id === id ? { ...p, ativo: false, deletedAt: agora, updatedAt: agora } : p,
      ),
    }));
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="font-display text-display-md-mobile md:text-display-lg text-on-surface">
          {classeTravadaNome ? `Alunos · ${classeTravadaNome}` : 'Pessoas & Classes'}
        </h1>
        {!lockedClasseId && (
          <button
            type="button"
            onClick={() => void carregarClassesPadrao()}
            className="min-h-10 px-4 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md inline-flex items-center gap-2 hover:bg-surface-container transition-colors self-start sm:self-auto"
          >
            <ListPlus className="w-4 h-4 text-primary" /> Carregar classes padrão CBAD
          </button>
        )}
      </header>

      {/* Gestão de Classes (apenas Secretaria) */}
      {!lockedClasseId && (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Classes da EBD
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Cadastre as turmas para organizar a chamada de domingo e o termômetro de compra.
            </p>
          </div>

          <form
            onSubmit={adicionarClasse}
            className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-end"
          >
            <div className="sm:col-span-5">
              <label className="block font-label text-label-sm mb-1">Nome da Classe *</label>
              <input
                type="text"
                required
                value={novaClasseNome}
                onChange={(e) => setNovaClasseNome(e.target.value)}
                placeholder="Ex.: Adultos - Sala 01"
                className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="block font-label text-label-sm mb-1">Professor Responsável</label>
              <input
                type="text"
                value={novaClasseProf}
                onChange={(e) => setNovaClasseProf(e.target.value)}
                placeholder="Opcional"
                className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full min-h-11 px-gutter-md rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" /> Criar
              </button>
            </div>
          </form>

          {classesAtivas.length > 0 && (
            <div className="flex flex-wrap gap-gutter-xs">
              {classesAtivas.map((c) => {
                const qtd = pessoasAtivas.filter(
                  (p) => p.classeId === c.id && p.papel === 'aluno',
                ).length;
                return (
                  <span
                    key={c.id}
                    className="px-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant font-label text-label-sm text-on-surface"
                  >
                    {c.nome} <span className="text-on-surface-variant">({qtd} alunos)</span>
                  </span>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Cadastro Único (Alunos, Professores, Visitantes + Vínculo Familiar) */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center gap-gutter-xs">
          <Users className="w-5 h-5 text-primary" />
          <h2 className="font-headline text-headline-md text-on-surface">
            Cadastro Único (Membros, Professores & Famílias)
          </h2>
        </div>

        <form
          onSubmit={salvarPessoa}
          className="p-gutter-md rounded-md border border-outline-variant bg-surface-container-low grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end"
        >
          <div className="md:col-span-4">
            <label className="block font-label text-label-sm mb-1">Nome Completo *</label>
            <input
              type="text"
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Ana Oliveira"
              className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-label text-label-sm mb-1">WhatsApp</label>
            <input
              type="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="11999990000"
              className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-label text-label-sm mb-1">Classe *</label>
            {lockedClasseId ? (
              <div className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container flex items-center font-label text-label-md text-on-surface">
                {classeTravadaNome ?? 'Minha Classe'}
              </div>
            ) : (
              <select
                required
                value={classeId || classesAtivas[0]?.id || ''}
                onChange={(e) => setClasseId(e.target.value)}
                className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
              >
                {classesAtivas.length === 0 && <option value="">Crie uma classe primeiro</option>}
                {classesAtivas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="md:col-span-2">
            <label className="block font-label text-label-sm mb-1">Papel</label>
            <select
              value={papel}
              onChange={(e) => setPapel(e.target.value as PapelPessoa)}
              className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
            >
              <option value="aluno">Aluno</option>
              <option value="professor">Professor</option>
              <option value="visitante">Visitante</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block font-label text-label-sm mb-1">Resp. Financeiro</label>
            <select
              value={responsavelFinanceiroId}
              onChange={(e) => setResponsavelFinanceiroId(e.target.value)}
              className="w-full min-h-11 px-gutter-sm rounded border border-outline-variant bg-surface-container-lowest"
            >
              <option value="">O próprio</option>
              {pessoasAtivas
                .filter((p) => p.id !== editandoPessoa?.id && !p.responsavelFinanceiroId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
            </select>
          </div>

          <div className="md:col-span-12 flex justify-end gap-gutter-xs">
            {editandoPessoa && (
              <button
                type="button"
                onClick={limparFormPessoa}
                className="min-h-11 px-gutter-md rounded border border-outline-variant font-label text-label-md inline-flex items-center gap-1"
              >
                <X className="w-4 h-4" /> Cancelar Edição
              </button>
            )}
            <button
              type="submit"
              disabled={classesAtivas.length === 0}
              className="min-h-11 px-gutter-lg rounded bg-primary text-on-primary font-label text-label-lg inline-flex items-center gap-gutter-xs disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              {editandoPessoa ? 'Salvar Alterações' : 'Cadastrar Pessoa'}
            </button>
          </div>
        </form>

        {/* Filtros da Lista */}
        <div className="flex flex-col md:flex-row gap-gutter-sm justify-between">
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar membro ou telefone..."
              className="w-full min-h-10 pl-9 pr-3 rounded border border-outline-variant bg-surface-container-lowest"
            />
          </div>

          <div className="flex flex-wrap gap-gutter-xs">
            {!lockedClasseId && (
              <select
                value={filtroClasseId}
                onChange={(e) => setFiltroClasseId(e.target.value)}
                className="min-h-10 px-3 rounded border border-outline-variant bg-surface-container-lowest font-label text-label-sm"
              >
                <option value="todas">Todas as classes</option>
                {classesAtivas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            )}

            <select
              value={filtroPapel}
              onChange={(e) => setFiltroPapel(e.target.value as 'todos' | PapelPessoa)}
              className="min-h-10 px-3 rounded border border-outline-variant bg-surface-container-lowest font-label text-label-sm"
            >
              <option value="todos">Todos os papéis</option>
              <option value="aluno">Alunos</option>
              <option value="professor">Professores</option>
              <option value="visitante">Visitantes</option>
            </select>
          </div>
        </div>

        {/* Lista de Pessoas */}
        {pessoasFiltradas.length === 0 ? (
          <p className="font-body text-body-md text-on-surface-variant text-center py-gutter-md">
            Nenhuma pessoa encontrada.
          </p>
        ) : (
          <div className="divide-y divide-outline-variant border border-outline-variant rounded">
            {pessoasFiltradas.map((p) => {
              const cls = classesAtivas.find((c) => c.id === p.classeId);
              const resp = p.responsavelFinanceiroId
                ? pessoasAtivas.find((x) => x.id === p.responsavelFinanceiroId)
                : undefined;
              const dependentes = getDependentes(pessoasAtivas, p.id);

              return (
                <div
                  key={p.id}
                  className="p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-gutter-xs flex-wrap">
                      <span className="font-title text-title-md text-on-surface">{p.nome}</span>
                      <span className="px-2 py-0.5 rounded bg-surface-container text-on-surface-variant font-label text-label-sm">
                        {cls?.nome ?? 'Sem classe'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                          p.papel === 'professor'
                            ? 'bg-primary-container text-on-primary-container'
                            : p.papel === 'visitante'
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-secondary-container text-on-secondary-container'
                        }`}
                      >
                        {p.papel}
                      </span>
                    </div>

                    <p className="font-body text-label-md text-on-surface-variant mt-0.5">
                      {p.whatsapp ? `WhatsApp: ${p.whatsapp}` : 'Sem WhatsApp'}
                      {resp ? ` • Dependente financeiro de ${resp.nome}` : ''}
                      {dependentes.length > 0
                        ? ` • Responsável por: ${dependentes.map((d) => d.nome).join(', ')}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-gutter-xs shrink-0">
                    {!p.responsavelFinanceiroId && p.papel !== 'visitante' && (
                      <button
                        type="button"
                        onClick={() => onPedirRevistas(p.id)}
                        className="min-h-10 px-3 rounded border border-primary text-primary font-label text-label-sm inline-flex items-center gap-1 hover:bg-primary-container/30"
                      >
                        <ShoppingCart className="w-4 h-4" /> Pedir Revistas
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => iniciarEdicao(p)}
                      aria-label={`Editar ${p.nome}`}
                      className="min-h-10 min-w-10 rounded flex items-center justify-center text-primary hover:bg-primary-container/30"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removerPessoa(p.id)}
                      aria-label={`Excluir ${p.nome}`}
                      className="min-h-10 min-w-10 rounded flex items-center justify-center text-error hover:bg-error-container"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
