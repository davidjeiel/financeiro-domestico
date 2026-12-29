import { beforeEach, describe, expect, it, vi } from "vitest";

type Cell = string | number | null;
type Book = { shared: boolean; name: string; sheets: Map<string, Cell[][]> };
const books = new Map<string, Book>();
const calls: { write: boolean; id: string }[] = [];
let broken: string | null = null;

const mem = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const title = (range: string) => range.split("!")[0].replace(/^'|'$/g, "");
const fileOf = ([id, b]: [string, Book]) => ({
  id,
  name: b.name,
  appProperties: { financeiroDomestico: "v1", ...(b.shared ? { kind: "shared", workspaceName: b.name } : {}) },
});

// Google falso: uma planilha por área.
vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
  if (url.includes("userinfo")) return json({ sub: "me", email: "me@x.com", name: "Eu" });
  const u = new URL(url);
  if (u.pathname === "/drive/v3/files") {
    const onlyShared = u.searchParams.get("q")!.includes("kind");
    return json({ files: Array.from(books).filter(([, b]) => !onlyShared || b.shared).map(fileOf) });
  }
  if (u.pathname.startsWith("/drive")) {
    const id = u.pathname.split("/")[4];
    return json(fileOf([id, books.get(id)!]));
  }
  const [, id, tail] = u.pathname.match(/spreadsheets\/([^/:]+)(.*)$/)!;
  calls.push({ write: init.method === "POST", id });
  if (id === broken) return json({ error: { message: "Quota exceeded" } }, 429);
  const { sheets } = books.get(id)!;
  const body = init.body ? JSON.parse(String(init.body)) : undefined;
  if (!tail) return json({ sheets: Array.from(sheets.keys()).map((t, sheetId) => ({ properties: { sheetId, title: t } })) });
  if (tail === ":batchUpdate") {
    for (const r of body.requests) if (r.addSheet) sheets.set(r.addSheet.properties.title, []);
  } else if (tail === "/values:batchGet") {
    return json({ valueRanges: u.searchParams.getAll("ranges").map(r => ({ values: sheets.get(title(r)) ?? [] })) });
  } else {
    for (const { range, values } of body.data) values.forEach((row: Cell[], i: number) => (sheets.get(title(range))![i] = row));
  }
  return json({});
});

/** Três áreas com os mesmos ids: despesa de 10/20/30 e compra no cartão de 100/200/300. */
async function setup() {
  vi.resetModules();
  mem.clear();
  books.clear();
  broken = null;
  mem.set("fd.google.session", JSON.stringify({ accessToken: "t", expiresAt: Date.now() + 3_600_000 }));
  const { SheetStore } = await import("./sheetStore");
  const { bindUser } = await import("./session");
  for (const [i, id] of ["pessoal", "caixa", "sonda"].entries()) {
    books.set(id, { shared: i > 0, name: id, sheets: new Map() });
    const s = new SheetStore(id);
    await s.load();
    const userId = bindUser(s, { sub: "me", email: "me@x.com", name: "Eu" }).id;
    const competencyId = s.insert("competencies", { userId, year: 2026, month: 12, name: "Dezembro" }).id;
    const creditCardId = s.insert("creditCards", { userId, name: `Cartão ${id}`, cutoffDay: 5, dueDay: 15, isActive: 1 }).id;
    const base = { userId, competencyId, category: "X", transactionDate: new Date(2026, 11, 10) };
    s.insert("transactions", { ...base, type: "expense", description: `Conta ${id}`, amount: String(10 * (i + 1)) });
    s.insert("transactions", { ...base, type: "credit_card", creditCardId, description: `Compra ${id}`, amount: String(100 * (i + 1)) });
    await s.commit();
  }
  mem.set("fd.activeWorkspace.me", "caixa");
  const { appRouter } = await import("./router");
  const { createContext } = await import("./trpc");
  const api = async () => appRouter.createCaller(await createContext()).workspace;
  await (await api()).list();
  calls.length = 0;
  return api;
}

const december = { year: 2026, month: 12, mode: "competency" as const };
const sum = (list: { amount: string | number }[]) => list.reduce((a, t) => a + Number(t.amount), 0);

describe("visão conjunta das áreas exibidas", () => {
  let api: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    api = await setup();
  });

  it("o Dashboard soma as áreas sem misturar cartões de mesmo id", async () => {
    const d = await (await api()).jointDashboard({ ...december, years: [2026] });
    expect(d.failed).toEqual([]);
    expect(sum(d.transactions)).toBe(660);
    expect(sum(d.yearTransactions)).toBe(660);
    expect(new Set(d.transactions.map(t => t.id)).size).toBe(6);
    const perCard = d.creditCards.map(c => [c.name, sum(d.transactions.filter(t => t.creditCardId === c.id))]);
    expect(Object.fromEntries(perCard)).toEqual({ "Cartão pessoal": 100, "Cartão caixa": 200, "Cartão sonda": 300 });
  });

  it("áreas ocultas ficam de fora das duas telas", async () => {
    await (await api()).setDisplayed({ hiddenIds: ["pessoal"] });
    const d = await (await api()).jointDashboard({ ...december, years: [2026] });
    expect(sum(d.transactions)).toBe(550);
    const l = await (await api()).allTransactions(december);
    expect(sum(l.workspaces.flatMap(w => w.rows))).toBe(550);
    // O cartão clicado no Dashboard é o mesmo na lista.
    const card = d.creditCards.find(c => c.name === "Cartão sonda")!;
    expect(l.workspaces.flatMap(w => w.rows).filter(r => r.jointCardId === card.id).map(r => r.description)).toEqual(["Compra sonda"]);
  });

  it("intervalo de datas: cartão entra pelo vencimento da fatura", async () => {
    const day = { ...december, startDate: "2026-12-10", endDate: "2026-12-10" };
    const l = await (await api()).allTransactions(day);
    expect(sum(l.workspaces.flatMap(w => w.rows))).toBe(60);
  });

  it("cada área pode ficar em outra competência", async () => {
    const november = { ...december, month: 11 };
    const onlySonda = await (await api()).allTransactions({ ...november, offsets: { sonda: 1 } });
    expect(onlySonda.workspaces.flatMap(w => w.rows).map(r => r.description)).toEqual(["Conta sonda", "Compra sonda"]);
    // Na visão mensal todas as áreas usam o mesmo mês.
    const monthly = await (await api()).allTransactions({ ...november, mode: "monthly", offsets: { sonda: 1 } });
    expect(monthly.workspaces.flatMap(w => w.rows)).toEqual([]);
  });

  it("navegar não relê as outras planilhas nem grava nelas", async () => {
    await (await api()).jointDashboard({ ...december, years: [2026] });
    expect(calls.filter(c => c.id !== "caixa")).toHaveLength(4);
    await (await api()).jointDashboard({ ...december, month: 11, years: [2026] });
    await (await api()).allTransactions(december);
    expect(calls.filter(c => c.id !== "caixa")).toHaveLength(4);
    expect(calls.some(c => c.write)).toBe(false);
  });

  it("avisa a área que não abriu e tenta de novo na próxima consulta", async () => {
    broken = "sonda";
    const d = await (await api()).jointDashboard({ ...december, years: [2026] });
    expect(d.failed).toEqual([{ name: "sonda", error: "Quota exceeded" }]);
    expect(sum(d.transactions)).toBe(330);
    broken = null;
    expect(sum((await (await api()).jointDashboard({ ...december, years: [2026] })).transactions)).toBe(660);
  });
});
