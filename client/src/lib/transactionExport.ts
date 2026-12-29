/**
 * Exportação da tela de lançamentos (XLSX/CSV): sai o que está na tela — mesmas
 * linhas, na mesma ordem, com o período, os filtros e os totais exibidos.
 */
import * as XLSX from "xlsx";
import Papa from "papaparse";
import { formatCurrency } from "./formatting";
import type { TxType } from "./transactionFilters";

export type ExportFormat = "xlsx" | "csv";

export type TransactionExportRow = {
  /** Área de trabalho (só na lista com várias áreas). */
  area?: string;
  date: Date | string;
  description: string;
  /** "2/10" */
  installment?: string;
  category: string;
  type: TxType;
  card: string;
  invoiceDueDate: Date | string | null;
  responsible: string;
  /** Valor positivo, como gravado; o sinal vem do tipo. */
  amount: number;
  isEstimated: boolean;
  isFixed: boolean;
  /** Texto da coluna Receita ("Sobra R$ …", "Coberta"…). */
  allocation?: string;
  status: string;
};

export type TransactionExport = {
  rows: TransactionExportRow[];
  /** Colunas que só saem quando a tela as mostra. */
  columns: {
    area?: boolean;
    installment?: boolean;
    responsible?: boolean;
    allocation?: boolean;
  };
  /** Área, visão, período, filtros… na ordem em que devem aparecer. */
  parameters: [label: string, value: string][];
  /** Totais dos cards da tela; saídas em valor positivo. O "pago", se exibido. */
  totals: {
    income: number;
    incomePaid?: number;
    expense: number;
    expensePaid?: number;
    creditCard: number;
    creditCardPaid?: number;
  };
  byResponsible?: {
    name: string;
    pay: number;
    paid: number;
    receive: number;
  }[];
  /** Nome do arquivo, sem extensão. */
  fileName: string;
};

const TYPE_LABELS: Record<TxType, string> = {
  income: "Receita",
  expense: "Despesa",
  credit_card: "Cartão",
};

type Cell = string | number | Date | null;
type Column = {
  header: string;
  width: number;
  value: (row: TransactionExportRow) => Cell;
};

const toDate = (value: Date | string | null) =>
  value == null ? null : new Date(value);
const round2 = (value: number) => Math.round(value * 100) / 100;

/** Valor com sinal: a soma da coluna dá o saldo da tela. */
const signedAmount = (row: TransactionExportRow) =>
  round2(row.type === "income" ? row.amount : -row.amount);

function exportColumns(data: TransactionExport): Column[] {
  return [
    ...(data.columns.area
      ? [
          {
            header: "Área",
            width: 20,
            value: (r: TransactionExportRow) => r.area ?? "",
          },
        ]
      : []),
    { header: "Data", width: 12, value: r => toDate(r.date) },
    { header: "Descrição", width: 34, value: r => r.description },
    ...(data.columns.installment
      ? [
          {
            header: "Parcela",
            width: 9,
            value: (r: TransactionExportRow) => r.installment ?? "",
          },
        ]
      : []),
    { header: "Categoria", width: 20, value: r => r.category },
    { header: "Tipo", width: 11, value: r => TYPE_LABELS[r.type] },
    { header: "Cartão", width: 18, value: r => r.card },
    {
      header: "Vencimento da fatura",
      width: 20,
      value: r => toDate(r.invoiceDueDate),
    },
    ...(data.columns.responsible
      ? [
          {
            header: "Responsável",
            width: 20,
            value: (r: TransactionExportRow) => r.responsible,
          },
        ]
      : []),
    { header: "Valor", width: 15, value: signedAmount },
    {
      header: "Estimado",
      width: 10,
      value: r => (r.isEstimated ? "Sim" : ""),
    },
    { header: "Fixa", width: 7, value: r => (r.isFixed ? "Sim" : "") },
    ...(data.columns.allocation
      ? [
          {
            header: "Receita",
            width: 20,
            value: (r: TransactionExportRow) => r.allocation ?? "",
          },
        ]
      : []),
    { header: "Situação", width: 16, value: r => r.status },
  ];
}

/** Texto da coluna Receita, igual ao da tela. */
export function allocationText(
  type: TxType,
  amount: number,
  linked: string | number | undefined
) {
  const used = Number(linked ?? 0);
  // Espaço comum no lugar do não separável, para buscas na planilha.
  const money = (value: number) =>
    formatCurrency(value).replace(/\u00a0/g, " ");
  if (type === "income")
    return used ? `Sobra ${money(amount - used)}` : "Livre";
  if (!used) return "";
  return used >= amount ? "Coberta" : `Falta ${money(amount - used)}`;
}

