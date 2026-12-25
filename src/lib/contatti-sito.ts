import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { incaricati, prodotti, richiesteContatto, utenti } from "@/db/schema";
import { inviaEmail } from "./email";
import { indirizzoApp } from "./indirizzo-app";
import { negozioDi } from "./negozio";
import { registra } from "./registro";
import { schemaTelefono, testoObbligatorio } from "./spedizione";
import { normalizzaCodiceIncaricato } from "./validazioni";

/**
 * Contatti lasciati sul sito vetrina (Fase 8, decisione 39): "Voglio acquistare" e "Diventa incaricata".
 * Sono solo segnalazioni: non creano clienti né legami. Il legame nasce con il primo acquisto.
 */

/** Contatti accettati in un'ora da uno stesso sito: oltre, qualcosa non va (invii automatici). */
export const MASSIMO_ALL_ORA = 300;

export const schemaContatto = z
  .object({
    /** Numero dell'invio scelto dal sito: lo stesso numero ricevuto due volte crea un solo contatto. */
    invio: z.uuid("Numero dell'invio non valido"),
    tipo: z.enum(["acquisto", "incaricata"], "Tipo di modulo non valido"),
    nome: testoObbligatorio("Nome", 60),
    cognome: z.string().trim().max(60, "Cognome: testo troppo lungo").default(""),
    email: z.string().trim().toLowerCase().pipe(z.email("Email non valida").max(160)),
    telefono: schemaTelefono,
    citta: testoObbligatorio("Città", 80),
    /** Codice del prodotto che interessa (solo "acquisto"). */
    prodotto: z.string().trim().max(40).nullish(),
    /** Codice dell'incaricata del link personale. */
    ref: z.string().trim().max(20).nullish(),
    consenso: z.literal(true, "Serve il consenso a essere ricontattata"),
    /** Versione dell'informativa privacy mostrata dal sito. */
    informativa: testoObbligatorio("Informativa", 60),
  })
  .refine((d) => d.tipo !== "incaricata" || d.cognome, { path: ["cognome"], message: "Cognome: campo obbligatorio" });

export type Contatto = z.infer<typeof schemaContatto>;

/** Salva il contatto. Un link di un'incaricata non attiva o un prodotto sconosciuto non fanno perdere il contatto. */
export async function riceviContatto(chiaveApiId: string, dati: Contatto): Promise<{ id: string; nuovo: boolean } | "troppi"> {
  const giaRicevuto = async () => {
    const [riga] = await db()
      .select({ id: richiesteContatto.id })
      .from(richiesteContatto)
      .where(and(eq(richiesteContatto.chiaveApiId, chiaveApiId), eq(richiesteContatto.invioId, dati.invio)));
    return riga && { id: riga.id, nuovo: false };
  };
  const doppione = await giaRicevuto();
  if (doppione) return doppione;

  const [recenti] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(richiesteContatto)
    .where(and(eq(richiesteContatto.chiaveApiId, chiaveApiId), sql`${richiesteContatto.creatoIl} > now() - interval '1 hour'`));
  if (recenti.n >= MASSIMO_ALL_ORA) return "troppi";

  const [negozio, prodotto] = await Promise.all([
    dati.ref ? negozioDi(normalizzaCodiceIncaricato(dati.ref)) : undefined,
    dati.tipo === "acquisto" && dati.prodotto
      ? db().select({ id: prodotti.id }).from(prodotti).where(and(eq(prodotti.codice, dati.prodotto), eq(prodotti.tipo, "prodotto"))).then((r) => r[0])
      : undefined,
  ]);
  const incaricatoId = negozio?.stato.aperto ? negozio.id : null;
  const [riga] = await db()
    .insert(richiesteContatto)
    .values({
      tipo: dati.tipo,
      nome: dati.nome,
      cognome: dati.cognome,
      email: dati.email,
      telefono: dati.telefono,
      citta: dati.citta,
      chiaveApiId,
      invioId: dati.invio,
      prodottoId: prodotto?.id,
      incaricatoId,
      dalLink: incaricatoId !== null,
      consensoIl: new Date(),
      informativa: dati.informativa,
    })
    .onConflictDoNothing({ target: [richiesteContatto.chiaveApiId, richiesteContatto.invioId] })
    .returning({ id: richiesteContatto.id });
  // Due invii uguali nello stesso istante: il secondo trova il primo.
  return riga ? { id: riga.id, nuovo: true } : (await giaRicevuto())!;
}

