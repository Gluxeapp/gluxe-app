import "server-only";
import { and, desc, eq, isNull, lt, or } from "drizzle-orm";
import { db } from "@/db";
import { chiaviApi, utenti } from "@/db/schema";
import { firmaValida, generaChiaviFirma } from "./firma-api";
import { registra } from "./registro";
import { generaToken, impronta } from "./sicurezza";

/** Chiavi e controlli dei siti esterni che usano /api/v1 (Fase 8, CLAUDE.md regola 18). */

export const CORPO_MASSIMO = 10_000;

export type SitoCollegato = { id: string; chiavePubblica: string };

/** Risposta di errore uguale per tutta l'API: un codice per il programma e una frase per chi legge. Mai dati personali. */
export function erroreApi(stato: number, codice: string, messaggio: string, campi?: Record<string, string>): Response {
  return Response.json({ errore: { codice, messaggio, ...(campi && { campi }) } }, { status: stato, headers: { "Cache-Control": "no-store" } });
}

export function rispostaApi(dati: unknown, stato = 200): Response {
  return Response.json(dati, { status: stato, headers: { "Cache-Control": "no-store" } });
}

/** Riconosce il sito dalla chiave "Authorization: Bearer …". Chiave sbagliata o revocata = stessa risposta. */
export async function sitoDallaChiave(request: Request): Promise<SitoCollegato | null> {
  const chiave = /^Bearer (glx_[\w-]{43})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!chiave) return null;
  const [sito] = await db()
    .select({ id: chiaviApi.id, chiavePubblica: chiaviApi.chiavePubblica })
    .from(chiaviApi)
    .where(and(eq(chiaviApi.impronta, impronta(chiave)), isNull(chiaviApi.revocataIl)));
  if (!sito) return null;
  // Ultimo uso, per la sede: basta aggiornarlo ogni 5 minuti.
  const pocoFa = new Date(Date.now() - 5 * 60_000);
  await db()
    .update(chiaviApi)
    .set({ ultimoUsoIl: new Date() })
    .where(and(eq(chiaviApi.id, sito.id), or(isNull(chiaviApi.ultimoUsoIl), lt(chiaviApi.ultimoUsoIl, pocoFa))));
  return sito;
}

export function messaggioFirmato(request: Request, corpo: string, sito: SitoCollegato): boolean {
  return firmaValida({
    pubblica: sito.chiavePubblica,
    firma: request.headers.get("x-gluxe-firma"),
    momento: request.headers.get("x-gluxe-momento"),
    corpo,
    adesso: new Date(),
  });
}

export const erroreChiave = () => erroreApi(401, "chiave_non_valida", "Chiave mancante, sbagliata o revocata.");

/** Nuovo sito collegato: chiave e chiave di firma si mostrano solo ora, poi non si possono più leggere. */
export async function creaChiaveApi(nome: string, utenteId: string | null): Promise<{ id: string; chiave: string; firma: string }> {
  const chiave = `glx_${generaToken()}`;
  const { segreta, pubblica } = generaChiaviFirma();
  const id = await db().transaction(async (tx) => {
    const [riga] = await tx
      .insert(chiaviApi)
      .values({ nome, impronta: impronta(chiave), chiavePubblica: pubblica, creataDa: utenteId })
      .returning({ id: chiaviApi.id });
    await registra(tx, { utenteId, azione: "sito.collegato", entita: "chiave_api", entitaId: riga.id, dopo: { nome } });
    return riga.id;
  });
  return { id, chiave, firma: segreta };
}

export async function revocaChiaveApi(id: string, utenteId: string | null): Promise<void> {
  await db().transaction(async (tx) => {
    const [riga] = await tx
      .update(chiaviApi)
      .set({ revocataIl: new Date() })
      .where(and(eq(chiaviApi.id, id), isNull(chiaviApi.revocataIl)))
      .returning({ nome: chiaviApi.nome });
    if (riga) await registra(tx, { utenteId, azione: "sito.scollegato", entita: "chiave_api", entitaId: id, dopo: { nome: riga.nome } });
  });
}

export function elencoChiaviApi() {
  return db()
    .select({ id: chiaviApi.id, nome: chiaviApi.nome, creatoIl: chiaviApi.creatoIl, ultimoUsoIl: chiaviApi.ultimoUsoIl, revocataIl: chiaviApi.revocataIl, autore: utenti.nome })
    .from(chiaviApi)
    .leftJoin(utenti, eq(utenti.id, chiaviApi.creataDa))
    .orderBy(desc(chiaviApi.creatoIl));
}
