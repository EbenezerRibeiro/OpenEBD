import { createId, formatBRL, formatDataBR, isNotDeleted, limparTelefone } from './business.ts';
import type {
  AlertaEvasao,
  AppState,
  ChamadaRegistro,
  ClasseEBD,
  PapelPessoa,
  Pessoa,
  RelatorioClasseDomingo,
  RelatorioDominical,
  RevistaPendenteEntrega,
  TermometroClasse,
  VisitanteConversao,
} from './types.ts';

export const MOTIVOS_JUSTIFICATIVA = [
  'Doente',
  'Viagem',
  'Trabalho',
  'Missão',
  'Outro',
] as const;

export const CLASSES_PADRAO_CBAD: ReadonlyArray<{ nome: string; faixaEtaria: string }> = [
  { nome: 'Adultos', faixaEtaria: 'Acima de 25 anos' },
  { nome: 'Jovens', faixaEtaria: '18 a 25 anos' },
  { nome: 'Juvenis', faixaEtaria: '15 a 17 anos' },
  { nome: 'Adolescentes', faixaEtaria: '13 a 14 anos' },
  { nome: 'Pré-Adolescentes', faixaEtaria: '11 a 12 anos' },
  { nome: 'Juniores', faixaEtaria: '9 a 10 anos' },
  { nome: 'Primário', faixaEtaria: '7 a 8 anos' },
  { nome: 'Jardim da Infância', faixaEtaria: '5 a 6 anos' },
  { nome: 'Maternal', faixaEtaria: '3 a 4 anos' },
  { nome: 'Berçário', faixaEtaria: '0 a 2 anos' },
  { nome: 'Discipulado', faixaEtaria: 'Novos Convertidos' },
];

export function criarClasse(input: {
  nome: string;
  faixaEtaria?: string;
  professorResponsavel?: string;
  ativo?: boolean;
}): ClasseEBD {
  const agora = new Date().toISOString();
  return {
    id: createId('cls'),
    nome: input.nome.trim(),
    faixaEtaria: input.faixaEtaria?.trim() || undefined,
    professorResponsavel: input.professorResponsavel?.trim() || undefined,
    ativo: input.ativo ?? true,
    createdAt: agora,
    updatedAt: agora,
  };
}

export function gerarClassesPadrao(existentes: ClasseEBD[] = []): ClasseEBD[] {
  const nomes = new Set(
    existentes.filter(isNotDeleted).map((c) => c.nome.trim().toLowerCase()),
  );
  return CLASSES_PADRAO_CBAD.filter((c) => !nomes.has(c.nome.toLowerCase())).map((c) =>
    criarClasse({ nome: c.nome, faixaEtaria: c.faixaEtaria, ativo: true }),
  );
}

export function criarPessoa(input: {
  nome: string;
  whatsapp: string;
  classeId: string;
  papel: PapelPessoa;
  responsavelFinanceiroId?: string;
  ativo?: boolean;
}): Pessoa {
  const agora = new Date().toISOString();
  return {
    id: createId('pes'),
    nome: input.nome.trim(),
    whatsapp: limparTelefone(input.whatsapp),
    classeId: input.classeId,
    papel: input.papel,
    responsavelFinanceiroId: input.responsavelFinanceiroId || undefined,
    ativo: input.ativo ?? true,
    createdAt: agora,
    updatedAt: agora,
  };
}

export function getDependentes(pessoas: Pessoa[], responsavelId: string): Pessoa[] {
  return pessoas.filter(
    (p) => isNotDeleted(p) && p.ativo && p.responsavelFinanceiroId === responsavelId,
  );
}

export function getResponsavelFinanceiro(pessoas: Pessoa[], pessoa: Pessoa): Pessoa | undefined {
  if (!pessoa.responsavelFinanceiroId) return undefined;
  return pessoas.find((p) => isNotDeleted(p) && p.id === pessoa.responsavelFinanceiroId);
}

/**
 * Retorna o domingo mais recente (ou hoje se hoje for domingo) em formato YYYY-MM-DD.
 */
