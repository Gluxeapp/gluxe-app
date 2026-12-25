import { notFound } from "next/navigation";
import { PaginaPubblica, Titolo } from "@/components/ui";
import { ModuloProva } from "./modulo";

export const metadata = { title: "Prova del sito", robots: { index: false } };

/** Solo sul computer e sulle anteprime: fa le veci del sito vetrina finché non c'è. */
export default function ProvaSito() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <PaginaPubblica>
      <Titolo sottotitolo="Questa pagina fa finta di essere il sito vetrina e parla con l'app dall'esterno. Incolla le chiavi create in Staff → Siti collegati.">
        Prova del sito
      </Titolo>
      <ModuloProva />
    </PaginaPubblica>
  );
}
