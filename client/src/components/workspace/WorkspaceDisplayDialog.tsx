import { useEffect, useState } from "react";
import { Loader2, User, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";

/**
 * Escolhe quais áreas de trabalho aparecem no seletor da barra lateral e em
 * "Todas as áreas". As escondidas continuam acessíveis em "Áreas e pessoas".
 * A área ativa não pode ser escondida.
 */
export function WorkspaceDisplayDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const utils = trpc.useUtils();
  const { data } = trpc.workspace.list.useQuery(undefined, {
    staleTime: 60_000,
    enabled: open,
  });
  const save = trpc.workspace.setDisplayed.useMutation();
  const [shown, setShown] = useState<Set<string>>(new Set());

  // Ao abrir, parte da escolha atual.
  useEffect(() => {
    if (open && data)
      setShown(
        new Set(data.workspaces.filter(w => w.displayed).map(w => w.id))
      );
  }, [open, data]);

  const workspaces = data?.workspaces ?? [];
  const toggle = (id: string, on: boolean) =>
    setShown(prev => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const handleSave = async () => {
    try {
      const hiddenIds = workspaces
        .filter(w => !w.isActive && !shown.has(w.id))
        .map(w => w.id);
      const list = await save.mutateAsync({ hiddenIds });
      utils.workspace.list.setData(undefined, list);
      await Promise.all([
        utils.workspace.allTransactions.invalidate(),
        utils.workspace.jointDashboard.invalidate(),
      ]);
      toast.success(
        hiddenIds.length === 0
          ? "Todas as áreas serão exibidas"
          : `${hiddenIds.length} ${hiddenIds.length === 1 ? "área escondida" : "áreas escondidas"}`
      );
      onClose();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar a escolha"
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={value => !value && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Áreas exibidas</DialogTitle>
          <DialogDescription>
            Escolha quais áreas aparecem no seletor e são somadas no Dashboard, em
            Lançamentos e em “Todas as áreas”. As escondidas continuam disponíveis em “Áreas e pessoas”.
          </DialogDescription>
        </DialogHeader>

        {!data ? (
          <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando áreas…
          </p>
        ) : (
          <ul className="max-h-[50vh] space-y-1 overflow-y-auto pr-1">
            {workspaces.map(w => {
              const Icon = w.kind === "shared" ? Users : User;
              const checked = w.isActive || shown.has(w.id);
              return (
                <li key={w.id}>
                  <label
                    className={`flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-white/5 ${
                      w.isActive ? "cursor-default" : "cursor-pointer"
                    }`}
                    title={
                      w.isActive ? "A área ativa é sempre exibida" : undefined
                    }
                  >
                    <Checkbox
                      checked={checked}
                      disabled={w.isActive}
                      onCheckedChange={value => toggle(w.id, value === true)}
                    />
                    <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {w.name}
                    </span>
                    {w.isActive && (
                      <span className="text-[10px] uppercase text-primary">
                        ativa
                      </span>
                    )}
                  </label>
                </li>
              );
            })}
          </ul>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!data || save.isPending}
            onClick={() => setShown(new Set(workspaces.map(w => w.id)))}
          >
            Exibir todas
          </Button>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={save.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              disabled={!data || save.isPending}
            >
              {save.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Salvar
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
