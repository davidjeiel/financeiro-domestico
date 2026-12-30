import { describe, expect, it } from "vitest";
import { groupByDay } from "./dayGroups";

const on = (y: number, m: number, d: number, h = 0) => new Date(y, m - 1, d, h);

describe("groupByDay", () => {
  it("agrupa por dia, do mais recente para o mais antigo, mantendo a ordem no dia", () => {
    const groups = groupByDay(
      [
        { id: 1, at: on(2026, 12, 20, 9) },
        { id: 2, at: on(2026, 12, 25) },
        { id: 3, at: on(2026, 12, 20) },
      ],
      i => i.at
    );
    expect(groups.map(g => g.label)).toEqual(["Sexta, 25", "Domingo, 20"]);
    expect(groups[1].items.map(i => i.id)).toEqual([1, 3]);
  });

  it("mostra o mês quando o período passa de um mês, e o ano quando passa de um ano", () => {
    const labels = (dates: Date[]) => groupByDay(dates, d => d).map(g => g.label);
    expect(labels([on(2026, 11, 20), on(2026, 12, 19)])).toEqual(["Sábado, 19 de dez", "Sexta, 20 de nov"]);
    expect(labels([on(2026, 12, 30), on(2027, 1, 4)])).toEqual([
      "Segunda, 4 de jan de 2027",
      "Quarta, 30 de dez de 2026",
    ]);
  });
});
