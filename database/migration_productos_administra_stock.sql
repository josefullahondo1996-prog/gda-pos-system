-- Conecta el interruptor "Administrar stock" con las ventas y el catálogo.
-- Requiere migration_pizzas_profesional.sql y migration_create_reversiones.sql.
ALTER TABLE public.productos
  ADD COLUMN IF NOT EXISTS administra_stock boolean NOT NULL DEFAULT true;
UPDATE public.productos
SET administra_stock = true
WHERE administra_stock IS NULL;
ALTER TABLE public.productos
  ALTER COLUMN administra_stock SET DEFAULT true,
  ALTER COLUMN administra_stock SET NOT NULL;
ALTER TABLE public.detalle_ventas
  ADD COLUMN IF NOT EXISTS stock_descontado boolean NOT NULL DEFAULT true;

-- Las pizzas consumen ingredientes mediante pizza_consumos_venta; su producto
-- principal no se descuenta. Marca también el historial existente para que una
-- reversión antigua no sume unidades que nunca se retiraron.
UPDATE public.detalle_ventas AS d
SET stock_descontado = false
WHERE d.stock_descontado IS DISTINCT FROM false
  AND EXISTS (
    SELECT 1
    FROM public.pizzas AS p
    WHERE p.empresa_id = d.empresa_id
      AND p.producto_id = d.producto_id
  );