export function getDomingoAtualISO(referencia: Date = new Date()): string {
  const d = new Date(referencia.getFullYear(), referencia.getMonth(), referencia.getDate());
  const day = d.getDay(); // 0 = Domingo
  d.setDate(d.getDate() - day);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getRevistasPendentesParaPessoa(
  state: AppState,
  trimestreId: string,
  pessoaId: string,
): RevistaPendenteEntrega[] {
  const pessoa = state.pessoas.find((p) => p.id === pessoaId && isNotDeleted(p));
  if (!pessoa) return [];

  const classeNome =
    state.classes.find((c) => c.id === pessoa.classeId && isNotDeleted(c))?.nome ?? '';
  const nomePessoaLower = pessoa.nome.trim().toLowerCase();
  const pedidosAtivos = state.pedidos.filter(
    (p) =>
      p.trimestreId === trimestreId &&
      isNotDeleted(p) &&
      p.statusPagamento !== 'Cancelado',
  );

  const pendentes: RevistaPendenteEntrega[] = [];

  for (const ped of pedidosAtivos) {
    const ehResponsavelDoPedido =
      ped.responsavelId === pessoa.id ||
      (pessoa.responsavelFinanceiroId !== undefined &&
        ped.responsavelId === pessoa.responsavelFinanceiroId) ||
      ped.responsavelNome.trim().toLowerCase() === nomePessoaLower;

    for (const item of ped.itens) {
      if (item.entregue) continue;

      const matchDireto = item.pessoaId === pessoa.id;
      const matchParaQuem =
        Boolean(item.paraQuem) &&
        item.paraQuem!.trim().toLowerCase().includes(nomePessoaLower);
      const matchFamiliaEClasse =
        !item.pessoaId &&
        ehResponsavelDoPedido &&
        classeNome !== '' &&
        item.classe.trim().toLowerCase() === classeNome.toLowerCase();

      if (matchDireto || matchParaQuem || matchFamiliaEClasse) {
        pendentes.push({
          pedidoId: ped.id,
          itemId: item.id,
          responsavelNome: ped.responsavelNome,
          classe: item.classe,
          edicao: item.edicao,
          quantidade: item.quantidade,
          paraQuem: item.paraQuem,
        });
      }
    }
  }

  return pendentes;
}

export function calcularTermometroClasse(
  state: AppState,
  classeNomeOuId: string,
  trimestreId?: string,
): TermometroClasse {
  const norm = classeNomeOuId.trim().toLowerCase();
  const classeObj = state.classes.find(
    (c) =>
      isNotDeleted(c) &&
      (c.id === classeNomeOuId || c.nome.trim().toLowerCase() === norm),
  );

  if (!classeObj) {
    return {
      classeNome: classeNomeOuId,
      matriculados: 0,
      domingosRegistrados: 0,
      mediaPresenca: 0,
    };
  }

  const matriculados = state.pessoas.filter(
    (p) =>
      isNotDeleted(p) &&
      p.ativo &&
      p.papel === 'aluno' &&
      p.classeId === classeObj.id,
  ).length;

  let chamadasClasse = state.chamadas.filter(
    (ch) =>
      isNotDeleted(ch) &&
      ch.classeId === classeObj.id &&
      (!trimestreId || ch.trimestreId === trimestreId),
  );

  if (chamadasClasse.length === 0 && trimestreId) {
    chamadasClasse = state.chamadas.filter(
      (ch) => isNotDeleted(ch) && ch.classeId === classeObj.id,
    );
  }

  const datas = new Set(chamadasClasse.map((c) => c.dataDomingo));
  const domingosRegistrados = datas.size;
  if (domingosRegistrados === 0) {
    return {
      classeNome: classeObj.nome,
      matriculados,
      domingosRegistrados: 0,
      mediaPresenca: 0,
    };
  }

  const totalPresentes = chamadasClasse.filter((c) => c.presente).length;
  const mediaPresenca = Number((totalPresentes / domingosRegistrados).toFixed(1));

  return {
    classeNome: classeObj.nome,
    matriculados,
    domingosRegistrados,
    mediaPresenca,
  };
}

export function detectarAlertasEvasao(
  state: AppState,
  trimestreId?: string,
  minFaltasConsecutivas = 3,
): AlertaEvasao[] {
  const alertas: AlertaEvasao[] = [];

  for (const classe of state.classes.filter((c) => isNotDeleted(c) && c.ativo)) {
    const chamadasClasse = state.chamadas.filter(
      (ch) =>
        isNotDeleted(ch) &&
        ch.classeId === classe.id &&
        (!trimestreId || ch.trimestreId === trimestreId),
    );
    const datasDesc = Array.from(new Set(chamadasClasse.map((c) => c.dataDomingo))).sort((a, b) =>
      b.localeCompare(a),
    );
    if (datasDesc.length < minFaltasConsecutivas) continue;

    const alunos = state.pessoas.filter(
      (p) =>
        isNotDeleted(p) &&
        p.ativo &&
        p.papel === 'aluno' &&
        p.classeId === classe.id,
    );

    for (const aluno of alunos) {
      let faltasConsecutivas = 0;
      for (const data of datasDesc) {
        const reg = chamadasClasse.find(
          (c) => c.pessoaId === aluno.id && c.dataDomingo === data,
        );
        if (reg && (reg.presente || reg.justificado)) {
          break;
        }
        faltasConsecutivas++;
      }

      if (faltasConsecutivas >= minFaltasConsecutivas) {
        const resp = getResponsavelFinanceiro(state.pessoas, aluno);
        const whatsappEfetivo = aluno.whatsapp || resp?.whatsapp || '';
        alertas.push({
          pessoa: aluno,
          classeNome: classe.nome,
          faltasConsecutivas,
          whatsappEfetivo,
          responsavelNome: resp?.nome,
        });
      }
    }
  }

  return alertas.sort((a, b) => b.faltasConsecutivas - a.faltasConsecutivas);
}

export function gerarMensagemEvasao(nomePessoa: string, igrejaNome: string): string {
  return `Olá, ${nomePessoa}! Paz do Senhor! Sentimos sua falta na Escola Bíblica Dominical (${igrejaNome}). Esperamos você no próximo domingo!`;
}

export function detectarVisitantesParaConversao(
  state: AppState,
  minPresencas = 2,
): VisitanteConversao[] {
  const sugestoes: VisitanteConversao[] = [];

  for (const pessoa of state.pessoas.filter(
    (p) => isNotDeleted(p) && p.ativo && p.papel === 'visitante',
  )) {
    const datasPresente = new Set(
      state.chamadas
        .filter((ch) => isNotDeleted(ch) && ch.pessoaId === pessoa.id && ch.presente)
        .map((ch) => ch.dataDomingo),
    );
    if (datasPresente.size >= minPresencas) {
      const classeNome =
        state.classes.find((c) => c.id === pessoa.classeId && isNotDeleted(c))?.nome ?? 'Sem classe';
      sugestoes.push({
        pessoa,
        classeNome,
        presencas: datasPresente.size,
      });
    }
  }

  return sugestoes.sort((a, b) => b.presencas - a.presencas);
}

export function calcularRelatorioDominical(
  state: AppState,
  trimestreId: string,
  dataDomingo: string,
): RelatorioDominical {
  const classesAtivas = state.classes.filter((c) => isNotDeleted(c) && c.ativo);
  const chamadasDia = state.chamadas.filter(
    (ch) =>
      isNotDeleted(ch) &&
      ch.trimestreId === trimestreId &&
      ch.dataDomingo === dataDomingo,
  );
  const ofertasDia = state.ofertas.filter(
    (o) =>
      isNotDeleted(o) &&
      o.trimestreId === trimestreId &&
      o.dataDomingo === dataDomingo,
  );

  let totalMatriculados = 0;
  let presentes = 0;
  let justificados = 0;
  let ausentes = 0;
  let visitantesPresentes = 0;
  let biblias = 0;
  let revistas = 0;
  let ofertasTotal = 0;
  const porClasse: RelatorioClasseDomingo[] = [];

  for (const cls of classesAtivas) {
    const alunosCls = state.pessoas.filter(
      (p) =>
        isNotDeleted(p) &&
        p.ativo &&
        p.classeId === cls.id &&
        p.papel === 'aluno',
    );
    const visitantesClsIds = new Set(
      state.pessoas
        .filter(
          (p) =>
            isNotDeleted(p) &&
            p.ativo &&
            p.classeId === cls.id &&
            p.papel === 'visitante',
        )
        .map((p) => p.id),
    );

    const regsCls = chamadasDia.filter((ch) => ch.classeId === cls.id);
    const presAlunos = regsCls.filter(
      (r) => r.presente && alunosCls.some((a) => a.id === r.pessoaId),
    ).length;
    const justAlunos = regsCls.filter(
      (r) => !r.presente && r.justificado && alunosCls.some((a) => a.id === r.pessoaId),
    ).length;
    const presVis = regsCls.filter(
      (r) => r.presente && visitantesClsIds.has(r.pessoaId),
    ).length;
    const ausCls = Math.max(0, alunosCls.length - presAlunos - justAlunos);
    const bibCls = regsCls.filter((r) => r.presente && r.trouxeBiblia).length;
    const revCls = regsCls.filter((r) => r.presente && r.trouxeRevista).length;
    const ofertaCls = ofertasDia
      .filter((o) => o.classeId === cls.id)
      .reduce((acc, o) => acc + (Number(o.valor) || 0), 0);

    totalMatriculados += alunosCls.length;
    presentes += presAlunos;
    justificados += justAlunos;
    ausentes += ausCls;
    visitantesPresentes += presVis;
    biblias += bibCls;
    revistas += revCls;
    ofertasTotal += ofertaCls;

    porClasse.push({
      classeId: cls.id,
      classeNome: cls.nome,
      matriculados: alunosCls.length,
      presentes: presAlunos,
      justificados: justAlunos,
      ausentes: ausCls,
      visitantes: presVis,
      biblias: bibCls,
      revistas: revCls,
      oferta: ofertaCls,
    });
  }

  const percentualPresenca =
    totalMatriculados > 0 ? Math.round((presentes / totalMatriculados) * 100) : 0;

  return {
    dataDomingo,
    totalMatriculados,
    presentes,
    justificados,
    ausentes,
    visitantesPresentes,
    percentualPresenca,
    biblias,
    revistas,
    ofertasTotal,
    porClasse,
  };
}

export function gerarTextoRelatorioDominical(
  rel: RelatorioDominical,
  igrejaNome: string,
  trimestreNome: string,
): string {
  const linhas = [
    `*Relatório Dominical EBD — ${igrejaNome}*`,
    `Trimestre: ${trimestreNome} | Data: ${formatDataBR(rel.dataDomingo)}`,
    '',
    `👥 Matriculados: *${rel.totalMatriculados}*`,
    `✅ Presentes: *${rel.presentes}* (${rel.percentualPresenca}%)`,
    ...(rel.justificados > 0 ? [`📝 Justificados: *${rel.justificados}*`] : []),
    `❌ Ausentes: *${rel.ausentes}*`,
    `🙋 Visitantes: *${rel.visitantesPresentes}*`,
    `📖 Bíblias: *${rel.biblias}* | 📘 Revistas: *${rel.revistas}*`,
    `💰 Oferta Total: *${formatBRL(rel.ofertasTotal)}*`,
  ];

  const classesComMovimento = rel.porClasse.filter(
    (c) => c.matriculados > 0 || c.visitantes > 0 || c.oferta > 0,
  );
  if (classesComMovimento.length > 0) {
    linhas.push('', '*Por Classe:*');
    for (const c of classesComMovimento) {
      linhas.push(
        `• ${c.classeNome}: ${c.presentes}/${c.matriculados} pres.` +
          (c.visitantes > 0 ? `, +${c.visitantes} vis.` : '') +
          (c.oferta > 0 ? `, ${formatBRL(c.oferta)}` : ''),
      );
    }
  }

  return linhas.join('\n');
}

export function upsertChamada(
  chamadas: ChamadaRegistro[],
  input: Omit<ChamadaRegistro, 'id' | 'updatedAt'>,
): ChamadaRegistro[] {
  const agora = new Date().toISOString();
  const idx = chamadas.findIndex(
    (c) =>
      isNotDeleted(c) &&
      c.trimestreId === input.trimestreId &&
      c.dataDomingo === input.dataDomingo &&
      c.classeId === input.classeId &&
      c.pessoaId === input.pessoaId,
  );
  if (idx >= 0) {
    return chamadas.map((c, i) =>
      i === idx ? { ...c, ...input, updatedAt: agora } : c,
    );
  }
  return [
    ...chamadas,
    {
      id: createId('ch'),
      ...input,
      updatedAt: agora,
    },
  ];
}
