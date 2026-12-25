// Prova dell'API per il sito vetrina (npm run prova:sito): chiama l'app dall'esterno, sul database di PROVA.
// Serve l'app accesa (npm run dev) su PROVA_INDIRIZZO, altrimenti http://localhost:3000.
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { db } from "@/db";
import { chiaviApi, clienti, incaricati, prodotti, registroModifiche, richiesteContatto, utenti } from "@/db/schema";
import { creaChiaveApi, revocaChiaveApi } from "@/lib/api-siti";
import { assegnaContatto, contattiDellIncaricata, segnaContattata } from "@/lib/contatti-sito";
import { firmaMessaggio, generaChiaviFirma } from "@/lib/firma-api";

vi.mock("@/lib/email", () => ({ inviaEmail: vi.fn(async () => true) }));

const APP = process.env.PROVA_INDIRIZZO ?? "http://localhost:3000";
const EMAIL = `sito-${Date.now()}@gluxe.test`;
let sito: Awaited<ReturnType<typeof creaChiaveApi>>;
let aperta: { id: string; codice: string; utenteId: string };
let altra: { id: string; codice: string; utenteId: string };
let staffId: string;

const modulo = (extra: object = {}) => ({
  invio: crypto.randomUUID(),
  tipo: "acquisto",
  nome: "Prova",
  cognome: "Sito",
  email: EMAIL,
  telefono: "3330000000",
  citta: "Milano",
  consenso: true,
  informativa: "prova-1",
  ...extra,
});

