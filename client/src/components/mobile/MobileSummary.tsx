import { useState, type ReactNode } from "react";
import { ChevronDown, Lock, Wallet, type LucideIcon } from "lucide-react";
import { formatCurrency } from "@/lib/formatting";

export type SummaryTotals = {
  income: number;
  expense: number;
  creditCard: number;
  incomePaid: number;
  expensePaid: number;
  creditCardPaid: number;
};

const tone = (v: number) => (v < -0.004 ? "text-m-out" : "text-m-in");

function Figure({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: number }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2.5">
      <Icon className="h-7 w-7 shrink-0 text-m-muted" strokeWidth={1.4} aria-hidden />
      <span className="min-w-0">
        <span className="block text-[13px] text-m-muted">{label}</span>
        <span className={`block whitespace-nowrap text-base font-medium tabular-nums ${tone(value)}`}>
          {formatCurrency(value)}
        </span>
      </span>
    </span>
  );
}

/**
 * Saldo realizado (recebido − pago) e balanço do período (tudo que está
 * lançado). Tocar abre receitas, despesas e cartão.
 */
export function MobileSummary({
  totals,
  periodLabel,
  estimated = 0,
  children,
}: {
  totals: SummaryTotals;
  periodLabel: string;
  /** Quanto dos valores ainda é estimativa. */
  estimated?: number;
  /** Detalhes extras quando aberto (ex.: por responsável). */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rows = [
    { label: "Receitas", value: totals.income, done: totals.incomePaid, verb: "recebido", cls: "text-m-in" },
    { label: "Despesas", value: totals.expense, done: totals.expensePaid, verb: "pago", cls: "text-m-out" },
    { label: "Cartão", value: totals.creditCard, done: totals.creditCardPaid, verb: "pago", cls: "text-m-out" },
  ];
  return (
    <div className="border-b border-white/10 pb-1">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="block w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex gap-2">
          <Figure icon={Lock} label="Saldo realizado" value={totals.incomePaid - totals.expensePaid - totals.creditCardPaid} />
          <Figure icon={Wallet} label={periodLabel} value={totals.income - totals.expense - totals.creditCard} />
        </span>
        <ChevronDown
          className={`mx-auto mt-1 h-5 w-5 text-m-muted transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
        <span className="sr-only">{open ? "Recolher" : "Ver"} receitas, despesas e cartão</span>
      </button>
      {open && (
        <div className="space-y-2.5 pb-3 pt-1">
          {rows.map(r => (
            <div key={r.label} className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-foreground">{r.label}</span>
              <span className="text-right tabular-nums">
                <span className={`font-medium ${r.cls}`}>{formatCurrency(r.value)}</span>
                <span className="block text-xs text-m-muted">
                  {formatCurrency(r.done)} {r.verb}
                </span>
              </span>
            </div>
          ))}
          {estimated > 0 && (
            <p className="text-xs text-amber-400">Inclui ≈ {formatCurrency(estimated)} em valores estimados.</p>
          )}
          {children}
        </div>
      )}
    </div>
  );
}
