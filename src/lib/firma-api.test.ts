import { describe, expect, test } from "vitest";
import { firmaMessaggio, firmaValida, generaChiaviFirma } from "./firma-api";

const adesso = new Date("2027-01-10T10:00:00Z");
const momento = String(adesso.getTime() / 1000);
const corpo = '{"nome":"Città è"}';
const { segreta, pubblica } = generaChiaviFirma();
const firma = firmaMessaggio(segreta, momento, corpo);
const base = { pubblica, firma, momento, corpo, adesso };

describe("firma dei messaggi dal sito", () => {
  test("messaggio autentico accettato, anche con accenti", () => expect(firmaValida(base)).toBe(true));
  test("contenuto o ora cambiati: rifiutato", () => {
    expect(firmaValida({ ...base, corpo: corpo + " " })).toBe(false);
    expect(firmaValida({ ...base, momento: String(Number(momento) + 1) })).toBe(false);
  });
  test("firmato con un'altra chiave: rifiutato", () => {
    expect(firmaValida({ ...base, pubblica: generaChiaviFirma().pubblica })).toBe(false);
  });
  test("firma, ora o chiave mancanti o senza senso: rifiutato senza errori", () => {
    expect(firmaValida({ ...base, firma: null })).toBe(false);
    expect(firmaValida({ ...base, firma: "???" })).toBe(false);
    expect(firmaValida({ ...base, momento: null })).toBe(false);
    expect(firmaValida({ ...base, momento: "NaN" })).toBe(false);
    expect(firmaValida({ ...base, pubblica: "abc" })).toBe(false);
  });
  test("vale 5 minuti, prima e dopo", () => {
    const tra = (s: number) => new Date(adesso.getTime() + s * 1000);
    expect(firmaValida({ ...base, adesso: tra(300) })).toBe(true);
    expect(firmaValida({ ...base, adesso: tra(301) })).toBe(false);
    expect(firmaValida({ ...base, adesso: tra(-301) })).toBe(false);
  });
});
