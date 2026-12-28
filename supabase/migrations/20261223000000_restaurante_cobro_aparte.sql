-- Cobro de líneas completas de comandas de una mesa.
-- Requiere las migraciones de cuentas QR, edición de pedidos y estaciones de restaurante.
-- La venta, el saldo de la mesa y el vínculo se guardan en una transacción.
BEGIN;
CREATE OR REPLACE FUNCTION public.registrar_venta_pedidos_qr_aparte(
  p_seleccion jsonb, p_venta jsonb, p_items jsonb, p_ubicacion_id uuid DEFAULT NULL
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  p public.pedidos%rowtype;
  entrada jsonb; linea jsonb; item jsonb; elegidos jsonb; restantes jsonb;
  indices integer[]; indice integer; ids uuid[] := ARRAY[]::uuid[];
  empresa uuid; mesa uuid; ubicacion uuid; hijo uuid; venta text;
  total numeric := 0; subtotal numeric; resto numeric; suma_original numeric;
  venta_items jsonb; seleccion_items jsonb;
BEGIN
  IF auth.uid() IS NULL OR jsonb_typeof(p_seleccion) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_seleccion)=0 OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
    OR p_venta IS NULL THEN RAISE EXCEPTION 'COBRO_APARTE_DATOS_INVALIDOS'; END IF;
  FOR entrada IN SELECT value FROM jsonb_array_elements(p_seleccion) LOOP
    IF jsonb_typeof(entrada->'lineas') IS DISTINCT FROM 'array'
      OR jsonb_array_length(entrada->'lineas')=0 THEN RAISE EXCEPTION 'COBRO_APARTE_DATOS_INVALIDOS'; END IF;
    ids := array_append(ids,(entrada->>'pedido_id')::uuid);
  END LOOP;
  IF array_position(ids,NULL) IS NOT NULL OR cardinality(ids) <> (SELECT count(DISTINCT id) FROM unnest(ids) AS t(id))
    THEN RAISE EXCEPTION 'COBRO_APARTE_DATOS_INVALIDOS'; END IF;
  PERFORM 1 FROM public.pedidos WHERE id=ANY(ids) ORDER BY id FOR UPDATE;
  IF (SELECT count(*) FROM public.pedidos WHERE id=ANY(ids)) <> cardinality(ids)
    THEN RAISE EXCEPTION 'PEDIDO_QR_NO_ENCONTRADO'; END IF;
  SELECT empresa_id,mesa_id,ubicacion_id INTO empresa,mesa,ubicacion FROM public.pedidos WHERE id=ids[1];
  IF mesa IS NULL OR EXISTS (SELECT 1 FROM public.pedidos q WHERE q.id=ANY(ids)
    AND (q.empresa_id IS DISTINCT FROM empresa OR q.mesa_id IS DISTINCT FROM mesa
      OR q.ubicacion_id IS DISTINCT FROM ubicacion OR q.origen <> 'catalogo_qr_mesa' OR q.estado <> 'completado'))
    OR EXISTS (SELECT 1 FROM public.pedidos_qr_ventas WHERE pedido_id=ANY(ids))
    THEN RAISE EXCEPTION 'PEDIDO_QR_CUENTA_NO_LISTA'; END IF;
  PERFORM 1 FROM public.catalogos_qr_mesas WHERE id=mesa FOR UPDATE;
  IF NOT EXISTS (SELECT 1 FROM public.usuarios u WHERE u.auth_user_id=auth.uid()
    AND u.empresa_id=empresa AND u.activo IS TRUE AND u.permitir_acceso IS TRUE)
    OR p_venta->>'empresa_id' IS DISTINCT FROM empresa::text
    THEN RAISE EXCEPTION 'USUARIO_SIN_ACCESO_A_PEDIDO_QR'; END IF;
  IF (ubicacion IS NOT NULL AND p_ubicacion_id IS DISTINCT FROM ubicacion)
    OR coalesce(p_venta->>'estado_pago','') NOT IN ('Pagado','Credito','Pago Parcial')
    OR coalesce((p_venta->>'descuento')::numeric,0) <> 0
    OR coalesce((p_venta->>'cargo_embalaje')::numeric,0) <> 0
    THEN RAISE EXCEPTION 'COBRO_APARTE_DATOS_INVALIDOS'; END IF;
  seleccion_items := '[]'::jsonb;
  FOR entrada IN SELECT value FROM jsonb_array_elements(p_seleccion) LOOP
    SELECT * INTO p FROM public.pedidos WHERE id=(entrada->>'pedido_id')::uuid;
    indices := ARRAY[]::integer[];
    subtotal := 0;
    FOR linea IN SELECT value FROM jsonb_array_elements(entrada->'lineas') LOOP
      indice := (linea->>'indice')::integer;
      IF indice IS NULL OR indice < 0 OR indice >= jsonb_array_length(p.items)
        OR indice=ANY(indices) THEN RAISE EXCEPTION 'COBRO_APARTE_DATOS_INVALIDOS'; END IF;
      item := p.items->indice;
      IF item IS DISTINCT FROM linea->'item' THEN RAISE EXCEPTION 'PEDIDO_QR_CUENTA_CAMBIO'; END IF;
      indices := array_append(indices,indice);
      subtotal := subtotal + coalesce((item->>'subtotal')::numeric,
        (item->>'cantidad')::numeric * (item->>'precio_unitario')::numeric);
      seleccion_items := seleccion_items || jsonb_build_array(item);
    END LOOP;
    SELECT coalesce(sum(coalesce((i.value->>'subtotal')::numeric,
      (i.value->>'cantidad')::numeric * (i.value->>'precio_unitario')::numeric)),0)
      INTO suma_original FROM jsonb_array_elements(p.items) i;
    IF abs(suma_original-p.total)>0.01 THEN RAISE EXCEPTION 'PEDIDO_QR_CUENTA_CAMBIO'; END IF;
    total := total + subtotal;
  END LOOP;
  IF p_venta->>'total' IS NULL OR abs((p_venta->>'total')::numeric-total)>0.01
    THEN RAISE EXCEPTION 'PEDIDO_QR_TOTAL_MODIFICADO'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('producto_id',q.id,'cantidad',q.cantidad,'importe',q.importe) ORDER BY q.id),'[]'::jsonb)
    INTO venta_items FROM (
      SELECT i->>'producto_id' id,sum((i->>'cantidad')::numeric) cantidad,
        sum(coalesce((i->>'subtotal')::numeric,(i->>'cantidad')::numeric*(i->>'precio_unitario')::numeric)) importe
      FROM jsonb_array_elements(p_items) i GROUP BY i->>'producto_id') q;
  SELECT coalesce(jsonb_agg(jsonb_build_object('producto_id',q.id,'cantidad',q.cantidad,'importe',q.importe) ORDER BY q.id),'[]'::jsonb)
    INTO seleccion_items FROM (
      SELECT i->>'producto_id' id,sum((i->>'cantidad')::numeric) cantidad,
        sum(coalesce((i->>'subtotal')::numeric,(i->>'cantidad')::numeric*(i->>'precio_unitario')::numeric)) importe
      FROM jsonb_array_elements(seleccion_items) i GROUP BY i->>'producto_id') q;
  IF venta_items IS DISTINCT FROM seleccion_items THEN RAISE EXCEPTION 'PEDIDO_QR_ITEMS_MODIFICADOS'; END IF;
  venta := public.registrar_venta(p_venta,p_items,p_ubicacion_id)::text;
  FOR entrada IN SELECT value FROM jsonb_array_elements(p_seleccion) LOOP
    SELECT * INTO p FROM public.pedidos WHERE id=(entrada->>'pedido_id')::uuid;
    SELECT array_agg((l.value->>'indice')::integer) INTO indices FROM jsonb_array_elements(entrada->'lineas') l;
    IF cardinality(indices)=jsonb_array_length(p.items) THEN
      hijo := p.id;
    ELSE
      elegidos := '[]'::jsonb; restantes := '[]'::jsonb; subtotal := 0; resto := 0;
      FOR indice IN 0..jsonb_array_length(p.items)-1 LOOP
        item := p.items->indice;
        IF indice=ANY(indices) THEN
          elegidos := elegidos || jsonb_build_array(item);
          subtotal := subtotal + coalesce((item->>'subtotal')::numeric,(item->>'cantidad')::numeric*(item->>'precio_unitario')::numeric);
        ELSE
          restantes := restantes || jsonb_build_array(item);
          resto := resto + coalesce((item->>'subtotal')::numeric,(item->>'cantidad')::numeric*(item->>'precio_unitario')::numeric);
        END IF;
      END LOOP;
      INSERT INTO public.pedidos(empresa_id,numero_pedido,cliente_nombre,cliente_telefono,estado,items,total,nota,ubicacion_id,origen,mesa_id,mesa_nombre)
        VALUES(p.empresa_id,'PAR-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,16)),
          p.cliente_nombre,p.cliente_telefono,'completado',elegidos,subtotal,p.nota,p.ubicacion_id,p.origen,p.mesa_id,p.mesa_nombre)
        RETURNING id INTO hijo;
      INSERT INTO public.pedidos_qr_cambios(pedido_id,empresa_id,usuario_id,motivo,items_anteriores,total_anterior,nota_anterior,items_nuevos,total_nuevo,nota_nueva)
        VALUES(p.id,p.empresa_id,auth.uid(),'Cobro aparte · venta ' || venta,p.items,p.total,p.nota,restantes,resto,p.nota);
      UPDATE public.pedidos SET items=restantes,total=resto,actualizado_en=now() WHERE id=p.id;
      -- La comanda restante ya estaba preparada. Conserva ese estado por estación.
      IF to_regclass('public.pedidos_cocina_estaciones') IS NOT NULL THEN
        UPDATE public.pedidos_cocina_estaciones SET estado='completado',actualizado_en=now() WHERE pedido_id=p.id;
      END IF;
    END IF;
    INSERT INTO public.pedidos_qr_ventas(pedido_id,empresa_id,venta_id,estado_pago)
      VALUES(hijo,empresa,venta,p_venta->>'estado_pago');
  END LOOP;
  RETURN venta;
END $$;
REVOKE ALL ON FUNCTION public.registrar_venta_pedidos_qr_aparte(jsonb,jsonb,jsonb,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_venta_pedidos_qr_aparte(jsonb,jsonb,jsonb,uuid) TO authenticated;
COMMIT;

