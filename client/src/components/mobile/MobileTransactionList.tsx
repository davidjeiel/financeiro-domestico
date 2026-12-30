import { useMemo, useState } from "react";
import { AlertCircle, Check, ChevronDown, Clock, CreditCard, Ellipsis, Loader2, PieChart } from "lucide-react";
import { paymentStatusLabel, type PaymentStatus } from "@/components/PaymentStatusIcon";
import { categoryVisual } from "@/lib/categoryVisual";
import { groupByDay } from "@/lib/dayGroups";
import { formatCurrency } from "@/lib/formatting";
import type { TxType } from "@/lib/transactionFilters";

type Area = { name: string; color?: string };

export type MobileTx = {
  key: string;
  date: Date | string;
  description?: string | null;
  category: string;
  type: TxType;
  amount: number;
  /** null = compra no cartão sem fatura. */
  status: PaymentStatus | null;
  recurring?: boolean;
  estimated?: boolean;
  /** "2/10" */
  installment?: string;
  responsible?: string | null;
  area?: Area;
  onOpen?: () => void;
  /** Alterna pago/pendente. Sem ela, a situação é só indicativa. */
  onToggleStatus?: () => void;
  statusLoading?: boolean;
  selected?: boolean;
  /** Tocar no círculo da categoria seleciona. */
  onSelect?: () => void;
};

export type MobileInvoice = {
  key: string;
  /** Vencimento; sem fatura, a data da primeira compra. */
  date: Date | string;
  cardName: string;
  color?: string | null;
  amount: number;
  status: PaymentStatus;
  /** Quanto falta, quando paga em parte. */
  remaining?: number;
  area?: Area;
  items: MobileTx[];
  onPay?: () => void;
};

export type MobileRow = { kind: "tx"; tx: MobileTx } | { kind: "invoice"; invoice: MobileInvoice };
export type CategoryInfo = { name: string; type: string; icon?: string | null; color?: string | null };

const STATUS = {
  paid: { Icon: Check, cls: "bg-emerald-600" },
  pending: { Icon: Clock, cls: "bg-amber-600" },
  overdue: { Icon: AlertCircle, cls: "bg-red-600" },
  partial: { Icon: PieChart, cls: "bg-sky-600" },
} as const;

function StatusBadge({
  status,
  kind,
  loading,
  onPress,
  action,
}: {
  status: PaymentStatus;
  kind: "income" | "expense";
  loading?: boolean;
  onPress?: () => void;
  action?: string;
}) {
  const { Icon, cls } = STATUS[status];
  const label = paymentStatusLabel(status, kind);
  const dot = (
    <span className={`flex h-6 w-6 items-center justify-center rounded-full text-white ${cls}`}>
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Icon className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden />}
    </span>
  );
  // A área de toque (44 px) é maior que o desenho; a margem negativa compensa.
  const box = "-mb-2.5 -mr-2.5 flex h-11 w-11 items-center justify-center rounded-full";
  if (!onPress) return <span role="img" aria-label={label} className={box}>{dot}</span>;
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={loading}
      aria-label={`${label}. ${action}`}
      className={`${box} active:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
    >
      {dot}
    </button>
  );
}

const AreaName = ({ area }: { area: Area }) => (
  <>
    <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: area.color }} aria-hidden />
    {area.name}
  </>
);

function TxRow({ tx, category, nested }: { tx: MobileTx; category?: CategoryInfo; nested?: boolean }) {
  const { Icon, emoji, color } = categoryVisual(tx.category, category);
  const income = tx.type === "income";
  const day = new Date(tx.date).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const details = [
    nested ? day : null,
    tx.description ? tx.category : income ? "Receita" : "Despesa",
    tx.responsible,
    tx.installment,
    tx.recurring ? "Fixa" : null,
    tx.estimated ? "Estimado" : null,
  ].filter(Boolean);
  const size = nested ? "h-9 w-9" : "h-12 w-12";
  const circle = (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full text-white ${size}`}
      style={{ background: tx.selected ? "var(--m-action)" : color }}
    >
      {tx.selected ? (
        <Check className="h-6 w-6 text-primary-foreground" strokeWidth={2.4} aria-hidden />
      ) : Icon ? (
        <Icon className={nested ? "h-4 w-4" : "h-6 w-6"} strokeWidth={1.6} aria-hidden />
      ) : emoji ? (
        <span className={nested ? "text-base" : "text-xl"} aria-hidden>{emoji}</span>
      ) : (
        <Ellipsis className="h-5 w-5" aria-hidden />
      )}
    </span>
  );
  const name = tx.description || tx.category;
  const text = (
    <>
      <span className={`line-clamp-2 text-foreground ${nested ? "text-sm" : "text-base"}`}>{name}</span>
      <span className="mt-0.5 block text-[13px] leading-snug text-m-muted">
        {tx.area && !nested && <><AreaName area={tx.area} />{" | "}</>}
        {details.join(" | ")}
      </span>
    </>
  );
  return (
    <li className={`flex items-start gap-3.5 rounded-xl py-3 ${tx.selected ? "-mx-2 bg-white/5 px-2" : ""}`}>
      {tx.onSelect ? (
        <button
          type="button"
          onClick={tx.onSelect}
          aria-pressed={!!tx.selected}
          aria-label={`Selecionar ${name}`}
          className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {circle}
        </button>
      ) : (
        circle
      )}
      {tx.onOpen ? (
        <button type="button" onClick={tx.onOpen} className="min-h-12 min-w-0 flex-1 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {text}
        </button>
      ) : (
        <span className="min-w-0 flex-1">{text}</span>
      )}
      <span className="flex shrink-0 flex-col items-end">
        <span
          className={`whitespace-nowrap tabular-nums ${nested ? "text-sm" : "text-base"} ${income ? "text-m-in" : "text-m-out"} ${tx.estimated ? "italic" : ""}`}
        >
          {tx.estimated && "≈ "}
          {formatCurrency(tx.amount)}
        </span>
        {!nested && tx.status && (
          <StatusBadge
            status={tx.status}
            kind={income ? "income" : "expense"}
            loading={tx.statusLoading}
            onPress={tx.onToggleStatus}
            action={tx.status === "paid" ? "Marcar como pendente" : income ? "Marcar como recebido" : "Marcar como pago"}
          />
        )}
      </span>
    </li>
  );
}

