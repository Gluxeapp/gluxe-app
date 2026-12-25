import { erroreApi, erroreChiave, rispostaApi, sitoDallaChiave } from "@/lib/api-siti";
import { indirizzoApp } from "@/lib/indirizzo-app";
import { negozioDi } from "@/lib/negozio";

/** GET /api/v1/incaricate/GL000123: nome pubblico e negozio di un'incaricata attiva, per il link personale (?ref=…). */
export async function GET(request: Request, { params }: RouteContext<"/api/v1/incaricate/[codice]">) {
  if (!(await sitoDallaChiave(request))) return erroreChiave();
  const negozio = await negozioDi((await params).codice);
  if (!negozio?.stato.aperto) return erroreApi(404, "non_trovata", "Nessuna incaricata attiva con questo codice.");
  return rispostaApi({ codice: negozio.codice, nome: negozio.nome, negozio: `${indirizzoApp()}/negozio/${negozio.codice}` });
}
