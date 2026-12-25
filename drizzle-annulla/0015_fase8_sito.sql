-- Annulla la migrazione 0015 (contatti dal sito vetrina e chiavi dei siti). I contatti già ricevuti restano, ma si perdono
-- incaricata, prodotto, consenso e provenienza; il vecchio controllo vale solo per le richieste nuove (NOT VALID).
ALTER TABLE "app"."richieste_contatto" DROP CONSTRAINT IF EXISTS "richieste_contatto_link_con_incaricata";
ALTER TABLE "app"."richieste_contatto" DROP CONSTRAINT IF EXISTS "richieste_contatto_sito_completa";
ALTER TABLE "app"."richieste_contatto" DROP CONSTRAINT IF EXISTS "richieste_contatto_tipo_valido";
ALTER TABLE "app"."richieste_contatto" ADD CONSTRAINT "richieste_contatto_tipo_valido"
  CHECK ("tipo" IN ('incaricata', 'cliente', 'candidatura') AND ("tipo" <> 'incaricata') = ("cliente_id" IS NOT NULL)) NOT VALID;
ALTER TABLE "app"."richieste_contatto"
  DROP COLUMN IF EXISTS "chiave_api_id",
  DROP COLUMN IF EXISTS "invio_id",
  DROP COLUMN IF EXISTS "prodotto_id",
  DROP COLUMN IF EXISTS "incaricato_id",
  DROP COLUMN IF EXISTS "dal_link",
  DROP COLUMN IF EXISTS "consenso_il",
  DROP COLUMN IF EXISTS "informativa";
DROP TABLE IF EXISTS "app"."chiavi_api";
DROP FUNCTION IF EXISTS "app"."proteggi_chiave_api"();
