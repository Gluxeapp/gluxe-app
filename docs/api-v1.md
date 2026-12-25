# API per i siti esterni (`/api/v1`)

Porta di collegamento tra l'app e il sito vetrina (Fase 8, decisione 39). Il sito **legge** il catalogo al pubblico e **manda** i contatti dei moduli. Non vede mai punti, provvigioni, sconti delle incaricate, ordini o clienti.

Le chiamate partono **solo dal server del sito**, mai dal browser: le chiavi non devono finire in una pagina.

## Chiavi

La sede le crea in "Staff → Siti collegati" (amministrazione) e le vede una volta sola:

- **Chiave** (`glx_…`): va in ogni chiamata, `Authorization: Bearer glx_…`. Nel database c'è solo la sua impronta.
- **Chiave di firma**: firma i messaggi mandati all'app. Il sito tiene la metà segreta, l'app conosce solo quella pubblica (Ed25519).

Scollegare un sito vale subito e non si annulla.

## Leggere

| Chiamata | Risposta |
| --- | --- |
| `GET /api/v1/prodotti` | `spedizione` e `prodotti`: `codice`, `nome`, `linea`, `formato`, `descrizione`, `foto`, `listino`, `prezzo` (di oggi, promozione compresa), `promozione` (titolo o `null`). Prezzi IVA inclusa: `{ "centesimi": 3390, "testo": "33,90 €" }` |
| `GET /api/v1/incaricate/GL000123` | `codice`, `nome` ("Maria R."), `negozio` (indirizzo). 404 se il codice non esiste o l'incaricata non è attiva: il sito ignora il `ref` |

Il sito tiene in memoria le risposte per qualche minuto, senza chiamare l'app a ogni visita.

## Mandare un contatto: `POST /api/v1/contatti`

```json
{
  "invio": "7b0c…-uuid", "tipo": "acquisto",
  "nome": "Anna", "cognome": "Verdi", "email": "…", "telefono": "…", "citta": "Napoli",
  "prodotto": "codice del prodotto o null", "ref": "GL000123 o null",
  "consenso": true, "informativa": "versione dell'informativa mostrata"
}
```

- `tipo`: `acquisto` ("Voglio acquistare", cognome facoltativo) o `incaricata` ("Diventa incaricata", cognome obbligatorio).
- `invio`: UUID creato quando si apre il modulo e riusato nei nuovi tentativi. Lo stesso `invio` crea **un solo contatto**.
- Intestazioni: `X-Gluxe-Momento` (secondi Unix, validità 5 minuti) e `X-Gluxe-Firma` (firma Ed25519 in base64 di `momento.corpo`, sul corpo esatto spedito).

```ts
const momento = String(Math.floor(Date.now() / 1000));
const chiave = createPrivateKey({ key: Buffer.from(CHIAVE_DI_FIRMA, "base64"), type: "pkcs8", format: "der" });
const firma = sign(null, Buffer.from(`${momento}.${corpo}`), chiave).toString("base64");
```

| Stato | Significato |
| --- | --- |
| 201 / 200 | contatto creato / già ricevuto (`nuovo: false`) |
| 400, 413, 422 | JSON non valido, troppo grande, campi sbagliati (`errore.campi`) |
| 401 | chiave o firma non valida |
| 429 | più di 300 contatti in un'ora dallo stesso sito |
| 5xx | riprovare più tardi con lo **stesso** `invio` |

Il sito deve proteggere i suoi moduli dagli invii automatici: l'app si fida di chi ha le chiavi.

## Dopo l'arrivo

- "Voglio acquistare" con `ref`: va all'incaricata del link (email e pagina "Negozio"). Senza `ref`, o con un'incaricata non attiva: la sede lo affida a mano da "Richieste di contatto".
- "Diventa incaricata": va alla sede, con l'eventuale incaricata del link come probabile sponsor.
- Nessun legame e nessun cliente: nascono con il primo acquisto (decisione 39).

## Provare

- `npm run prova:sito` con l'app accesa sul computer (database di prova).
- Pagina `/prova-sito`, solo sul computer e sulle anteprime: fa le veci del sito.
