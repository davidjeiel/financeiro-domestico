import { useState } from "react";
import { trpc } from "@/lib/trpc";
import {
  competencyRangeLabel,
  currentPeriod,
  monthRange,
  readViewMode,
  sameYearMonth,
  saveViewMode,
  shiftMonth,
  type ViewMode,
  type YearMonth,
} from "@/lib/transactionView";
import { useToday } from "./useToday";

const MONTHS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
export const monthTitle = (year: number, month: number) => `${MONTHS[month - 1]} de ${year}`;

/**
 * Mês navegável + visão Competência/Mensal (a escolha fica salva em
 * `storageKey`; sem ela, é a mesma escolha da tela de lançamentos).
 *
 * Começa no período atual pela data de hoje: na visão mensal, o mês do
 * calendário; na competência, a competência que contém hoje (dia de início
 * configurado). Enquanto o usuário não navega, a tela acompanha o período atual
 * — ao trocar de visão ou quando o dia vira com a tela aberta.
 */
export function usePeriodNavigation(
  storageKey?: string,
  /** Visão e mês em que a tela abre (ex.: vindos do Dashboard). */
  initial: { visao?: ViewMode; ano?: number; mes?: number } = {}
) {
  const today = useToday();
  const { data: config } = trpc.competency.config.useQuery();
  const { data: currentCompetency } = trpc.competency.current.useQuery();
  const [viewMode, setViewModeState] = useState<ViewMode>(() => initial.visao ?? readViewMode(storageKey));
  /** Mês escolhido na navegação; null = acompanha o período atual. */
  const [picked, setPicked] = useState<YearMonth | null>(
    initial.ano && initial.mes ? { year: initial.ano, month: initial.mes } : null
  );

  const current =
    currentPeriod(viewMode, config?.startDay, today) ??
    (currentCompetency ? { year: currentCompetency.year, month: currentCompetency.month } : null);
  const nav = picked ?? current;

  const { data: navCompetency } = trpc.competency.getByYearMonth.useQuery(
    { year: nav?.year ?? 0, month: nav?.month ?? 0 },
    { enabled: !!nav }
  );
  const competency =
    navCompetency ?? (sameYearMonth(nav, currentCompetency) ? currentCompetency : undefined);

  const setViewMode = (mode: ViewMode) => {
    setViewModeState(mode);
    saveViewMode(mode, storageKey);
  };
  const isCurrent = sameYearMonth(nav, current);
  const go = (delta: number) => {
    if (!nav) return;
    const next = shiftMonth(nav.year, nav.month, delta);
    // Voltou ao período atual: volta a acompanhá-lo.
    setPicked(sameYearMonth(next, current) ? null : next);
  };

  return {
    viewMode,
    setViewMode,
    year: nav?.year ?? null,
    month: nav?.month ?? null,
    competency,
    /** Na visão mensal, o mês do calendário. */
    range: viewMode === "monthly" && nav ? monthRange(nav.year, nav.month) : null,
    title: nav ? monthTitle(nav.year, nav.month) : "...",
    subtitle:
      viewMode === "monthly"
        ? "mês do calendário"
        : competencyRangeLabel(competency) ?? "competência",
    goPrev: () => go(-1),
    goNext: () => go(1),
    goCurrent: isCurrent || !current ? undefined : () => setPicked(null),
  };
}
