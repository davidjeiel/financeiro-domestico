import type { ReactNode } from "react";
import { CreditCard, Ellipsis, House, List, Plus, type LucideIcon } from "lucide-react";
import { Link, useLocation } from "wouter";

const ITEM = "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] tracking-tight transition-colors";

/** Barra inferior do celular: as telas mais usadas, "+" no centro e o menu completo em "Mais". */
export function MobileBottomNav({
  onAdd,
  onMore,
  moreOpen,
}: {
  onAdd: () => void;
  onMore: () => void;
  moreOpen: boolean;
}) {
  const [location] = useLocation();
  const link = (href: string, label: string, Icon: LucideIcon): ReactNode => {
    const active = location === href;
    return (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`${ITEM} ${active ? "font-medium text-primary" : "text-m-muted"}`}
      >
        <Icon className="h-6 w-6" strokeWidth={1.6} aria-hidden />
        <span className="max-w-full truncate">{label}</span>
      </Link>
    );
  };
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-40 rounded-t-3xl border-t border-white/[0.07] bg-m-nav pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.6)]"
    >
      <div className="relative flex h-16 items-stretch">
        {link("/dashboard", "Principal", House)}
        {link("/lancamentos", "Lançamentos", List)}
        <div className="w-[4.25rem] shrink-0" aria-hidden />
        {link("/cards", "Cartões", CreditCard)}
        <button
          type="button"
          onClick={onMore}
          aria-expanded={moreOpen}
          className={`${ITEM} text-m-muted`}
        >
          <Ellipsis className="h-6 w-6" strokeWidth={1.6} aria-hidden />
          Mais
        </button>
        <button
          type="button"
          onClick={onAdd}
          aria-label="Nova movimentação"
          className="absolute -top-5 left-1/2 flex h-16 w-16 -translate-x-1/2 items-center justify-center rounded-full bg-linear-to-b from-[#25f9bd] to-[#0bbd7b] text-primary-foreground shadow-[0_6px_22px_-6px_var(--m-action)] transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Plus className="h-8 w-8" aria-hidden />
        </button>
      </div>
    </nav>
  );
}
