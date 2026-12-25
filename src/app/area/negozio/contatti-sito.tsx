import { segnaContattataAzione } from "@/app/azioni/siti";
import { PulsanteSecondario, Scheda } from "@/components/ui";
import { contattiDellIncaricata } from "@/lib/contatti-sito";
import { linkSito } from "@/lib/indirizzo-sito";
import { dataOra } from "@/lib/ordini";
import { CondividiLink } from "./condividi";

/** Link personale al sito vetrina e persone che hanno chiesto di essere ricontattate (decisione 39). */
export async function ContattiSito({ incaricatoId, codice, aperto }: { incaricatoId: string; codice: string; aperto: boolean }) {
  const contatti = await contattiDellIncaricata(incaricatoId);
  const link = aperto ? linkSito(codice) : undefined;
  if (!link && contatti.length === 0) return null;
  return (
    <Scheda>
      <h2 className="font-titoli text-xl text-oro-chiaro">Contatti dal sito G LUXE</h2>
      {link && (
        <>
          <p className="mt-1 text-sm text-testo-tenue">Chi apre il sito dal tuo link e chiede di acquistare arriva a te.</p>
          <CondividiLink link={link} titolo="G LUXE" apri="Apri il sito" />
        </>
      )}
      <p className="mt-3 text-xs text-testo-tenue">
        Queste persone hanno chiesto di essere ricontattate. Diventano tue clienti solo con il primo acquisto dal tuo negozio.
      </p>
      <ul className="mt-2 divide-y divide-bordo text-sm">
        {contatti.map((c) => (
          <li key={c.id} className={`flex flex-wrap items-center justify-between gap-3 py-3 ${c.stato === "gestita" ? "opacity-60" : ""}`}>
            <div className="min-w-0">
              <p className="font-semibold">
                {c.nome} {c.cognome} <span className="font-normal text-testo-tenue">· {c.citta}</span>
              </p>
              <p className="text-xs text-testo-tenue">
                {dataOra(c.creatoIl)}
                {c.prodotto && ` · le interessa ${c.prodotto}`}
              </p>
              <p className="mt-1 break-words text-xs">
                <a href={`tel:${c.telefono.replace(/\s/g, "")}`} className="text-oro-chiaro underline">
                  {c.telefono}
                </a>{" "}
                ·{" "}
                <a href={`mailto:${c.email}`} className="text-oro-chiaro underline">
                  {c.email}
                </a>
              </p>
            </div>
            {c.stato === "gestita" ? (
              <span className="text-xs text-testo-tenue">Contattata</span>
            ) : (
              <form action={segnaContattataAzione}>
                <input type="hidden" name="id" value={c.id} />
                <PulsanteSecondario type="submit">Segna come contattata</PulsanteSecondario>
              </form>
            )}
          </li>
        ))}
      </ul>
    </Scheda>
  );
}
