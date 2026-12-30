import { useMemo, useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { trpc } from "@/lib/trpc";
import DashboardLayoutCustom from "@/components/DashboardLayoutCustom";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate } from "@/lib/formatting";
import {
  dateKey,
  monthKey,
  summarizeCalendarEvents,
  type CalendarEvent,
  type CalendarTotals,
} from "@/lib/calendarTotals";
import { PaymentStatusIcon, paymentStatusOf } from "@/components/PaymentStatusIcon";
import ReactCalendar from "react-calendar";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, CreditCard } from "lucide-react";
import "react-calendar/dist/Calendar.css";

type ViewType = "month" | "year";

const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const capitalize = (text: string) => text.replace(/^./, char => char.toUpperCase());
const monthTitle = (date: Date) =>
  capitalize(new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(date));
const dayTitle = (date: Date) =>
  capitalize(new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long" }).format(date));

const TYPE_DOT: Record<CalendarEvent["type"], string> = {
  income: "bg-green-500",
  expense: "bg-red-500",
  credit_card: "bg-blue-500",
};
const TYPE_TEXT: Record<CalendarEvent["type"], string> = {
  income: "text-emerald-400",
  expense: "text-red-400",
  credit_card: "text-blue-400",
};

function signed(event: Pick<CalendarEvent, "type" | "amount">) {
  return `${event.type === "income" ? "+" : "−"} ${formatCurrency(event.amount)}`;
}

function TotalsBlock({ totals }: { totals: CalendarTotals }) {
  const rows = [
    { label: "Receitas", value: totals.income, className: "text-emerald-400", sign: "+" },
    { label: "Despesas", value: totals.expense, className: "text-red-400", sign: "−" },
    { label: "Cartão (faturas)", value: totals.creditCard, className: "text-blue-400", sign: "−" },
  ];
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-1.5 text-sm">
      {rows.map(row => (
        <div key={row.label} className="flex justify-between gap-2">
          <span className="text-muted-foreground">{row.label}</span>
          <span className={`font-medium tabular-nums ${row.value ? row.className : "text-muted-foreground"}`}>
            {row.value ? `${row.sign} ${formatCurrency(row.value)}` : formatCurrency(0)}
          </span>
        </div>
      ))}
      <div className="flex justify-between gap-2 border-t border-border pt-1.5">
        <span className="font-semibold text-foreground">Saldo</span>
        <span className={`font-semibold tabular-nums ${totals.balance < 0 ? "text-red-400" : "text-foreground"}`}>
          {formatCurrency(totals.balance)}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        {totals.count === 1 ? "1 lançamento" : `${totals.count} lançamentos`}
      </p>
    </div>
  );
}

