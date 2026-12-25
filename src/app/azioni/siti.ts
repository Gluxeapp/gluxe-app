"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { erroriPerCampo, valoriDa, type EsitoModulo } from "@/components/ui";
import { richiediStaff, verificaIncaricataOperativa } from "@/lib/accesso";
import { creaChiaveApi, revocaChiaveApi } from "@/lib/api-siti";
import { assegnaContatto, segnaContattata } from "@/lib/contatti-sito";
import { testoObbligatorio } from "@/lib/spedizione";

export type EsitoSito = EsitoModulo & { chiave?: string; firma?: string };

/** Collega un sito esterno: le due chiavi si mostrano solo in questa risposta. */
export async function collegaSito(_: EsitoSito, formData: FormData): Promise<EsitoSito> {
  const staff = await richiediStaff(["amministrazione"]);
  const letto = z.object({ nome: testoObbligatorio("Nome", 60) }).safeParse(Object.fromEntries(formData));
  if (!letto.success) return { errori: erroriPerCampo(letto.error.issues), valori: valoriDa(formData) };
  const { chiave, firma } = await creaChiaveApi(letto.data.nome, staff.utenteId);
  revalidatePath("/staff/siti");
  return { ok: true, chiave, firma };
}

export async function scollegaSito(formData: FormData): Promise<void> {
  const staff = await richiediStaff(["amministrazione"]);
  await revocaChiaveApi(z.uuid().parse(formData.get("id")), staff.utenteId);
  revalidatePath("/staff/siti");
}

export async function assegnaContattoAzione(_: EsitoModulo, formData: FormData): Promise<EsitoModulo> {
  const staff = await richiediStaff(["amministrazione"]);
  const valori = valoriDa(formData);
  const letto = z.object({ id: z.uuid(), codice: z.string().trim().min(1, "Indica il codice").max(20) }).safeParse(Object.fromEntries(formData));
  if (!letto.success) return { errori: erroriPerCampo(letto.error.issues), valori };
  const esito = await assegnaContatto({ ...letto.data, utenteId: staff.utenteId });
  if (esito === "assente") return { errori: { codice: "Contatto non trovato." }, valori };
  if (esito === "uguale") return { errori: { codice: "È già affidato a questa incaricata." }, valori };
  if (esito === "nonAttiva") return { errori: { codice: "Nessuna incaricata attiva con questo codice." }, valori };
  revalidatePath("/staff/richieste");
  return { ok: true, messaggio: "Contatto affidato: l'incaricata riceve un'email." };
}

export async function segnaContattataAzione(formData: FormData): Promise<void> {
  const { sessione, incaricato } = await verificaIncaricataOperativa();
  await segnaContattata(z.uuid().parse(formData.get("id")), incaricato.id, sessione.utenteId);
  revalidatePath("/area/negozio");
}
