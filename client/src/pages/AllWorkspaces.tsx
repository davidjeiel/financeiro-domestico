import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { AlertTriangle, ChevronLeft, ChevronRight, ExternalLink, Layers, Loader2, Pencil, Plus, Search, User, Users, X } from "lucide-react";
import { toast } from "sonner";
import DashboardLayoutCustom from "@/components/DashboardLayoutCustom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PeriodToolbar } from "@/components/PeriodToolbar";
import { ExportTransactionsMenu } from "@/components/ExportTransactionsMenu";
import { PaymentStatusIcon, paymentStatusLabel, paymentStatusOf } from "@/components/PaymentStatusIcon";
import { useSwitchWorkspace } from "@/components/workspace/useWorkspaces";
import { monthTitle, usePeriodNavigation } from "@/hooks/usePeriodNavigation";
import { useToday } from "@/hooks/useToday";
import { useIsMobile } from "@/hooks/useMobile";
import { HeaderActions, MobileMonthNav, MobilePanel, MobileSearch, TypeTitle } from "@/components/mobile/MobileHeaderControls";
import { MobileSummary } from "@/components/mobile/MobileSummary";
import { MobileTransactionList, type MobileRow, type MobileTx } from "@/components/mobile/MobileTransactionList";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  allAtCurrent,
  areaMonth,
  areaRangeLabel,
  currentOffsets,
  shiftArea,
  type AreaOffsets,
} from "@/lib/areaPeriods";
import { competencyOfDate } from "@/data/competencyLogic";
import { visitActiveAreaOnly } from "@/hooks/useJointView";
import { buildTransactionsUrl, parseTransactionsSearch, type LinkFilters } from "@/lib/transactionFilters";
import { trpc } from "@/lib/trpc";
import { formatCurrency } from "@/lib/formatting";
import { matchesDescription } from "@/lib/filterCriteria";
import { exportFileName, type TransactionExport } from "@/lib/transactionExport";
import { CARD_ROW_CLASS, cardRowStyle } from "@/lib/cardTint";

/** Cor de cada área (marcador na lista). */
const AREA_COLORS = ["#6366F1", "#10B981", "#F59E0B", "#EC4899", "#06B6D4", "#8B5CF6", "#EF4444", "#84CC16"];
const TYPE_LABELS = { income: "Receita", expense: "Despesa", credit_card: "Cartão" } as const;
type TxType = keyof typeof TYPE_LABELS;

/** Pago: o lançamento ou, no cartão, a fatura inteira. */
const isSettled = (r: { invoiceStatus: string | null; isPaid: boolean }) =>
  r.invoiceStatus ? r.invoiceStatus === "paid" : r.isPaid;

function rangeLabel({ de, ate }: LinkFilters) {
  const br = (d: string) => new Date(`${d}T00:00`).toLocaleDateString("pt-BR");
  if (de && ate) return de === ate ? br(de) : `${br(de)} a ${br(ate)}`;
  return de ? `A partir de ${br(de)}` : `Até ${br(ate!)}`;
}

/**
 * Movimentações de todas as áreas de trabalho num só lugar (só leitura). Para
 * editar, "Abrir" troca para a área e vai para Lançamentos.
 */
export default function AllWorkspaces() {
  return <JointList title="Todas as áreas" storageKey="allWorkspacesViewMode" />;
}

/**
 * Lançamentos com várias áreas exibidas. Aceita os filtros da URL (cards do
 * Dashboard); editar ou criar abre a tela completa na área do lançamento.
 */
export function JointTransactions() {
  const [link] = useState(() => parseTransactionsSearch(window.location.search));
  useEffect(() => {
    if (window.location.search) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.hash);
    }
  }, []);
  return <JointList title="Movimentações" link={link} editable />;
}

