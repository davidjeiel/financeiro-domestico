import React from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

interface DeleteTransactionDialogProps {
  isOpen: boolean;
  transactionId: number | null;
  transactionDescription?: string;
  onClose: () => void;
  onSuccess: () => void;
}

export default function DeleteTransactionDialog({
  isOpen,
  transactionId,
  transactionDescription = "este lançamento",
  onClose,
  onSuccess,
}: DeleteTransactionDialogProps) {
  const deleteMutation = trpc.transaction.delete.useMutation();
  const utils = trpc.useUtils();

  const handleDelete = async () => {
    if (!transactionId) return;

    try {
      await deleteMutation.mutateAsync({ id: transactionId });
      await Promise.all([
        utils.transaction.invalidate(),
        utils.allocation.invalidate(),
        utils.invoice.invalidate(),
        utils.report.invalidate(),
      ]);
      toast.success("Lançamento excluído.");
      onSuccess();
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir");
    }
  };

  return (
    <AlertDialog open={isOpen} onOpenChange={onClose}>
      <AlertDialogContent className="bg-card border-border text-card-foreground">
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir lançamento</AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground">
            Excluir {transactionDescription}? Não dá para desfazer. Vínculos com receitas também são removidos.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="border-border text-foreground hover:bg-muted">
            Cancelar
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={event => {
              // Mantém o diálogo aberto até terminar de excluir.
              event.preventDefault();
              void handleDelete();
            }}
            disabled={deleteMutation.isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {deleteMutation.isPending ? "Excluindo..." : "Excluir"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
