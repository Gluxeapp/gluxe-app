"use client";

import { useActionState } from "react";
import { collegaSito, type EsitoSito } from "@/app/azioni/siti";
import { Avviso, Campo, Pulsante, Scheda } from "@/components/ui";

export function ModuloCollega() {
  const [esito, azione, inCorso] = useActionState<EsitoSito, FormData>(collegaSito, {});
  return (
    <Scheda>
      {esito.chiave ? (
        <div className="space-y-3">
          <Avviso tipo="ok">Sito collegato. Copia adesso le due chiavi: chiusa questa pagina non si possono più rivedere.</Avviso>
          <Segreto etichetta="Chiave" valore={esito.chiave} />
          <Segreto etichetta="Chiave di firma" valore={esito.firma!} />
          <p className="text-xs text-testo-tenue">Vanno solo nelle impostazioni segrete del sito. Non mandarle via email o in chat.</p>
        </div>
      ) : (
        <form action={azione} className="space-y-4" noValidate>
          <Campo etichetta="Collega un sito: come si chiama?" name="nome" esito={esito} placeholder="Sito vetrina" maxLength={60} />
          <Pulsante type="submit" disabled={inCorso}>
            {inCorso ? "Un momento…" : "Crea le chiavi"}
          </Pulsante>
        </form>
      )}
    </Scheda>
  );
}

function Segreto({ etichetta, valore }: { etichetta: string; valore: string }) {
  return (
    <div>
      <p className="text-sm text-testo-tenue">{etichetta}</p>
      <p className="mt-1 break-all rounded-lg border border-bordo bg-nero px-3 py-2 font-mono text-xs select-all">{valore}</p>
    </div>
  );
}