/** Avviso via email, senza dati personali: all'incaricata del link se è un acquisto, altrimenti alla sede. */
export async function avvisaContatto(id: string): Promise<void> {
  const [r] = await db()
    .select({ tipo: richiesteContatto.tipo, incaricatoId: richiesteContatto.incaricatoId })
    .from(richiesteContatto)
    .where(eq(richiesteContatto.id, id));
  if (!r) return;
  if (r.tipo === "acquisto" && r.incaricatoId) return avvisaIncaricata(r.incaricatoId);
  const amministratori = await db()
    .select({ email: utenti.email })
    .from(utenti)
    .where(and(eq(utenti.ruolo, "amministrazione"), eq(utenti.attivo, true)));
  for (const { email } of amministratori) {
    await inviaEmail({
      a: email,
      oggetto: r.tipo === "acquisto" ? "G LUXE: contatto dal sito da assegnare" : "G LUXE: dal sito, una persona vuole diventare incaricata",
      testo:
        (r.tipo === "acquisto"
          ? "Una persona ha compilato \"Voglio acquistare\" sul sito, senza il link di un'incaricata: va assegnata.\n\n"
          : "Una persona ha compilato \"Diventa incaricata\" sul sito.\n\n") + `La trovi con i recapiti qui: ${indirizzoApp()}/staff/richieste`,
    });
  }
}

async function avvisaIncaricata(incaricatoId: string): Promise<void> {
  const [i] = await db()
    .select({ nome: incaricati.nome, email: utenti.email })
    .from(incaricati)
    .innerJoin(utenti, eq(utenti.id, incaricati.utenteId))
    .where(eq(incaricati.id, incaricatoId));
  if (!i) return;
  await inviaEmail({
    a: i.email,
    oggetto: "G LUXE: una persona vuole acquistare, contattala",
    testo:
      `Ciao ${i.nome},\n\nuna persona interessata ai prodotti G LUXE ha chiesto di essere ricontattata da te.\n` +
      `Trovi i suoi recapiti nell'app, pagina Negozio: ${indirizzoApp()}/area/negozio\n\n` +
      "Diventa tua cliente con il primo acquisto dal tuo negozio.\n\nG LUXE",
  });
}

export type EsitoAssegnazione = "ok" | "assente" | "uguale" | "nonAttiva";

/** La sede assegna a mano (o riassegna) un "Voglio acquistare". Riassegnato, torna da gestire. */
export async function assegnaContatto(dati: { id: string; codice: string; utenteId: string }): Promise<EsitoAssegnazione> {
  const negozio = await negozioDi(normalizzaCodiceIncaricato(dati.codice));
  if (!negozio?.stato.aperto) return "nonAttiva";
  const esito = await db().transaction(async (tx): Promise<EsitoAssegnazione> => {
    const [r] = await tx
      .select({ incaricatoId: richiesteContatto.incaricatoId })
      .from(richiesteContatto)
      .where(and(eq(richiesteContatto.id, dati.id), eq(richiesteContatto.tipo, "acquisto")))
      .for("update");
    if (!r) return "assente";
    if (r.incaricatoId === negozio.id) return "uguale";
    const [prima] = r.incaricatoId ? await tx.select({ codice: incaricati.codice }).from(incaricati).where(eq(incaricati.id, r.incaricatoId)) : [];
    await tx
      .update(richiesteContatto)
      .set({ incaricatoId: negozio.id, dalLink: false, stato: "nuova", gestitaDa: null, gestitaIl: null })
      .where(eq(richiesteContatto.id, dati.id));
    await registra(tx, {
      utenteId: dati.utenteId,
      azione: "richiesta.assegnata",
      entita: "richiesta_contatto",
      entitaId: dati.id,
      prima: { incaricata: prima?.codice ?? null },
      dopo: { incaricata: negozio.codice },
    });
    return "ok";
  });
  if (esito === "ok") await avvisaIncaricata(negozio.id);
  return esito;
}

/** "Voglio acquistare" affidati a un'incaricata: i recapiti si vedono perché la persona ha chiesto di essere ricontattata. */
export function contattiDellIncaricata(incaricatoId: string) {
  return db()
    .select({
      id: richiesteContatto.id,
      nome: richiesteContatto.nome,
      cognome: richiesteContatto.cognome,
      email: richiesteContatto.email,
      telefono: richiesteContatto.telefono,
      citta: richiesteContatto.citta,
      stato: richiesteContatto.stato,
      creatoIl: richiesteContatto.creatoIl,
      prodotto: prodotti.nome,
    })
    .from(richiesteContatto)
    .leftJoin(prodotti, eq(prodotti.id, richiesteContatto.prodottoId))
    .where(and(eq(richiesteContatto.incaricatoId, incaricatoId), eq(richiesteContatto.tipo, "acquisto")))
    .orderBy(sql`${richiesteContatto.stato} = 'gestita'`, desc(richiesteContatto.creatoIl))
    .limit(100);
}

/** L'incaricata segna di aver ricontattato la persona: solo i contatti affidati a lei. */
export async function segnaContattata(id: string, incaricatoId: string, utenteId: string): Promise<boolean> {
  const righe = await db()
    .update(richiesteContatto)
    .set({ stato: "gestita", gestitaDa: utenteId, gestitaIl: new Date() })
    .where(
      and(
        eq(richiesteContatto.id, id),
        eq(richiesteContatto.incaricatoId, incaricatoId),
        eq(richiesteContatto.tipo, "acquisto"),
        eq(richiesteContatto.stato, "nuova"),
      ),
    )
    .returning({ id: richiesteContatto.id });
  return righe.length > 0;
}
