CREATE TABLE "app"."chiavi_api" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"impronta" text NOT NULL,
	"chiave_pubblica" text NOT NULL,
	"creata_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_uso_il" timestamp with time zone,
	"revocata_il" timestamp with time zone,
	CONSTRAINT "chiavi_api_impronta_unique" UNIQUE("impronta")
);
--> statement-breakpoint
ALTER TABLE "app"."richieste_contatto" ADD COLUMN "chiave_api_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."richieste_contatto" ADD COLUMN "invio_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."richieste_contatto" ADD COLUMN "prodotto_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."richieste_contatto" ADD COLUMN "incaricato_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."richieste_contatto" ADD COLUMN "dal_link" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."richieste_contatto" ADD COLUMN "consenso_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."richieste_contatto" ADD COLUMN "informativa" text;--> statement-breakpoint
ALTER TABLE "app"."chiavi_api" ADD CONSTRAINT "chiavi_api_creata_da_utenti_id_fk" FOREIGN KEY ("creata_da") REFERENCES "app"."utenti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."richieste_contatto" ADD CONSTRAINT "richieste_contatto_chiave_api_id_chiavi_api_id_fk" FOREIGN KEY ("chiave_api_id") REFERENCES "app"."chiavi_api"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."richieste_contatto" ADD CONSTRAINT "richieste_contatto_prodotto_id_prodotti_id_fk" FOREIGN KEY ("prodotto_id") REFERENCES "app"."prodotti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."richieste_contatto" ADD CONSTRAINT "richieste_contatto_incaricato_id_incaricati_id_fk" FOREIGN KEY ("incaricato_id") REFERENCES "app"."incaricati"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "richieste_contatto_invio" ON "app"."richieste_contatto" USING btree ("chiave_api_id","invio_id");--> statement-breakpoint
CREATE INDEX "richieste_contatto_incaricato" ON "app"."richieste_contatto" USING btree ("incaricato_id","creato_il");--> statement-breakpoint
-- Contatti dal sito vetrina (decisione 39): "acquisto" = "Voglio acquistare". Solo le richieste dei clienti con profilo hanno il cliente.
ALTER TABLE "app"."richieste_contatto" DROP CONSTRAINT "richieste_contatto_tipo_valido";--> statement-breakpoint
ALTER TABLE "app"."richieste_contatto" ADD CONSTRAINT "richieste_contatto_tipo_valido"
  CHECK ("tipo" IN ('incaricata', 'cliente', 'candidatura', 'acquisto') AND ("tipo" IN ('cliente', 'candidatura')) = ("cliente_id" IS NOT NULL));--> statement-breakpoint
-- Un contatto arrivato da un sito ha sempre il numero dell'invio (contro i doppioni) e il consenso con la sua informativa.
ALTER TABLE "app"."richieste_contatto" ADD CONSTRAINT "richieste_contatto_sito_completa"
  CHECK (("chiave_api_id" IS NULL AND "invio_id" IS NULL AND "tipo" <> 'acquisto')
      OR ("chiave_api_id" IS NOT NULL AND "invio_id" IS NOT NULL AND "consenso_il" IS NOT NULL AND "informativa" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "app"."richieste_contatto" ADD CONSTRAINT "richieste_contatto_link_con_incaricata" CHECK (NOT "dal_link" OR "incaricato_id" IS NOT NULL);--> statement-breakpoint
-- Una chiave non si riscrive, non si riattiva e non si cancella: si revoca e se ne crea un'altra.
CREATE FUNCTION "app"."proteggi_chiave_api"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Le chiavi dei siti non si cancellano: si revocano' USING ERRCODE = 'check_violation';
  END IF;
  IF (NEW.id, NEW.nome, NEW.impronta, NEW.chiave_pubblica, NEW.creato_il) IS DISTINCT FROM (OLD.id, OLD.nome, OLD.impronta, OLD.chiave_pubblica, OLD.creato_il)
     OR (OLD.revocata_il IS NOT NULL AND NEW.revocata_il IS DISTINCT FROM OLD.revocata_il) THEN
    RAISE EXCEPTION 'Una chiave non si modifica né si riattiva: se ne crea un''altra' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "chiavi_api_protette" BEFORE UPDATE OR DELETE ON "app"."chiavi_api" FOR EACH ROW EXECUTE FUNCTION "app"."proteggi_chiave_api"();--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE app.chiavi_api ENABLE ROW LEVEL SECURITY;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA app FROM anon, authenticated';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA app FROM anon, authenticated';
  END IF;
END;
$$;