/** "Lançamentos Março/2026" → "lancamentos-marco-2026" */
export function exportFileName(...parts: (string | undefined)[]) {
  return parts
    .filter(Boolean)
    .join(" ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

const MONEY_FORMAT = "#,##0.00;[Red]-#,##0.00";

/**
 * Data como número de série do Excel, pelo dia no fuso local (o mesmo da
 * tela). Gravar o Date direto pode mudar o dia conforme o fuso.
 */
function dateCell(date: Date): XLSX.CellObject {
  const utc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return { t: "n", v: utc / 86_400_000 + 25_569, z: "dd/mm/yyyy" };
}

const moneyCell = (value: number): XLSX.CellObject => ({
  t: "n",
  v: round2(value),
  z: MONEY_FORMAT,
});

export function buildWorkbook(data: TransactionExport): XLSX.WorkBook {
  const columns = exportColumns(data);
  const sheet = XLSX.utils.aoa_to_sheet([
    columns.map(c => c.header),
    ...data.rows.map(row =>
      columns.map(c => {
        const value = c.value(row);
        if (value instanceof Date) return dateCell(value);
        return typeof value === "number" ? moneyCell(value) : value;
      })
    ),
  ]);
  sheet["!cols"] = columns.map(c => ({ wch: c.width }));
  sheet["!autofilter"] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: data.rows.length, c: columns.length - 1 },
    }),
  };

  const { totals } = data;
  const hasPaid = totals.incomePaid !== undefined;
  const paidCell = (value: number | undefined) =>
    value === undefined ? null : moneyCell(value);
  const paidOut = (value: number | undefined) =>
    paidCell(value === undefined ? undefined : -value);
  const summary = XLSX.utils.aoa_to_sheet([
    ...data.parameters,
    ["Lançamentos", data.rows.length],
    [],
    ["Totais", "Total", hasPaid ? "Pago" : null],
    ["Receitas", moneyCell(totals.income), paidCell(totals.incomePaid)],
    ["Despesas", moneyCell(-totals.expense), paidOut(totals.expensePaid)],
    ["Cartão", moneyCell(-totals.creditCard), paidOut(totals.creditCardPaid)],
    ["Saldo", moneyCell(totals.income - totals.expense - totals.creditCard)],
    ...(data.columns.responsible && data.byResponsible?.length
      ? [
          [],
          ["Responsável", "Paga", "Já pago", "Recebe"],
          ...data.byResponsible.map(p => [
            p.name,
            moneyCell(-p.pay),
            moneyCell(-p.paid),
            moneyCell(p.receive),
          ]),
        ]
      : []),
  ]);
  summary["!cols"] = [{ wch: 22 }, { wch: 34 }, { wch: 15 }, { wch: 15 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Lançamentos");
  XLSX.utils.book_append_sheet(workbook, summary, "Resumo");
  return workbook;
}

/**
 * CSV para o Excel em português: ";" como separador, vírgula decimal e BOM
 * (sem ele, os acentos saem trocados). Só a tabela, sem o resumo.
 */
export function buildCsv(data: TransactionExport): string {
  const columns = exportColumns(data);
  const text = (value: Cell) => {
    if (value == null) return "";
    if (value instanceof Date) return value.toLocaleDateString("pt-BR");
    if (typeof value === "number") return value.toFixed(2).replace(".", ",");
    // Texto que a planilha leria como fórmula (ex.: descrição "=1+1").
    return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  };
  const body = Papa.unparse(
    {
      fields: columns.map(c => c.header),
      data: data.rows.map(row => columns.map(c => text(c.value(row)))),
    },
    { delimiter: ";" }
  );
  return `\ufeff${body}`;
}

/** Gera o arquivo e inicia o download no navegador. */
export function downloadTransactions(
  data: TransactionExport,
  format: ExportFormat
) {
  const fileName = `${data.fileName}.${format}`;
  if (format === "xlsx") {
    XLSX.writeFile(buildWorkbook(data), fileName);
    return fileName;
  }
  const url = URL.createObjectURL(
    new Blob([buildCsv(data)], { type: "text/csv;charset=utf-8" })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return fileName;
}
