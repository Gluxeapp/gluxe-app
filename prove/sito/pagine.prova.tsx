// Le pagine della sede e dell'incaricata con i contatti dal sito si generano con dati veri (database di PROVA).
// L'accesso è simulato: qui si prova il contenuto, non la porta d'ingresso.
import { eq, inArray } from "drizzle-orm";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import Richieste from "@/app/staff/(riservato)/richieste/page";
import Siti from "@/app/staff/(riservato)/siti/page";
import { ContattiSito } from "@/app/area/negozio/contatti-sito";
import { db } from "@/db";
import { incaricati, richiesteContatto } from "@/db/schema";
import { creaChiaveApi, revocaChiaveApi } from "@/lib/api-siti";
import { riceviContatto } from "@/lib/contatti-sito";

vi.mock("@/lib/accesso", () => ({ richiediStaff: async () => ({ utenteId: null, ruolo: "amministrazione" }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

/** Genera la parte che carica i dati: il contenuto del riquadro "Caricamento…". */
async function contenuto(pagina: ReactElement): Promise<string> {
  const figli = ([] as ReactNode[]).concat((pagina.props as { children: ReactNode[] }).children);
  const attesa = figli.find((f) => isValidElement<{ fallback?: ReactNode }>(f) && f.props.fallback) as ReactElement<{ children: ReactElement }>;
  return renderToStaticMarkup(await (attesa.props.children.type as () => Promise<ReactElement>)());
}

const SEGNO = `Pagina${Date.now()}`;
let sito: Awaited<ReturnType<typeof creaChiaveApi>>;
let ids: Record<string, string>;
const contatto = (tipo: "acquisto" | "incaricata", ref?: string) =>
  riceviContatto(sito.id, { invio: crypto.randomUUID(), tipo, nome: SEGNO, cognome: "Prova", email: "pagina@gluxe.test", telefono: "3330000000", citta: "Milano", ref, consenso: true, informativa: "prova" });

beforeAll(async () => {
  sito = await creaChiaveApi(SEGNO, null);
  const r = await db().select({ id: incaricati.id, codice: incaricati.codice }).from(incaricati).where(inArray(incaricati.codice, ["GL000001", "GL000002"]));
  ids = Object.fromEntries(r.map((i) => [i.codice, i.id]));
  await contatto("acquisto");
  await contatto("acquisto", "GL000002");
  await contatto("incaricata", "GL000002");
});
afterAll(async () => {
  await db().delete(richiesteContatto).where(eq(richiesteContatto.chiaveApiId, sito.id));
  await revocaChiaveApi(sito.id, null);
});

test("sede: contatti dal sito, da affidare o arrivati dal link", async () => {
  const html = await contenuto(Richieste());
  expect(html).toContain("dal sito: vuole acquistare");
  expect(html).toContain("Da affidare a un&#x27;incaricata.");
  expect(html).toMatch(/Arrivata dal link di [^<]*\(GL000002\)\./);
  expect(html).toContain("dal sito: vuole diventare incaricata");
  expect(html).toContain("probabile sponsor");
});

test("sede: elenco dei siti collegati, mai le chiavi", async () => {
  const html = await contenuto(Siti());
  expect(html).toContain(SEGNO);
  expect(html).not.toContain(sito.chiave);
  expect(html).not.toContain("glx_");
});

test("incaricata: vede i suoi contatti; il link al sito solo se il sito è collegato", async () => {
  const pagina = async (codice: string, aperto = true) => {
    const e = await ContattiSito({ incaricatoId: ids[codice], codice, aperto });
    return e ? renderToStaticMarkup(e) : "";
  };
  vi.stubEnv("INDIRIZZO_SITO", "");
  const sua = await pagina("GL000002");
  expect(sua.split(SEGNO)).toHaveLength(2);
  expect(sua).not.toContain("?ref=");
  expect(await pagina("GL000001")).not.toContain(SEGNO);
  vi.stubEnv("INDIRIZZO_SITO", "https://sito.test/");
  expect(await pagina("GL000002")).toContain("https://sito.test/?ref=GL000002");
  expect(await pagina("GL000002", false)).not.toContain("?ref=");
});
