import { afterEach, describe, expect, it, vi } from "vitest";
import { currentPeriod, monthRange, readViewMode, saveViewMode, sameYearMonth } from "./transactionView";

describe("visão dos lançamentos", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("calcula o intervalo do mês, inclusive fevereiro bissexto e dezembro", () => {
    expect(monthRange(2026, 3)).toEqual({ start: "2026-03-01", end: "2026-03-31" });
    expect(monthRange(2028, 2)).toEqual({ start: "2028-02-01", end: "2028-02-29" });
    expect(monthRange(2026, 12)).toEqual({ start: "2026-12-01", end: "2026-12-31" });
  });

  it("guarda a última escolha e usa competência por padrão", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
    expect(readViewMode()).toBe("competency");
    saveViewMode("monthly");
    expect(readViewMode()).toBe("monthly");
    saveViewMode("competency");
    expect(readViewMode()).toBe("competency");
  });

  it("sem localStorage, cai em competência", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(readViewMode()).toBe("competency");
    expect(() => saveViewMode("monthly")).not.toThrow();
  });
});

describe("período atual", () => {
  const today = new Date(2026, 11, 13); // 13/12/2026

  it("na visão mensal é o mês de hoje, qualquer que seja a competência", () => {
    expect(currentPeriod("monthly", 30, today)).toEqual({ year: 2026, month: 12 });
    expect(currentPeriod("monthly", null, today)).toEqual({ year: 2026, month: 12 });
  });

  it("na competência segue o dia de início configurado", () => {
    expect(currentPeriod("competency", 1, today)).toEqual({ year: 2026, month: 12 });
    expect(currentPeriod("competency", 10, today)).toEqual({ year: 2026, month: 12 });
    expect(currentPeriod("competency", 30, today)).toEqual({ year: 2026, month: 11 });
    expect(currentPeriod("competency", 30, new Date(2026, 11, 30))).toEqual({ year: 2026, month: 12 });
    expect(currentPeriod("competency", 15, new Date(2027, 0, 5))).toEqual({ year: 2026, month: 12 });
  });

  it("sem a configuração carregada, ainda não há competência atual", () => {
    expect(currentPeriod("competency", undefined, today)).toBeNull();
  });

  it("compara ano/mês", () => {
    expect(sameYearMonth({ year: 2026, month: 12 }, { year: 2026, month: 12 })).toBe(true);
    expect(sameYearMonth({ year: 2026, month: 12 }, { year: 2026, month: 11 })).toBe(false);
    expect(sameYearMonth(null, { year: 2026, month: 12 })).toBe(false);
  });
});
