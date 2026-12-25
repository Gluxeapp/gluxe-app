"use client";

import { useActionState } from "react";
import { Avviso, Campo, Pulsante, PulsanteSecondario } from "@/components/ui";
import { provaSito, type EsitoProva } from "./azioni";

export function ModuloProva() {
  const [esito, azione, inCorso] = useActionState<EsitoProva, FormData>(provaSito, {});
  const campo = { esito: { valori: esito.valori } };
  return (
    <form action={azione} className="space-y-4" noValidate>
      <Campo etichetta="Chiave" name="chiave" autoComplete="off" {...campo} />
      <Campo etichetta="Chiave di firma" name="firma" autoComplete="off" {...campo} />
      <PulsanteSecondario type="submit" name="cosa" value="prodotti" disabled={inCorso}>
        Leggi i prodotti dall&apos;app
      </PulsanteSecondario>
      <hr className="border-bordo" />
      <div>
        <label htmlFor="tipo" className="block text-sm text-testo-tenue">
          Modulo
        </label>
        <select
          id="tipo"
          name="tipo"
          key={esito.valori?.tipo}
          defaultValue={esito.valori?.tipo ?? "acquisto"}
          className="mt-1 w-full rounded-lg border border-bordo bg-superficie px-4 py-3"
        >
          <option value="acquisto">Voglio acquistare</option>
          <option value="incaricata">Diventa incaricata</option>
        </select>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Campo etichetta="Nome" name="nome" {...campo} />
        <Campo etichetta="Cognome" name="cognome" {...campo} />
      </div>
      <Campo etichetta="Email" name="email" type="email" {...campo} />
      <Campo etichetta="Telefono" name="telefono" type="tel" {...campo} />
      <Campo etichetta="Città" name="citta" {...campo} />
      <Campo etichetta="Codice del prodotto (facoltativo)" name="prodotto" aiuto="Lo trovi con &quot;Leggi i prodotti dall'app&quot;" {...campo} />
      <Campo etichetta="Codice dell'incaricata del link (facoltativo)" name="ref" placeholder="GL000002" {...campo} />
      <label className="flex gap-3 text-sm">
        <input type="checkbox" name="consenso" className="size-5 accent-oro" /> Voglio essere ricontattata
      </label>
      <Pulsante type="submit" name="cosa" value="invia" disabled={inCorso}>
        {inCorso ? "Invio…" : "Invia il modulo"}
      </Pulsante>
      {esito.ultimo && (
        <PulsanteSecondario type="submit" name="cosa" value="ripeti" disabled={inCorso}>
          Rimanda lo stesso invio (non deve creare un doppione)
        </PulsanteSecondario>
      )}
      {esito.risposta && (
        <Avviso tipo={esito.risposta.stato >= 200 && esito.risposta.stato < 300 ? "ok" : "errore"}>
          {esito.risposta.titolo}
          {esito.risposta.stato > 0 && ` (${esito.risposta.stato})`}
          {esito.risposta.corpo && <pre className="mt-2 max-h-72 overflow-auto text-xs">{esito.risposta.corpo}</pre>}
        </Avviso>
      )}
    </form>
  );
}
