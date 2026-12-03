import { trpc } from "@/lib/trpc";
import { Users, User } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { useState } from "react";
import { isPickerConfigured, pickSharedSpreadsheet } from "@/data/google";
import { useSwitchWorkspace } from "./useWorkspaces";
import { WorkspaceDisplayDialog } from "./WorkspaceDisplayDialog";

/** Valor especial do seletor: abre o Google Picker para entrar numa área recebida. */
const JOIN_OPTION = "__join__";

/** Seletor da área de trabalho ativa, exibido na barra lateral. */
export function WorkspaceSwitcher({ compact = false }: { compact?: boolean }) {
  const { data } = trpc.workspace.list.useQuery(undefined, { staleTime: 60_000 });
  const { switchTo, isSwitching } = useSwitchWorkspace();
  const [picking, setPicking] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const active = data?.workspaces.find(w => w.isActive);
  // Só as áreas que o usuário escolheu exibir (a ativa sempre aparece).
  const shown = data?.workspaces.filter(w => w.displayed || w.isActive) ?? [];
  const hiddenCount = (data?.workspaces.length ?? 0) - shown.length;
  const Icon = active?.kind === "shared" ? Users : User;

  if (compact) {
    return (
      <Link
        href="/workspaces"
        title={`Área de trabalho: ${active?.name ?? "…"}`}
        className="flex justify-center p-2 rounded-lg hover:bg-muted"
      >
        <Icon className="w-5 h-5" />
      </Link>
    );
  }

  return (
    <div className="space-y-1">
      <label htmlFor="workspace-switcher" className="text-xs text-muted-foreground flex items-center gap-1">
        <Icon className="w-3.5 h-3.5" /> Área de trabalho
      </label>
      <select
        id="workspace-switcher"
        className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
        value={data?.activeId ?? ""}
        disabled={!data || isSwitching || picking}
        onChange={async e => {
          const value = e.target.value;
          if (value === JOIN_OPTION) {
            // O select é controlado: volta sozinho para a área ativa ao re-renderizar.
            setPicking(true);
            try {
              const id = await pickSharedSpreadsheet();
              if (id) await switchTo(id);
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Não foi possível abrir a área escolhida");
            } finally {
              setPicking(false);
            }
            return;
          }
          try {
            await switchTo(value);
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível trocar de área");
          }
        }}
      >
        {!data && <option value="">Carregando…</option>}
        {shown.map(w => (
          <option key={w.id} value={w.id}>
            {w.kind === "shared" ? `👥 ${w.name}` : `👤 ${w.name}`}
          </option>
        ))}
        {data && isPickerConfigured() && (
          <option value={JOIN_OPTION}>➕ Entrar em área compartilhada comigo…</option>
        )}
      </select>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5">
        <button
          type="button"
          onClick={() => setChoosing(true)}
          className="text-xs text-primary hover:underline"
          title="Escolher quais áreas aparecem aqui e em Todas as áreas"
        >
          Áreas exibidas{hiddenCount > 0 ? ` (${hiddenCount} oculta${hiddenCount > 1 ? "s" : ""})` : ""}
        </button>
        <Link href="/workspaces" className="text-xs text-primary hover:underline">
          Gerenciar
        </Link>
      </div>
      <WorkspaceDisplayDialog open={choosing} onClose={() => setChoosing(false)} />
    </div>
  );
}
