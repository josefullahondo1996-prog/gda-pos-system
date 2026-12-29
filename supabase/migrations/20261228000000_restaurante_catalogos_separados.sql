BEGIN;

-- Keep restaurant carta catalogs and general QR catalogs in the shared table,
-- while giving each one an explicit, enforced product scope.
ALTER TABLE public.catalogos_qr
  ADD COLUMN IF NOT EXISTS tipo_catalogo text NOT NULL DEFAULT 'general';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.catalogos_qr'::regclass
      AND conname = 'catalogos_qr_tipo_catalogo_check'
  ) THEN
    ALTER TABLE public.catalogos_qr
      ADD CONSTRAINT catalogos_qr_tipo_catalogo_check
      CHECK (tipo_catalogo IN ('general', 'restaurante'));
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS catalogos_qr_empresa_tipo_creado_idx
  ON public.catalogos_qr (empresa_id, tipo_catalogo, creado_en DESC);

-- Preserve the restaurant catalog already selected in company settings.
UPDATE public.catalogos_qr c
SET tipo_catalogo = 'restaurante'
WHERE EXISTS (
  SELECT 1
  FROM public.empresas e
  WHERE e.id = c.empresa_id
    AND e.configuracion #>> '{ajustes,restaurant_catalogo_qr_id}' = c.id::text
);

-- Existing restaurant table QR records also identify their parent catalog.
DO $$
BEGIN
  IF to_regclass('public.catalogos_qr_mesas') IS NOT NULL THEN
    EXECUTE $sql$
      UPDATE public.catalogos_qr c
      SET tipo_catalogo = 'restaurante'
      WHERE EXISTS (
        SELECT 1 FROM public.catalogos_qr_mesas m WHERE m.catalogo_id = c.id
      )
    $sql$;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.producto_es_gastronomico_qr(p_datos jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT CASE
    WHEN coalesce(p_datos, '{}'::jsonb) ? 'gastronomia_catalogo'
      THEN coalesce(p_datos, '{}'::jsonb)->'gastronomia_catalogo' = 'true'::jsonb
    ELSE coalesce(p_datos, '{}'::jsonb)->>'gastronomia_configurada' = 'true'
      OR coalesce(p_datos, '{}'::jsonb)->'es_pizza' = 'true'::jsonb
      OR coalesce(p_datos, '{}'::jsonb) ? 'gastronomia_enviar_cocina'
      OR coalesce(p_datos, '{}'::jsonb) ? 'gastronomia_permitir_notas'
      OR coalesce(p_datos, '{}'::jsonb) ? 'gastronomia_canales'
      OR nullif(btrim(coalesce(p_datos, '{}'::jsonb)->>'gastronomia_estacion_id'), '') IS NOT NULL
      OR nullif(btrim(coalesce(p_datos, '{}'::jsonb)->>'gastronomia_etiqueta_cocina'), '') IS NOT NULL
  END
$$;

CREATE OR REPLACE FUNCTION public.producto_catalogo_qr_permitido(p_tipo text, p_datos jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT CASE
    WHEN p_tipo = 'restaurante' THEN
      public.producto_es_gastronomico_qr(p_datos)
      AND coalesce(p_datos->'gastronomia_visible_pos', 'true'::jsonb) <> 'false'::jsonb
    ELSE NOT public.producto_es_gastronomico_qr(p_datos)
  END
$$;

REVOKE ALL ON FUNCTION public.producto_es_gastronomico_qr(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.producto_catalogo_qr_permitido(text, jsonb) FROM PUBLIC, anon, authenticated;

-- Preserve the installed RPC bodies, stock handling, pizza pricing, grants,
-- and order behavior. Add only the catalog/product-scope predicate to both
-- the public product listing and the submitted order validation.
DO $$
DECLARE
  v_function regprocedure;
  v_definition text;
  v_filtered_definition text;
  v_filter_pattern constant text := 'AND coalesce\(p\.activo, true\) = true';
  v_filter_replacement constant text := 'AND coalesce(p.activo, true) = true AND public.producto_catalogo_qr_permitido(c.tipo_catalogo, p.datos_adicionales)';
BEGIN
  FOREACH v_function IN ARRAY ARRAY[
    'public.obtener_catalogo_qr_publico(uuid)'::regprocedure,
    'public.crear_pedido_catalogo_qr_publico(uuid,text,text,jsonb,text)'::regprocedure
  ] LOOP
    v_definition := pg_get_functiondef(v_function);
    v_filtered_definition := regexp_replace(v_definition, v_filter_pattern, v_filter_replacement, 'g');
    IF v_filtered_definition = v_definition THEN
      RAISE EXCEPTION 'No se aplicó el alcance de productos al RPC %; revisar su definición actual antes de migrar.', v_function;
    END IF;
    EXECUTE v_filtered_definition;
  END LOOP;
END;
$$;

COMMENT ON COLUMN public.catalogos_qr.tipo_catalogo IS
  'Separa las cartas gastronómicas de los catálogos QR generales.';

COMMIT;