async function manda(dati: unknown, o: { chiave?: string; firma?: string; momento?: number; corpoFirmato?: string } = {}) {
  const corpo = typeof dati === "string" ? dati : JSON.stringify(dati);
  const momento = String(o.momento ?? Math.floor(Date.now() / 1000));
  const r = await fetch(`${APP}/api/v1/contatti`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${o.chiave ?? sito.chiave}`,
      "X-Gluxe-Momento": momento,
      "X-Gluxe-Firma": firmaMessaggio(o.firma ?? sito.firma, momento, o.corpoFirmato ?? corpo),
    },
    body: corpo,
  });
  return { stato: r.status, corpo: await r.json() };
}
const leggi = (percorso: string, chiave = sito.chiave) => fetch(`${APP}/api/v1/${percorso}`, { headers: { Authorization: `Bearer ${chiave}` } });
const riga = async (id: string) => (await db().select().from(richiesteContatto).where(eq(richiesteContatto.id, id)))[0];

beforeAll(async () => {
  sito = await creaChiaveApi("Prova automatica", null);
  const r = await db()
    .select({ id: incaricati.id, codice: incaricati.codice, utenteId: incaricati.utenteId })
    .from(incaricati)
    .where(inArray(incaricati.codice, ["GL000001", "GL000002"]));
  aperta = r.find((i) => i.codice === "GL000002")!;
  altra = r.find((i) => i.codice === "GL000001")!;
  [{ id: staffId }] = await db().select({ id: utenti.id }).from(utenti).where(eq(utenti.ruolo, "amministrazione")).limit(1);
});

afterAll(async () => {
  // Solo i contatti creati qui; la chiave resta nell'elenco come revocata (non si cancella).
  await db().delete(richiesteContatto).where(eq(richiesteContatto.chiaveApiId, sito.id));
  await revocaChiaveApi(sito.id, null);
});

test("senza chiave, o con una chiave sbagliata, non si legge e non si scrive", async () => {
  for (const p of ["prodotti", "incaricate/GL000002"]) {
    expect((await fetch(`${APP}/api/v1/${p}`)).status).toBe(401);
    expect((await leggi(p, `glx_${"a".repeat(43)}`)).status).toBe(401);
  }
  expect((await manda(modulo(), { chiave: "sbagliata" })).stato).toBe(401);
});

test("prodotti: prezzi al pubblico e nient'altro (mai punti, provvigioni o sconti)", async () => {
  const r = await leggi("prodotti");
  expect(r.status).toBe(200);
  const testo = await r.text();
  expect(testo).not.toMatch(/punti|provvigion|scontat|personale/i);
  const { prodotti: elenco } = JSON.parse(testo);
  const attivi = await db().select({ codice: prodotti.codice, listino: prodotti.prezzoListino }).from(prodotti).where(and(eq(prodotti.attivo, true), eq(prodotti.tipo, "prodotto")));
  expect(elenco).toHaveLength(attivi.length);
  for (const p of attivi) expect(elenco.find((e: { codice: string }) => e.codice === p.codice).listino.centesimi).toBe(Number(p.listino));
  expect(Object.keys(elenco[0]).sort()).toEqual(["codice", "descrizione", "formato", "foto", "linea", "listino", "nome", "prezzo", "promozione"]);
});

test("incaricata del link: solo nome, iniziale e negozio; codice inesistente = 404", async () => {
  const dati = await (await leggi("incaricate/GL000002")).json();
  expect(Object.keys(dati).sort()).toEqual(["codice", "negozio", "nome"]);
  expect(dati.nome).toMatch(/ .\.$/);
  expect((await leggi("incaricate/GL999999")).status).toBe(404);
});

test("firma: contenuto cambiato, altra chiave o messaggio vecchio vengono rifiutati e non salvano nulla", async () => {
  const m = modulo();
  expect((await manda(m, { corpoFirmato: "{}" })).stato).toBe(401);
  expect((await manda(m, { firma: generaChiaviFirma().segreta })).stato).toBe(401);
  expect((await manda(m, { momento: Math.floor(Date.now() / 1000) - 400 })).stato).toBe(401);
  expect(await db().select().from(richiesteContatto).where(eq(richiesteContatto.invioId, m.invio))).toHaveLength(0);
});

test("dati sbagliati: errore per campo; senza consenso non si salva", async () => {
  const r = await manda(modulo({ email: "no", telefono: "1", consenso: false }));
  expect(r.stato).toBe(422);
  expect(Object.keys(r.corpo.errore.campi).sort()).toEqual(["consenso", "email", "telefono"]);
  expect(JSON.stringify(r.corpo)).not.toContain("Prova");
  expect((await manda(modulo({ tipo: "incaricata", cognome: "" }))).stato).toBe(422);
  expect((await manda("non è json")).stato).toBe(400);
  expect((await manda(modulo({ nome: "x".repeat(11_000) }))).stato).toBe(413);
});

test("lo stesso invio, anche 5 volte insieme, crea un solo contatto", async () => {
  const m = modulo();
  const esiti = await Promise.all(Array.from({ length: 5 }, () => manda(m)));
  expect(new Set(esiti.map((e) => e.corpo.id)).size).toBe(1);
  expect(esiti.filter((e) => e.stato === 201)).toHaveLength(1);
  expect((await manda(m)).stato).toBe(200);
});

test("dal link di un'incaricata: va a lei, senza creare clienti né legami (decisione 39)", async () => {
  const [p] = await db().select({ id: prodotti.id, codice: prodotti.codice }).from(prodotti).where(and(eq(prodotti.attivo, true), eq(prodotti.tipo, "prodotto"))).limit(1);
  const { corpo } = await manda(modulo({ ref: "gl000002", prodotto: p.codice }));
  expect(await riga(corpo.id)).toMatchObject({ incaricatoId: aperta.id, dalLink: true, prodottoId: p.id, informativa: "prova-1", stato: "nuova" });
  expect(await db().select().from(clienti).where(eq(clienti.email, EMAIL))).toHaveLength(0);

  // La vede solo lei, e solo lei la segna come contattata.
  expect((await contattiDellIncaricata(aperta.id)).map((c) => c.id)).toContain(corpo.id);
  expect((await contattiDellIncaricata(altra.id)).map((c) => c.id)).not.toContain(corpo.id);
  expect(await segnaContattata(corpo.id, altra.id, altra.utenteId)).toBe(false);
  expect(await segnaContattata(corpo.id, aperta.id, aperta.utenteId)).toBe(true);
  expect((await riga(corpo.id)).stato).toBe("gestita");
});

test("link o prodotto sconosciuti: il contatto non si perde, resta alla sede", async () => {
  const { stato, corpo } = await manda(modulo({ ref: "GL999999", prodotto: "NON-ESISTE" }));
  expect(stato).toBe(201);
  expect(await riga(corpo.id)).toMatchObject({ incaricatoId: null, dalLink: false, prodottoId: null });
});

test("la sede affida e riaffida un contatto; ogni scelta va nel registro modifiche", async () => {
  const { corpo } = await manda(modulo());
  const affida = (codice: string) => assegnaContatto({ id: corpo.id, codice, utenteId: staffId });
  expect(await affida("GL999999")).toBe("nonAttiva");
  expect(await affida("GL000002")).toBe("ok");
  expect(await affida("GL000002")).toBe("uguale");
  expect(await segnaContattata(corpo.id, aperta.id, aperta.utenteId)).toBe(true);
  expect(await affida("GL000001")).toBe("ok");
  expect(await riga(corpo.id)).toMatchObject({ incaricatoId: altra.id, dalLink: false, stato: "nuova", gestitaDa: null });
  expect((await contattiDellIncaricata(aperta.id)).map((c) => c.id)).not.toContain(corpo.id);
  const voci = await db().select({ dopo: registroModifiche.dopo }).from(registroModifiche).where(eq(registroModifiche.entitaId, corpo.id)).orderBy(registroModifiche.id);
  expect(voci.map((v) => (v.dopo as { incaricata: string }).incaricata)).toEqual(["GL000002", "GL000001"]);
});

test("'Diventa incaricata' va alla sede con l'incaricata del link, ma non compare tra i contatti di lei", async () => {
  const { corpo } = await manda(modulo({ tipo: "incaricata", ref: "GL000002" }));
  expect(await riga(corpo.id)).toMatchObject({ tipo: "incaricata", incaricatoId: aperta.id, dalLink: true });
  expect((await contattiDellIncaricata(aperta.id)).map((c) => c.id)).not.toContain(corpo.id);
  expect(await assegnaContatto({ id: corpo.id, codice: "GL000001", utenteId: staffId })).toBe("assente");
});

test("sito scollegato: la chiave smette subito di funzionare e non si riattiva", async () => {
  const altro = await creaChiaveApi("Prova automatica (revoca)", null);
  expect((await leggi("prodotti", altro.chiave)).status).toBe(200);
  await revocaChiaveApi(altro.id, null);
  expect((await leggi("prodotti", altro.chiave)).status).toBe(401);
  await expect(db().update(chiaviApi).set({ revocataIl: null }).where(eq(chiaviApi.id, altro.id))).rejects.toThrow();
});
