/**
 * Visão de todas as áreas de trabalho: os lançamentos de um período em cada
 * planilha, lado a lado, só para leitura.
 *
 * O período segue as mesmas regras de Lançamentos, aplicadas em cada área:
 * - competência: a competência (ano/mês) da área — cada área pode ter o
 *   próprio dia de início; compras no cartão entram pela fatura;
 * - mensal: o mês do calendário pela data; no cartão, pelo vencimento da fatura.
 *
 * Funções puras sobre o store, para testar sem sessão.
 */
import type { SheetStore } from "./sheetStore";
import type { Transaction } from "./schema";
import { transactionPaidAmount } from "@/lib/transactionFilters";
import { invoiceDueDateOf, monthOfTransaction, transactionsInRangeOf } from "./db";

export type PeriodMode = "competency" | "monthly";

/** Intervalo de datas escolhido no lugar do mês (YYYY-MM-DD). */
export type DateRange = { startDate?: string; endDate?: string };

/**
 * Os ids são de cada planilha e se repetem entre as áreas. Na visão conjunta,
 * cada área soma um deslocamento aos dela. Esses ids servem só para exibir:
 * nunca devem ir para uma gravação.
 */
const JOINT_ID_STEP = 1_000_000_000;
export const jointId = (areaIndex: number, id: number) => areaIndex * JOINT_ID_STEP + id;

export function periodTransactionsOf(
  s: SheetStore,
  ownerId: number,
  year: number,
  month: number,
  mode: PeriodMode
): Transaction[] {
  const all = s.select("transactions", t => t.userId === ownerId);
  if (mode === "monthly") {
    return all.filter(t => {
      const d = (t.type === "credit_card" && invoiceDueDateOf(s, t)) || t.transactionDate;
      return d.getFullYear() === year && d.getMonth() + 1 === month;
    });
  }
  const comp = s.find("competencies", c => c.userId === ownerId && c.year === year && c.month === month);
  return all.filter(t => {
    if (t.type === "credit_card" && t.creditCardId) {
      const m = monthOfTransaction(s, t);
      return !!m && m.year === year && m.month === month;
    }
    return !!comp && t.competencyId === comp.id;
  });
}

export type ConsolidatedRow = {
  /** Único entre as áreas. */
  key: string;
  id: number;
  workspaceId: string;
  transactionDate: Date;
  description: string;
  category: string;
  type: Transaction["type"];
  amount: number;
  isPaid: boolean;
  /** Quanto já foi pago/recebido (compra no cartão: a parte dela no que foi pago da fatura). */
  paidAmount: number;
  isEstimated: boolean;
  recurring: boolean;
  /** Vencimento: da fatura (cartão), do lançamento ou a própria data. */
  dueDate: Date;
  card: { name: string; color: string | null } | null;
  /** Cartão com id único entre as áreas (ver `jointId`). */
  jointCardId: number | null;
  /** Situação da fatura, para compras no cartão. */
  invoiceStatus: "paid" | "partial" | "open" | null;
  responsible: string | null;
};

const cents = (v: string | number | null | undefined) => Math.round(Number(v ?? 0) * 100) || 0;

/** Linhas e totais de uma área no período. */
export function consolidateWorkspace(
  s: SheetStore,
  ownerId: number,
  workspaceId: string,
  year: number,
  month: number,
  mode: PeriodMode,
  { areaIndex = 0, range }: { areaIndex?: number; range?: DateRange } = {}
) {
  const txs =
    range?.startDate || range?.endDate
      ? transactionsInRangeOf(s, ownerId, range.startDate, range.endDate)
      : periodTransactionsOf(s, ownerId, year, month, mode);
  const cards = new Map(s.select("creditCards").map(c => [c.id, c]));
  const users = new Map(s.select("users").map(u => [u.id, u]));
  const totals = { income: 0, expense: 0, creditCard: 0 };

  const rows: ConsolidatedRow[] = txs.map(t => {
    const amount = cents(t.amount);
    if (t.type === "income") totals.income += amount;
    else if (t.type === "expense") totals.expense += amount;
    else totals.creditCard += amount;

    const card = t.type === "credit_card" && t.creditCardId ? cards.get(t.creditCardId) : undefined;
    let invoiceStatus: ConsolidatedRow["invoiceStatus"] = null;
    let paidAmount = t.isPaid ? amount / 100 : 0;
    if (card) {
      const inv = s.find("invoices", i => i.creditCardId === card.id && i.competencyId === t.competencyId);
      const total = cents(inv?.totalAmount);
      const paid = cents(inv?.paidAmount);
      invoiceStatus = inv && total > 0 && paid >= total ? "paid" : paid > 0 ? "partial" : "open";
      paidAmount = transactionPaidAmount(t, inv);
    }
    return {
      key: `${workspaceId}:${t.id}`,
      id: t.id,
      workspaceId,
      transactionDate: t.transactionDate,
      description: t.description || t.category,
      category: t.category,
      type: t.type,
      amount: amount / 100,
      isPaid: !!t.isPaid,
      paidAmount,
      isEstimated: !!t.isEstimated,
      recurring: !!t.recurrence,
      dueDate: (card && invoiceDueDateOf(s, t)) || t.dueDate || t.transactionDate,
      card: card ? { name: card.name, color: card.color } : null,
      jointCardId: card ? jointId(areaIndex, card.id) : null,
      invoiceStatus,
      responsible: t.responsibleUserId != null ? users.get(t.responsibleUserId)?.name ?? null : null,
    };
  });

  return {
    rows,
    totals: {
      income: totals.income / 100,
      expense: totals.expense / 100,
      creditCard: totals.creditCard / 100,
      balance: (totals.income - totals.expense - totals.creditCard) / 100,
    },
  };
}

/**
 * Dados do Dashboard de uma área, com ids únicos entre as áreas para que os
 * totais por cartão e fatura não misturem planilhas.
 */
export function dashboardDataOf(
  s: SheetStore,
  ownerId: number,
  area: { index: number; name: string },
  period: { year: number; month: number; mode: PeriodMode; years: number[] }
) {
  const jid = (id: number) => jointId(area.index, id);
  const toJoint = (t: Transaction) => ({
    ...t,
    id: jid(t.id),
    competencyId: jid(t.competencyId),
    creditCardId: t.creditCardId ? jid(t.creditCardId) : t.creditCardId,
    areaName: area.name,
  });
  const years = new Set(period.years);
  return {
    transactions: periodTransactionsOf(s, ownerId, period.year, period.month, period.mode).map(toJoint),
    yearTransactions: s
      .select("transactions", t => t.userId === ownerId && years.has(t.transactionDate?.getFullYear()))
      .map(toJoint),
    creditCards: s
      .select("creditCards", c => c.userId === ownerId && c.isActive === 1)
      .map(c => ({ ...c, id: jid(c.id), areaName: area.name })),
    invoices: s
      .select("invoices", i => i.userId === ownerId)
      .map(i => ({ ...i, id: jid(i.id), creditCardId: jid(i.creditCardId), competencyId: jid(i.competencyId) })),
    competencies: s.select("competencies", c => c.userId === ownerId).map(c => ({ ...c, id: jid(c.id) })),
  };
}
