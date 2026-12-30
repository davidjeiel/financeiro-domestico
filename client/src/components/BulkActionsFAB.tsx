import { ArrowRightLeft, CheckCheck, CircleDashed, Edit3, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BulkActionsFABProps {
  selectedCount: number;
  onEdit: () => void;
  onDelete: () => void;
  /** Transferir para outra área de trabalho. */
  onTransfer?: () => void;
  /** Marcar os selecionados como pagos/recebidos. */
  onMarkPaid?: () => void;
  /** Voltar os selecionados para em aberto. */
  onMarkUnpaid?: () => void;
  /** Gravando a mudança de situação. */
  markingPaid?: boolean;
}

export default function BulkActionsFAB({
  selectedCount,
  onEdit,
  onDelete,
  onTransfer,
  onMarkPaid,
  onMarkUnpaid,
  markingPaid = false,
}: BulkActionsFABProps) {
  if (selectedCount === 0) {
    return null;
  }

  return (
    // Fica acima do botão flutuante "Nova Movimentação".
    // No celular é uma barra horizontal acima da navegação.
    <div className="fixed bottom-24 right-6 flex flex-col gap-3 z-40 max-md:inset-x-3 max-md:bottom-[calc(6rem+env(safe-area-inset-bottom))] max-md:flex-row max-md:items-center max-md:justify-between max-md:gap-1.5 max-md:rounded-2xl max-md:bg-m-nav max-md:p-2 max-md:shadow-xl">
      {/* Badge com contagem */}
      <div className="flex justify-end">
        <div className="bg-primary text-primary-foreground px-4 py-2 rounded-full text-sm font-semibold max-md:bg-transparent max-md:px-2 max-md:text-foreground">
          {selectedCount}
          <span className="max-[400px]:sr-only"> selecionado{selectedCount > 1 ? "s" : ""}</span>
        </div>
      </div>

      {/* Marcar como pagos / em aberto */}
      {onMarkPaid && (
        <Button
          onClick={onMarkPaid}
          disabled={markingPaid}
          className="h-14 w-14 max-md:h-11 max-md:w-11 rounded-full shadow-lg hover:shadow-xl transition-all bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center p-0"
          title="Marcar selecionados como pagos"
          aria-label="Marcar selecionados como pagos"
        >
          {markingPaid ? <Loader2 className="w-6 h-6 animate-spin" /> : <CheckCheck className="w-6 h-6" />}
        </Button>
      )}
      {onMarkUnpaid && (
        <Button
          onClick={onMarkUnpaid}
          disabled={markingPaid}
          className="h-14 w-14 max-md:h-11 max-md:w-11 rounded-full shadow-lg hover:shadow-xl transition-all bg-amber-600 hover:bg-amber-700 text-white flex items-center justify-center p-0"
          title="Marcar selecionados como em aberto"
          aria-label="Marcar selecionados como em aberto"
        >
          <CircleDashed className="w-6 h-6" />
        </Button>
      )}

      {/* Botão de Edição */}
      <Button
        onClick={onEdit}
        className="h-14 w-14 max-md:h-11 max-md:w-11 rounded-full shadow-lg hover:shadow-xl transition-all bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center p-0"
        title="Editar selecionados"
      >
        <Edit3 className="w-6 h-6" />
      </Button>

      {/* Transferir para outra área */}
      {onTransfer && (
        <Button
          onClick={onTransfer}
          className="h-14 w-14 max-md:h-11 max-md:w-11 rounded-full shadow-lg hover:shadow-xl transition-all bg-slate-600 hover:bg-slate-700 text-white flex items-center justify-center p-0"
          title="Transferir para outra área de trabalho"
          aria-label="Transferir para outra área de trabalho"
        >
          <ArrowRightLeft className="w-6 h-6" />
        </Button>
      )}

      {/* Botão de Exclusão */}
      <Button
        onClick={onDelete}
        className="h-14 w-14 max-md:h-11 max-md:w-11 rounded-full shadow-lg hover:shadow-xl transition-all bg-red-600 hover:bg-red-700 text-white flex items-center justify-center p-0"
        title="Deletar selecionados"
      >
        <Trash2 className="w-6 h-6" />
      </Button>
    </div>
  );
}
