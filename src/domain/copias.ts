export interface CopiaLocal {
  id: string;
  criadoEm: string;
  motivo: 'diaria' | 'antes';
}

const MAX_DIARIAS = 7;
const MAX_ANTES = 5;

export function diaLocal(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Ids das cópias antigas demais: guarda 7 diárias e as 5 feitas antes de importar ou restaurar. */
export function copiasExcedentes(copias: CopiaLocal[]): string[] {
  const recentes = [...copias].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  return [
    ...recentes.filter((c) => c.motivo === 'diaria').slice(MAX_DIARIAS),
    ...recentes.filter((c) => c.motivo === 'antes').slice(MAX_ANTES),
  ].map((c) => c.id);
}
