import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto";

/**
 * Firma dei messaggi che un sito esterno manda all'app (Fase 8). Ed25519: il sito tiene la metà segreta, l'app
 * conosce solo quella pubblica. Si firma "momento.corpo", quindi né l'ora né il contenuto si possono cambiare.
 */

/** Un messaggio più vecchio (o più avanti) di così si rifiuta: non si può riusare una copia intercettata. */
export const SECONDI_VALIDITA = 300;

export function generaChiaviFirma(): { segreta: string; pubblica: string } {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return {
    segreta: privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"),
    pubblica: publicKey.export({ type: "spki", format: "der" }).toString("base64"),
  };
}

export function firmaMessaggio(segreta: string, momento: string, corpo: string): string {
  const chiave = createPrivateKey({ key: Buffer.from(segreta, "base64"), type: "pkcs8", format: "der" });
  return sign(null, Buffer.from(`${momento}.${corpo}`), chiave).toString("base64");
}

export function firmaValida(dati: { pubblica: string; firma: string | null; momento: string | null; corpo: string; adesso: Date }): boolean {
  if (!dati.firma || !dati.momento || !/^\d{10}$/.test(dati.momento)) return false;
  if (Math.abs(dati.adesso.getTime() / 1000 - Number(dati.momento)) > SECONDI_VALIDITA) return false;
  try {
    const chiave = createPublicKey({ key: Buffer.from(dati.pubblica, "base64"), type: "spki", format: "der" });
    return verify(null, Buffer.from(`${dati.momento}.${dati.corpo}`), chiave, Buffer.from(dati.firma, "base64"));
  } catch {
    return false;
  }
}