function EventRow({ event, showDate }: { event: CalendarEvent; showDate: boolean }) {
  const [open, setOpen] = useState(false);
  const isInvoice = event.kind === "invoice";
  const status =
    event.status === "partial"
      ? "partial"
      : paymentStatusOf(event.status === "paid", event.date);
  const remaining = isInvoice ? Math.max(event.amount - (event.paidAmount ?? 0), 0) : 0;
  const hint = isInvoice
    ? event.status === "partial"
      ? `falta ${formatCurrency(remaining)}`
      : `vence em ${formatDate(event.date)}`
    : undefined;
  const installment =
    event.installments && event.installments > 1 ? ` ${event.currentInstallment ?? 1}/${event.installments}` : "";

  const body = (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 shrink-0">
        <PaymentStatusIcon status={status} kind={event.type === "income" ? "income" : "expense"} hint={hint} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          {isInvoice && <CreditCard className="h-3.5 w-3.5 shrink-0 text-blue-400" aria-hidden />}
          <span className="truncate">
            {event.title}
            {installment}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">
          {showDate && `${formatDate(event.date)} · `}
          {isInvoice
            ? `${event.items?.length ?? 0} ${event.items?.length === 1 ? "compra" : "compras"}${
                event.status === "partial" ? ` · falta ${formatCurrency(remaining)}` : ""
              }`
            : event.category}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <span className={`text-sm font-semibold tabular-nums ${TYPE_TEXT[event.type]}`}>{signed(event)}</span>
        {isInvoice && (
          <ChevronDown
            className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        )}
      </div>
    </div>
  );

  const style = isInvoice && event.color ? { borderLeftColor: event.color } : undefined;
  const base = "w-full rounded-lg border border-border bg-muted/40 p-3 text-left transition-colors";

  if (!isInvoice) return <li className={base}>{body}</li>;
  return (
    <li className={`${base} border-l-4`} style={style}>
      <button
        type="button"
        className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
      >
        {body}
      </button>
      {open && (
        <ul className="mt-2 space-y-1 border-t border-border pt-2">
          {event.items?.map(item => (
            <li key={item.id} className="flex justify-between gap-2 text-xs">
              <span className="min-w-0 truncate text-muted-foreground">
                <span className="tabular-nums">{formatDate(item.transactionDate).slice(0, 5)}</span>{" "}
                <span className="text-foreground">{item.description}</span>
                {item.installments && item.installments > 1
                  ? ` ${item.currentInstallment ?? 1}/${item.installments}`
                  : ""}
              </span>
              <span className="shrink-0 tabular-nums text-foreground">{formatCurrency(item.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export default function Calendar() {
  const [activeStartDate, setActiveStartDate] = useState(() => startOfMonth(new Date()));
  // null = mês inteiro; uma data = só aquele dia.
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [viewType, setViewType] = useState<ViewType>("month");
  const year = activeStartDate.getFullYear();
  const { data: events, isLoading } = trpc.calendar.events.useQuery(
    { year },
    { placeholderData: keepPreviousData }
  );

  const { byDay, byMonth } = useMemo(() => {
    const byDay = new Map<string, CalendarEvent[]>();
    const byMonth = new Map<string, CalendarEvent[]>();
    for (const event of events ?? []) {
      const date = new Date(event.date);
      const normalized = { ...event, date };
      const d = dateKey(date);
      const m = monthKey(date);
      byDay.set(d, [...(byDay.get(d) ?? []), normalized]);
      byMonth.set(m, [...(byMonth.get(m) ?? []), normalized]);
    }
    return { byDay, byMonth };
  }, [events]);

  const openMonth = (date: Date) => {
    setActiveStartDate(startOfMonth(date));
    setSelectedDate(null);
    setViewType("month");
  };

  const selectDay = (date: Date) => {
    if (selectedDate && dateKey(selectedDate) === dateKey(date)) {
      // Clicar de novo no dia volta para o mês inteiro.
      setSelectedDate(null);
      return;
    }
    if (monthKey(date) !== monthKey(activeStartDate)) setActiveStartDate(startOfMonth(date));
    setSelectedDate(date);
  };

  const monthEvents = byMonth.get(monthKey(activeStartDate)) ?? [];
  const listEvents =
    viewType === "year"
      ? events?.map(e => ({ ...e, date: new Date(e.date) })) ?? []
      : selectedDate
        ? byDay.get(dateKey(selectedDate)) ?? []
        : monthEvents;
  const totals = summarizeCalendarEvents(listEvents);

  const tileClassName = ({ date, view }: { date: Date; view: string }) => {
    const has = view === "year" ? byMonth.has(monthKey(date)) : byDay.has(dateKey(date));
    return has ? "has-events" : "";
  };

  const tileContent = ({ date, view }: { date: Date; view: string }) => {
    if (view === "year") {
      const list = byMonth.get(monthKey(date));
      if (!list?.length) return null;
      const t = summarizeCalendarEvents(list);
      return (
        <span className="fd-month-summary">
          <span>{t.count} lanç.</span>
          <span className={t.balance < 0 ? "text-red-400" : "text-emerald-400"}>{formatCurrency(t.balance)}</span>
        </span>
      );
    }
    const list = byDay.get(dateKey(date));
    if (!list?.length) return null;
    const types = Array.from(new Set(list.map(e => e.type)));
    return (
      <span className="absolute bottom-1 left-1/2 flex -translate-x-1/2 gap-1" aria-hidden>
        {types.map(type => (
          <span key={type} className={`h-1.5 w-1.5 rounded-full ${TYPE_DOT[type]}`} />
        ))}
      </span>
    );
  };

  if (isLoading && !events) {
    return (
      <DashboardLayoutCustom title="Calendário">
        <div className="space-y-4">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </DashboardLayoutCustom>
    );
  }

  const yearMonths = Array.from(byMonth.entries()).sort(([a], [b]) => a.localeCompare(b));

  return (
    <DashboardLayoutCustom title="Calendário">
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Calendário */}
          <Card className="p-4 sm:p-6 lg:col-span-2">
            <div className="mb-2 flex items-center justify-end gap-2">
              <div className="flex gap-2" role="group" aria-label="Visão do calendário">
                {(["month", "year"] as const).map(v => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setViewType(v)}
                    aria-pressed={viewType === v}
                    className={`rounded-lg px-3 py-1 text-sm font-medium transition-all ${
                      viewType === v
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    }`}
                  >
                    {v === "month" ? "Mês" : "Ano"}
                  </button>
                ))}
              </div>
            </div>

            <style>{`
              .fd-calendar.react-calendar {
                width: 100%;
                max-width: 100%;
                background: transparent;
                border: none;
                font-family: inherit;
              }
              .fd-calendar .react-calendar__navigation {
                margin-bottom: 1rem;
              }
              .fd-calendar .react-calendar__navigation button {
                color: var(--foreground);
                background: transparent;
                font-size: 1.125rem;
                font-weight: 600;
                padding: 0.5rem;
                border-radius: 0.5rem;
              }
              .fd-calendar .react-calendar__navigation button:enabled:hover,
              .fd-calendar .react-calendar__navigation button:enabled:focus {
                background-color: var(--muted);
              }
              .fd-calendar .react-calendar__navigation button:disabled {
                background: transparent;
                color: var(--foreground);
              }
              .fd-calendar .react-calendar__month-view__weekdays {
                margin-bottom: 0.5rem;
              }
              .fd-calendar .react-calendar__month-view__weekdays__weekday {
                color: var(--muted-foreground);
                font-weight: 600;
                padding: 0.5rem 0;
                text-align: center;
                text-transform: uppercase;
                font-size: 0.75rem;
              }
              .fd-calendar .react-calendar__month-view__weekdays__weekday abbr {
                text-decoration: none;
              }
              .fd-calendar .react-calendar__month-view__days {
                display: grid !important;
                grid-template-columns: repeat(7, 1fr);
                gap: 0.4rem;
              }
              .fd-calendar .react-calendar__year-view__months {
                display: grid !important;
                grid-template-columns: repeat(3, 1fr);
                gap: 0.5rem;
              }
              .fd-calendar .react-calendar__tile {
                max-width: none !important;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 0.25rem;
                background-color: var(--card);
                border: 1px solid var(--border);
                border-radius: 0.5rem;
                color: var(--foreground);
                font-weight: 500;
                position: relative;
                cursor: pointer;
                transition: background-color 0.15s, border-color 0.15s;
              }
              .fd-calendar .react-calendar__month-view__days .react-calendar__tile {
                aspect-ratio: 1;
                padding: 0;
              }
              .fd-calendar .react-calendar__year-view__months .react-calendar__tile {
                min-height: 4.75rem;
                padding: 0.6rem 0.25rem;
                text-transform: capitalize;
              }
              .fd-calendar .react-calendar__tile.has-events {
                border-color: color-mix(in oklch, var(--primary) 45%, var(--border));
              }
              /* Estados padrão da biblioteca (amarelo, azul claro e cinza claro)
                 deixavam o texto claro sobre fundo claro: substituídos aqui. */
              .fd-calendar .react-calendar__tile:enabled:hover,
              .fd-calendar .react-calendar__tile:enabled:focus {
                background-color: var(--muted);
                border-color: var(--primary);
                color: var(--foreground);
              }
              .fd-calendar .react-calendar__tile:focus-visible {
                outline: 2px solid var(--ring);
                outline-offset: 2px;
              }
              .fd-calendar .react-calendar__tile--now,
              .fd-calendar .react-calendar__tile--now:enabled:hover,
              .fd-calendar .react-calendar__tile--now:enabled:focus {
                background-color: var(--card);
                border-color: var(--primary);
                color: var(--foreground);
                font-weight: 700;
              }
              .fd-calendar .react-calendar__tile--hasActive,
              .fd-calendar .react-calendar__tile--hasActive:enabled:hover,
              .fd-calendar .react-calendar__tile--hasActive:enabled:focus,
              .fd-calendar .react-calendar__tile--active,
              .fd-calendar .react-calendar__tile--active:enabled:hover,
              .fd-calendar .react-calendar__tile--active:enabled:focus {
                background-color: color-mix(in oklch, var(--primary) 32%, var(--card));
                border-color: var(--primary);
                color: var(--foreground);
                font-weight: 700;
              }
              .fd-calendar .react-calendar__month-view__days__day--weekend {
                color: inherit;
              }
              .fd-calendar .react-calendar__month-view__days__day--neighboringMonth {
                color: var(--muted-foreground);
                opacity: 0.45;
              }
              .fd-calendar .fd-month-summary {
                display: flex;
                flex-direction: column;
                font-size: 0.7rem;
                font-weight: 500;
                line-height: 1.2;
                text-transform: none;
                color: var(--muted-foreground);
              }
            `}</style>

            <ReactCalendar
              className="fd-calendar"
              locale="pt-BR"
              activeStartDate={activeStartDate}
              onActiveStartDateChange={({ activeStartDate: next, action }) => {
                if (!next || action === "drillDown") return;
                setActiveStartDate(next);
                // Ao trocar de mês, a lista passa a mostrar o mês inteiro.
                setSelectedDate(null);
              }}
              value={selectedDate}
              view={viewType}
              minDetail="year"
              onViewChange={({ view }) => {
                if (view === "month" || view === "year") setViewType(view);
              }}
              onClickMonth={openMonth}
              onClickDay={selectDay}
              navigationLabel={({ date, view }) => (view === "year" ? String(date.getFullYear()) : monthTitle(date))}
              tileClassName={tileClassName}
              tileContent={tileContent}
              prevLabel={<ChevronLeft className="h-4 w-4" aria-label={viewType === "year" ? "Ano anterior" : "Mês anterior"} />}
              nextLabel={<ChevronRight className="h-4 w-4" aria-label={viewType === "year" ? "Próximo ano" : "Próximo mês"} />}
              prev2Label={null}
              next2Label={null}
            />
          </Card>

          {/* Lançamentos do dia, do mês ou do ano */}
          <Card className="flex flex-col gap-4 p-4 sm:p-6">
            <div>
              <h3 className="text-lg font-semibold text-foreground">
                {viewType === "year"
                  ? `Ano de ${year}`
                  : selectedDate
                    ? dayTitle(selectedDate)
                    : monthTitle(activeStartDate)}
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {viewType === "year"
                  ? "Clique em um mês para abrir os dias dele."
                  : selectedDate
                    ? "Só este dia."
                    : "Mês inteiro · clique em um dia para ver só ele."}
              </p>
              {viewType === "month" && selectedDate && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted/80"
                >
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                  Ver {monthTitle(activeStartDate).toLowerCase()} inteiro
                </button>
              )}
            </div>

            <TotalsBlock totals={totals} />

            {viewType === "year" ? (
              yearMonths.length > 0 ? (
                <ul className="space-y-2">
                  {yearMonths.map(([key, list]) => {
                    const [y, m] = key.split("-").map(Number);
                    const t = summarizeCalendarEvents(list);
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          onClick={() => openMonth(new Date(y, m - 1, 1))}
                          className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 p-3 text-left text-sm transition-colors hover:bg-muted"
                        >
                          <span className="font-medium text-foreground">{monthTitle(new Date(y, m - 1, 1))}</span>
                          <span className="text-right text-xs text-muted-foreground">
                            {t.count} lanç. ·{" "}
                            <span className={`font-semibold ${t.balance < 0 ? "text-red-400" : "text-emerald-400"}`}>
                              {formatCurrency(t.balance)}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">Nenhum lançamento neste ano</p>
              )
            ) : listEvents.length > 0 ? (
              <ul className="max-h-[32rem] space-y-2 overflow-y-auto pr-1">
                {listEvents.map(event => (
                  <EventRow key={event.key} event={event} showDate={!selectedDate} />
                ))}
              </ul>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {selectedDate ? "Nenhum lançamento neste dia" : "Nenhum lançamento neste mês"}
              </p>
            )}
          </Card>
        </div>

        {/* Legenda */}
        <Card className="p-4 sm:p-6">
          <h3 className="mb-4 text-lg font-semibold text-foreground">Legenda</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-green-500" />
              <span className="text-sm text-muted-foreground">Receita</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-red-500" />
              <span className="text-sm text-muted-foreground">Despesa</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-blue-500" />
              <span className="text-sm text-muted-foreground">Fatura do cartão (no dia do vencimento)</span>
            </div>
            <div className="flex items-center gap-2">
              <PaymentStatusIcon status="paid" />
              <span className="text-sm text-muted-foreground">Pago / recebido</span>
            </div>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Compras no cartão entram uma única vez, dentro da fatura, no dia em que ela vence — como na visão
            Mensal de Lançamentos. O saldo é receitas menos despesas e faturas.
          </p>
        </Card>
      </div>
    </DashboardLayoutCustom>
  );
}
