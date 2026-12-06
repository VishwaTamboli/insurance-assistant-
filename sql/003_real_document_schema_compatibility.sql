-- Standalone additive compatibility migration for the live legacy schema.
-- It adds only product-document fields required by PDF ingestion; it does not touch
-- policy rows, chunks, embeddings, or the two historical lesson fixtures.
-- Run atomically with:
--   psql --set ON_ERROR_STOP=1 --single-transaction --file=sql/003_real_document_schema_compatibility.sql "$DATABASE_URL"

ALTER TABLE public.policy_documents
  ALTER COLUMN plan_code DROP NOT NULL,
  ALTER COLUMN jurisdiction DROP NOT NULL,
  ALTER COLUMN version DROP NOT NULL,
  ALTER COLUMN effective_from DROP NOT NULL;

ALTER TABLE public.policy_documents ADD COLUMN IF NOT EXISTS document_type varchar(32) NOT NULL DEFAULT 'POLICY_WORDING';
ALTER TABLE public.policy_documents ADD COLUMN IF NOT EXISTS insurer text;
ALTER TABLE public.policy_documents ADD COLUMN IF NOT EXISTS product text;
ALTER TABLE public.policy_documents ADD COLUMN IF NOT EXISTS product_variant text;
ALTER TABLE public.policy_documents ADD COLUMN IF NOT EXISTS uin varchar(64);
ALTER TABLE public.policy_documents ADD COLUMN IF NOT EXISTS source_filename text;
ALTER TABLE public.policy_documents ADD COLUMN IF NOT EXISTS page_count integer;
ALTER TABLE public.policy_documents ADD COLUMN IF NOT EXISTS related_wording_document_id uuid;
-- Internal generated discriminator used by the composite FK below. It is always
-- POLICY_WORDING when a relationship exists, and NULL otherwise.
ALTER TABLE public.policy_documents ADD COLUMN IF NOT EXISTS related_wording_document_type varchar(32)
  GENERATED ALWAYS AS (
    CASE WHEN related_wording_document_id IS NULL THEN NULL::varchar(32) ELSE 'POLICY_WORDING'::varchar(32) END
  ) STORED;
ALTER TABLE public.policy_documents ADD COLUMN IF NOT EXISTS extraction_status varchar(32) DEFAULT 'PENDING';

DO $$
DECLARE
  duplicate_identity text;
  discriminator_generated "char";
  discriminator_type text;
  discriminator_expression text;
  expected_discriminator_expression text;
  existing_constraint record;
