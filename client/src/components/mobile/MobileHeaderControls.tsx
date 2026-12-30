import { useEffect, useRef, type ReactNode } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, EllipsisVertical, FileSpreadsheet, FileText, Filter, ListChecks, Search, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { exportTransactions } from "@/components/ExportTransactionsMenu";
import { setJointView, useJointView } from "@/hooks/useJointView";
import { getMonthName } from "@/lib/formatting";
import type { TransactionExport } from "@/lib/transactionExport";
import type { TxType } from "@/lib/transactionFilters";
import type { ViewMode } from "@/lib/transactionView";

const ICON_BUTTON =
  "relative flex h-11 w-10 items-center justify-center rounded-full text-foreground/85 active:bg-white/10";

const TYPE_OPTIONS: [TxType | "all", string][] = [
  ["all", "Todas"],
  ["income", "Receitas"],
  ["expense", "Despesas"],
  ["credit_card", "Cartão"],
];

/** Título da tela que também escolhe o tipo: Movimentações ⌄ / Receitas ⌄ … */
export function TypeTitle({
  allLabel,
  value,
  onChange,
}: {
  allLabel: string;
  value: TxType | "all";
  onChange: (value: TxType | "all") => void;
}) {
  const label = value === "all" ? allLabel : TYPE_OPTIONS.find(([v]) => v === value)?.[1];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="-ml-1 flex min-w-0 items-center gap-2 rounded-lg px-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="truncate">{label}</span>
        <ChevronDown className="h-5 w-5 shrink-0" aria-hidden />
        <span className="sr-only">Escolher o tipo</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        {TYPE_OPTIONS.map(([option, text]) => (
          <DropdownMenuItem key={option} className="py-2.5" onSelect={() => onChange(option)}>
            <span className="flex-1">{text}</span>
            {option === value && <Check className="h-4 w-4 text-primary" aria-label="selecionado" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Lupa, funil e ⋮ do topo. */
export function HeaderActions({
  searching,
  onToggleSearch,
  onOpenFilters,
  filtersActive,
  viewMode,
  onViewModeChange,
  jointToggle,
  exportCount,
  exportScope,
  exportDisabled,
  getExportData,
  allSelected,
  onToggleSelectAll,
}: {
  searching: boolean;
  onToggleSearch: () => void;
  onOpenFilters?: () => void;
  filtersActive?: boolean;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  /** Mostra "Só <ativa> / N áreas juntas" no menu. */
  jointToggle?: boolean;
  exportCount: number;
  exportScope: string;
  exportDisabled?: boolean;
  getExportData: () => TransactionExport;
  allSelected?: boolean;
  onToggleSelectAll?: () => void;
}) {
  const { available, joint, count, activeName } = useJointView();
  const cannotExport = exportDisabled || exportCount === 0;
  return (
    <>
      <button
        type="button"
        className={ICON_BUTTON}
        onClick={onToggleSearch}
        aria-expanded={searching}
        aria-label={searching ? "Fechar busca" : "Buscar por descrição"}
      >
        {searching ? <X className="h-6 w-6" strokeWidth={1.6} /> : <Search className="h-6 w-6" strokeWidth={1.6} />}
      </button>
      {onOpenFilters && (
        <button type="button" className={ICON_BUTTON} onClick={onOpenFilters} aria-label={filtersActive ? "Filtros (há filtros ativos)" : "Filtros"}>
          <Filter className="h-6 w-6" strokeWidth={1.6} />
          {filtersActive && <span className="absolute right-1 top-1.5 h-2.5 w-2.5 rounded-full bg-primary" aria-hidden />}
        </button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger className={ICON_BUTTON} aria-label="Mais opções">
          <EllipsisVertical className="h-6 w-6" strokeWidth={1.6} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="text-xs text-muted-foreground">Agrupar meses por</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={viewMode} onValueChange={v => onViewModeChange(v as ViewMode)}>
            <DropdownMenuRadioItem value="competency" className="py-2.5">Competência</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="monthly" className="py-2.5">Mês do calendário</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          {jointToggle && available && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs text-muted-foreground">Áreas nesta tela</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={joint ? "joint" : "single"} onValueChange={v => setJointView(v === "joint")}>
                <DropdownMenuRadioItem value="single" className="py-2.5">Só {activeName ?? "a ativa"}</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="joint" className="py-2.5">{count} áreas juntas</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </>
          )}
          <DropdownMenuSeparator />
          {onToggleSelectAll && (
            <DropdownMenuItem className="py-2.5" onSelect={onToggleSelectAll}>
              <ListChecks className="h-4 w-4" />
              {allSelected ? "Limpar seleção" : "Selecionar todos"}
            </DropdownMenuItem>
          )}
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
            Exportar {exportCount} {exportCount === 1 ? "lançamento" : "lançamentos"} · {exportScope}
          </DropdownMenuLabel>
          <DropdownMenuItem className="py-2.5" disabled={cannotExport} onSelect={() => exportTransactions(getExportData, "xlsx")}>
            <FileSpreadsheet className="h-4 w-4" /> Excel (.xlsx)
          </DropdownMenuItem>
          <DropdownMenuItem className="py-2.5" disabled={cannotExport} onSelect={() => exportTransactions(getExportData, "csv")}>
            <FileText className="h-4 w-4" /> CSV (.csv)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

/** Campo de busca que aparece abaixo do topo. */
export function MobileSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="shrink-0 px-5 pt-1">
      <input
        ref={ref}
        type="search"
        enterKeyHint="search"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder="Buscar por descrição…"
        aria-label="Buscar por descrição"
        className="h-11 w-full rounded-full border border-white/10 bg-m-panel px-5 text-base text-foreground placeholder:text-m-muted focus:outline-none focus:ring-2 focus:ring-primary/60"
      />
    </div>
  );
}

/** ‹ Dezembro › — o ano só aparece quando não é o atual. */
export function MobileMonthNav({
  year,
  month,
  title,
  subtitle,
  onPrev,
  onNext,
  onCurrent,
  currentLabel = "Voltar ao atual",
}: {
  year: number | null;
  month: number | null;
  /** No lugar do mês (ex.: datas escolhidas nos filtros). */
  title?: string | null;
  subtitle?: string | null;
  onPrev: () => void;
  onNext: () => void;
  /** Só fora do período atual. */
  onCurrent?: () => void;
  currentLabel?: string;
}) {
  const name =
    title ||
    (year && month ? `${getMonthName(month)}${year === new Date().getFullYear() ? "" : ` ${year}`}` : "…");
  const arrow = "flex h-12 w-12 shrink-0 items-center justify-center rounded-full active:bg-white/10";
  return (
    <div className="mx-auto flex w-full max-w-sm shrink-0 items-center justify-between px-6 py-3">
      <button type="button" className={arrow} onClick={onPrev} aria-label="Período anterior">
        <ChevronLeft className="h-6 w-6" aria-hidden />
      </button>
      <div className="min-w-0 text-center leading-tight" aria-live="polite">
        <p className="truncate text-lg text-foreground">{name}</p>
        {subtitle && <p className="text-xs text-m-muted">{subtitle}</p>}
        {onCurrent && (
          <button type="button" onClick={onCurrent} className="-mb-2 px-3 py-1.5 text-xs font-medium text-primary">
            {currentLabel}
          </button>
        )}
      </div>
      <button type="button" className={arrow} onClick={onNext} aria-label="Próximo período">
        <ChevronRight className="h-6 w-6" aria-hidden />
      </button>
    </div>
  );
}

/** Painel claro de cantos arredondados que ocupa o resto da tela. */
export function MobilePanel({ children }: { children: ReactNode }) {
  return <section className="flex-[1_0_auto] rounded-t-[2rem] border-t border-white/[0.07] bg-m-panel px-5 pb-32 pt-5">{children}</section>;
}
