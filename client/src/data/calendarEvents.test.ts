import { beforeEach, describe, expect, it, vi } from "vitest";

type Cell = string | number | null;
const fake = vi.hoisted(() => ({ sheets: new Map<string, Cell[][]>() }));
const unquote = (range: string) => range.split("!")[0].replace(/^'|'$/g, "").replace(/''/g, "'");

// Mesma planilha falsa do sheetStore.test.ts (só as rotas usadas pelo store).
vi.mock("./google", async importOriginal => ({
  ...(await importOriginal<typeof import("./google")>()),
  googleFetch: async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    if (url.includes("?fields=sheets.properties")) {
      return {
        sheets: Array.from(fake.sheets.keys()).map((title, sheetId) => ({ properties: { sheetId, title } })),
      };
    }
    if (url.endsWith(":batchUpdate") && !url.includes("/values:")) {
      for (const req of body.requests) if (req.addSheet) fake.sheets.set(req.addSheet.properties.title, []);
      return {};
    }
    if (url.includes("/values:batchGet")) {
      const ranges = new URL(url).searchParams.getAll("ranges");
      return { valueRanges: ranges.map(range => ({ values: fake.sheets.get(unquote(range)) ?? [] })) };
    }
    if (url.includes("/values:batchUpdate")) {
      for (const { range, values } of body.data) {
        const grid = fake.sheets.get(unquote(range))!;
        values.forEach((row: Cell[], r: number) => (grid[r] = [...row]));
      }
      return {};
    }
    throw new Error(`URL inesperada no teste: ${url}`);
  },
}));

const current = vi.hoisted(() => ({ store: null as unknown }));
vi.mock("./session", () => ({ getStore: () => current.store }));

import { SheetStore } from "./sheetStore";
import { buildCalendarEvents } from "./calendarEvents";
import { dateKey, monthKey, summarizeCalendarEvents } from "../lib/calendarTotals";

async function area() {
  const s = new SheetStore("pessoal");
  await s.load();
  current.store = s;
  return s;
}

describe("eventos do calendário", () => {
  beforeEach(() => fake.sheets.clear());

  it("compras no cartão entram uma vez, na fatura do vencimento, e os totais separam os tipos", async () => {
    const s = await area();
    const out = s.insert("competencies", { userId: 1, year: 2026, month: 10, name: "Outubro de 2026" });
    const nov = s.insert("competencies", { userId: 1, year: 2026, month: 11, name: "Novembro de 2026" });
    const card = s.insert("creditCards", { userId: 1, name: "Itaú", cutoffDay: 18, dueDay: 25, color: "#F97316", isActive: 1 });

    s.insert("transactions", { userId: 1, competencyId: nov.id, type: "income", category: "Salário", amount: "5000.00", transactionDate: new Date(2026, 10, 5), isPaid: 1 });
    s.insert("transactions", { userId: 1, competencyId: nov.id, type: "expense", category: "Moradia", description: "Aluguel", amount: "1234.56", transactionDate: new Date(2026, 10, 5) });
    s.insert("transactions", { userId: 1, competencyId: nov.id, type: "expense", category: "Lazer", description: "Cinema", amount: "60", transactionDate: new Date(2026, 10, 25) });
    // Duas compras na fatura que fecha 18/11 e vence 25/11.
    s.insert("transactions", { userId: 1, competencyId: nov.id, type: "credit_card", creditCardId: card.id, category: "Compras", description: "Mercado", amount: "300.10", transactionDate: new Date(2026, 10, 10) });
    s.insert("transactions", { userId: 1, competencyId: nov.id, type: "credit_card", creditCardId: card.id, category: "Compras", description: "Farmácia", amount: "49.90", transactionDate: new Date(2026, 9, 30) });
    // Compra de 15/10 vence em 25/10 (fatura de outubro), já paga em parte.
    s.insert("transactions", { userId: 1, competencyId: out.id, type: "credit_card", creditCardId: card.id, category: "Compras", description: "Posto", amount: "200", transactionDate: new Date(2026, 9, 15) });
    s.insert("invoices", { userId: 1, creditCardId: card.id, competencyId: out.id, dueDate: new Date(2026, 9, 25), totalAmount: "200", paidAmount: "50", status: "partial" });
    // Outro ano e outro usuário ficam de fora.
    s.insert("transactions", { userId: 1, competencyId: nov.id, type: "expense", category: "Outros", amount: "999", transactionDate: new Date(2025, 10, 5) });
    s.insert("transactions", { userId: 2, competencyId: nov.id, type: "expense", category: "Outros", amount: "999", transactionDate: new Date(2026, 10, 5) });

    const events = buildCalendarEvents(s, 1, 2026);

    // Nenhuma compra aparece na data dela: só as faturas.
    expect(events.filter(e => e.kind === "transaction" && e.type === "credit_card")).toEqual([]);
    const novInvoice = events.find(e => e.kind === "invoice" && dateKey(e.date) === "2026-11-25")!;
    expect(novInvoice).toMatchObject({ title: "Fatura Itaú", amount: 350, status: "open", color: "#F97316" });
    expect(novInvoice.items!.map(i => i.description)).toEqual(["Farmácia", "Mercado"]);
    const octInvoice = events.find(e => e.kind === "invoice" && dateKey(e.date) === "2026-10-25")!;
    expect(octInvoice).toMatchObject({ amount: 200, paidAmount: 50, status: "partial" });

    // Dia 05/11: receita e despesa não se somam (antes "R$ 1.234,56" virava 1.23456).
    const day = events.filter(e => dateKey(e.date) === "2026-11-05");
    expect(summarizeCalendarEvents(day)).toEqual({ income: 5000, expense: 1234.56, creditCard: 0, balance: 3765.44, count: 2 });

    // Mês de novembro: a lista e os totais batem; a fatura conta suas 2 compras.
    const month = events.filter(e => monthKey(e.date) === "2026-11");
    expect(month.map(e => e.title)).toEqual(["Salário", "Aluguel", "Cinema", "Fatura Itaú"]);
    expect(summarizeCalendarEvents(month)).toEqual({ income: 5000, expense: 1294.56, creditCard: 350, balance: 3355.44, count: 5 });
  });

  it("a fatura que vence em janeiro entra no ano seguinte", async () => {
    const s = await area();
    const dez = s.insert("competencies", { userId: 1, year: 2026, month: 12, name: "Dezembro de 2026" });
    // Fecha dia 28 e vence dia 5: a fatura de dezembro vence em 05/01.
    const card = s.insert("creditCards", { userId: 1, name: "Nubank", cutoffDay: 28, dueDay: 5, isActive: 1 });
    s.insert("transactions", { userId: 1, competencyId: dez.id, type: "credit_card", creditCardId: card.id, category: "Compras", amount: "80", transactionDate: new Date(2026, 11, 10) });

    expect(buildCalendarEvents(s, 1, 2026)).toEqual([]);
    const next = buildCalendarEvents(s, 1, 2027);
    expect(next.map(e => [dateKey(e.date), e.amount])).toEqual([["2027-01-05", 80]]);
  });
});