function InvoiceRow({
  invoice,
  open,
  onToggle,
  categoryOf,
}: {
  invoice: MobileInvoice;
  open: boolean;
  onToggle: () => void;
  categoryOf: (tx: MobileTx) => CategoryInfo | undefined;
}) {
  const n = invoice.items.length;
  return (
    <li className="py-3">
      <div className="flex items-start gap-3.5">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-start gap-3.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white"
            style={{ background: invoice.color || "#3B82F6" }}
          >
            <CreditCard className="h-6 w-6" strokeWidth={1.6} aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-base text-foreground">Fatura {invoice.cardName}</span>
            <span className="mt-0.5 block text-[13px] leading-snug text-m-muted">
              {invoice.area && <><AreaName area={invoice.area} />{" | "}</>}
              {n} {n === 1 ? "compra" : "compras"}
              <ChevronDown className={`ml-1 inline h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
              {invoice.remaining ? <span className="block text-sky-300">falta {formatCurrency(invoice.remaining)}</span> : null}
            </span>
          </span>
        </button>
        <span className="flex shrink-0 flex-col items-end">
          <span className="whitespace-nowrap text-base tabular-nums text-m-out">{formatCurrency(invoice.amount)}</span>
          <StatusBadge status={invoice.status} kind="expense" onPress={invoice.onPay} action="Pagar fatura" />
        </span>
      </div>
      {open && (
        <ul className="ml-6 mt-3 border-l-2 pl-4" style={{ borderColor: invoice.color || "#3B82F6" }}>
          {invoice.items.map(tx => (
            <TxRow key={tx.key} tx={tx} category={categoryOf(tx)} nested />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Lançamentos do celular: um bloco por dia, com o círculo da categoria e o valor à direita. */
export function MobileTransactionList({
  rows,
  categories,
  initiallyOpen,
}: {
  rows: MobileRow[];
  categories?: CategoryInfo[];
  /** Faturas que já abrem mostrando as compras. */
  initiallyOpen?: Set<string>;
}) {
  const [toggled, setToggled] = useState<Set<string>>(new Set());
  const byName = useMemo(() => new Map((categories ?? []).map(c => [`${c.type}:${c.name}`, c])), [categories]);
  const categoryOf = (tx: MobileTx) => byName.get(`${tx.type}:${tx.category}`);
  const days = groupByDay(rows, r => (r.kind === "tx" ? r.tx.date : r.invoice.date));
  return (
    <div className="space-y-5 pt-5">
      {days.map(day => (
        <section key={day.key}>
          <h2 className="mb-1 font-[Inter,sans-serif] text-lg font-medium tracking-normal text-foreground">{day.label}</h2>
          <ul>
            {day.items.map(row =>
              row.kind === "tx" ? (
                <TxRow key={row.tx.key} tx={row.tx} category={categoryOf(row.tx)} />
              ) : (
                <InvoiceRow
                  key={row.invoice.key}
                  invoice={row.invoice}
                  categoryOf={categoryOf}
                  open={toggled.has(row.invoice.key) !== !!initiallyOpen?.has(row.invoice.key)}
                  onToggle={() =>
                    setToggled(prev => {
                      const next = new Set(prev);
                      if (!next.delete(row.invoice.key)) next.add(row.invoice.key);
                      return next;
                    })
                  }
                />
              )
            )}
          </ul>
        </section>
      ))}
    </div>
  );
}
