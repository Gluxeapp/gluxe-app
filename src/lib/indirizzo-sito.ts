import "server-only";

/** Link personale dell'incaricata al sito vetrina. Vuoto finché il sito non è collegato (INDIRIZZO_SITO su Vercel). */
export function linkSito(codice: string): string | undefined {
  const sito = process.env.INDIRIZZO_SITO?.replace(/\/$/, "");
  return sito && `${sito}/?ref=${codice}`;
}
