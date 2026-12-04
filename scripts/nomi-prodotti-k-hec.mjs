// Nuovi nomi dei prodotti del protocollo G LUXE K-HEC Longevity (fondatore, 4/12/2026).
// Shampoo Botox → Prime Wash · Shampoo Detox → Prime Wash Detox · Maschera Botox → Filler Mask
// Spray Botox 10in1 → Luxe Glow · Kit Routine Botox → Protocollo K-HEC Longevity.
// Cambia solo nome, linea, formato e descrizione (prezzi e punti restano), con una riga nel registro modifiche
// per ogni prodotto. Gli ordini già fatti conservano i nomi fotografati al momento dell'ordine.
// Aggiunge anche Luxe Ricci Perfetti (34,90 €, 200 ml).
// Uso: node --env-file=.env.local scripts/nomi-prodotti-k-hec.mjs [--produzione] [--solo-lettura]
// Per tornare indietro: stesso script con --indietro (rimette i nomi di prima, con la sua riga nel registro).
import postgres from "postgres";

const produzione = process.argv.includes("--produzione");
const soloLettura = process.argv.includes("--solo-lettura");
const indietro = process.argv.includes("--indietro");
const url = produzione ? process.env.DATABASE_URL_PRODUZIONE : process.env.DATABASE_URL;
if (!url) { console.error("Indirizzo del database mancante."); process.exit(1); }

const LINEA = "K-HEC Longevity";
// Riconosciuti dal nome di prima (il codice può cambiare tra database di prova e vero).
const NUOVI = [
  { prima: "Kit Routine Botox", nome: "Protocollo K-HEC Longevity", formato: "Prime Wash 250 ml · Filler Mask 250 ml · Luxe Glow 150 ml · pochette G LUXE", descrizione: "Prime Wash + Filler Mask + Luxe Glow + pochette G LUXE" },
  { prima: "Shampoo Botox", nome: "Prime Wash", formato: "250 ml" },
  { prima: "Shampoo Detox", nome: "Prime Wash Detox", formato: "250 ml" },
  { prima: "Maschera Botox", nome: "Filler Mask", formato: "250 ml" },
  { prima: "Spray Botox 10in1", nome: "Luxe Glow", formato: "150 ml" },
];

const RICCI = { codice: "KH-RP", nome: "Luxe Ricci Perfetti", formato: "200 ml", prezzo: "3490", ordine: 35 };

const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} });
try {
  const prodotti = await sql`select id, codice, nome, linea, formato, descrizione, tipo from app.prodotti order by ordine, nome`;
  console.log(`Database: ${produzione ? "VERO" : "di prova"}. Prodotti nel catalogo:`);
  for (const p of prodotti) console.log(`  ${p.codice.padEnd(10)} ${p.tipo.padEnd(10)} ${p.nome}  | linea: ${p.linea ?? "-"} | formato: ${p.formato ?? "-"}`);
  const promo = await sql`select p.nome from app.promozioni p`.catch(() => []);
  if (promo.length) console.log("Promozioni:", promo.map((x) => x.nome).join(" · "));
  if (soloLettura) process.exit(0);

  await sql.begin(async (tx) => {
    for (const n of NUOVI) {
      const cerca = indietro ? n.nome : n.prima;
      const [p] = await tx`select id, nome, linea, formato, descrizione from app.prodotti where nome = ${cerca} for update`;
      if (!p) { console.log(`  «${cerca}»: non trovato, salto.`); continue; }
      const dopo = indietro
        ? { nome: n.prima, linea: "Hair Botox", formato: null, descrizione: n.descrizione ? "Shampoo + Maschera + Final Spray + pochette Gluxe" : p.descrizione }
        : { nome: n.nome, linea: LINEA, formato: n.formato, descrizione: n.descrizione ?? p.descrizione };
      await tx`update app.prodotti set nome = ${dopo.nome}, linea = ${dopo.linea}, formato = ${dopo.formato}, descrizione = ${dopo.descrizione} where id = ${p.id}`;
      await tx`insert into app.registro_modifiche (azione, entita, entita_id, prima, dopo)
        values ('prodotto.modificato', 'prodotto', ${p.id},
          ${tx.json({ nome: p.nome, linea: p.linea, formato: p.formato, descrizione: p.descrizione })},
          ${tx.json({ ...dopo, motivo: indietro ? "Ripristino dei nomi precedenti" : "Nuovi nomi del protocollo K-HEC Longevity (fondatore, 4/12/2026)" })})`;
      console.log(`  ${p.nome} → ${dopo.nome}`);
    }

    // Luxe Ricci Perfetti (step 3 per capelli mossi e ricci): 34,90 €, 200 ml, punti automatici (fondatore, 4/12/2026).
    // Con --indietro non si cancella (potrebbe avere ordini): si disattiva, così sparisce dal catalogo.
    const [ricci] = await tx`select id, attivo from app.prodotti where codice = ${RICCI.codice} for update`;
    if (indietro) {
      if (ricci?.attivo) {
        await tx`update app.prodotti set attivo = false where id = ${ricci.id}`;
        await tx`insert into app.registro_modifiche (azione, entita, entita_id, prima, dopo)
          values ('prodotto.disattivato', 'prodotto', ${ricci.id}, ${tx.json({ attivo: true })}, ${tx.json({ attivo: false, motivo: "Ripristino dei nomi precedenti" })})`;
        console.log(`  ${RICCI.nome}: disattivato`);
      }
    } else if (!ricci) {
      const [nuovo] = await tx`insert into app.prodotti (codice, nome, linea, formato, tipo, prezzo_listino, attivo, ordine)
        values (${RICCI.codice}, ${RICCI.nome}, ${LINEA}, ${RICCI.formato}, 'prodotto', ${RICCI.prezzo}, true, ${RICCI.ordine}) returning id`;
      await tx`insert into app.registro_modifiche (azione, entita, entita_id, prima, dopo)
        values ('prodotto.creato', 'prodotto', ${nuovo.id}, null,
          ${tx.json({ codice: RICCI.codice, nome: RICCI.nome, linea: LINEA, formato: RICCI.formato, prezzoListino: RICCI.prezzo, motivo: "Nuovo prodotto del protocollo K-HEC Longevity (fondatore, 4/12/2026)" })})`;
      console.log(`  Nuovo prodotto: ${RICCI.nome}, ${Number(RICCI.prezzo) / 100} €, ${RICCI.formato}`);
    } else {
      console.log(`  ${RICCI.nome}: già nel catalogo.`);
    }
  });
  console.log("Fatto.");
} finally {
  await sql.end();
}
