import { describe, expect, it } from "vitest";
import { buildTransactionsUrl, isTransactionPaid, parseTransactionsSearch, toColumnFilters, toDateParam, transactionPaidAmount } from "./transactionFilters";

describe("filtros dos lançamentos pela URL", () => {
  it("ida e volta", () => {
    const url = buildTransactionsUrl({ tipo: "expense", situacao: "aberto", categoria: "Saúde & bem-estar", visao: "monthly" });
    expect(url).toBe("/lancamentos?tipo=expense&situacao=aberto&categoria=Sa%C3%BAde+%26+bem-estar&visao=monthly");
    expect(parseTransactionsSearch(url.split("?")[1])).toEqual({
      tipo: "expense",
      situacao: "aberto",
      cartao: undefined,
      categoria: "Saúde & bem-estar",
      visao: "monthly",
      natureza: undefined,
    });
    expect(parseTransactionsSearch("natureza=fixa").natureza).toBe("fixa");
    expect(toColumnFilters({ natureza: "variavel", categoria: "Lazer" })).toEqual({ category: "Lazer", recurrence: "variavel" });
    expect(buildTransactionsUrl({})).toBe("/lancamentos");
  });

  it("ignora valores inválidos", () => {
    expect(parseTransactionsSearch("?tipo=xyz&situacao=talvez&cartao=abc")).toEqual({
      tipo: undefined, situacao: undefined, cartao: undefined, categoria: undefined, visao: undefined, natureza: undefined,
    });
  });

  it("situação vira 'pago' do lançamento ou situação da fatura no cartão", () => {
    expect(toColumnFilters({ tipo: "income", situacao: "pago" })).toEqual({ type: "income", isPaid: "1" });
    expect(toColumnFilters({ tipo: "expense", situacao: "aberto" })).toEqual({ type: "expense", isPaid: "0" });
    expect(toColumnFilters({ tipo: "credit_card", situacao: "aberto" })).toEqual({ type: "credit_card", invoiceStatus: "aberto" });
    expect(toColumnFilters({ cartao: 3 })).toEqual({ type: "credit_card", creditCardId: "3" });
  });

  it("leva o mês e o intervalo de datas do recorte", () => {
    const url = buildTransactionsUrl({ tipo: "income", ano: 2026, mes: 11, visao: "competency" });
    expect(url).toBe("/lancamentos?tipo=income&visao=competency&ano=2026&mes=11");
    expect(parseTransactionsSearch(url.split("?")[1])).toMatchObject({ tipo: "income", ano: 2026, mes: 11 });

    const week = buildTransactionsUrl({ de: "2026-11-29", ate: "2026-12-05" });
    expect(parseTransactionsSearch(week.split("?")[1])).toMatchObject({ de: "2026-11-29", ate: "2026-12-05" });

    // Mês só vale com o ano; datas só no formato YYYY-MM-DD.
    expect(parseTransactionsSearch("mes=13&ano=2026")).toMatchObject({ ano: undefined, mes: undefined });
    expect(parseTransactionsSearch("mes=5")).toMatchObject({ ano: undefined, mes: undefined });
    expect(parseTransactionsSearch("de=05/12/2026").de).toBeUndefined();
    expect(toDateParam(new Date(2026, 0, 7))).toBe("2026-01-07");
  });
});

describe("situação de pagamento do lançamento", () => {
  const purchase = { type: "credit_card" as const, isPaid: 0 };

  it("compra no cartão segue a fatura, não o isPaid dela", () => {
    expect(isTransactionPaid(purchase, { totalAmount: "100.00", paidAmount: "100.00" })).toBe(true);
    expect(isTransactionPaid(purchase, { totalAmount: "100.00", paidAmount: "40.00" })).toBe(false);
    expect(isTransactionPaid(purchase, { totalAmount: "100.00", paidAmount: null })).toBe(false);
    expect(isTransactionPaid({ ...purchase, isPaid: 1 }, { totalAmount: "100.00", paidAmount: "0.00" })).toBe(false);
    expect(isTransactionPaid(purchase, undefined)).toBe(false);
  });

  it("receitas e despesas usam o próprio isPaid", () => {
    expect(isTransactionPaid({ type: "expense", isPaid: 1 }, undefined)).toBe(true);
    expect(isTransactionPaid({ type: "income", isPaid: 0 }, undefined)).toBe(false);
  });
});

describe("valor pago do lançamento", () => {
  const purchase = (amount: string) => ({ type: "credit_card" as const, isPaid: 0, amount });

  it("compra de fatura quitada conta inteira; de fatura aberta ou sem fatura, zero", () => {
    expect(transactionPaidAmount(purchase("70.00"), { totalAmount: "100.00", paidAmount: "100.00" })).toBe(70);
    expect(transactionPaidAmount(purchase("70.00"), { totalAmount: "100.00", paidAmount: "0.00" })).toBe(0);
    expect(transactionPaidAmount(purchase("70.00"), undefined)).toBe(0);
  });

  it("fatura paga em parte é dividida na proporção das compras", () => {
    const invoice = { totalAmount: "100.00", paidAmount: "40.00" };
    expect(transactionPaidAmount(purchase("70.00"), invoice)).toBeCloseTo(28);
    expect(transactionPaidAmount(purchase("30.00"), invoice)).toBeCloseTo(12);
  });

  it("despesa usa o próprio isPaid", () => {
    expect(transactionPaidAmount({ type: "expense", isPaid: 1, amount: "50.00" }, undefined)).toBe(50);
    expect(transactionPaidAmount({ type: "expense", isPaid: 0, amount: "50.00" }, undefined)).toBe(0);
  });
});
