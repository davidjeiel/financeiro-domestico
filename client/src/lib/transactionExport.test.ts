import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  allocationText,
  buildCsv,
  buildWorkbook,
  exportFileName,
  type TransactionExport,
  type TransactionExportRow,
} from "./transactionExport";

const row = (over: Partial<TransactionExportRow>): TransactionExportRow => ({
  date: new Date(2026, 10, 30),
  description: "Mercado",
  installment: "",
  category: "Alimentação",
  type: "expense",
  card: "",
  invoiceDueDate: null,
  responsible: "Ana",
  amount: 100,
  isEstimated: false,
  isFixed: false,
  allocation: "",
  status: "Pago",
  ...over,
});

const data = (over: Partial<TransactionExport> = {}): TransactionExport => ({
  rows: [
    row({ type: "income", description: "Salário", amount: 5000 }),
    row({ amount: 1250.5 }),
    row({
      type: "credit_card",
      description: "Notebook",
      installment: "2/10",
      card: "Nubank",
      invoiceDueDate: new Date(2026, 11, 25),
      amount: 300.1,
    }),
  ],
  columns: { installment: true, responsible: true, allocation: true },
  parameters: [["Filtros", "Categoria: Lazer"]],
  totals: {
    income: 5000,
    incomePaid: 5000,
    expense: 1250.5,
    expensePaid: 0,
    creditCard: 300.1,
    creditCardPaid: 0,
  },
  byResponsible: [{ name: "Ana", pay: 1550.6, paid: 0, receive: 5000 }],
  fileName: "lancamentos",
  ...over,
});

/** Grava e relê o arquivo, como o Excel faria. */
const reopen = (d: TransactionExport) =>
  XLSX.read(XLSX.write(buildWorkbook(d), { type: "array", bookType: "xlsx" }), {
    cellNF: true,
  });

describe("exportação dos lançamentos da tela", () => {
  it("mantém a ordem das linhas e a soma de Valor é o saldo", () => {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      reopen(data()).Sheets["Lançamentos"]
    );
    expect(rows.map(r => r["Descrição"])).toEqual([
      "Salário",
      "Mercado",
      "Notebook",
    ]);
    const sum = rows.reduce((acc, r) => acc + Number(r["Valor"]), 0);
    expect(sum).toBeCloseTo(3449.4, 2);
    expect(rows[2]).toMatchObject({ Cartão: "Nubank", Parcela: "2/10" });
  });

  it("grava datas de verdade, no mesmo dia da tela", () => {
    const sheet = reopen(data()).Sheets["Lançamentos"];
    expect(sheet["A2"].t).toBe("n");
    expect(XLSX.SSF.format("dd/mm/yyyy", sheet["A2"].v)).toBe("30/11/2026");
    expect(XLSX.SSF.format("dd/mm/yyyy", sheet["G4"].v)).toBe("25/12/2026");
  });

  it("põe os parâmetros e os totais no resumo", () => {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(
      reopen(data()).Sheets["Resumo"],
      { header: 1 }
    );
    expect(rows).toContainEqual(["Filtros", "Categoria: Lazer"]);
    expect(rows).toContainEqual(["Lançamentos", 3]);
    expect(rows).toContainEqual(["Saldo", 3449.4]);
    expect(rows).toContainEqual(["Ana", -1550.6, 0, 5000]);
  });

  it("omite as colunas ocultas na tela", () => {
    const header = buildCsv(data({ columns: {} })).split("\r\n")[0];
    expect(header).not.toMatch(/Área|Parcela|Responsável|Receita/);
    expect(header).toMatch(/^\ufeffData;Descrição;/);
  });

  it("várias áreas: identifica a área e não inventa o total pago", () => {
    const joint = data({
      rows: [row({ area: "Casa" })],
      columns: { area: true, responsible: true },
      totals: { income: 0, expense: 100, creditCard: 0 },
      byResponsible: undefined,
    });
    expect(buildCsv(joint)).toMatch(/^\ufeffÁrea;Data;[^]*\nCasa;30/);
    const rows = XLSX.utils.sheet_to_json<unknown[]>(
      reopen(joint).Sheets["Resumo"],
      { header: 1 }
    );
    expect(rows).toContainEqual(["Totais", "Total"]);
    expect(rows).toContainEqual(["Despesas", -100]);
  });

  it("CSV usa o formato brasileiro e escapa o separador", () => {
    const csv = buildCsv(
      data({ rows: [row({ description: "Luz; água", amount: 1250.5 })] })
    );
    expect(csv).toContain('30/11/2026;"Luz; água";');
    expect(csv).toContain(";-1250,50;");
  });

  it("CSV não deixa texto virar fórmula", () => {
    const csv = buildCsv(data({ rows: [row({ description: "=1+1" })] }));
    expect(csv).toContain(";'=1+1;");
  });

  it("descreve o vínculo com receita como na tela", () => {
    expect(allocationText("income", 100, undefined)).toBe("Livre");
    expect(allocationText("income", 100, "40")).toBe("Sobra R$ 60,00");
    expect(allocationText("expense", 100, undefined)).toBe("");
    expect(allocationText("expense", 100, "100.00")).toBe("Coberta");
    expect(allocationText("credit_card", 100, "40")).toBe("Falta R$ 60,00");
  });

  it("gera nome de arquivo sem acentos nem barras", () => {
    expect(
      exportFileName("lancamentos", "competencia Março/2026", undefined)
    ).toBe("lancamentos-competencia-marco-2026");
  });
});