BEGIN
  SELECT a.attgenerated, format_type(a.atttypid, a.atttypmod), pg_get_expr(d.adbin, d.adrelid)
    INTO discriminator_generated, discriminator_type, discriminator_expression
  FROM pg_attribute a
  LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
  WHERE a.attrelid = 'public.policy_documents'::regclass
    AND a.attname = 'related_wording_document_type'
    AND NOT a.attisdropped;

  IF discriminator_generated IS NULL THEN
    RAISE EXCEPTION 'Cannot continue: public.policy_documents.related_wording_document_type is missing';
  END IF;
  expected_discriminator_expression := regexp_replace(
    'CASE WHEN (related_wording_document_id IS NULL) THEN NULL::character varying(32) ELSE ''POLICY_WORDING''::character varying(32) END',
    '\s+', '', 'g'
  );
  IF discriminator_generated <> 's'
     OR discriminator_type <> 'character varying(32)'
     OR regexp_replace(discriminator_expression, '\s+', '', 'g') <> expected_discriminator_expression
  THEN
    RAISE EXCEPTION 'Cannot continue: public.policy_documents.related_wording_document_type has an incompatible definition; expected stored generated CASE discriminator, found generated=%, type=%, expression=%', discriminator_generated, discriminator_type, discriminator_expression;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.policy_documents
    WHERE document_type IS NULL
       OR document_type NOT IN ('POLICY_WORDING', 'CUSTOMER_INFORMATION_SHEET', 'POLICY_SCHEDULE')
  ) THEN
    RAISE EXCEPTION 'Cannot add document type constraint: public.policy_documents contains an invalid document_type';
  END IF;

  SELECT format('document_type=%s, source_filename=%s', document_type, source_filename)
    INTO duplicate_identity
  FROM public.policy_documents
  WHERE document_type IS NOT NULL AND source_filename IS NOT NULL
  GROUP BY document_type, source_filename
  HAVING COUNT(*) > 1
  LIMIT 1;
  IF duplicate_identity IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot create source identity index: duplicate (%) exists in public.policy_documents', duplicate_identity;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.policy_documents p
    LEFT JOIN public.policy_documents wording
      ON wording.id = p.related_wording_document_id
    WHERE p.related_wording_document_id IS NOT NULL
      AND (
        p.document_type <> 'CUSTOMER_INFORMATION_SHEET'
        OR p.related_wording_document_id = p.id
        OR wording.id IS NULL
        OR wording.document_type <> 'POLICY_WORDING'
      )
  ) THEN
    RAISE EXCEPTION 'Cannot add CIS relationship constraints: public.policy_documents contains an invalid related_wording_document_id value';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'policy_documents_related_wording_document_id_fkey'
      AND conrelid = 'public.policy_documents'::regclass
  ) THEN
    ALTER TABLE public.policy_documents
      ADD CONSTRAINT policy_documents_related_wording_document_id_fkey
      FOREIGN KEY (related_wording_document_id)
      REFERENCES public.policy_documents(id);
  ELSE
    SELECT con.contype, con.conrelid, con.confrelid, con.conkey::smallint[] AS conkey, con.confkey::smallint[] AS confkey, con.convalidated
      INTO existing_constraint
    FROM pg_constraint con
    WHERE con.conname = 'policy_documents_related_wording_document_id_fkey'
      AND con.conrelid = 'public.policy_documents'::regclass;
    IF existing_constraint.contype <> 'f'
       OR existing_constraint.conrelid <> 'public.policy_documents'::regclass
       OR existing_constraint.confrelid <> 'public.policy_documents'::regclass
       OR existing_constraint.conkey <> ARRAY[(SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'related_wording_document_id')]
       OR existing_constraint.confkey <> ARRAY[(SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'id')]
       OR NOT existing_constraint.convalidated
    THEN
      RAISE EXCEPTION 'Incompatible constraint public.policy_documents_related_wording_document_id_fkey exists on public.policy_documents';
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'policy_documents_id_document_type_key'
      AND conrelid = 'public.policy_documents'::regclass
  ) THEN
    ALTER TABLE public.policy_documents
      ADD CONSTRAINT policy_documents_id_document_type_key UNIQUE (id, document_type);
  ELSE
    SELECT con.contype, con.conrelid, con.conkey::smallint[] AS conkey, con.convalidated
      INTO existing_constraint
    FROM pg_constraint con
    WHERE con.conname = 'policy_documents_id_document_type_key'
      AND con.conrelid = 'public.policy_documents'::regclass;
    IF existing_constraint.contype <> 'u'
       OR existing_constraint.conrelid <> 'public.policy_documents'::regclass
       OR existing_constraint.conkey <> ARRAY[
         (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'id'),
         (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'document_type')]
       OR NOT existing_constraint.convalidated
    THEN
      RAISE EXCEPTION 'Incompatible constraint public.policy_documents_id_document_type_key exists on public.policy_documents';
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'policy_documents_related_wording_type_fkey'
      AND conrelid = 'public.policy_documents'::regclass
  ) THEN
    ALTER TABLE public.policy_documents
      ADD CONSTRAINT policy_documents_related_wording_type_fkey
      FOREIGN KEY (related_wording_document_id, related_wording_document_type)
      REFERENCES public.policy_documents(id, document_type);
  ELSE
    SELECT con.contype, con.conrelid, con.confrelid, con.conkey::smallint[] AS conkey, con.confkey::smallint[] AS confkey, con.convalidated
      INTO existing_constraint
    FROM pg_constraint con
    WHERE con.conname = 'policy_documents_related_wording_type_fkey'
      AND con.conrelid = 'public.policy_documents'::regclass;
    IF existing_constraint.contype <> 'f'
       OR existing_constraint.conrelid <> 'public.policy_documents'::regclass
       OR existing_constraint.confrelid <> 'public.policy_documents'::regclass
       OR existing_constraint.conkey <> ARRAY[
         (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'related_wording_document_id'),
         (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'related_wording_document_type')]
       OR existing_constraint.confkey <> ARRAY[
         (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'id'),
         (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'document_type')]
       OR NOT existing_constraint.convalidated
    THEN
      RAISE EXCEPTION 'Incompatible constraint public.policy_documents_related_wording_type_fkey exists on public.policy_documents';
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'policy_documents_document_type_check'
      AND conrelid = 'public.policy_documents'::regclass
  ) THEN
    ALTER TABLE public.policy_documents ADD CONSTRAINT policy_documents_document_type_check
      CHECK (document_type IN ('POLICY_WORDING', 'CUSTOMER_INFORMATION_SHEET', 'POLICY_SCHEDULE'));
  ELSE
    SELECT con.oid, con.contype, con.conrelid, con.convalidated
      INTO existing_constraint
    FROM pg_constraint con
    WHERE con.conname = 'policy_documents_document_type_check'
      AND con.conrelid = 'public.policy_documents'::regclass;
    IF existing_constraint.contype <> 'c'
       OR existing_constraint.conrelid <> 'public.policy_documents'::regclass
       OR NOT existing_constraint.convalidated
       OR regexp_replace(pg_get_constraintdef(existing_constraint.oid), '\s+', '', 'g') <>
          'CHECK(((document_type)::text=ANY((ARRAY[''POLICY_WORDING''::charactervarying,''CUSTOMER_INFORMATION_SHEET''::charactervarying,''POLICY_SCHEDULE''::charactervarying])::text[])))'
    THEN
      RAISE EXCEPTION 'Incompatible constraint public.policy_documents_document_type_check exists on public.policy_documents';
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'policy_documents_cis_relationship_check'
      AND conrelid = 'public.policy_documents'::regclass
  ) THEN
    ALTER TABLE public.policy_documents ADD CONSTRAINT policy_documents_cis_relationship_check
      CHECK (document_type <> 'CUSTOMER_INFORMATION_SHEET'
             OR related_wording_document_id IS NULL
             OR related_wording_document_id <> id);
  ELSE
    SELECT con.oid, con.contype, con.conrelid, con.convalidated
      INTO existing_constraint
    FROM pg_constraint con
    WHERE con.conname = 'policy_documents_cis_relationship_check'
      AND con.conrelid = 'public.policy_documents'::regclass;
    IF existing_constraint.contype <> 'c'
       OR existing_constraint.conrelid <> 'public.policy_documents'::regclass
       OR NOT existing_constraint.convalidated
       OR regexp_replace(pg_get_constraintdef(existing_constraint.oid), '\s+', '', 'g') <>
          'CHECK((((document_type)::text<>''CUSTOMER_INFORMATION_SHEET''::text)OR(related_wording_document_idISNULL)OR(related_wording_document_id<>id)))'
    THEN
      RAISE EXCEPTION 'Incompatible constraint public.policy_documents_cis_relationship_check exists on public.policy_documents';
    END IF;
  END IF;