function JointList({
  title,
  storageKey,
  link = {},
  editable = false,
}: {
  title: string;
  /** Onde fica salva a visão; sem ela, é a mesma de Lançamentos e do Dashboard. */
  storageKey?: string;
  link?: LinkFilters;
  editable?: boolean;
}) {
  const [, navigate] = useLocation();
  const isMobile = useIsMobile();
  const [searching, setSearching] = useState(false);
  const [choosingAreas, setChoosingAreas] = useState(false);
  const period = usePeriodNavigation(storageKey, link);
  // Filtros vindos do Dashboard; cada um pode ser tirado na tela.
  const [filters, setFilters] = useState<LinkFilters>(() => ({
    situacao: link.situacao,
    categoria: link.categoria,
    cartao: link.cartao,
    de: link.de,
    ate: link.ate,
  }));
  // Áreas fora do mês do topo (setas de cada área); só na visão Competência.
  const [offsets, setOffsets] = useState<AreaOffsets>({});
  const today = useToday();
  const { switchTo, isSwitching } = useSwitchWorkspace();
  const { data, isLoading, isFetching, isPlaceholderData, error } = trpc.workspace.allTransactions.useQuery(
    {
      year: period.year ?? 0,
      month: period.month ?? 1,
      mode: period.viewMode,
      offsets: period.viewMode === "competency" ? offsets : undefined,
      startDate: filters.de,
      endDate: filters.ate,
    },
    { enabled: period.year !== null, staleTime: 60_000, placeholderData: prev => prev }
  );

  const utils = trpc.useUtils();
  const setDisplayed = trpc.workspace.setDisplayed.useMutation();
  const { data: categories } = trpc.typology.list.useQuery(undefined, { enabled: isMobile });
  const { data: me } = trpc.auth.me.useQuery();
  const [query, setQuery] = useState("");
  const [type, setType] = useState<TxType | "all">(link.cartao ? "credit_card" : link.tipo ?? "all");

  const areas = data?.workspaces ?? [];
  const colorOf = useMemo(
    () => new Map(areas.map((w, i) => [w.id, AREA_COLORS[i % AREA_COLORS.length]])),
    [areas]
  );
  const nameOf = new Map(areas.map(w => [w.id, w.name]));

  const rows = useMemo(
    () =>
      areas
        .filter(w => w.displayed)
        .flatMap(w => w.rows)
        .filter(
          r =>
            (type === "all" || r.type === type) &&
            matchesDescription(r.description, query) &&
            (!filters.categoria || r.category === filters.categoria) &&
            (!filters.cartao || r.jointCardId === filters.cartao) &&
            (!filters.situacao || isSettled(r) === (filters.situacao === "pago"))
        )
        .sort((a, b) => new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime()),
    [areas, type, query, filters]
  );

  const totals = rows.reduce(
    (acc, r) => {
      if (r.type === "income") acc.income += r.amount;
      else if (r.type === "expense") acc.expense += r.amount;
      else acc.creditCard += r.amount;
      return acc;
    },
    { income: 0, expense: 0, creditCard: 0 }
  );
  const balance = totals.income - totals.expense - totals.creditCard;

  // Mostrar/esconder fica salvo: vale também para o seletor de áreas.
  const toggleArea = async (id: string) => {
    const hiddenIds = areas.filter(w => (w.id === id ? w.displayed : !w.displayed)).map(w => w.id);
    try {
      const list = await setDisplayed.mutateAsync({ hiddenIds });
      utils.workspace.list.setData(undefined, list);
      await Promise.all([
        utils.workspace.allTransactions.invalidate(),
        utils.workspace.jointDashboard.invalidate(),
      ]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar a escolha");
    }
  };
  // Navegar entre meses troca o intervalo de datas pelo mês.
  const clearRange = () => setFilters(f => ({ ...f, de: undefined, ate: undefined }));
  const activeArea = areas.find(w => w.isActive);

  // ── Competência de cada área ──
  const hasRange = !!filters.de || !!filters.ate;
  const base = period.year !== null && period.month !== null ? { year: period.year, month: period.month } : null;
  /** Mês de referência quando cada área tem o seu; null na visão mensal ou com datas escolhidas. */
  const perArea = period.viewMode === "competency" && !hasRange ? base : null;
  const shownAreas = areas.filter(w => w.displayed);
  const mixedPeriods = !!perArea && shownAreas.some(w => offsets[w.id]);
  const goAllCurrent = () => {
    clearRange();
    period.goCurrent?.();
    // Sem navegação, o mês do topo volta a ser o atual da área ativa.
    if (activeArea?.startDay != null)
      setOffsets(currentOffsets(shownAreas, competencyOfDate(today, activeArea.startDay), today));
  };
  const onCurrent = perArea
    ? allAtCurrent(shownAreas, perArea, offsets, today)
      ? undefined
      : goAllCurrent
    : period.goCurrent;
  const cardName = filters.cartao ? areas.flatMap(w => w.rows).find(r => r.jointCardId === filters.cartao)?.card?.name : null;
  const chips: { label: string; clear: LinkFilters }[] = [
    ...(filters.de || filters.ate ? [{ label: rangeLabel(filters), clear: { de: undefined, ate: undefined } }] : []),
    ...(filters.situacao
      ? [{ label: filters.situacao === "pago" ? "Pagos" : "Em aberto", clear: { situacao: undefined } }]
      : []),
    ...(filters.categoria ? [{ label: `Categoria: ${filters.categoria}`, clear: { categoria: undefined } }] : []),
    ...(filters.cartao ? [{ label: `Cartão ${cardName ?? "escolhido"}`, clear: { cartao: undefined } }] : []),
  ];
  const displayedCount = areas.filter(w => w.displayed).length;

  /** Abre a tela completa de Lançamentos na área (trocando para ela, se preciso). */
  const openArea = async (id: string, isActive: boolean, extra: LinkFilters = {}) => {
    // Abre na competência em que a área está aqui.
    const openMonth = perArea ? areaMonth(perArea, offsets, id) : base;
    try {
      if (!isActive) await switchTo(id);
      navigate(
        buildTransactionsUrl({
          visao: period.viewMode,
          ...(openMonth ? { ano: openMonth.year, mes: openMonth.month } : {}),
          ...extra,
        })
      );
      visitActiveAreaOnly();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível abrir a área");
    }
  };

  const statusOf = (r: (typeof rows)[number]) =>
    r.invoiceStatus
      ? r.invoiceStatus === "paid"
        ? "paid"
        : r.invoiceStatus === "partial"
          ? "partial"
          : paymentStatusOf(false, r.dueDate)
      : paymentStatusOf(r.isPaid, r.type === "expense" ? r.dueDate : null);

  // ── Exportação: as linhas exibidas, com as áreas, o período e os filtros ──
  const exportPeriod = hasRange
    ? rangeLabel(filters)
    : mixedPeriods
      ? "Competência escolhida em cada área"
      : period.title;
  const exportFilters = [
    ...chips.filter(c => !("de" in c.clear)).map(c => c.label),
    ...(type !== "all" ? [`Tipo: ${TYPE_LABELS[type]}`] : []),
    ...(query.trim() ? [`Descrição contém "${query.trim()}"`] : []),
  ];
  const getExportData = (): TransactionExport => {
    const failed = shownAreas.filter(w => w.error).map(w => w.name);
    return {
      rows: rows.map(r => ({
        area: nameOf.get(r.workspaceId) ?? "",
        date: r.transactionDate,
        description: r.description,
        category: r.category,
        type: r.type,
        card: r.card?.name ?? "",
        invoiceDueDate: r.card ? r.dueDate : null,
        responsible: r.responsible ?? "",
        amount: r.amount,
        isEstimated: r.isEstimated,
        isFixed: r.recurring,
        status: paymentStatusLabel(statusOf(r), r.type === "income" ? "income" : "expense"),
      })),
      columns: { area: true, responsible: true },
      parameters: [
        ["Áreas de trabalho", shownAreas.filter(w => !w.error).map(w => w.name).join("; ")],
        ...(failed.length ? [["Áreas que não abriram", failed.join("; ")] as [string, string]] : []),
        ["Visão", period.viewMode === "monthly" ? "Mensal" : "Competência"],
        ["Período", exportPeriod],
        ...(perArea
          ? shownAreas.flatMap(w => {
              if (w.startDay == null) return [];
              const m = areaMonth(perArea, offsets, w.id);
              const text = `${monthTitle(m.year, m.month)} (${areaRangeLabel(m, w.startDay, true)})`;
              return [[`Período: ${w.name}`, text] as [string, string]];
            })
          : []),
        ["Filtros", exportFilters.join("; ") || "Nenhum"],
        ["Exportado em", new Date().toLocaleString("pt-BR")],
      ],
      totals,
      fileName: exportFileName(
        "lancamentos areas",
        hasRange
          ? [filters.de && `de ${filters.de}`, filters.ate && `ate ${filters.ate}`].filter(Boolean).join(" ")
          : mixedPeriods
            ? "competencias por area"
            : `${period.viewMode === "monthly" ? "mensal" : "competencia"} ${period.title}`,
        exportFilters.length ? "filtrado" : undefined
      ),
    };
  };

  const areasPanel = isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando…</p>
          ) : error ? (
            <p className="text-sm text-red-400">{error.message}</p>
          ) : (
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {areas.map(w => {
                const off = !w.displayed;
                const color = colorOf.get(w.id);
                const month = perArea && !off && w.startDay != null ? areaMonth(perArea, offsets, w.id) : null;
                return (
                  <div
                    key={w.id}
                    className={`flex flex-wrap items-center gap-3 rounded-lg border p-3 transition-opacity ${
                      off ? "opacity-50 border-border" : "border-border bg-muted/30"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleArea(w.id)}
                      disabled={setDisplayed.isPending || (w.isActive && !off)}
                      aria-pressed={!off}
                      className="flex flex-1 items-start gap-2 text-left min-w-0 disabled:cursor-default"
                      title={
                        w.isActive ? "A área ativa é sempre exibida" : off ? "Mostrar esta área" : "Esconder esta área"
                      }
                    >
                      <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ background: color }} />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 font-medium">
                          {w.kind === "shared" ? <Users className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                          <span className="truncate">{w.name}</span>
                          {w.isActive && <span className="text-[10px] uppercase text-primary">ativa</span>}
                        </span>
                        {off ? (
                          <span className="block text-xs text-muted-foreground">oculta · clique para exibir</span>
                        ) : w.error ? (
                          <span className="flex items-start gap-1 text-xs text-amber-400">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {w.error}
                          </span>
                        ) : w.totals ? (
                          <span className="block text-xs text-muted-foreground">
                            {w.rows.length} {w.rows.length === 1 ? "lançamento" : "lançamentos"} · saldo{" "}
                            <span className={w.totals.balance >= 0 ? "text-emerald-400" : "text-red-400"}>
                              {formatCurrency(w.totals.balance)}
                            </span>
                          </span>
                        ) : null}
                      </span>
                    </button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isSwitching || !!w.error}
                      onClick={() => openArea(w.id, w.isActive)}
                      title="Abrir esta área em Lançamentos"
                    >
                      <ExternalLink className="w-3.5 h-3.5 mr-1" /> Abrir
                    </Button>
                    {month && w.startDay != null && (
                      <div className="flex w-full items-center justify-between gap-2 border-t border-border pt-2">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          onClick={() => setOffsets(o => shiftArea(o, w.id, -1))}
                          title={`Competência anterior de ${w.name}`}
                          aria-label={`Competência anterior de ${w.name}`}
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <span className="text-center text-sm leading-tight" aria-live="polite">
                          <span className={`block font-medium ${offsets[w.id] ? "text-primary" : ""}`}>
                            {monthTitle(month.year, month.month)}
                          </span>
                          <span className="block text-xs text-muted-foreground tabular-nums">
                            {areaRangeLabel(month, w.startDay)}
                          </span>
                        </span>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          onClick={() => setOffsets(o => shiftArea(o, w.id, 1))}
                          title={`Próxima competência de ${w.name}`}
                          aria-label={`Próxima competência de ${w.name}`}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
  const chipsBar = chips.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">Filtrando por</span>
              {chips.map(c => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => setFilters(f => ({ ...f, ...c.clear }))}
                  className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-primary"
                  title="Tirar este filtro"
                >
                  {c.label} <X className="h-3 w-3" />
                </button>
              ))}
            </div>
          );
  const newInActiveArea = editable && activeArea ? () => openArea(activeArea.id, true, { nova: true }) : undefined;

  if (isMobile) {
    const toMobileTx = (r: (typeof rows)[number]): MobileTx => ({
      key: r.key,
      date: r.transactionDate,
      description: r.description,
      category: r.category,
      type: r.type as TxType,
      amount: r.amount,
      status: statusOf(r),
      recurring: r.recurring,
      estimated: r.isEstimated,
      responsible: r.responsible !== me?.name ? r.responsible : null,
      area: { name: nameOf.get(r.workspaceId) ?? "", color: colorOf.get(r.workspaceId) },
      onOpen:
        editable && !isSwitching
          ? () => openArea(r.workspaceId, r.workspaceId === activeArea?.id, { editar: r.id })
          : undefined,
    });
    // Compras no cartão viram uma linha por fatura (cartão + vencimento).
    const mobileRows: MobileRow[] = [];
    const invoices = new Map<string, Extract<MobileRow, { kind: "invoice" }>["invoice"]>();
    for (const r of rows) {
      const tx = toMobileTx(r);
      if (!r.card) {
        mobileRows.push({ kind: "tx", tx });
        continue;
      }
      const key = `${r.jointCardId}:${new Date(r.dueDate).toDateString()}`;
      let invoice = invoices.get(key);
      if (!invoice) {
        invoice = {
          key,
          date: r.dueDate,
          cardName: r.card.name,
          color: r.card.color,
          amount: 0,
          status: statusOf(r),
          area: tx.area,
          items: [],
        };
        invoices.set(key, invoice);
        mobileRows.push({ kind: "invoice", invoice });
      }
      invoice.amount += r.amount;
      invoice.items.push(tx);
    }
    const paidOf = (t: TxType) => rows.reduce((sum, r) => (r.type === t ? sum + r.paidAmount : sum), 0);
    const failed = shownAreas.filter(w => w.error);

    return (
      <DashboardLayoutCustom
        title={title}
        workspaceLabel={areas.length ? `${displayedCount} de ${areas.length} áreas` : null}
        onAdd={newInActiveArea}
        mobileHeader={{
          title: (
            <TypeTitle
              allLabel={title}
              value={type}
              onChange={next => {
                setType(next);
                if (next !== "credit_card") setFilters(f => ({ ...f, cartao: undefined }));
              }}
            />
          ),
          actions: (
            <HeaderActions
              searching={searching}
              onToggleSearch={() => {
                if (searching) setQuery("");
                setSearching(!searching);
              }}
              viewMode={period.viewMode}
              onViewModeChange={period.setViewMode}
              jointToggle={editable}
              exportCount={rows.length}
              exportScope={[exportPeriod, ...exportFilters].join(" · ")}
              exportDisabled={isPlaceholderData}
              getExportData={getExportData}
            />
          ),
        }}
      >
        {searching && <MobileSearch value={query} onChange={setQuery} />}
        <MobileMonthNav
          year={period.year}
          month={period.month}
          title={hasRange ? rangeLabel(filters) : null}
          subtitle={
            hasRange
              ? "datas escolhidas"
              : mixedPeriods
                ? "há áreas em outra competência"
                : perArea
                  ? "competência de cada área"
                  : null
          }
          onPrev={() => { clearRange(); period.goPrev(); }}
          onNext={() => { clearRange(); period.goNext(); }}
          onCurrent={onCurrent}
          currentLabel={perArea ? "Ir para a atual de cada área" : undefined}
        />
        <MobilePanel>
          <MobileSummary
            totals={{
              ...totals,
              incomePaid: paidOf("income"),
              expensePaid: paidOf("expense"),
              creditCardPaid: paidOf("credit_card"),
            }}
            periodLabel={
              chips.length > 0 || type !== "all" || query.trim() ? "Balanço filtrado" : "Balanço mensal"
            }
            estimated={rows.reduce((sum, r) => (r.isEstimated ? sum + r.amount : sum), 0)}
          />
          {/* Áreas: legenda das cores; tocar abre a escolha e a competência de cada uma */}
          <button
            type="button"
            onClick={() => setChoosingAreas(true)}
            className="mt-3 flex min-h-11 w-full items-center gap-3 rounded-xl bg-white/5 px-3 py-2 text-left text-[13px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-1">
              {shownAreas.map(w => (
                <span key={w.id} className="inline-flex min-w-0 items-center gap-1.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorOf.get(w.id) }} />
                  <span className="truncate">{w.name}</span>
                </span>
              ))}
              {!shownAreas.length && (isLoading ? "Lendo as áreas…" : "Escolher áreas")}
            </span>
            {isFetching ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-m-muted" aria-label="Lendo as áreas" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-m-muted" aria-hidden />
            )}
          </button>
          {error && <p role="alert" className="mt-3 text-sm text-m-out">{error.message}</p>}
          {failed.map(w => (
            <p key={w.id} role="alert" className="mt-3 flex items-start gap-1.5 text-[13px] text-amber-400">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>Sem os lançamentos de {w.name}: {w.error}</span>
            </p>
          ))}
          <div className="pt-3 empty:hidden">{chipsBar}</div>
          {mobileRows.length > 0 ? (
            <MobileTransactionList rows={mobileRows} categories={categories} />
          ) : (
            <p className="py-12 text-center text-m-muted">
              {isLoading ? "Carregando…" : "Nenhuma movimentação neste período."}
            </p>
          )}
        </MobilePanel>
        <Sheet open={choosingAreas} onOpenChange={setChoosingAreas}>
          <SheetContent side="bottom" className="max-h-[85dvh] gap-0 overflow-y-auto rounded-t-3xl">
            <SheetHeader className="shrink-0">
              <SheetTitle className="font-[Inter,sans-serif] tracking-normal">Áreas de trabalho</SheetTitle>
              <SheetDescription>Toque em uma área para mostrar ou esconder.</SheetDescription>
            </SheetHeader>
            <div className="shrink-0 px-4 pb-6">{areasPanel}</div>
          </SheetContent>
        </Sheet>
      </DashboardLayoutCustom>
    );
  }

  return (
    <DashboardLayoutCustom
      title={title}
      workspaceLabel={areas.length ? `${displayedCount} de ${areas.length} áreas` : null}
    >
      <div className="space-y-5 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PeriodToolbar
            viewMode={period.viewMode}
            onViewModeChange={period.setViewMode}
            title={hasRange ? rangeLabel(filters) : period.title}
            subtitle={
              hasRange
                ? "datas escolhidas"
                : mixedPeriods
                ? "há áreas em outra competência"
                : period.viewMode === "competency"
                ? "competência de cada área"
                : "mês do calendário"
            }
            onPrev={() => { clearRange(); period.goPrev(); }}
            onNext={() => { clearRange(); period.goNext(); }}
            onCurrent={onCurrent}
            {...(perArea
              ? { currentLabel: "Atuais", currentHint: "Cada área na competência que contém hoje" }
              : {})}
          />
          {isFetching && (
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" /> Lendo as áreas…
            </span>
          )}
        </div>

        {/* Totais (das áreas e filtros visíveis) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            ["Receitas", totals.income, "text-emerald-400"],
            ["Despesas", totals.expense, "text-red-400"],
            ["Cartão", totals.creditCard, "text-sky-500"],
            ["Saldo", balance, balance >= 0 ? "text-emerald-400" : "text-red-400"],
          ].map(([label, value, color]) => (
            <Card key={label as string} className="p-4">
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className={`text-xl font-bold ${color}`}>{formatCurrency(value as number)}</p>
            </Card>
          ))}
        </div>

        {/* Áreas: liga/desliga, totais e abrir */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Layers className="w-4 h-4 text-primary" />
            <h2 className="font-semibold">Áreas de trabalho</h2>
            <span className="text-xs text-muted-foreground">
              clique para mostrar ou esconder (a escolha fica salva e vale também para o seletor de áreas)
            </span>
          </div>
          {areasPanel}
        </Card>

        {/* Lista consolidada */}
        <Card className="p-4">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <div className="relative flex-1 min-w-[12rem]">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Buscar por descrição…"
                className="pl-8 h-9"
              />
            </div>
            <div role="radiogroup" aria-label="Tipo" className="inline-flex rounded-md border border-border p-0.5 bg-muted/40">
              {(["all", "income", "expense", "credit_card"] as const).map(t => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={type === t}
                  onClick={() => setType(t)}
                  className={`px-3 py-1 text-sm rounded ${
                    type === t ? "bg-background shadow-sm font-medium" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t === "all" ? "Todos" : TYPE_LABELS[t]}
                </button>
              ))}
            </div>
            <ExportTransactionsMenu
              count={rows.length}
              scope={[exportPeriod, ...exportFilters].join(" · ")}
              // Ao trocar de mês, as linhas do anterior ficam na tela até as novas chegarem.
              disabled={isPlaceholderData}
              getData={getExportData}
            />
          </div>

          {chipsBar}

          {rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {isLoading ? "Carregando…" : "Nenhuma movimentação neste período."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border text-left">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Área</th>
                    <th className="py-2 px-3 font-semibold">Data</th>
                    <th className="py-2 px-3 font-semibold">Descrição</th>
                    <th className="py-2 px-3 font-semibold">Categoria</th>
                    <th className="py-2 px-3 font-semibold">Tipo</th>
                    <th className="py-2 px-3 font-semibold text-right">Valor</th>
                    <th className="py-2 px-3 font-semibold">Responsável</th>
                    <th className="py-2 px-3 font-semibold text-center">Pago</th>
                    {editable && <th className="py-2 px-3 font-semibold text-center">Editar</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr
                      key={r.key}
                      className={`border-b border-border ${r.card ? CARD_ROW_CLASS : "hover:bg-muted/50"}`}
                      style={r.card ? cardRowStyle(r.card.color, "purchase") : undefined}
                    >
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: colorOf.get(r.workspaceId) }} />
                          {nameOf.get(r.workspaceId)}
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {new Date(r.transactionDate).toLocaleDateString("pt-BR")}
                      </td>
                      <td className="py-2 px-3">
                        {r.description}
                        {r.recurring && (
                          <span className="ml-2 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium uppercase text-primary">
                            fixa
                          </span>
                        )}
                        {r.card && <span className="ml-2 text-xs text-muted-foreground">· {r.card.name}</span>}
                      </td>
                      <td className="py-2 px-3">{r.category}</td>
                      <td className="py-2 px-3">{TYPE_LABELS[r.type as TxType]}</td>
                      <td
                        className={`py-2 px-3 text-right font-semibold whitespace-nowrap ${
                          r.type === "income" ? "text-emerald-400" : "text-red-400"
                        } ${r.isEstimated ? "italic opacity-80" : ""}`}
                        title={r.isEstimated ? "Valor estimado pela recorrência" : undefined}
                      >
                        {r.isEstimated && "≈ "}
                        {r.type === "income" ? "+" : "-"}
                        {formatCurrency(r.amount)}
                      </td>
                      <td className="py-2 px-3 text-muted-foreground">{r.responsible ?? "—"}</td>
                      <td className="py-2 px-3 text-center">
                        <PaymentStatusIcon
                          status={statusOf(r)}
                          kind={r.type === "income" ? "income" : "expense"}
                          hint={r.card ? "situação da fatura" : "para alterar, abra a área"}
                        />
                      </td>
                      {editable && (
                        <td className="py-2 px-3 text-center">
                          <Button
                            size="icon"
                            variant="ghost"
                            disabled={isSwitching}
                            onClick={() => openArea(r.workspaceId, r.workspaceId === activeArea?.id, { editar: r.id })}
                            title={`Editar em ${nameOf.get(r.workspaceId)}`}
                            aria-label={`Editar ${r.description} em ${nameOf.get(r.workspaceId)}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
      {editable && activeArea && (
        <Button
          className="fixed bottom-6 right-6 z-40 h-14 rounded-full px-5 shadow-lg"
          onClick={() => openArea(activeArea.id, true, { nova: true })}
          title={`Nova movimentação em ${activeArea.name}`}
          aria-label={`Nova movimentação em ${activeArea.name}`}
        >
          <Plus className="h-6 w-6 sm:mr-2" />
          <span className="hidden sm:inline">Nova em {activeArea.name}</span>
        </Button>
      )}
    </DashboardLayoutCustom>
  );
}
