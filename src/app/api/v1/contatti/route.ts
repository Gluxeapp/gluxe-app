import { after } from "next/server";
import { CORPO_MASSIMO, erroreApi, erroreChiave, messaggioFirmato, rispostaApi, sitoDallaChiave } from "@/lib/api-siti";
import { avvisaContatto, riceviContatto, schemaContatto } from "@/lib/contatti-sito";
import { erroriPerCampo } from "@/components/ui";

/** POST /api/v1/contatti: un modulo del sito. Chiave, firma e numero dell'invio (contro i doppioni) sono obbligatori. */
export async function POST(request: Request) {
  const sito = await sitoDallaChiave(request);
  if (!sito) return erroreChiave();
  const corpo = await request.text();
  if (corpo.length > CORPO_MASSIMO) return erroreApi(413, "troppo_grande", "Messaggio troppo grande.");
  if (!messaggioFirmato(request, corpo, sito)) return erroreApi(401, "firma_non_valida", "Firma mancante, sbagliata o scaduta.");

  let json: unknown;
  try {
    json = JSON.parse(corpo);
  } catch {
    return erroreApi(400, "json_non_valido", "Il messaggio non è un JSON valido.");
  }
  const letto = schemaContatto.safeParse(json);
  if (!letto.success) return erroreApi(422, "dati_non_validi", "Controlla i campi.", erroriPerCampo(letto.error.issues));

  const esito = await riceviContatto(sito.id, letto.data);
  if (esito === "troppi") return erroreApi(429, "troppi_invii", "Troppi contatti nell'ultima ora: riprova più tardi.");
  if (esito.nuovo) after(() => avvisaContatto(esito.id));
  return rispostaApi({ id: esito.id, nuovo: esito.nuovo }, esito.nuovo ? 201 : 200);
}
