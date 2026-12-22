BEGIN;

-- Store the product-level kitchen routing fields in the existing metadata column.
ALTER TABLE public.productos
  ADD COLUMN IF NOT EXISTS datos_adicionales jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.productos.datos_adicionales IS
  'Optional product metadata including restaurant kitchen routing, labels, extra images, and custom product fields.';

CREATE OR REPLACE FUNCTION public.restaurante_distribuir_estaciones(p_id uuid, p_reiniciar boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=pg_catalog, public, pg_temp
AS $$
DECLARE
  p public.pedidos%rowtype;
  estaciones jsonb;
  item jsonb;
  item_cocina jsonb;
  est jsonb;
  categoria text;
  datos_producto jsonb;
  estacion_producto text;
  etiqueta_cocina text;
  eid text;
  nombre text;
  fase text;
  items_enviados integer := 0;
  items_omitidos integer := 0;
  flag_anterior text;
BEGIN
  SELECT * INTO p FROM public.pedidos WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF p.estado NOT IN ('pendiente','en_preparacion','completado')
    OR (p.origen='catalogo_qr_mesa' OR
      (p.origen='catalogo_qr' AND coalesce(to_jsonb(p)->>'delivery_tipo','') IN ('delivery','retiro'))) IS NOT TRUE
    OR NOT EXISTS (SELECT 1 FROM public.empresas e WHERE e.id=p.empresa_id
      AND e.configuracion #>> '{ajustes,enable_table_qr_orders}' = 'true') THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.pedidos_qr_ventas WHERE pedido_id=p.id) THEN RETURN; END IF;
  IF NOT p_reiniciar AND EXISTS (SELECT 1 FROM public.pedidos_cocina_estaciones WHERE pedido_id=p.id) THEN RETURN; END IF;
  SELECT coalesce(configuracion #> '{ajustes,restaurante_estaciones}', '[]'::jsonb)
    INTO estaciones FROM public.empresas WHERE id=p.empresa_id;
  IF jsonb_typeof(estaciones) IS DISTINCT FROM 'array' THEN estaciones:='[]'::jsonb; END IF;
  IF p_reiniciar THEN
    INSERT INTO public.pedidos_cocina_estaciones_eventos(pedido_id,empresa_id,estacion_id,estado,detalle,usuario_id)
      SELECT pedido_id,empresa_id,estacion_id,'redistribuido',jsonb_build_object('estado',estado,'items',items),auth.uid()
      FROM public.pedidos_cocina_estaciones WHERE pedido_id=p.id;
    DELETE FROM public.pedidos_cocina_estaciones WHERE pedido_id=p.id;
  END IF;
  fase:=CASE WHEN p_reiniciar THEN 'pendiente' ELSE p.estado END;
  FOR item IN SELECT value FROM jsonb_array_elements(coalesce(p.items,'[]'::jsonb)) LOOP
    categoria:=NULL;
    datos_producto:='{}'::jsonb;
    SELECT pr.categoria, coalesce(to_jsonb(pr)->'datos_adicionales','{}'::jsonb)
      INTO categoria, datos_producto
      FROM public.productos pr
      WHERE pr.id::text=item->>'producto_id' AND pr.empresa_id=p.empresa_id;
    datos_producto:=coalesce(datos_producto,'{}'::jsonb);

    -- Existing products default to kitchen enabled; explicitly disabled products stay out of KDS.
    IF lower(coalesce(datos_producto->>'gastronomia_enviar_cocina','true')) IN ('false','0','off','no') THEN
      items_omitidos:=items_omitidos+1;
      CONTINUE;
    END IF;

    estacion_producto:=nullif(btrim(coalesce(datos_producto->>'gastronomia_estacion_id','')),'');
    etiqueta_cocina:=nullif(btrim(coalesce(datos_producto->>'gastronomia_etiqueta_cocina','')),'');
    est:=NULL;
    SELECT e.value INTO est
      FROM jsonb_array_elements(estaciones) e(value)
      WHERE nullif(e.value->>'id','') IS NOT NULL
        AND ((estacion_producto IS NOT NULL AND e.value->>'id'=estacion_producto)
          OR coalesce(e.value->'categorias','[]'::jsonb) ? coalesce(categoria,''))
        AND (nullif(e.value->>'ubicacion_id','') IS NULL
          OR e.value->>'ubicacion_id'=to_jsonb(p)->>'ubicacion_id')
      ORDER BY CASE WHEN estacion_producto IS NOT NULL AND e.value->>'id'=estacion_producto THEN 1 ELSE 0 END DESC,
        (nullif(e.value->>'ubicacion_id','') IS NOT NULL) DESC,
        e.value->>'id'
      LIMIT 1;
    eid:=coalesce(est->>'id','sin_asignar');
    nombre:=coalesce(nullif(est->>'nombre',''),'Sin estación asignada');
    item_cocina:=item || jsonb_build_object('etiqueta_cocina',etiqueta_cocina);
    INSERT INTO public.pedidos_cocina_estaciones(pedido_id,empresa_id,estacion_id,estacion_nombre,items,estado)
      VALUES(p.id,p.empresa_id,eid,nombre,jsonb_build_array(item_cocina),fase)
      ON CONFLICT(pedido_id,estacion_id) DO UPDATE
        SET items=pedidos_cocina_estaciones.items || excluded.items;
    items_enviados:=items_enviados+1;
  END LOOP;

  -- A QR order made only of products configured to skip the kitchen is ready immediately.
  IF items_enviados=0 AND items_omitidos>0 AND p.estado IN ('pendiente','en_preparacion') THEN
    flag_anterior:=current_setting('pypos.cocina_estacion_rpc',true);
    PERFORM set_config('pypos.cocina_estacion_rpc','on',true);
    UPDATE public.pedidos SET estado='completado',actualizado_en=now()
      WHERE id=p.id AND estado IN ('pendiente','en_preparacion');
    PERFORM set_config('pypos.cocina_estacion_rpc',coalesce(flag_anterior,''),true);
    IF p.delivery_tipo='delivery' AND p.delivery_estado IN ('recibido','preparando','asignado') THEN
      UPDATE public.pedidos SET delivery_estado='listo',delivery_actualizado_en=now() WHERE id=p.id;
    ELSIF p.origen='catalogo_qr' AND p.delivery_tipo='retiro' AND p.delivery_estado IN ('recibido','preparando','asignado') THEN
      UPDATE public.pedidos SET delivery_estado='listo',delivery_actualizado_en=now() WHERE id=p.id;
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.restaurante_distribuir_estaciones(uuid,boolean) FROM PUBLIC, anon, authenticated;

COMMIT;
