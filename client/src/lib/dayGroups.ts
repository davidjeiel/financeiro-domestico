/** Lançamentos agrupados por dia, para a lista do celular. */

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export type DayGroup<T> = { key: string; label: string; items: T[] };

/**
 * Um grupo por dia, do mais recente para o mais antigo; dentro do dia, mantém a
 * ordem recebida. O título é "Sexta, 25" e ganha o mês (e o ano) quando a lista
 * passa de um mês (ou ano) — ex.: competência de 20/11 a 19/12.
 */
export function groupByDay<T>(items: T[], dateOf: (item: T) => Date | string): DayGroup<T>[] {
  const days = new Map<string, { date: Date; items: T[] }>();
  for (const item of items) {
    const d = new Date(dateOf(item));
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`;
    const group = days.get(key);
    if (group) group.items.push(item);
    else days.set(key, { date: day, items: [item] });
  }
  const sorted = Array.from(days).sort(([, a], [, b]) => b.date.getTime() - a.date.getTime());
  const years = new Set(sorted.map(([, g]) => g.date.getFullYear()));
  const months = new Set(sorted.map(([, g]) => g.date.getFullYear() * 12 + g.date.getMonth()));
  return sorted.map(([key, { date, items }]) => ({
    key,
    label:
      `${WEEKDAYS[date.getDay()]}, ${date.getDate()}` +
      (months.size > 1 ? ` de ${MONTHS[date.getMonth()]}` : "") +
      (years.size > 1 ? ` de ${date.getFullYear()}` : ""),
    items,
  }));
}
