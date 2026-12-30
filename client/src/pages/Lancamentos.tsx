import { useEffect } from "react";
import DashboardLayoutCustom from "@/components/DashboardLayoutCustom";
import { Skeleton } from "@/components/ui/skeleton";
import { endActiveAreaVisit, useJointView } from "@/hooks/useJointView";
import { JointTransactions } from "./AllWorkspaces";
import TransactionsEnhanced from "./TransactionsEnhanced";

/** Lançamentos: várias áreas exibidas → lista conjunta; senão, a área ativa. */
export default function Lancamentos() {
  const { ready, joint } = useJointView();
  useEffect(() => () => void endActiveAreaVisit(), []);

  // Espera saber quantas áreas há: as telas leem os filtros da URL ao abrir.
  if (!ready) {
    return (
      <DashboardLayoutCustom title="Movimentações" mobileHeader={{ title: "Movimentações" }}>
        <div className="space-y-4 max-md:p-5">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </DashboardLayoutCustom>
    );
  }
  return joint ? <JointTransactions /> : <TransactionsEnhanced />;
}