CREATE OR REPLACE FUNCTION public.registrar_venta(
    p_venta jsonb,
    p_items jsonb,
    p_ubicacion_id uuid DEFAULT NULL::uuid
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_empresa_id uuid := public.mi_empresa_id();
    v_venta_id bigint;
    v_item jsonb;
    v_producto_id integer;
    v_detalle_id integer;
    v_cantidad numeric;
    v_precio numeric;
    v_precio_enviado numeric;
    v_config_pizza jsonb;
    v_es_pizza boolean;
    v_administra_stock boolean;
    v_precio_moneda numeric;
    v_subtotal_moneda numeric;
    v_stock_actual numeric;
    v_fila_ubicacion_id uuid;
    v_cantidad_ubicacion numeric;
    v_subtotal_calculado numeric := 0;
    v_descuento numeric := COALESCE((p_venta->>'descuento')::numeric, 0);
    v_cargo_embalaje numeric := COALESCE((p_venta->>'cargo_embalaje')::numeric, 0);
    v_total_enviado numeric := COALESCE((p_venta->>'total')::numeric, 0);
    v_total_calculado numeric;
    v_monto_pagado numeric := COALESCE((p_venta->>'monto_pagado')::numeric, 0);
    v_saldo_calculado numeric;
    v_moneda text := upper(COALESCE(NULLIF(p_venta->>'moneda_venta', ''), 'PYG'));
    v_tasa numeric := COALESCE(NULLIF(p_venta->>'tasa_negocio', '')::numeric, 1);
    v_total_moneda numeric;
    v_monto_pagado_moneda numeric;
    v_saldo_pendiente_moneda numeric;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Se requiere una sesión autenticada';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.usuarios
        WHERE auth_user_id = auth.uid()
          AND empresa_id = v_empresa_id
          AND activo = true
          AND permitir_acceso = true
    ) THEN
        RAISE EXCEPTION 'Usuario inactivo o sin permiso de acceso';
    END IF;

    IF NOT public.tiene_permiso('ventas_pos', 'Acceder al Punto de Venta')
       AND NOT EXISTS (
            SELECT 1
            FROM public.usuarios AS u
            JOIN public.roles AS r ON r.id = u.rol_id
            WHERE u.auth_user_id = auth.uid()
              AND u.empresa_id = v_empresa_id
              AND lower(r.nombre) LIKE '%admin%'
       ) THEN
        RAISE EXCEPTION 'No tenés permiso para registrar ventas';
    END IF;

    IF v_empresa_id IS NULL
       OR jsonb_typeof(p_items) <> 'array'
       OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Datos de venta incompletos';
    END IF;
    IF v_moneda NOT IN ('PYG', 'USD', 'EUR', 'BRL') OR v_tasa <= 0 THEN
        RAISE EXCEPTION 'Moneda o tasa de cambio inválida';
    END IF;
    IF v_descuento < 0 OR v_cargo_embalaje < 0 THEN
        RAISE EXCEPTION 'Descuento o cargo de embalaje inválido';
    END IF;

    FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
    LOOP
        v_producto_id := NULLIF(v_item->>'producto_id', '')::integer;
        v_cantidad := COALESCE((v_item->>'cantidad')::numeric, 0);
        v_precio_enviado := COALESCE((v_item->>'precio_unitario')::numeric, 0);
        v_config_pizza := COALESCE(v_item->'configuracion_pizza', '{}'::jsonb);
        SELECT EXISTS (SELECT 1 FROM public.pizzas z WHERE z.empresa_id=v_empresa_id AND z.producto_id=v_producto_id) INTO v_es_pizza;
        IF v_es_pizza THEN
            v_precio := public.precio_pizza_linea(v_empresa_id,v_producto_id,v_config_pizza);
            IF abs(v_precio_enviado-v_precio)>0.01 THEN RAISE EXCEPTION 'PIZZA_PRECIO_MODIFICADO'; END IF;
            v_precio_moneda := v_precio / v_tasa;
        ELSE
            IF v_config_pizza <> '{}'::jsonb THEN RAISE EXCEPTION 'CONFIGURACION_PIZZA_INVALIDA'; END IF;
            v_precio := v_precio_enviado;
            v_precio_moneda := COALESCE(NULLIF(v_item->>'precio_unitario_moneda', '')::numeric, v_precio / v_tasa);
        END IF;
        IF NULLIF(v_item->>'producto_id', '')::integer IS NULL
           OR v_cantidad <= 0 OR v_precio < 0 OR v_precio_moneda < 0 THEN
            RAISE EXCEPTION 'Ítem de venta inválido';
        END IF;
        v_subtotal_calculado := v_subtotal_calculado + (v_cantidad * v_precio);
    END LOOP;

    IF v_descuento > v_subtotal_calculado THEN
        RAISE EXCEPTION 'El descuento no puede superar el subtotal';
    END IF;
    v_total_calculado := GREATEST(0, v_subtotal_calculado - v_descuento + v_cargo_embalaje);
    IF abs(v_total_enviado - v_total_calculado) > 0.01 THEN
        RAISE EXCEPTION 'El total de la venta no coincide con sus líneas';
    END IF;
    IF v_monto_pagado < 0 THEN
        RAISE EXCEPTION 'El monto pagado no puede ser negativo';
    END IF;
    v_saldo_calculado := GREATEST(0, v_total_calculado - v_monto_pagado);

    v_total_moneda := COALESCE(NULLIF(p_venta->>'total_moneda', '')::numeric, v_total_calculado / v_tasa);
    v_monto_pagado_moneda := COALESCE(NULLIF(p_venta->>'monto_pagado_moneda', '')::numeric, v_monto_pagado / v_tasa);
    v_saldo_pendiente_moneda := COALESCE(NULLIF(p_venta->>'saldo_pendiente_moneda', '')::numeric, v_saldo_calculado / v_tasa);
    IF v_total_moneda < 0 OR v_monto_pagado_moneda < 0 OR v_saldo_pendiente_moneda < 0 THEN
        RAISE EXCEPTION 'Los importes en la moneda de venta no pueden ser negativos';
    END IF;

    IF p_ubicacion_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.ubicaciones_comerciales
        WHERE id = p_ubicacion_id AND empresa_id = v_empresa_id AND activo = true
    ) THEN
        RAISE EXCEPTION 'Ubicación no válida para esta empresa';
    END IF;

    INSERT INTO public.ventas (
        empresa_id, cliente, total, metodo_pago, estado_pago, monto_pagado,
        saldo_pendiente, articulos, descuento, cargo_embalaje, nota_venta,
        fecha, caja_id, grupo_precio, tipo_servicio, personal_servicio,
        detalle_pagos, ubicacion_id, moneda_venta, tasa_negocio, total_moneda,
        monto_pagado_moneda, saldo_pendiente_moneda
    ) VALUES (
        v_empresa_id,
        p_venta->>'cliente',
        v_total_calculado,
        p_venta->>'metodo_pago',
        p_venta->>'estado_pago',
        v_monto_pagado,
        v_saldo_calculado,
        COALESCE((p_venta->>'articulos')::int, 0),
        v_descuento,
        v_cargo_embalaje,
        p_venta->>'nota_venta',
        COALESCE((p_venta->>'fecha')::timestamptz, now()),
        NULLIF(p_venta->>'caja_id', '')::bigint,
        p_venta->>'grupo_precio',
        p_venta->>'tipo_servicio',
        p_venta->>'personal_servicio',
        p_venta->'detalle_pagos',
        p_ubicacion_id,
        v_moneda,
        v_tasa,
        v_total_moneda,
        v_monto_pagado_moneda,
        v_saldo_pendiente_moneda
    ) RETURNING id INTO v_venta_id;

    FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
    LOOP
        v_producto_id := NULLIF(v_item->>'producto_id', '')::integer;
        v_cantidad := COALESCE((v_item->>'cantidad')::numeric, 0);
        v_config_pizza := COALESCE(v_item->'configuracion_pizza', '{}'::jsonb);
        SELECT EXISTS (SELECT 1 FROM public.pizzas z WHERE z.empresa_id=v_empresa_id AND z.producto_id=v_producto_id) INTO v_es_pizza;
        v_precio := CASE WHEN v_es_pizza THEN public.precio_pizza_linea(v_empresa_id,v_producto_id,v_config_pizza) ELSE COALESCE((v_item->>'precio_unitario')::numeric,0) END;
        v_precio_moneda := CASE WHEN v_es_pizza THEN v_precio / v_tasa ELSE COALESCE(NULLIF(v_item->>'precio_unitario_moneda', '')::numeric, v_precio / v_tasa) END;
        v_subtotal_moneda := CASE WHEN v_es_pizza THEN (v_cantidad * v_precio) / v_tasa ELSE COALESCE(NULLIF(v_item->>'subtotal_moneda', '')::numeric, (v_cantidad * v_precio) / v_tasa) END;

        IF v_producto_id IS NULL OR v_cantidad <= 0 THEN
            RAISE EXCEPTION 'Ítem de venta inválido';
        END IF;

        SELECT stock_actual, COALESCE(administra_stock, true)
        INTO v_stock_actual, v_administra_stock
        FROM public.productos
        WHERE id = v_producto_id AND empresa_id = v_empresa_id
        FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Producto no encontrado en la empresa';
        END IF;
        IF NOT v_es_pizza AND v_administra_stock THEN
            IF v_stock_actual IS NOT NULL AND v_stock_actual < v_cantidad THEN
                RAISE EXCEPTION 'Stock insuficiente para el producto %: disponible %, solicitado %', v_item->>'nombre_producto', v_stock_actual, v_cantidad;
            END IF;
            UPDATE public.productos SET stock_actual = stock_actual - v_cantidad WHERE id = v_producto_id AND empresa_id = v_empresa_id;
        END IF;

        INSERT INTO public.detalle_ventas (
            empresa_id, venta_id, producto_id, nombre_producto, cantidad,
            precio_unitario, subtotal, moneda_venta,
            precio_unitario_moneda, subtotal_moneda, configuracion_pizza, stock_descontado
        ) VALUES (
            v_empresa_id, v_venta_id::integer, v_producto_id,
            v_item->>'nombre_producto', v_cantidad, v_precio,
            v_cantidad * v_precio, v_moneda, v_precio_moneda, v_subtotal_moneda, v_config_pizza, (NOT v_es_pizza AND v_administra_stock)
        ) RETURNING id INTO v_detalle_id;

        IF v_es_pizza THEN
            PERFORM public.consumir_pizza_linea(v_empresa_id,v_venta_id::integer,v_detalle_id,v_producto_id,v_cantidad,p_ubicacion_id,v_config_pizza);
        END IF;

        IF p_ubicacion_id IS NOT NULL AND NOT v_es_pizza AND v_administra_stock THEN
            SELECT id, cantidad INTO v_fila_ubicacion_id, v_cantidad_ubicacion
            FROM public.producto_stock_ubicacion
            WHERE empresa_id = v_empresa_id
              AND producto_id = v_producto_id
              AND ubicacion_id = p_ubicacion_id
            FOR UPDATE;

            IF v_fila_ubicacion_id IS NOT NULL AND COALESCE(v_cantidad_ubicacion, 0) < v_cantidad THEN
                RAISE EXCEPTION 'Stock insuficiente en esta sucursal para el producto %: disponible %, solicitado %',
                    v_item->>'nombre_producto', COALESCE(v_cantidad_ubicacion, 0), v_cantidad;
            END IF;

            IF v_fila_ubicacion_id IS NULL THEN
                INSERT INTO public.producto_stock_ubicacion (
                    empresa_id, producto_id, ubicacion_id, cantidad, actualizado_en
                ) VALUES (
                    v_empresa_id, v_producto_id, p_ubicacion_id,
                    GREATEST(0, COALESCE(v_stock_actual, 0) - v_cantidad), now()
                );
            ELSE
                UPDATE public.producto_stock_ubicacion
                SET cantidad = v_cantidad_ubicacion - v_cantidad,
                    actualizado_en = now()
                WHERE id = v_fila_ubicacion_id AND empresa_id = v_empresa_id;
            END IF;
        END IF;
    END LOOP;

    RETURN v_venta_id;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_venta(jsonb,jsonb,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_venta(jsonb,jsonb,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.revertir_venta(
    p_venta_id integer,
    p_empresa_id uuid,
    p_estado text,
    p_motivo text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_venta ventas%ROWTYPE;
    v_item detalle_ventas%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL OR mi_empresa_id() IS NULL OR p_empresa_id <> mi_empresa_id() THEN
        RAISE EXCEPTION 'No tenés acceso a esta empresa';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM usuarios
        WHERE auth_user_id = auth.uid()
          AND empresa_id = p_empresa_id
          AND activo = true
          AND permitir_acceso = true
    ) THEN
        RAISE EXCEPTION 'Usuario inactivo o sin permiso de acceso';
    END IF;

    IF p_estado = 'Anulada' THEN
        IF NOT tiene_permiso('ventas_pos', 'Anular venta')
           AND NOT EXISTS (
               SELECT 1 FROM usuarios u JOIN roles r ON r.id = u.rol_id
               WHERE u.auth_user_id = auth.uid() AND u.empresa_id = p_empresa_id
                 AND lower(r.nombre) LIKE '%admin%'
           ) THEN
            RAISE EXCEPTION 'No tenés permiso para anular ventas';
        END IF;
    ELSIF p_estado = 'Devuelta' THEN
        IF NOT tiene_permiso('ventas_pos', 'Devolver venta')
           AND NOT EXISTS (
               SELECT 1 FROM usuarios u JOIN roles r ON r.id = u.rol_id
               WHERE u.auth_user_id = auth.uid() AND u.empresa_id = p_empresa_id
                 AND lower(r.nombre) LIKE '%admin%'
           ) THEN
            RAISE EXCEPTION 'No tenés permiso para devolver ventas';
        END IF;
    ELSE
        RAISE EXCEPTION 'Estado de reversión inválido';
    END IF;

    SELECT * INTO v_venta
    FROM ventas
    WHERE id = p_venta_id
      AND empresa_id = p_empresa_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Venta no encontrada';
    END IF;

    IF v_venta.estado_pago IN ('Anulada', 'Devuelta') THEN
        RETURN;
    END IF;

    FOR v_item IN
        SELECT * FROM detalle_ventas
        WHERE venta_id = p_venta_id
          AND empresa_id = p_empresa_id
    LOOP
        IF v_item.producto_id IS NULL THEN
            CONTINUE;
        END IF;

        IF COALESCE(v_item.stock_descontado, true) THEN
            UPDATE productos
            SET stock_actual = COALESCE(stock_actual, 0) + v_item.cantidad
            WHERE id = v_item.producto_id
              AND empresa_id = p_empresa_id;

            IF NOT FOUND THEN
                RAISE EXCEPTION 'Producto de la venta no encontrado';
            END IF;

            IF v_venta.ubicacion_id IS NOT NULL THEN
                UPDATE producto_stock_ubicacion
                SET cantidad = cantidad + v_item.cantidad,
                    actualizado_en = now()
                WHERE empresa_id = p_empresa_id
                  AND producto_id = v_item.producto_id
                  AND ubicacion_id = v_venta.ubicacion_id;

                IF NOT FOUND THEN
                    INSERT INTO producto_stock_ubicacion (
                        empresa_id, producto_id, ubicacion_id, cantidad
                    ) VALUES (
                        p_empresa_id, v_item.producto_id, v_venta.ubicacion_id, v_item.cantidad
                    );
                END IF;
            END IF;
        END IF;
    END LOOP;

    UPDATE ventas
    SET estado_pago = p_estado,
        motivo_anulacion = CASE
            WHEN p_estado = 'Anulada' THEN p_motivo
            ELSE motivo_anulacion
        END
    WHERE id = p_venta_id
      AND empresa_id = p_empresa_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.anular_venta(
    p_venta_id integer,
    p_empresa_id uuid,
    p_motivo text DEFAULT NULL
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT public.revertir_venta(p_venta_id, p_empresa_id, 'Anulada', p_motivo);
$function$;

CREATE OR REPLACE FUNCTION public.devolver_venta(
    p_venta_id integer,
    p_empresa_id uuid
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT public.revertir_venta(p_venta_id, p_empresa_id, 'Devuelta', NULL);
$function$;

REVOKE ALL ON FUNCTION public.revertir_venta(integer, uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.anular_venta(integer, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.devolver_venta(integer, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.revertir_venta(integer, uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.anular_venta(integer, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.devolver_venta(integer, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.obtener_catalogo_qr_publico(p_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  c public.catalogos_qr%rowtype;
  empresa_nombre text;
  productos_json jsonb;
BEGIN
  SELECT * INTO c
  FROM public.catalogos_qr
  WHERE public_token = p_token AND estado = 'Activo';

  IF NOT FOUND OR (c.expira_el IS NOT NULL AND c.expira_el < current_date) THEN
    RETURN NULL;
  END IF;

  SELECT nombre INTO empresa_nombre FROM public.empresas WHERE id = c.empresa_id;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'nombre', p.nombre,
    'codigo', p.codigo,
    'descripcion', p.descripcion,
    'precio', p.precio_venta,
    'imagen', p.imagen_url,
    'categoria', p.categoria,
    'marca', p.marca,
    'stock_disponible', CASE
      WHEN NOT coalesce(p.administra_stock, true) THEN NULL
      -- Igual que el POS: si no hay stock positivo registrado para la sucursal,
      -- usar stock_actual como respaldo para productos antiguos o no migrados.
      WHEN c.ubicacion_id IS NULL OR ps.cantidad IS NULL
        THEN greatest(coalesce(p.stock_actual, 0), 0)
      ELSE greatest(ps.cantidad, 0)
    END,
    'administra_stock', coalesce(p.administra_stock, true),
    'disponible', CASE
      WHEN EXISTS (SELECT 1 FROM public.pizzas z WHERE z.empresa_id=p.empresa_id AND z.producto_id=p.id)
        THEN EXISTS (SELECT 1 FROM public.pizzas z JOIN public.pizza_presentaciones pp ON pp.pizza_id=z.id WHERE z.empresa_id=p.empresa_id AND z.producto_id=p.id AND z.activo AND z.visible_catalogo AND pp.disponible)
      WHEN NOT coalesce(p.administra_stock, true) THEN true
      WHEN c.ubicacion_id IS NULL OR ps.cantidad IS NULL
        THEN coalesce(p.stock_actual, 0) > 0
      ELSE ps.cantidad > 0
    END,
    'pizza', (SELECT jsonb_build_object(
      'id', z.id, 'activo', z.activo, 'destacado', z.destacado,
      'permitir_mitad_mitad', z.permitir_mitad_mitad, 'max_sabores', z.max_sabores,
      'presentaciones', coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'nombre',s.nombre,'diametro_cm',s.diametro_cm,'precio_venta',s.precio_venta,'precio_promocional',s.precio_promocional,'disponible',s.disponible) ORDER BY s.orden) FROM public.pizza_presentaciones s WHERE s.pizza_id=z.id AND s.disponible),'[]'::jsonb),
      'grupos', coalesce((SELECT jsonb_agg(jsonb_build_object('id',g.id,'nombre',g.nombre,'minimo',g.minimo,'maximo',g.maximo,'obligatorio',g.obligatorio,'permite_mitad_mitad',g.permite_mitad_mitad,'activo',g.activo,'opciones',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'nombre',a.nombre,'precio',a.precio,'activo',a.activo) ORDER BY a.orden) FROM public.pizza_adicionales a WHERE a.grupo_id=g.id AND a.activo),'[]'::jsonb)) ORDER BY g.orden) FROM public.pizza_grupos_opciones g WHERE g.pizza_id=z.id AND g.activo),'[]'::jsonb),
      'fotos', coalesce((SELECT jsonb_agg(jsonb_build_object('url',f.url,'principal',f.principal) ORDER BY f.orden) FROM public.pizza_fotos f WHERE f.pizza_id=z.id),'[]'::jsonb)
    ) FROM public.pizzas z WHERE z.empresa_id=p.empresa_id AND z.producto_id=p.id AND z.activo AND z.visible_catalogo)
  ) ORDER BY p.nombre), '[]'::jsonb)
  INTO productos_json
  FROM public.productos p
  LEFT JOIN public.producto_stock_ubicacion ps
    ON ps.producto_id = p.id
   AND ps.ubicacion_id = c.ubicacion_id
   AND ps.empresa_id = p.empresa_id
  WHERE p.empresa_id = c.empresa_id
    AND coalesce(p.activo, true) = true
    AND NOT EXISTS (SELECT 1 FROM public.pizzas z WHERE z.empresa_id=p.empresa_id AND z.producto_id=p.id AND (NOT z.activo OR NOT z.visible_catalogo))
    AND (cardinality(c.categoria) = 0 OR p.categoria = ANY(c.categoria))
    AND (cardinality(c.marca) = 0 OR p.marca = ANY(c.marca))
    AND (c.precio_min IS NULL OR coalesce(p.precio_venta, 0) >= c.precio_min)
    AND (c.precio_max IS NULL OR coalesce(p.precio_venta, 0) <= c.precio_max)
    AND (c.ubicacion_id IS NULL OR EXISTS (
      SELECT 1 FROM public.ubicaciones_comerciales uc
      WHERE uc.id = c.ubicacion_id
        AND uc.empresa_id = c.empresa_id
        AND uc.activo IS TRUE
    ));

  UPDATE public.catalogos_qr SET vistas = vistas + 1 WHERE id = c.id;
  RETURN jsonb_build_object(
    'nombre', c.nombre,
    'empresa', empresa_nombre,
    'descripcion', c.descripcion,
    'bienvenida', c.mensaje_bienvenida,
    'whatsapp', c.whatsapp,
    'color', c.color,
    'productos', productos_json
  );
END;
$$;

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
  v_ids text[] := '{}';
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
    IF v_producto_key = ANY(v_ids) THEN
      RAISE EXCEPTION 'PRODUCTO_REPETIDO';
    END IF;
    v_ids := array_append(v_ids, v_producto_key);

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
      IF NOT FOUND THEN
        v_stock := greatest(coalesce(v_producto.stock_actual, 0), 0);
      ELSE
        v_stock := greatest(v_stock, 0);
      END IF;
    END IF;
    IF NOT v_es_pizza AND COALESCE(v_producto.administra_stock, true) AND v_stock < v_cantidad THEN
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

REVOKE ALL ON FUNCTION public.obtener_catalogo_qr_publico(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtener_catalogo_qr_publico(uuid) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.crear_pedido_catalogo_qr_publico(uuid,text,text,jsonb,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crear_pedido_catalogo_qr_publico(uuid,text,text,jsonb,text) TO anon, authenticated;
