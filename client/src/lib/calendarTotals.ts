/**
 * Tipos e somas do calendário (sem dependência da camada de dados, para a
 * página e os testes usarem diretamente).
 */
import type { TransactionType } from "../data/schema";

export type CalendarPaymentStatus = "paid" | "partial" | "open";

export type CalendarEventItem = {
  id: number;
  description: string;
  category: string;
  amount: number;
  transactionDate: Date;
  currentInstallment: number | null;
  installments: number | null;
};

export type CalendarEvent = {
  key: string;
  kind: "transaction" | "invoice";
  type: TransactionType;
  /** Dia em que o evento pesa: data do lançamento ou vencimento da fatura. */
  date: Date;
  title: string;
  category: string | null;
  amount: number;
  status: CalendarPaymentStatus;
  /** Fatura: quanto já foi pago. */
  paidAmount?: number;
  color?: string | null;
  /** Fatura: as compras que a compõem. */
  items?: CalendarEventItem[];
  currentInstallment?: number | null;
  installments?: number | null;
};

export type CalendarTotals = {
  income: number;
  expense: number;
  creditCard: number;
  /** Receitas menos despesas e faturas. */
  balance: number;
  /** Lançamentos (cada compra de uma fatura conta como um). */
  count: number;
};

export function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function monthKey(date: Date) {
  return dateKey(date).slice(0, 7);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Totais separados por tipo: receitas não se somam com despesas. */
export function summarizeCalendarEvents(
  events: Pick<CalendarEvent, "type" | "amount" | "items">[]
): CalendarTotals {
  const totals = { income: 0, expense: 0, creditCard: 0, balance: 0, count: 0 };
  for (const e of events) {
    totals.count += e.items ? e.items.length : 1;
    if (e.type === "income") totals.income += e.amount;
    else if (e.type === "expense") totals.expense += e.amount;
    else totals.creditCard += e.amount;
  }
  totals.income = round2(totals.income);
  totals.expense = round2(totals.expense);
  totals.creditCard = round2(totals.creditCard);
  totals.balance = round2(totals.income - totals.expense - totals.creditCard);
  return totals;
}
