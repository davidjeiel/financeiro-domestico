import { beforeEach, describe, expect, it, vi } from "vitest";

type Cell = string | number | null;
const fake = vi.hoisted(() => ({ sheets: new Map<string, Cell[][]>() }));
const unquote = (range: string) =>
  range.split("!")[0].replace(/^'|'$/g, "").replace(/''/g, "'");

// Mesma planilha falsa do sheetStore.test.ts (só as rotas usadas pelo store).
vi.mock("./google", async importOriginal => ({
  ...(await importOriginal<typeof import("./google")>()),
  googleFetch: async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    if (url.includes("?fields=sheets.properties")) {
      return {
        sheets: Array.from(fake.sheets.keys()).map((title, sheetId) => ({
          properties: { sheetId, title },
        })),
      };
    }
    if (url.endsWith(":batchUpdate") && !url.includes("/values:")) {
      for (const req of body.requests)
        if (req.addSheet) fake.sheets.set(req.addSheet.properties.title, []);
      return {};
    }
    if (url.includes("/values:batchGet")) {
      const ranges = new URL(url).searchParams.getAll("ranges");
      return {
        valueRanges: ranges.map(range => ({
          values: fake.sheets.get(unquote(range)) ?? [],
        })),
      };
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
import { markTransactionsAsPaid } from "./db";

async function setup() {
  const s = new SheetStore("abc");
  await s.load();
  current.store = s;
  const nov = s.insert("competencies", {
    userId: 1,
    year: 2026,
    month: 11,
    name: "Novembro de 2026",
  });
  const card = s.insert("creditCards", {
    userId: 1,
    name: "Nubank",
    cutoffDay: 20,
    dueDay: 27,
    isActive: 1,
  });
  const base = {
    userId: 1,
    competencyId: nov.id,
    category: "Casa",
    transactionDate: new Date(2026, 10, 5),
  };
  const aluguel = s.insert("transactions", {
    ...base,
    type: "expense",
    description: "Aluguel",
    amount: "1500",
  });
  const luz = s.insert("transactions", {
    ...base,
    type: "expense",
    description: "Luz",
    amount: "200",
    isEstimated: 1,
  });
  const salario = s.insert("transactions", {
    ...base,
    type: "income",
    description: "Salário",
    amount: "5000",
  });
  const jaPago = s.insert("transactions", {
    ...base,
    type: "expense",
    description: "Água",
    amount: "80",
    isPaid: 1,
    paidDate: new Date(2026, 10, 2),
  });
  const compra = s.insert("transactions", {
    ...base,
    type: "credit_card",
    creditCardId: card.id,
    description: "Mercado",
    amount: "300",
  });
  await s.commit();
  return { s, aluguel, luz, salario, jaPago, compra };
}

describe("marcar vários lançamentos como pagos", () => {
  beforeEach(() => fake.sheets.clear());

  it("paga despesas e receitas, deixa o cartão para a fatura e mantém a data dos já pagos", async () => {
    const { s, aluguel, luz, salario, jaPago, compra } = await setup();
    const result = await markTransactionsAsPaid(
      [aluguel.id, luz.id, salario.id, jaPago.id, compra.id, aluguel.id],
      true
    );
    expect(result).toEqual({ updated: 3, skippedCards: 1, unchanged: 1 });

    const get = (id: number) => s.find("transactions", t => t.id === id)!;
    expect(get(aluguel.id).isPaid).toBe(1);
    expect(get(aluguel.id).paidDate).toBeInstanceOf(Date);
    expect(get(salario.id).isPaid).toBe(1);
    // Pagar confirma o valor estimado.
    expect(get(luz.id).isEstimated).toBe(0);
    expect(get(jaPago.id).paidDate).toEqual(new Date(2026, 10, 2));
    expect(get(compra.id).isPaid ?? 0).toBe(0);
  });

  it("volta para em aberto", async () => {
    const { s, aluguel, jaPago } = await setup();
    const result = await markTransactionsAsPaid([aluguel.id, jaPago.id], false);
    expect(result).toEqual({ updated: 1, skippedCards: 0, unchanged: 1 });
    const agua = s.find("transactions", t => t.id === jaPago.id)!;
    expect(agua.isPaid).toBe(0);
    expect(agua.paidDate ?? null).toBeNull();
  });
});
