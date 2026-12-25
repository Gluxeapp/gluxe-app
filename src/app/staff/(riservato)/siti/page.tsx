import { Suspense } from "react";
import { scollegaSito } from "@/app/azioni/siti";
import { Caricamento, PulsanteSecondario, Scheda, Titolo } from "@/components/ui";
import { richiediStaff } from "@/lib/accesso";
import { elencoChiaviApi } from "@/lib/api-siti";
import { dataOra } from "@/lib/dati-staff";
import { ModuloCollega } from "./modulo";

export default function Siti() {
  return (
    <>
      <Titolo sottotitolo="I siti che possono leggere il catalogo e mandare contatti all'app, come il sito vetrina. Non vedono mai punti, provvigioni, ordini o clienti.">
        Siti collegati
      </Titolo>
      <ModuloCollega />
      <Suspense fallback={<Caricamento />}>
        <Elenco />
      </Suspense>
    </>
  );
}

async function Elenco() {
  await richiediStaff(["amministrazione"]);
  const siti = await elencoChiaviApi();
  if (siti.length === 0) return <p className="mt-6 text-testo-tenue">Nessun sito collegato.</p>;
  return (
    <div className="mt-6 space-y-4">
      {siti.map((s) => (
        <Scheda key={s.id} className={s.revocataIl ? "opacity-60" : ""}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold">{s.nome}</p>
              <p className="mt-1 text-xs text-testo-tenue">
                Collegato il {dataOra(s.creatoIl)}
                {s.autore ? ` da ${s.autore}` : ""} · {s.ultimoUsoIl ? `ultimo uso ${dataOra(s.ultimoUsoIl)}` : "mai usato"}
              </p>
            </div>
            {s.revocataIl ? (
              <p className="text-sm text-testo-tenue">Scollegato il {dataOra(s.revocataIl)}</p>
            ) : (
              <details className="text-sm">
                <summary className="cursor-pointer text-testo-tenue">Scollega</summary>
                <form action={scollegaSito} className="mt-2 max-w-xs space-y-2">
                  <input type="hidden" name="id" value={s.id} />
                  <p className="text-xs text-testo-tenue">Il sito smette subito di funzionare con l&apos;app. Non si può annullare: servirà una chiave nuova.</p>
                  <PulsanteSecondario type="submit">Sì, scollega</PulsanteSecondario>
                </form>
              </details>
            )}
          </div>
        </Scheda>
      ))}
    </div>
  );
}
