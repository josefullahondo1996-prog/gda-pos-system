-- Requiere pedidos QR, cobro y migration_restaurante_cocina_estaciones.sql.
BEGIN;
CREATE TABLE IF NOT EXISTS public.restaurante_grupos_mesas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  ubicacion_id uuid REFERENCES public.ubicaciones_comerciales(id) ON DELETE RESTRICT,
  nombre text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 1 AND 60),
  descripcion text NOT NULL DEFAULT '' CHECK (length(descripcion)<=500),
  orden integer NOT NULL DEFAULT 0 CHECK (orden>=0),
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS restaurante_grupos_mesas_empresa_idx ON public.restaurante_grupos_mesas(empresa_id);
ALTER TABLE public.restaurante_grupos_mesas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS restaurante_grupos_mesas_acceso ON public.restaurante_grupos_mesas;
CREATE POLICY restaurante_grupos_mesas_acceso ON public.restaurante_grupos_mesas
  FOR ALL TO authenticated USING (public.restaurante_puede_operar_cocina(empresa_id))
  WITH CHECK (public.restaurante_puede_operar_cocina(empresa_id));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.restaurante_grupos_mesas TO authenticated;
ALTER TABLE public.catalogos_qr_mesas
  ADD COLUMN IF NOT EXISTS grupo_id uuid REFERENCES public.restaurante_grupos_mesas(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS descripcion text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS orden integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS catalogos_qr_mesas_grupo_idx ON public.catalogos_qr_mesas(grupo_id);

CREATE OR REPLACE FUNCTION public.restaurante_validar_grupo_mesas()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
  IF NEW.ubicacion_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.ubicaciones_comerciales u WHERE u.id=NEW.ubicacion_id AND u.empresa_id=NEW.empresa_id
  ) THEN RAISE EXCEPTION 'GRUPO_UBICACION_INVALIDA'; END IF;
  IF TG_OP='UPDATE' AND NEW.empresa_id IS DISTINCT FROM OLD.empresa_id THEN
    RAISE EXCEPTION 'GRUPO_EMPRESA_INMUTABLE';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS restaurante_validar_grupo_mesas_trg ON public.restaurante_grupos_mesas;
CREATE TRIGGER restaurante_validar_grupo_mesas_trg BEFORE INSERT OR UPDATE ON public.restaurante_grupos_mesas
  FOR EACH ROW EXECUTE PROCEDURE public.restaurante_validar_grupo_mesas();

CREATE OR REPLACE FUNCTION public.restaurante_validar_mesa_grupo()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
  IF NEW.grupo_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.restaurante_grupos_mesas g WHERE g.id=NEW.grupo_id AND g.empresa_id=NEW.empresa_id
  ) THEN RAISE EXCEPTION 'MESA_GRUPO_EMPRESA_INVALIDA'; END IF;
  IF length(NEW.descripcion)>500 OR NEW.orden<0 THEN RAISE EXCEPTION 'MESA_DATOS_INVALIDOS'; END IF;
  IF TG_OP='UPDATE' AND OLD.activo AND NOT NEW.activo AND EXISTS (
    SELECT 1 FROM public.pedidos p WHERE p.mesa_id=OLD.id AND p.empresa_id=OLD.empresa_id
      AND p.estado IN ('pendiente','en_preparacion','completado')
      AND NOT EXISTS (SELECT 1 FROM public.pedidos_qr_ventas v WHERE v.pedido_id=p.id)
  ) THEN RAISE EXCEPTION 'MESA_TIENE_CUENTA_ABIERTA'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS restaurante_validar_mesa_grupo_trg ON public.catalogos_qr_mesas;
CREATE TRIGGER restaurante_validar_mesa_grupo_trg BEFORE INSERT OR UPDATE ON public.catalogos_qr_mesas
  FOR EACH ROW EXECUTE PROCEDURE public.restaurante_validar_mesa_grupo();
REVOKE ALL ON FUNCTION public.restaurante_validar_grupo_mesas(), public.restaurante_validar_mesa_grupo() FROM PUBLIC,anon,authenticated;
COMMIT;
