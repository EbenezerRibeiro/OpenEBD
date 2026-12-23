import { describe, expect, it } from 'vitest';
import {
  calcularDatasTrimestre,
  calcularTotais,
  createEmptyState,
  criarCatalogoItem,
  criarPedido,
  criarTrimestre,
  exportJSON,
  getTrimestreAtivo,
  isNotDeleted,
  migrateState,
  unificarTrimestres,
} from '../src/domain/business.ts';
import {
  calcularRelatorioDominical,
  criarClasse,
  criarPessoa,
  upsertChamada,
} from '../src/domain/attendance.ts';
import { copiasExcedentes, diaLocal } from '../src/domain/copias.ts';
import { exportarMicroPacoteDomingo, importarEMesclarPacote } from '../src/domain/sync.ts';
import type { AppState } from '../src/domain/types.ts';

const DATA = '2027-01-10';

function doisAparelhos() {
  const cls = criarClasse({ nome: 'Adultos' });
  const [ana, bia] = ['Ana', 'Bia'].map((nome) =>
    criarPessoa({ nome, whatsapp: '', classeId: cls.id, papel: 'aluno' }),
  );
  const novo = (createdAt: string) => {
    const s = createEmptyState();
    const tri = criarTrimestre({ ...calcularDatasTrimestre(2027, 1), ativo: true });
    s.trimestres = [{ ...tri, createdAt, updatedAt: createdAt }];
    s.classes = [cls];
    s.pessoas = [ana!, bia!];
    return s;
  };
  // O do professor é o mais antigo: ainda assim o da secretaria, que tem catálogo, deve ficar.
  const prof = novo('2026-12-01T10:00:00.000Z');
  const sec = novo('2026-12-02T10:00:00.000Z');
  const revista = (s: AppState) =>
    criarCatalogoItem({
      trimestreId: s.trimestres[0]!.id, classe: 'Adultos', edicao: 'Aluno', precoCusto: 8, precoVenda: 10,
    });
  sec.catalogo = [revista(sec)];
  const presenca = (s: AppState, pessoaId: string) => {
    s.chamadas = upsertChamada(s.chamadas, {
      trimestreId: s.trimestres[0]!.id, dataDomingo: DATA, classeId: cls.id, pessoaId,
      presente: true, trouxeBiblia: false, trouxeRevista: false,
    });
  };
  return { sec, prof, cls, ana: ana!, bia: bia!, revista, presenca };
}

function mesclar(local: AppState, json: string): AppState {
  const res = importarEMesclarPacote(local, json);
  if (!res.success) throw new Error(res.error);
  return res.state;
}
const vivos = (s: AppState) => s.trimestres.filter(isNotDeleted);
const presentes = (s: AppState) =>
  calcularRelatorioDominical(s, getTrimestreAtivo(s)!.id, DATA).presentes;

