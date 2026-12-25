"use client";

import { useActionState } from "react";
import { assegnaContattoAzione } from "@/app/azioni/siti";
import { Avviso, PulsanteSecondario, type EsitoModulo } from "@/components/ui";

export function ModuloAssegna({ id, giaAffidato }: { id: string; giaAffidato: boolean }) {
  const [esito, azione, inCorso] = useActionState<EsitoModulo, FormData>(assegnaContattoAzione, {});
  const errore = esito.errori?.codice;
  return (
    <form action={azione} className="mt-4 space-y-2" noValidate>
      {esito.messaggio && <Avviso tipo="ok">{esito.messaggio}</Avviso>}
      <div className="flex flex-wrap gap-3">
        <input type="hidden" name="id" value={id} />
        <input
          name="codice"
          defaultValue={esito.valori?.codice}
          placeholder="Codice incaricata (GL000123)"
          aria-label="Codice dell'incaricata"
          aria-invalid={errore ? true : undefined}
          aria-describedby={errore ? `errore-${id}` : undefined}
          className="min-w-0 flex-1 rounded-lg border border-bordo bg-nero px-3 py-2 text-sm aria-[invalid=true]:border-errore"
        />
        <PulsanteSecondario type="submit" disabled={inCorso}>
          {inCorso ? "Un momento…" : giaAffidato ? "Affida a un'altra" : "Affida all'incaricata"}
        </PulsanteSecondario>
      </div>
      {errore && (
        <p id={`errore-${id}`} className="text-sm text-errore">
          {errore}
        </p>
      )}
    </form>
  );
}