END
$$;

DO $$
DECLARE
  index_record record;
  expected_key smallint[];
  normalized_predicate text;
BEGIN
  SELECT i.indisunique, i.indnkeyatts, i.indnatts, i.indkey::smallint[], am.amname,
         pg_get_expr(i.indpred, i.indrelid)
    INTO index_record
  FROM pg_index i
  JOIN pg_class c ON c.oid = i.indexrelid
  JOIN pg_am am ON am.oid = c.relam
  WHERE i.indrelid = 'public.policy_documents'::regclass
    AND c.relname = 'policy_documents_source_identity_idx';
  expected_key := ARRAY[
    (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'document_type'),
    (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'source_filename')];
  IF FOUND THEN
    normalized_predicate := regexp_replace(COALESCE(index_record.pg_get_expr, ''), '\s+', '', 'g');
    IF NOT index_record.indisunique OR index_record.indnkeyatts <> 2 OR index_record.indnatts <> 2
       OR index_record.indkey[0] <> expected_key[1]
       OR index_record.indkey[1] <> expected_key[2]
       OR index_record.amname <> 'btree'
       OR normalized_predicate <> '(source_filenameISNOTNULL)'
    THEN
      RAISE EXCEPTION 'Incompatible index public.policy_documents_source_identity_idx exists';
    END IF;
  ELSE
    CREATE UNIQUE INDEX policy_documents_source_identity_idx
      ON public.policy_documents (document_type, source_filename)
      WHERE source_filename IS NOT NULL;
  END IF;

  SELECT i.indisunique, i.indnkeyatts, i.indnatts, i.indkey::smallint[], am.amname,
         pg_get_expr(i.indpred, i.indrelid)
    INTO index_record
  FROM pg_index i
  JOIN pg_class c ON c.oid = i.indexrelid
  JOIN pg_am am ON am.oid = c.relam
  WHERE i.indrelid = 'public.policy_documents'::regclass
    AND c.relname = 'policy_documents_product_scope_idx';
  expected_key := ARRAY[
    (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'insurer'),
    (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'product'),
    (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'product_variant'),
    (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'uin'),
    (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'document_type')];
  IF FOUND THEN
    IF index_record.indisunique OR index_record.indnkeyatts <> 5 OR index_record.indnatts <> 5
       OR index_record.indkey[0] <> expected_key[1]
       OR index_record.indkey[1] <> expected_key[2]
       OR index_record.indkey[2] <> expected_key[3]
       OR index_record.indkey[3] <> expected_key[4]
       OR index_record.indkey[4] <> expected_key[5]
       OR index_record.amname <> 'btree'
       OR index_record.pg_get_expr IS NOT NULL
    THEN
      RAISE EXCEPTION 'Incompatible index public.policy_documents_product_scope_idx exists';
    END IF;
  ELSE
    CREATE INDEX policy_documents_product_scope_idx
      ON public.policy_documents (insurer, product, product_variant, uin, document_type);
  END IF;

  SELECT i.indisunique, i.indnkeyatts, i.indnatts, i.indkey::smallint[], am.amname,
         pg_get_expr(i.indpred, i.indrelid)
    INTO index_record
  FROM pg_index i
  JOIN pg_class c ON c.oid = i.indexrelid
  JOIN pg_am am ON am.oid = c.relam
  WHERE i.indrelid = 'public.policy_documents'::regclass
    AND c.relname = 'policy_documents_related_wording_idx';
  expected_key := ARRAY[(SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'related_wording_document_id')];
  IF FOUND THEN
    normalized_predicate := regexp_replace(COALESCE(index_record.pg_get_expr, ''), '\s+', '', 'g');
    IF index_record.indisunique OR index_record.indnkeyatts <> 1 OR index_record.indnatts <> 1
       OR index_record.indkey[0] <> expected_key[1]
       OR index_record.amname <> 'btree'
       OR normalized_predicate <> '(related_wording_document_idISNOTNULL)'
    THEN
      RAISE EXCEPTION 'Incompatible index public.policy_documents_related_wording_idx exists';
    END IF;
  ELSE
    CREATE INDEX policy_documents_related_wording_idx
      ON public.policy_documents (related_wording_document_id)
      WHERE related_wording_document_id IS NOT NULL;
  END IF;
