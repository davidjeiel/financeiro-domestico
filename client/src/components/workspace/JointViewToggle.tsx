import { setJointView, useJointView } from "@/hooks/useJointView";

/** "Só <ativa> | N áreas" — aparece quando há mais de uma área exibida. */
export function JointViewToggle() {
  const { available, joint, count, activeName } = useJointView();
  if (!available) return null;
  return (
    <div
      role="radiogroup"
      aria-label="Áreas mostradas nesta tela"
      className="mb-4 inline-flex max-w-full rounded-md border border-border bg-muted/40 p-0.5"
    >
      {[
        { value: false, label: `Só ${activeName ?? "a ativa"}`, hint: "Mostrar só a área ativa" },
        { value: true, label: `${count} áreas juntas`, hint: "Somar todas as áreas exibidas" },
      ].map(o => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={joint === o.value}
          title={o.hint}
          onClick={() => setJointView(o.value)}
          className={`min-w-0 truncate rounded px-3 py-1 text-sm transition-colors ${
            joint === o.value
              ? "bg-background font-medium text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
