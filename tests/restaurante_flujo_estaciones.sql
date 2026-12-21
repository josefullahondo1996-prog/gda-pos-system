-- Ejecutar después de restaurante_flujo_setup.sql en la misma base desechable.
INSERT INTO empresas VALUES ('00000000-0000-0000-0000-000000000003','{"ajustes":{"enable_table_qr_orders":true}}');
INSERT INTO usuarios VALUES ('00000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-000000000003',NULL,true,true);
INSERT INTO catalogos_qr (id,public_token,empresa_id,estado) VALUES
  ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003','Activo');
INSERT INTO productos VALUES
  (1,'00000000-0000-0000-0000-000000000003','Pizza','P1','Cocina',NULL,true,8,35000),
  (2,'00000000-0000-0000-0000-000000000003','Papas','P2','Cocina',NULL,true,12,22000);
INSERT INTO catalogos_qr_mesas (id,empresa_id,catalogo_id,nombre,public_token) VALUES
  ('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001','Mesa 1','00000000-0000-0000-0000-000000000011'),
  ('00000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001','Mesa 2','00000000-0000-0000-0000-000000000012');
SELECT set_config('test.uid','00000000-0000-0000-0000-000000000006',false);
DO $$
DECLARE a uuid; b uuid; c uuid; r jsonb; ids uuid[]; lineas jsonb; venta jsonb; venta_id text; n integer;
BEGIN
  r := crear_pedido_mesa_qr_publico('00000000-0000-0000-0000-000000000011','[{"producto_id":1,"cantidad":1}]','Primera comanda');
  a := (r->>'id')::uuid;
  r := crear_pedido_mesa_qr_publico('00000000-0000-0000-0000-000000000011','[{"producto_id":2,"cantidad":1}]','Segunda comanda');
  b := (r->>'id')::uuid; ids := ARRAY[a,b];
  IF (SELECT stock_actual FROM productos WHERE id=1) <> 8 OR EXISTS (SELECT 1 FROM ventas) THEN
    RAISE EXCEPTION 'La comanda alteró stock o ventas antes del cobro';
  END IF;
  SELECT jsonb_agg(item || jsonb_build_object('nombre_producto',item->>'nombre')) INTO lineas
    FROM pedidos p CROSS JOIN LATERAL jsonb_array_elements(p.items) item WHERE p.id=ANY(ids);
  venta := jsonb_build_object('empresa_id','00000000-0000-0000-0000-000000000003','total',57000,
    'estado_pago','Pagado','metodo_pago','Efectivo','monto_pagado',57000,'caja_id',42,'articulos',2);
  BEGIN
    PERFORM registrar_venta_pedidos_qr(ids,venta,lineas,NULL);
    RAISE EXCEPTION 'COBRO_ANTES_DE_COCINA_ACEPTADO';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'PEDIDO_QR_CUENTA_NO_LISTA' THEN RAISE; END IF; END;
  FOREACH c IN ARRAY ids LOOP
    PERFORM avanzar_cocina_estacion(c,'sin_asignar','en_preparacion');
    PERFORM avanzar_cocina_estacion(c,'sin_asignar','completado');
  END LOOP;
  BEGIN
    PERFORM registrar_venta_pedidos_qr(ids,venta || '{"total":1}'::jsonb,lineas,NULL);
    RAISE EXCEPTION 'TOTAL_MODIFICADO_ACEPTADO';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'PEDIDO_QR_TOTAL_MODIFICADO' THEN RAISE; END IF; END;
  venta_id := registrar_venta_pedidos_qr(ids,venta,lineas,NULL);
  IF (SELECT count(*) FROM ventas) <> 1 OR (SELECT count(*) FROM detalle_ventas) <> 2
    OR (SELECT count(*) FROM pedidos_qr_ventas WHERE pedido_id=ANY(ids)) <> 2
    OR (SELECT stock_actual FROM productos WHERE id=1) <> 7 OR (SELECT stock_actual FROM productos WHERE id=2) <> 11
    OR NOT EXISTS (SELECT 1 FROM ventas WHERE id=venta_id::bigint AND total=57000 AND caja_id=42 AND monto_pagado=57000) THEN
    RAISE EXCEPTION 'Venta, caja asociada, stock o reporte incorrectos';
  END IF;
  BEGIN
    PERFORM registrar_venta_pedidos_qr(ids,venta,lineas,NULL);
    RAISE EXCEPTION 'COBRO_DUPLICADO_ACEPTADO';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'PEDIDO_QR_YA_FACTURADO' THEN RAISE; END IF; END;
  r := crear_pedido_mesa_qr_publico('00000000-0000-0000-0000-000000000011','[{"producto_id":2,"cantidad":1}]',NULL);
  c := (r->>'id')::uuid;
  n := mover_combinar_pedidos_qr_mesas('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000005','Cambio de mesa');
  IF n <> 1 OR (SELECT mesa_id FROM pedidos WHERE id=c) <> '00000000-0000-0000-0000-000000000005'::uuid THEN
    RAISE EXCEPTION 'Movimiento incorrecto';
  END IF;
  PERFORM corregir_pedido_qr_mesa_variantes(c,'[{"producto_id":2,"cantidad":2}]','Cambio','Cliente pidió dos');
  IF (SELECT total FROM pedidos WHERE id=c) <> 44000 OR (SELECT estado FROM pedidos WHERE id=c) <> 'pendiente'
    OR (SELECT count(*) FROM pedidos_qr_cambios WHERE pedido_id=c) <> 1 THEN RAISE EXCEPTION 'Corrección incorrecta'; END IF;
  PERFORM cancelar_pedidos_qr_mesa(ARRAY[c],'Cliente canceló');
  IF (SELECT estado FROM pedidos WHERE id=c) <> 'cancelado' OR (SELECT stock_actual FROM productos WHERE id=2) <> 11 THEN
    RAISE EXCEPTION 'Cancelación alteró stock o no se guardó';
  END IF;
END $$;