describe('Trimestres iguais criados em aparelhos diferentes', () => {
  it('a chamada do professor offline aparece no relatório da secretaria', () => {
    const { sec, prof, cls, ana, bia, presenca } = doisAparelhos();
    presenca(prof, ana.id);
    presenca(sec, bia.id);
    const pacote = exportarMicroPacoteDomingo(prof, prof.trimestres[0]!.id, DATA, cls.id);
    const s = mesclar(sec, pacote);
    expect(vivos(s).map((t) => t.id)).toEqual([sec.trimestres[0]!.id]);
    expect(presentes(s)).toBe(2);
    expect(presentes(mesclar(s, pacote))).toBe(2); // reimportar não duplica
  });

  it('aceita pacote de versão antiga, sem os dados do trimestre', () => {
    const { sec, prof, cls, ana, presenca } = doisAparelhos();
    presenca(prof, ana.id);
    const pacote = JSON.parse(
      exportarMicroPacoteDomingo(prof, prof.trimestres[0]!.id, DATA, cls.id),
    );
    delete pacote.trimestre;
    expect(presentes(mesclar(sec, JSON.stringify(pacote)))).toBe(1);
  });

  it('chega ao mesmo resultado em qualquer ordem e continua estável', () => {
    const { sec, prof, ana, bia, presenca } = doisAparelhos();
    presenca(prof, ana.id);
    presenca(sec, bia.id);
    const a = mesclar(sec, exportJSON(prof));
    const b = mesclar(prof, exportJSON(sec));
    for (const s of [a, b, mesclar(a, exportJSON(b)), mesclar(b, exportJSON(prof))]) {
      expect(vivos(s).map((t) => t.id)).toEqual([sec.trimestres[0]!.id]);
      expect(vivos(s)[0]!.ativo).toBe(true);
      expect(presentes(s)).toBe(2);
    }
  });

  it('leva pedidos, ofertas e caixa, e une revistas repetidas sem perder valores', () => {
    const { sec, prof, cls, revista } = doisAparelhos();
    prof.catalogo = [revista(prof)];
    for (const s of [sec, prof]) {
      s.pedidos = [
        criarPedido({
          trimestre: s.trimestres[0]!, responsavelNome: 'X', responsavelWhatsapp: '',
          formaPagamento: 'PIX', statusPagamento: 'Pago',
          itens: [{ catalogo: s.catalogo[0]!, quantidade: 1 }],
        }),
      ];
    }
    prof.ofertas = [{
      id: 'o1', trimestreId: prof.trimestres[0]!.id, dataDomingo: DATA, classeId: cls.id,
      valor: 30, updatedAt: '2027-01-10T12:00:00.000Z',
    }];
    const s = mesclar(sec, exportJSON(prof));
    const fica = vivos(s)[0]!.id;
    const revistas = s.catalogo.filter(isNotDeleted);
    expect(revistas).toHaveLength(1);
    expect(s.pedidos.every((p) => p.trimestreId === fica)).toBe(true);
    expect(s.pedidos.flatMap((p) => p.itens.map((i) => i.catalogoId))).toEqual(
      s.pedidos.map(() => revistas[0]!.id),
    );
    const totais = calcularTotais(s, fica);
    expect(totais.totalRevistas).toBe(2);
    expect(s.ofertas[0]!.trimestreId).toBe(fica);
  });

  it('recupera o trimestre se dois aparelhos o uniram em sentidos opostos', () => {
    const { sec, prof } = doisAparelhos();
    const [t1, t2] = [sec.trimestres[0]!, prof.trimestres[0]!];
    const deletedAt = '2027-01-01T00:00:00.000Z';
    const s = migrateState({
      ...sec,
      trimestres: [
        { ...t1, deletedAt, unidoEm: t2.id, ativo: false },
        { ...t2, deletedAt, unidoEm: t1.id, ativo: false },
      ],
    });
    expect(vivos(s)).toHaveLength(1);
    expect(s.catalogo[0]!.trimestreId).toBe(vivos(s)[0]!.id);
  });

  it('não mexe em trimestres diferentes nem traz de volta um excluído pelo usuário', () => {
    const { sec, prof } = doisAparelhos();
    const outro = criarTrimestre({ ...calcularDatasTrimestre(2027, 2) });
    const excluido = { ...prof.trimestres[0]!, deletedAt: '2027-01-01T00:00:00.000Z' };
    const s = { ...sec, trimestres: [...sec.trimestres, outro, excluido] };
    expect(unificarTrimestres(s)).toBe(s);
  });
});

describe('Cópias automáticas', () => {
  it('guarda as 7 diárias e as 5 anteriores a importações mais recentes', () => {
    const copias = Array.from({ length: 10 }, (_, i) => {
      const criadoEm = `2027-01-${String(i + 1).padStart(2, '0')}T10:00:00.000Z`;
      return [
        { id: `dia:${i + 1}`, criadoEm, motivo: 'diaria' as const },
        { id: `antes:${i + 1}`, criadoEm, motivo: 'antes' as const },
      ];
    }).flat();
    expect(copiasExcedentes(copias).sort()).toEqual(
      ['dia:1', 'dia:2', 'dia:3', 'antes:1', 'antes:2', 'antes:3', 'antes:4', 'antes:5'].sort(),
    );
    expect(copiasExcedentes(copias.slice(0, 6))).toEqual([]);
  });

  it('usa o dia do calendário local', () => {
    expect(diaLocal(new Date(2027, 0, 3, 23, 30))).toBe('2027-01-03');
  });
});
