-- Solo en PostgreSQL desechable con el esquema de restaurante_flujo_setup.sql
-- y las migraciones de delivery, pago y polígonos. Revierte todos los datos.
BEGIN;
INSERT INTO delivery_zonas(id,empresa_id,nombre,costo,poligono,activo,minimo_pedido,envio_gratis_desde)
VALUES
('00000000-0000-0000-0000-000000000201','00000000-0000-0000-0000-000000000003','Zona cara',15000,'[[-25.4,-57.7],[-25.4,-57.5],[-25.2,-57.5],[-25.2,-57.7]]',true,NULL,NULL),
('00000000-0000-0000-0000-000000000202','00000000-0000-0000-0000-000000000003','Zona económica',8000,'[[-25.4,-57.7],[-25.4,-57.5],[-25.2,-57.5],[-25.2,-57.7]]',true,40000,70000);
DO $$
DECLARE r jsonb; n integer; antes integer;
BEGIN
  SELECT count(*) INTO antes FROM pedidos;
  BEGIN
    PERFORM crear_pedido_delivery_qr_publico('00000000-0000-0000-0000-000000000002','Cliente prueba','0986123456','[{"producto_id":1,"cantidad":1}]',NULL,'Calle 123',NULL,-25.3,-57.6);
    RAISE EXCEPTION 'Se aceptó un pedido inferior al mínimo';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'PEDIDO_MINIMO_NO_ALCANZADO' THEN RAISE; END IF; END;
  IF (SELECT count(*) FROM pedidos) <> antes THEN RAISE EXCEPTION 'Quedó un pedido tras el rechazo'; END IF;
  r := crear_pedido_delivery_qr_publico('00000000-0000-0000-0000-000000000002','Cliente prueba','0986123456','[{"producto_id":1,"cantidad":2}]',NULL,'Calle 123',NULL,-25.3,-57.6);
  IF r->>'delivery_zona_id' <> '00000000-0000-0000-0000-000000000202' OR (r->>'delivery_costo')::numeric <> 0 OR (r->>'total')::numeric <> 70000 THEN
    RAISE EXCEPTION 'Tarifa gratis o zona incorrecta: %',r;
  END IF;
  UPDATE delivery_zonas SET envio_gratis_desde=NULL WHERE id='00000000-0000-0000-0000-000000000202';
  r := crear_pedido_delivery_qr_publico('00000000-0000-0000-0000-000000000002','Cliente prueba','0986123456','[{"producto_id":1,"cantidad":2}]',NULL,'Calle 123',NULL,-25.3,-57.6);
  IF (r->>'delivery_costo')::numeric <> 8000 OR (r->>'total')::numeric <> 78000 THEN RAISE EXCEPTION 'Tarifa incorrecta: %',r; END IF;
  SELECT count(*) INTO n FROM listar_zonas_delivery_qr_publico_v2('00000000-0000-0000-0000-000000000002');
  IF n <> 2 THEN RAISE EXCEPTION 'Listado incorrecto'; END IF;
END $$;
ROLLBACK;
