/**
 * Filtros da tela de lançamentos passados pela URL (ex.: a partir dos cards
 * do dashboard): /lancamentos?tipo=expense&situacao=aberto
 */
import type { ViewMode } from "./transactionView";

export type TxType = "income" | "expense" | "credit_card";
export type PaymentStatus = "pago" | "aberto";

export type LinkFilters = {
  tipo?: TxType;
  situacao?: PaymentStatus;
  cartao?: number;
  categoria?: string;
  visao?: ViewMode;
  /** Despesas fixas (recorrentes) ou variáveis. */
  natureza?: "fixa" | "variavel";
  /** Id de um filtro salvo a aplicar. */
  filtro?: number;
  /** Mês (1–12) e ano a abrir — o mês que o dashboard estava mostrando. */
  ano?: number;
  mes?: number;
  /** Intervalo de datas do lançamento (YYYY-MM-DD), ex.: cards "Hoje" e "Esta semana". */
  de?: string;
  ate?: string;
  /** Abre este lançamento da área ativa para editar. */
  editar?: number;
  /** Abre o formulário de nova movimentação. */
  nova?: boolean;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const TYPES: TxType[] = ["income", "expense", "credit_card"];

export function buildTransactionsUrl(filters: LinkFilters) {
  const params = new URLSearchParams();
  if (filters.tipo) params.set("tipo", filters.tipo);
  if (filters.situacao) params.set("situacao", filters.situacao);
  if (filters.cartao != null) params.set("cartao", String(filters.cartao));
  if (filters.categoria) params.set("categoria", filters.categoria);
  if (filters.visao) params.set("visao", filters.visao);
  if (filters.natureza) params.set("natureza", filters.natureza);
  if (filters.filtro != null) params.set("filtro", String(filters.filtro));
  if (filters.ano != null && filters.mes != null) {
    params.set("ano", String(filters.ano));
    params.set("mes", String(filters.mes));
  }
  if (filters.de) params.set("de", filters.de);
  if (filters.ate) params.set("ate", filters.ate);
  if (filters.editar != null) params.set("editar", String(filters.editar));
  if (filters.nova) params.set("nova", "1");
  const query = params.toString();
  return `/lancamentos${query ? `?${query}` : ""}`;
}

export function parseTransactionsSearch(search: string): LinkFilters {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const tipo = params.get("tipo") as TxType | null;
  const situacao = params.get("situacao");
  const cartao = Number(params.get("cartao"));
  const visao = params.get("visao");
  const natureza = params.get("natureza");
  const filtro = Number(params.get("filtro"));
  const ano = Number(params.get("ano"));
  const mes = Number(params.get("mes"));
  const validMonth = Number.isInteger(ano) && ano >= 1900 && ano <= 9999 && Number.isInteger(mes) && mes >= 1 && mes <= 12;
  const de = params.get("de");
  const ate = params.get("ate");
  const editar = Number(params.get("editar"));
  return {
    tipo: tipo && TYPES.includes(tipo) ? tipo : undefined,
    situacao: situacao === "pago" || situacao === "aberto" ? situacao : undefined,
    cartao: Number.isInteger(cartao) && cartao > 0 ? cartao : undefined,
    categoria: params.get("categoria") || undefined,
    visao: visao === "monthly" || visao === "competency" ? visao : undefined,
    natureza: natureza === "fixa" || natureza === "variavel" ? natureza : undefined,
    filtro: Number.isInteger(filtro) && filtro > 0 ? filtro : undefined,
    ano: validMonth ? ano : undefined,
    mes: validMonth ? mes : undefined,
    de: de && DATE_RE.test(de) ? de : undefined,
    ate: ate && DATE_RE.test(ate) ? ate : undefined,
    editar: Number.isInteger(editar) && editar > 0 ? editar : undefined,
    nova: params.get("nova") === "1" || undefined,
  };
}

/** Data local no formato YYYY-MM-DD (para `de`/`ate`). */
export function toDateParam(date: Date) {
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${mm}-${dd}`;
}

/**
 * Converte para os filtros de coluna da tela de lançamentos. Para receitas e
 * despesas a situação é o "pago" do lançamento; para o cartão, a situação da
 * fatura (o pagamento é feito na fatura).
 */
export function toColumnFilters(filters: LinkFilters): Record<string, string> {
  const columns: Record<string, string> = {};
  if (filters.tipo) columns.type = filters.tipo;
  if (filters.categoria) columns.category = filters.categoria;
  if (filters.natureza) columns.recurrence = filters.natureza;
  if (filters.cartao != null) {
    columns.creditCardId = String(filters.cartao);
    columns.type = "credit_card";
  }
  if (filters.situacao) {
    if (columns.type === "credit_card") columns.invoiceStatus = filters.situacao;
    else columns.isPaid = filters.situacao === "pago" ? "1" : "0";
  }
  return columns;
}

type InvoiceAmounts = { totalAmount: string | number | null; paidAmount?: string | number | null };

/** Fatura quitada (tolera a diferença de centavos de arredondamento). */
export function isInvoicePaid(invoice: InvoiceAmounts | null | undefined) {
  const total = Number(invoice?.totalAmount ?? 0);
  return total > 0 && Number(invoice?.paidAmount ?? 0) + 0.005 >= total;
}

/**
 * Lançamento pago? Compra no cartão segue a fatura em que é cobrada (o `isPaid`
 * dela não é atualizado no pagamento); receitas e despesas usam o próprio `isPaid`.
 */
export function isTransactionPaid(
  transaction: { type: TxType; isPaid: number },
  invoice: InvoiceAmounts | null | undefined
) {
  return transaction.type === "credit_card" ? isInvoicePaid(invoice) : transaction.isPaid === 1;
}

/**
 * Quanto do lançamento já foi pago. Numa fatura paga em parte, cada compra leva
 * a sua proporção do pagamento, então a soma das compras dá o que foi pago.
 */
export function transactionPaidAmount(
  transaction: { type: TxType; isPaid: number; amount: string | number },
  invoice: InvoiceAmounts | null | undefined
) {
  const amount = Number(transaction.amount) || 0;
  if (isTransactionPaid(transaction, invoice)) return amount;
  if (transaction.type !== "credit_card") return 0;
  const total = Number(invoice?.totalAmount ?? 0);
  const paid = Number(invoice?.paidAmount ?? 0);
  return total > 0 && paid > 0 ? (amount * paid) / total : 0;
}
