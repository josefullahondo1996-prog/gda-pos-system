-- Ejecutar únicamente en una instancia PostgreSQL vacía y desechable.
\ir restaurante_cocina_estaciones.sql
\ir ../supabase/migrations/20261222001600_restaurante_productos_cocina.sql

INSERT INTO productos(id,empresa_id,categoria,datos_adicionales) VALUES
  (4,'00000000-0000-0000-0000-000000000003','Otros',
    '{"gastronomia_enviar_cocina":true,"gastronomia_estacion_id":"caliente","gastronomia_etiqueta_cocina":"Sin cebolla"}'),
  (5,'00000000-0000-0000-0000-000000000003','Bebidas',
    '{"gastronomia_enviar_cocina":false,"gastronomia_estacion_id":"barra"}');

SELECT set_config('test.uid','00000000-0000-0000-0000-000000000007',false);
SELECT set_config('test.permiso','true',false);

DO $$
DECLARE
  pedido_mixto uuid := '00000000-0000-0000-0000-000000000030';
  pedido_sin_cocina uuid := '00000000-0000-0000-0000-000000000031';
BEGIN
  INSERT INTO pedidos(id,empresa_id,origen,estado,items)
    VALUES(pedido_mixto,'00000000-0000-0000-0000-000000000003','catalogo_qr_mesa','pendiente',
      '[{"producto_id":4,"cantidad":1},{"producto_id":5,"cantidad":2}]');

  IF (SELECT count(*) FROM pedidos_cocina_estaciones WHERE pedido_id=pedido_mixto)<>1
    OR NOT EXISTS (SELECT 1 FROM pedidos_cocina_estaciones
      WHERE pedido_id=pedido_mixto AND estacion_id='caliente'
        AND jsonb_array_length(items)=1
        AND items->0->>'etiqueta_cocina'='Sin cebolla') THEN
    RAISE EXCEPTION 'El producto no respetó estación, etiqueta o exclusión de cocina';
  END IF;

  PERFORM avanzar_cocina_estacion(pedido_mixto,'caliente','en_preparacion');
  PERFORM avanzar_cocina_estacion(pedido_mixto,'caliente','completado');
  IF (SELECT estado FROM pedidos WHERE id=pedido_mixto)<>'completado' THEN
    RAISE EXCEPTION 'La comanda mixta no terminó al completar su única estación';
  END IF;

  INSERT INTO pedidos(id,empresa_id,origen,estado,items,delivery_tipo,delivery_estado)
    VALUES(pedido_sin_cocina,'00000000-0000-0000-0000-000000000003','catalogo_qr','pendiente',
      '[{"producto_id":5,"cantidad":1}]','delivery','recibido');
  IF (SELECT estado FROM pedidos WHERE id=pedido_sin_cocina)<>'completado'
    OR (SELECT delivery_estado FROM pedidos WHERE id=pedido_sin_cocina)<>'listo'
    OR EXISTS (SELECT 1 FROM pedidos_cocina_estaciones WHERE pedido_id=pedido_sin_cocina) THEN
    RAISE EXCEPTION 'El pedido sin preparación no quedó listo para despacho';
  END IF;
END $$;