END
$$;

-- The composite FK above is the authoritative, concurrency-safe discriminator. This
-- trigger provides clearer errors and validates the source row;
-- it does not replace either foreign key.
CREATE OR REPLACE FUNCTION public.validate_policy_document_relationship()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  referenced_type varchar(32);
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.document_type = 'POLICY_WORDING'
     AND NEW.document_type IS DISTINCT FROM 'POLICY_WORDING'
  THEN
    IF EXISTS (
       SELECT 1
       FROM public.policy_documents cis
       WHERE cis.related_wording_document_id = NEW.id
         AND cis.document_type = 'CUSTOMER_INFORMATION_SHEET'
    ) THEN
      RAISE EXCEPTION 'Cannot change document % from POLICY_WORDING while CIS documents reference it', NEW.id;
    END IF;
  END IF;

  IF NEW.related_wording_document_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.document_type <> 'CUSTOMER_INFORMATION_SHEET' THEN
    RAISE EXCEPTION 'Only CUSTOMER_INFORMATION_SHEET rows may reference a wording document';
  END IF;

  SELECT document_type INTO referenced_type
  FROM public.policy_documents
  WHERE id = NEW.related_wording_document_id;

  IF referenced_type IS DISTINCT FROM 'POLICY_WORDING' THEN
    RAISE EXCEPTION 'related_wording_document_id % must reference a POLICY_WORDING document', NEW.related_wording_document_id;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  trigger_record record;
  expected_trigger_columns smallint[];
  actual_trigger_columns smallint[];
BEGIN
  expected_trigger_columns := ARRAY[
    (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'document_type'),
    (SELECT attnum::smallint FROM pg_attribute WHERE attrelid = 'public.policy_documents'::regclass AND attname = 'related_wording_document_id')];

  SELECT t.tgtype, t.tgenabled, t.tgattr::smallint[], p.proname, pn.nspname
    INTO trigger_record
  FROM pg_trigger t
  JOIN pg_proc p ON p.oid = t.tgfoid
  JOIN pg_namespace pn ON pn.oid = p.pronamespace
  WHERE t.tgname = 'policy_documents_relationship_type_trigger'
    AND t.tgrelid = 'public.policy_documents'::regclass
    AND NOT t.tgisinternal;

  IF FOUND THEN
    -- tgattr is an int2vector. Casting it directly to smallint[] can retain its
    -- zero-based lower bound, while ARRAY[...] is one-based; PostgreSQL then
    -- considers otherwise identical arrays unequal. Rebuild the actual values
    -- with array_agg so both arrays have the same canonical bounds.
    SELECT array_agg(column_number ORDER BY ordinal)
      INTO actual_trigger_columns
    FROM unnest(trigger_record.tgattr::smallint[]) WITH ORDINALITY AS columns(column_number, ordinal);
    IF trigger_record.tgtype <> 23
       OR trigger_record.tgenabled <> 'O'
       OR actual_trigger_columns IS DISTINCT FROM expected_trigger_columns
       OR trigger_record.proname <> 'validate_policy_document_relationship'
       OR trigger_record.nspname <> 'public'
    THEN
      RAISE EXCEPTION 'Incompatible trigger public.policy_documents_relationship_type_trigger exists';
    END IF;
  ELSE
    CREATE TRIGGER policy_documents_relationship_type_trigger
    BEFORE INSERT OR UPDATE OF document_type, related_wording_document_id
    ON public.policy_documents
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_policy_document_relationship();
  END IF;
END
$$;
