import { erroreChiave, rispostaApi, sitoDallaChiave } from "@/lib/api-siti";
import { formattaEuro } from "@/lib/denaro";
import { indirizzoApp } from "@/lib/indirizzo-app";
import { catalogoNegozio } from "@/lib/negozio";

const prezzo = (centesimi: bigint) => ({ centesimi: Number(centesimi), testo: formattaEuro(centesimi) });

/** GET /api/v1/prodotti: catalogo al pubblico (IVA inclusa). Mai punti, provvigioni o sconti delle incaricate. */
export async function GET(request: Request) {
  if (!(await sitoDallaChiave(request))) return erroreChiave();
  const catalogo = await catalogoNegozio();
  return rispostaApi({
    spedizione: prezzo(catalogo.speseSpedizione),
    prodotti: catalogo.prodotti.map((p) => ({
      codice: p.codice,
      nome: p.nome,
      linea: p.linea,
      formato: p.formato,
      descrizione: p.descrizione,
      foto: p.immagineId && `${indirizzoApp()}/api/immagini/${p.immagineId}`,
      listino: prezzo(p.listino),
      prezzo: prezzo(p.prezzo),
      promozione: p.promozione ?? null,
    })),
  });
}
