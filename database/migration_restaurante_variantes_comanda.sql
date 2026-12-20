-- Aplicar después de migration_pizzas_profesional.sql. Permite variantes de un mismo producto.
-- Conserva precios calculados en servidor y valida el stock acumulado por producto.

CREATE OR REPLACE FUNCTION public.crear_pedido_catalogo_qr_publico(
  p_token uuid,
  p_cliente_nombre text,
  p_cliente_telefono text,
  p_items jsonb,
  p_nota text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  c public.catalogos_qr%rowtype;
  v_item jsonb;
  -- El ID puede llegar como UUID o como entero según la versión instalada
  -- del esquema. Se compara como texto y luego se usa el tipo nativo de p.id.
  v_producto_key text;
  v_producto public.productos%rowtype;
  v_stock numeric;
  v_cantidad numeric;
  v_precio numeric;
  v_subtotal numeric;
  v_total numeric := 0;
  v_items jsonb := '[]'::jsonb;
  v_cantidades jsonb := '{}'::jsonb;
  v_cantidad_acumulada numeric;
  v_nombre text;
  v_telefono text;
  v_numero text;
  v_pedido_id uuid;
  v_config_pizza jsonb;
  v_es_pizza boolean;
BEGIN
  v_nombre := btrim(coalesce(p_cliente_nombre, ''));
  v_telefono := btrim(coalesce(p_cliente_telefono, ''));
  IF length(v_nombre) < 2 OR length(v_nombre) > 120 THEN
    RAISE EXCEPTION 'NOMBRE_INVALIDO';
  END IF;
  IF length(regexp_replace(v_telefono, '[^0-9]', '', 'g')) < 8 OR length(v_telefono) > 30 THEN
    RAISE EXCEPTION 'TELEFONO_INVALIDO';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'ITEMS_INVALIDOS';
  END IF;
  IF jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 50 THEN
    RAISE EXCEPTION 'CANTIDAD_DE_ITEMS_INVALIDA';
  END IF;
  IF length(btrim(coalesce(p_nota, ''))) > 500 THEN
    RAISE EXCEPTION 'NOTA_MUY_LARGA';
  END IF;

  SELECT * INTO c
  FROM public.catalogos_qr
  WHERE public_token = p_token AND estado = 'Activo';
  IF NOT FOUND OR (c.expira_el IS NOT NULL AND c.expira_el < current_date) THEN
    RAISE EXCEPTION 'CATALOGO_NO_DISPONIBLE';
  END IF;
  IF c.ubicacion_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.ubicaciones_comerciales uc
    WHERE uc.id = c.ubicacion_id AND uc.empresa_id = c.empresa_id AND uc.activo IS TRUE
  ) THEN
    RAISE EXCEPTION 'SUCURSAL_NO_DISPONIBLE';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    BEGIN
      v_producto_key := btrim(coalesce(v_item->>'producto_id', ''));
      v_cantidad := (v_item->>'cantidad')::numeric;
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'ITEM_INVALIDO';
    END;
    IF v_producto_key = '' OR length(v_producto_key) > 100 THEN
      RAISE EXCEPTION 'ITEM_INVALIDO';
    END IF;
    IF v_cantidad IS NULL OR v_cantidad <= 0 OR v_cantidad::text IN ('NaN', 'Infinity', '-Infinity') THEN
      RAISE EXCEPTION 'CANTIDAD_INVALIDA';
    END IF;
    -- Un producto puede tener varias configuraciones de pizza en la misma comanda.
    v_cantidad_acumulada := coalesce((v_cantidades->>v_producto_key)::numeric, 0) + v_cantidad;
    v_cantidades := jsonb_set(v_cantidades, ARRAY[v_producto_key], to_jsonb(v_cantidad_acumulada));

    SELECT p.* INTO v_producto
    FROM public.productos p
    WHERE p.id::text = v_producto_key
      AND p.empresa_id = c.empresa_id
      AND coalesce(p.activo, true) = true
      AND (cardinality(c.categoria) = 0 OR p.categoria = ANY(c.categoria))
      AND (cardinality(c.marca) = 0 OR p.marca = ANY(c.marca))
      AND (c.precio_min IS NULL OR coalesce(p.precio_venta, 0) >= c.precio_min)
      AND (c.precio_max IS NULL OR coalesce(p.precio_venta, 0) <= c.precio_max);
    IF NOT FOUND THEN
      RAISE EXCEPTION 'PRODUCTO_NO_DISPONIBLE';
    END IF;

    v_config_pizza := coalesce(v_item->'configuracion_pizza', '{}'::jsonb);
    SELECT EXISTS (SELECT 1 FROM public.pizzas z WHERE z.empresa_id=c.empresa_id AND z.producto_id::text=v_producto_key) INTO v_es_pizza;
    IF v_es_pizza AND NOT EXISTS (SELECT 1 FROM public.pizzas z WHERE z.empresa_id=c.empresa_id AND z.producto_id::text=v_producto_key AND z.activo AND z.visible_catalogo) THEN
      RAISE EXCEPTION 'PRODUCTO_NO_DISPONIBLE';
    END IF;
    IF c.ubicacion_id IS NULL THEN
      v_stock := greatest(coalesce(v_producto.stock_actual, 0), 0);
    ELSE
      SELECT ps.cantidad INTO v_stock
      FROM public.producto_stock_ubicacion ps
      WHERE ps.producto_id = v_producto.id
        AND ps.empresa_id = c.empresa_id
        AND ps.ubicacion_id = c.ubicacion_id;
      -- Mantener el mismo respaldo que stockEnSucursal() en PuntoDeVenta.jsx.
      IF NOT FOUND OR coalesce(v_stock, 0) <= 0 THEN
        v_stock := greatest(coalesce(v_producto.stock_actual, 0), 0);
      ELSE
        v_stock := greatest(v_stock, 0);
      END IF;
    END IF;
    IF NOT v_es_pizza AND v_stock < v_cantidad_acumulada THEN
      RAISE EXCEPTION 'STOCK_INSUFICIENTE:%', v_producto.nombre;
    END IF;

    IF v_es_pizza THEN
      v_precio := public.precio_pizza_linea(c.empresa_id,v_producto.id,v_config_pizza);
    ELSE
      IF v_config_pizza <> '{}'::jsonb THEN RAISE EXCEPTION 'CONFIGURACION_PIZZA_INVALIDA'; END IF;
      v_precio := greatest(coalesce(v_producto.precio_venta, 0), 0);
    END IF;
    v_subtotal := round(v_precio * v_cantidad, 2);
    v_total := v_total + v_subtotal;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'producto_id', v_producto.id,
      'nombre', CASE WHEN v_es_pizza THEN v_producto.nombre || ' · ' || coalesce(v_config_pizza->>'presentacion_nombre','Pizza') || CASE WHEN coalesce(v_config_pizza->>'adicionales_nombre','')<>'' THEN ' · ' || left(v_config_pizza->>'adicionales_nombre',300) ELSE '' END || CASE WHEN coalesce(v_config_pizza->>'observaciones','')<>'' THEN ' · Nota: ' || left(v_config_pizza->>'observaciones',300) ELSE '' END ELSE v_producto.nombre END,
      'codigo', coalesce(v_producto.codigo, ''),
      'cantidad', v_cantidad,
      'precio_unitario', v_precio,
      'subtotal', v_subtotal,
      'unidad', coalesce(to_jsonb(v_producto)->>'unidad', ''),
      'configuracion_pizza', v_config_pizza
    ));
  END LOOP;

  v_numero := 'WEB-' || to_char(current_timestamp, 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  INSERT INTO public.pedidos (
    empresa_id, numero_pedido, cliente_nombre, cliente_telefono,
    estado, items, total, nota, ubicacion_id, origen
  ) VALUES (
    c.empresa_id, v_numero, v_nombre, v_telefono,
    'pendiente', v_items, v_total, nullif(btrim(coalesce(p_nota, '')), ''), c.ubicacion_id, 'catalogo_qr'
  ) RETURNING id INTO v_pedido_id;

  RETURN jsonb_build_object('id', v_pedido_id, 'numero_pedido', v_numero, 'total', v_total);
END;
$$;

-- Correcciones con precio de pizza validado en servidor. Requiere la migración de edición de comandas.
CREATE OR REPLACE FUNCTION public.corregir_pedido_qr_mesa_variantes(
  p_pedido_id uuid, p_items jsonb, p_nota text, p_motivo text
) RETURNS numeric
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_pedido public.pedidos%rowtype;
  v_mesa public.catalogos_qr_mesas%rowtype;
  v_catalogo public.catalogos_qr%rowtype;
  v_item jsonb;
  v_producto public.productos%rowtype;
  v_producto_key text;
  v_cantidad numeric;
  v_stock numeric;
  v_precio numeric;
  v_subtotal numeric;
  v_total numeric := 0;
  v_items jsonb := '[]'::jsonb;
  v_cantidades jsonb := '{}'::jsonb;
  v_cantidad_acumulada numeric;
  v_config_pizza jsonb;
  v_es_pizza boolean;
BEGIN
  IF auth.uid() IS NULL OR p_pedido_id IS NULL OR p_items IS NULL
     OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 50
     OR length(btrim(coalesce(p_motivo,''))) < 3 OR length(p_motivo) > 500
     OR length(coalesce(p_nota,'')) > 500 THEN
    RAISE EXCEPTION 'PEDIDO_QR_CORRECCION_INVALIDA';
  END IF;
  SELECT * INTO v_pedido FROM public.pedidos WHERE id=p_pedido_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PEDIDO_QR_NO_ENCONTRADO'; END IF;
  IF v_pedido.origen <> 'catalogo_qr_mesa' OR v_pedido.mesa_id IS NULL
     OR v_pedido.estado NOT IN ('pendiente','en_preparacion','completado')
     OR EXISTS (SELECT 1 FROM public.pedidos_qr_ventas pv WHERE pv.pedido_id=v_pedido.id) THEN
    RAISE EXCEPTION 'PEDIDO_QR_NO_CORREGIBLE';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.usuarios u WHERE u.auth_user_id=auth.uid()
      AND u.empresa_id=v_pedido.empresa_id AND u.activo IS TRUE AND u.permitir_acceso IS TRUE) THEN
    RAISE EXCEPTION 'USUARIO_SIN_ACCESO_A_PEDIDO_QR';
  END IF;
  SELECT * INTO v_mesa FROM public.catalogos_qr_mesas WHERE id=v_pedido.mesa_id;
  SELECT * INTO v_catalogo FROM public.catalogos_qr
    WHERE id=v_mesa.catalogo_id AND empresa_id=v_pedido.empresa_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'CATALOGO_QR_NO_DISPONIBLE'; END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    BEGIN
      v_producto_key := btrim(coalesce(v_item->>'producto_id',''));
      v_cantidad := (v_item->>'cantidad')::numeric;
    EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'ITEM_INVALIDO';
    END;
    IF v_producto_key = '' OR v_cantidad IS NULL OR v_cantidad <= 0
       OR v_cantidad::text IN ('NaN','Infinity','-Infinity') THEN
      RAISE EXCEPTION 'ITEM_INVALIDO';
    END IF;
    v_cantidad_acumulada := coalesce((v_cantidades->>v_producto_key)::numeric,0) + v_cantidad;
    v_cantidades := jsonb_set(v_cantidades, ARRAY[v_producto_key], to_jsonb(v_cantidad_acumulada));
    SELECT * INTO v_producto FROM public.productos p
      WHERE p.id::text=v_producto_key AND p.empresa_id=v_pedido.empresa_id
        AND coalesce(p.activo,true)=true
        AND (cardinality(v_catalogo.categoria)=0 OR p.categoria=ANY(v_catalogo.categoria))
        AND (cardinality(v_catalogo.marca)=0 OR p.marca=ANY(v_catalogo.marca))
        AND (v_catalogo.precio_min IS NULL OR coalesce(p.precio_venta,0)>=v_catalogo.precio_min)
        AND (v_catalogo.precio_max IS NULL OR coalesce(p.precio_venta,0)<=v_catalogo.precio_max);
    IF NOT FOUND THEN RAISE EXCEPTION 'PRODUCTO_NO_DISPONIBLE'; END IF;
    IF v_pedido.ubicacion_id IS NULL THEN
      v_stock := greatest(coalesce(v_producto.stock_actual,0),0);
    ELSE
      SELECT ps.cantidad INTO v_stock FROM public.producto_stock_ubicacion ps
        WHERE ps.producto_id=v_producto.id AND ps.empresa_id=v_pedido.empresa_id
          AND ps.ubicacion_id=v_pedido.ubicacion_id;
      IF NOT FOUND OR coalesce(v_stock,0)<=0 THEN v_stock:=greatest(coalesce(v_producto.stock_actual,0),0);
      ELSE v_stock:=greatest(v_stock,0); END IF;
    END IF;
    v_config_pizza := coalesce(v_item->'configuracion_pizza','{}'::jsonb);
    SELECT EXISTS (SELECT 1 FROM public.pizzas z WHERE z.empresa_id=v_pedido.empresa_id AND z.producto_id=v_producto.id) INTO v_es_pizza;
    IF NOT v_es_pizza AND v_stock < v_cantidad_acumulada THEN RAISE EXCEPTION 'STOCK_INSUFICIENTE:%',v_producto.nombre; END IF;
    IF v_es_pizza THEN
      v_precio := public.precio_pizza_linea(v_pedido.empresa_id,v_producto.id,v_config_pizza);
    ELSE
      IF v_config_pizza <> '{}'::jsonb THEN RAISE EXCEPTION 'CONFIGURACION_PIZZA_INVALIDA'; END IF;
      v_precio := greatest(coalesce(v_producto.precio_venta,0),0);
    END IF;
    v_subtotal:=round(v_precio*v_cantidad,2);
    v_total:=v_total+v_subtotal;
    v_items:=v_items||jsonb_build_array(jsonb_build_object(
      'producto_id',v_producto.id,'nombre',CASE WHEN v_es_pizza THEN v_producto.nombre || ' · ' || coalesce(v_config_pizza->>'presentacion_nombre','Pizza') || CASE WHEN coalesce(v_config_pizza->>'adicionales_nombre','')<>'' THEN ' · ' || left(v_config_pizza->>'adicionales_nombre',300) ELSE '' END || CASE WHEN coalesce(v_config_pizza->>'observaciones','')<>'' THEN ' · Nota: ' || left(v_config_pizza->>'observaciones',300) ELSE '' END ELSE v_producto.nombre END,'codigo',coalesce(v_producto.codigo,''),
      'cantidad',v_cantidad,'precio_unitario',v_precio,'subtotal',v_subtotal,
      'unidad',coalesce(to_jsonb(v_producto)->>'unidad',''),
      'configuracion_pizza',v_config_pizza
    ));
  END LOOP;

  INSERT INTO public.pedidos_qr_cambios (pedido_id,empresa_id,usuario_id,motivo,
    items_anteriores,total_anterior,nota_anterior,items_nuevos,total_nuevo,nota_nueva)
  VALUES (v_pedido.id,v_pedido.empresa_id,auth.uid(),btrim(p_motivo),v_pedido.items,
    v_pedido.total,v_pedido.nota,v_items,v_total,nullif(btrim(coalesce(p_nota,'')),''));
  UPDATE public.pedidos SET items=v_items,total=v_total,estado='pendiente',
    nota=nullif(btrim(coalesce(p_nota,'')),''),actualizado_en=now()
  WHERE id=v_pedido.id;
  RETURN v_total;
END;
$$;
REVOKE ALL ON FUNCTION public.corregir_pedido_qr_mesa_variantes(uuid,jsonb,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.corregir_pedido_qr_mesa_variantes(uuid,jsonb,text,text) TO authenticated;
