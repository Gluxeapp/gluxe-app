"use server";

import { notFound } from "next/navigation";
import { firmaMessaggio } from "@/lib/firma-api";
import { indirizzoApp } from "@/lib/indirizzo-app";

/**
 * Finto sito vetrina per le prove: chiama la vera API da fuori, come farà il sito. Sul sito vero non esiste.
 */
export type Risposta = { titolo: string; stato: number; corpo: string };

async function chiama(percorso: string, chiave: string, opzioni: { corpo?: string; firma?: string } = {}): Promise<Risposta> {
  const intestazioni: Record<string, string> = { Authorization: `Bearer ${chiave}` };
  if (process.env.VERCEL_AUTOMATION_BYPASS_SECRET) intestazioni["x-vercel-protection-bypass"] = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (opzioni.corpo !== undefined) {
    const momento = String(Math.floor(Date.now() / 1000));
    intestazioni["Content-Type"] = "application/json";
    intestazioni["X-Gluxe-Momento"] = momento;
    try {
      intestazioni["X-Gluxe-Firma"] = firmaMessaggio(opzioni.firma ?? "", momento, opzioni.corpo);
    } catch {
      return { titolo: "La chiave di firma non è valida: copiala di nuovo per intero.", stato: 0, corpo: "" };
    }
  }
  const r = await fetch(`${indirizzoApp()}${percorso}`, { method: opzioni.corpo === undefined ? "GET" : "POST", headers: intestazioni, body: opzioni.corpo, cache: "no-store" });
  const testo = await r.text();
  let corpo = testo.slice(0, 500);
  try {
    corpo = JSON.stringify(JSON.parse(testo), null, 2);
  } catch {}
  return { titolo: r.ok ? "L'app ha risposto" : "L'app ha rifiutato la richiesta", stato: r.status, corpo };
}

export type EsitoProva = { risposta?: Risposta; valori?: Record<string, string>; ultimo?: string };

export async function provaSito(precedente: EsitoProva, formData: FormData): Promise<EsitoProva> {
  if (process.env.VERCEL_ENV === "production") notFound();
  const v = Object.fromEntries([...formData].filter(([k, x]) => typeof x === "string" && !k.startsWith("$"))) as Record<string, string>;
  const chiave = v.chiave?.trim() ?? "";
  // Le intestazioni accettano solo questi caratteri: un incolla sbagliato non deve mandare in errore la pagina.
  if (!/^[\w-]+$/.test(chiave)) return { ...precedente, valori: v, risposta: { titolo: "Incolla prima la chiave.", stato: 0, corpo: "" } };
  if (v.cosa === "prodotti") return { ...precedente, valori: v, risposta: await chiama("/api/v1/prodotti", chiave) };
  const corpo =
    v.cosa === "ripeti" && precedente.ultimo
      ? precedente.ultimo
      : JSON.stringify({
          invio: crypto.randomUUID(),
          tipo: v.tipo,
          nome: v.nome,
          cognome: v.cognome,
          email: v.email,
          telefono: v.telefono,
          citta: v.citta,
          prodotto: v.prodotto || null,
          ref: v.ref || null,
          consenso: v.consenso === "on",
          informativa: "prova",
        });
  return { valori: v, ultimo: corpo, risposta: await chiama("/api/v1/contatti", chiave, { corpo, firma: v.firma?.trim() }) };
}
