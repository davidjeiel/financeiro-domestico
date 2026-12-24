import { useSyncExternalStore } from "react";
import { trpc } from "@/lib/trpc";

/**
 * Visão conjunta no Dashboard e em Lançamentos: com mais de uma área exibida
 * ("Áreas exibidas"), as telas somam todas elas. O usuário pode ver só a ativa;
 * a escolha fica salva no navegador.
 */
const KEY = "fd.jointView";

function readPreference() {
  try {
    return localStorage.getItem(KEY) !== "single";
  } catch {
    return true;
  }
}

let state = { preferred: readPreference(), singleVisit: false };
const listeners = new Set<() => void>();
const update = (patch: Partial<typeof state>) => {
  state = { ...state, ...patch };
  listeners.forEach(notify => notify());
};
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

export function setJointView(joint: boolean) {
  try {
    localStorage.setItem(KEY, joint ? "joint" : "single");
  } catch {
    // sem armazenamento: a escolha vale só nesta visita
  }
  update({ preferred: joint, singleVisit: false });
}

/**
 * Abre Lançamentos só com a área ativa nesta visita (editar, criar, filtro
 * salvo…), sem mudar a escolha salva.
 */
export const visitActiveAreaOnly = () => update({ singleVisit: true });
export const endActiveAreaVisit = () => state.singleVisit && update({ singleVisit: false });

export function useJointView() {
  const { preferred, singleVisit } = useSyncExternalStore(subscribe, () => state);
  const { data, isError } = trpc.workspace.list.useQuery(undefined, { staleTime: 60_000 });
  const areas = data?.workspaces.filter(w => w.displayed || w.isActive) ?? [];
  const available = areas.length > 1;
  return {
    /** Já se sabe quantas áreas há (ou não foi possível saber: só a ativa). */
    ready: !!data || isError,
    available,
    joint: available && preferred && !singleVisit,
    count: areas.length,
    activeName: areas.find(w => w.isActive)?.name ?? null,
  };
}
