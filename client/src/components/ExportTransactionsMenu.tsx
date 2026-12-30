import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  downloadTransactions,
  type ExportFormat,
  type TransactionExport,
} from "@/lib/transactionExport";

interface Props {
  /** Quantos lançamentos saem no arquivo (os que estão na tela). */
  count: number;
  /** Período e filtros em vigor, para conferir antes de baixar. */
  scope: string;
  disabled?: boolean;
  /** Monta os dados só na hora de exportar. */
  getData: () => TransactionExport;
}

/** Baixa o arquivo e avisa se deu certo. */
export function exportTransactions(getData: () => TransactionExport, format: ExportFormat) {
  try {
    toast.success(`Exportado: ${downloadTransactions(getData(), format)}`);
  } catch (error) {
    console.error("Erro ao exportar lançamentos:", error);
    toast.error("Não foi possível exportar os lançamentos");
  }
}

/** Exporta os lançamentos exibidos, com o período e os filtros da tela. */
export function ExportTransactionsMenu({
  count,
  scope,
  disabled,
  getData,
}: Props) {
  const handleExport = (format: ExportFormat) => exportTransactions(getData, format);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled || count === 0}
          title="Exportar os lançamentos exibidos"
        >
          <Download className="w-4 h-4 mr-1.5" />
          Exportar
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>
          {count} {count === 1 ? "lançamento" : "lançamentos"}
          <span className="block text-xs font-normal text-muted-foreground">
            {scope}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => handleExport("xlsx")}>
          <FileSpreadsheet className="w-4 h-4" />
          Excel (.xlsx), com resumo
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => handleExport("csv")}>
          <FileText className="w-4 h-4" />
          CSV (.csv)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
