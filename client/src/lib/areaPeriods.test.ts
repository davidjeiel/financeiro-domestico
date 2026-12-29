import { describe, expect, it } from "vitest";
import {
  allAtCurrent,
  areaMonth,
  areaRangeLabel,
  currentOffsets,
  shiftArea,
} from "./areaPeriods";

const areas = [
  { id: "caixa", startDay: 20 },
  { id: "sonda", startDay: 5 },
  { id: "chaintech", startDay: 30 },
  { id: "sem-acesso", startDay: null },
];
const today = new Date(2026, 11, 29);
const december = { year: 2026, month: 12 };

describe("competência por área", () => {
  it("põe cada área na competência que contém hoje", () => {
    const offsets = currentOffsets(areas, december, today);
    expect(offsets).toEqual({ chaintech: -1 });
    expect(allAtCurrent(areas, december, offsets, today)).toBe(true);
    expect(allAtCurrent(areas, december, {}, today)).toBe(false);

    const label = (id: string, startDay: number) =>
      areaRangeLabel(areaMonth(december, offsets, id), startDay);
    expect(label("caixa", 20)).toBe("20/12 a 19/01");
    expect(label("sonda", 5)).toBe("05/12 a 04/01");
    expect(label("chaintech", 30)).toBe("30/11 a 29/12");
  });

  it("calcula a diferença na virada do ano", () => {
    const january = { year: 2027, month: 1 };
    expect(currentOffsets(areas, january, today)).toEqual({
      caixa: -1,
      sonda: -1,
      chaintech: -2,
    });
  });

  it("move só a área escolhida e atravessa o ano", () => {
    const offsets = shiftArea({ chaintech: -1 }, "caixa", 1);
    expect(offsets).toEqual({ chaintech: -1, caixa: 1 });
    expect(areaMonth(december, offsets, "caixa")).toEqual({
      year: 2027,
      month: 1,
    });
    expect(shiftArea(offsets, "caixa", -1)).toEqual({ chaintech: -1 });
  });

  it("mostra o ano no período para o arquivo exportado", () => {
    expect(areaRangeLabel(december, 20, true)).toBe("20/12/2026 a 19/01/2027");
  });
});
