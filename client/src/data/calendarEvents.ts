/**
 * Eventos do calendário: o que entra ou sai de dinheiro em cada dia.
 *
 * Segue a mesma regra da visão Mensal de Lançamentos: receitas e despesas
 * contam na data delas; compras no cartão não aparecem na data da compra, e
 * sim agrupadas numa fatura no dia do vencimento (é quando o dinheiro sai).
 * Assim cada compra entra uma única vez e os totais do dia e do mês batem
 * com a lista mostrada.
 */
import { invoiceDueDateOf } from "./db";
import type { SheetStore } from "./sheetStore";
import type { Transaction, TransactionType } from "./schema";
import type { CalendarEvent } from "../lib/calendarTotals";

export type { CalendarEvent } from "../lib/calendarTotals";

const money = (value: string | number | null | undefined) => {
  const n = typeof value === "number" ? value : parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : 0;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

const label = (t: Pick<Transaction, "description" | "category">) =>
  (t.description ?? "").trim() || t.category || "Sem descrição";

/** Eventos de um ano (pelo dia em que pesam), em ordem de data. */
export function buildCalendarEvents(s: SheetStore, userId: number, year: number): CalendarEvent[] {
  const inYear = (d: Date | null | undefined): d is Date =>
    d instanceof Date && !Number.isNaN(d.getTime()) && d.getFullYear() === year;

  const events: CalendarEvent[] = [];
  const invoices = new Map<string, { creditCardId: number; competencyId: number; due: Date; items: Transaction[] }>();

  for (const t of s.select("transactions", x => x.userId === userId)) {
    if (t.type === "credit_card" && t.creditCardId) {
      const due = invoiceDueDateOf(s, t) ?? t.transactionDate;
      if (!inYear(due)) continue;
      const key = `${t.creditCardId}-${t.competencyId}`;
      const group = invoices.get(key) ?? { creditCardId: t.creditCardId, competencyId: t.competencyId, due, items: [] };
      group.items.push(t);
      invoices.set(key, group);
      continue;
    }
    if (!inYear(t.transactionDate)) continue;
    events.push({
      key: `tx-${t.id}`,
      kind: "transaction",
      type: t.type,
      date: t.transactionDate,
      title: label(t),
      category: t.category || null,
      amount: money(t.amount),
      status: t.isPaid ? "paid" : "open",
      currentInstallment: t.currentInstallment,
      installments: t.installments,
    });
  }

  invoices.forEach((group, key) => {
    const card = s.find("creditCards", c => c.id === group.creditCardId);
    const invoice = s.find(
      "invoices",
      i => i.creditCardId === group.creditCardId && i.competencyId === group.competencyId
    );
    const amount = round2(group.items.reduce((sum, t) => sum + money(t.amount), 0));
    const paid = Math.min(money(invoice?.paidAmount), amount);
    events.push({
      key: `inv-${key}`,
      kind: "invoice",
      type: "credit_card",
      date: group.due,
      title: `Fatura ${card?.name ?? "do cartão"}`,
      category: null,
      amount,
      paidAmount: paid,
      status: paid <= 0 ? "open" : paid + 0.005 >= amount ? "paid" : "partial",
      color: card?.color ?? null,
      items: group.items
        .map(t => ({
          id: t.id,
          description: label(t),
          category: t.category,
          amount: money(t.amount),
          transactionDate: t.transactionDate,
          currentInstallment: t.currentInstallment,
          installments: t.installments,
        }))
        .sort((a, b) => a.transactionDate.getTime() - b.transactionDate.getTime()),
    });
  });

  const order: Record<TransactionType, number> = { income: 0, expense: 1, credit_card: 2 };
  return events.sort(
    (a, b) => a.date.getTime() - b.date.getTime() || order[a.type] - order[b.type] || a.title.localeCompare(b.title)
  );
}
