-- Aplicar exclusivamente en Supabase pypos-qa-lab (ref vpirvfhfnlffhzxxtrnu).
-- No ejecutar en producción sin revisar inventarios por sucursal y ejecutar pruebas autenticadas.
-- Impide que registrar_venta descuente cantidades mayores al saldo de una sucursal.
-- Una fila local con cantidad 0 es autoritativa; solo si no hay fila se conserva el respaldo global.
BEGIN;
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

        SELECT stock_actual INTO v_stock_actual
        FROM public.productos
        WHERE id = v_producto_id AND empresa_id = v_empresa_id
        FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Producto no encontrado en la empresa';
        END IF;
        IF p_ubicacion_id IS NOT NULL AND NOT v_es_pizza THEN
            SELECT id, cantidad INTO v_fila_ubicacion_id, v_cantidad_ubicacion
            FROM public.producto_stock_ubicacion
            WHERE empresa_id = v_empresa_id
              AND producto_id = v_producto_id
              AND ubicacion_id = p_ubicacion_id
            FOR UPDATE;

            IF v_fila_ubicacion_id IS NOT NULL
               AND COALESCE(v_cantidad_ubicacion, 0) < v_cantidad THEN
                RAISE EXCEPTION 'Stock insuficiente en esta sucursal para el producto %: disponible %, solicitado %',
                    v_item->>'nombre_producto', v_cantidad_ubicacion, v_cantidad;
            END IF;
        END IF;

        IF NOT v_es_pizza THEN
            IF v_stock_actual IS NOT NULL AND v_stock_actual < v_cantidad THEN
                RAISE EXCEPTION 'Stock insuficiente para el producto %: disponible %, solicitado %',
                    v_item->>'nombre_producto', v_stock_actual, v_cantidad;
            END IF;
            UPDATE public.productos SET stock_actual = stock_actual - v_cantidad
            WHERE id = v_producto_id AND empresa_id = v_empresa_id;
        END IF;

        INSERT INTO public.detalle_ventas (
            empresa_id, venta_id, producto_id, nombre_producto, cantidad,
            precio_unitario, subtotal, moneda_venta,
            precio_unitario_moneda, subtotal_moneda, configuracion_pizza
        ) VALUES (
            v_empresa_id, v_venta_id::integer, v_producto_id,
            v_item->>'nombre_producto', v_cantidad, v_precio,
            v_cantidad * v_precio, v_moneda, v_precio_moneda, v_subtotal_moneda, v_config_pizza
        ) RETURNING id INTO v_detalle_id;

        IF v_es_pizza THEN
            PERFORM public.consumir_pizza_linea(v_empresa_id,v_venta_id::integer,v_detalle_id,v_producto_id,v_cantidad,p_ubicacion_id,v_config_pizza);
        END IF;

        IF p_ubicacion_id IS NOT NULL AND NOT v_es_pizza THEN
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
REVOKE ALL ON FUNCTION public.registrar_venta(jsonb, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_venta(jsonb, jsonb, uuid) TO authenticated;

DO $verify$
DECLARE
    v_source text;
BEGIN
    SELECT p.prosrc INTO v_source
    FROM pg_proc p
    WHERE p.oid = 'public.registrar_venta(jsonb,jsonb,uuid)'::regprocedure;

    IF v_source IS NULL
       OR position('Stock insuficiente en esta sucursal' IN v_source) = 0
       OR position('GREATEST(0, v_cantidad_ubicacion - v_cantidad)' IN v_source) > 0 THEN
        RAISE EXCEPTION 'Verificación fallida: no quedó activa la validación local esperada';
    END IF;
END;
$verify$;

COMMIT;