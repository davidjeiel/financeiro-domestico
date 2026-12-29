/**
 * Competência de cada área na visão conjunta. A tela tem um mês de referência
 * (setas do topo) e cada área pode ficar alguns meses antes ou depois dele —
 * ex.: com início no dia 30, em 29/12 a competência atual ainda é Novembro,
 * enquanto a de uma área que começa no dia 20 já é Dezembro.
 */
import { competencyOfDate, competencyPeriod } from "@/data/competencyLogic";
import { sameYearMonth, shiftMonth, type YearMonth } from "./transactionView";

/** Diferença em meses de cada área (id) para o mês de referência; ausente = 0. */
export type AreaOffsets = Record<string, number>;

type AreaRef = { id: string; startDay: number | null };

const monthIndex = (p: YearMonth) => p.year * 12 + p.month;

export const areaMonth = (
  base: YearMonth,
  offsets: AreaOffsets | undefined,
  id: string
): YearMonth => shiftMonth(base.year, base.month, offsets?.[id] ?? 0);

/** Move só uma área; diferença zero sai do registro. */
export function shiftArea(
  offsets: AreaOffsets,
  id: string,
  delta: number
): AreaOffsets {
  const { [id]: current = 0, ...rest } = offsets;
  const next = current + delta;
  return next === 0 ? rest : { ...rest, [id]: next };
}

/** Diferenças que põem cada área na competência que contém `today`. */
export function currentOffsets(
  areas: AreaRef[],
  base: YearMonth,
  today: Date
): AreaOffsets {
  const offsets: AreaOffsets = {};
  for (const { id, startDay } of areas) {
    if (startDay == null) continue;
    const diff =
      monthIndex(competencyOfDate(today, startDay)) - monthIndex(base);
    if (diff !== 0) offsets[id] = diff;
  }
  return offsets;
}

/** Todas as áreas estão na competência que contém `today`? */
export const allAtCurrent = (
  areas: AreaRef[],
  base: YearMonth,
  offsets: AreaOffsets,
  today: Date
) =>
  areas.every(
    ({ id, startDay }) =>
      startDay == null ||
      sameYearMonth(
        areaMonth(base, offsets, id),
        competencyOfDate(today, startDay)
      )
  );

/** "20/12 a 19/01"; com ano: "20/12/2026 a 19/01/2027". */
export function areaRangeLabel(
  { year, month }: YearMonth,
  startDay: number,
  withYear = false
) {
  const { start, end } = competencyPeriod(year, month, startDay);
  const fmt = (d: Date) =>
    d.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      ...(withYear ? { year: "numeric" } : {}),
    });
  return `${fmt(start)} a ${fmt(end)}`;
}
