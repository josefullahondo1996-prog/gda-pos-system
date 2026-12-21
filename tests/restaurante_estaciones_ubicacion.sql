-- Ejecutar solo en una base desechable con las migraciones de Restaurante.
BEGIN;
INSERT INTO ubicaciones_comerciales(id,empresa_id,activo)
VALUES ('00000000-0000-0000-0000-000000000221','00000000-0000-0000-0000-000000000003',true);
UPDATE empresas SET configuracion=jsonb_set(configuracion,'{ajustes,restaurante_estaciones}',
 '[{"id":"general","nombre":"General","categorias":["Cocina"]},{"id":"local","nombre":"Local","ubicacion_id":"00000000-0000-0000-0000-000000000221","categorias":["Cocina"]}]'::jsonb)
 WHERE id='00000000-0000-0000-0000-000000000003';
UPDATE catalogos_qr SET ubicacion_id='00000000-0000-0000-0000-000000000221' WHERE id='00000000-0000-0000-0000-000000000001';
INSERT INTO catalogos_qr_mesas(id,empresa_id,catalogo_id,nombre,public_token)
VALUES ('00000000-0000-0000-0000-000000000222','00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001','Mesa prueba','00000000-0000-0000-0000-000000000223');
DO $$
DECLARE r jsonb; pedido uuid;
BEGIN
  r:=crear_pedido_mesa_qr_publico('00000000-0000-0000-0000-000000000223','[{"producto_id":1,"cantidad":1}]',NULL);
  pedido:=(r->>'id')::uuid;
  IF NOT EXISTS (SELECT 1 FROM pedidos_cocina_estaciones WHERE pedido_id=pedido AND estacion_id='local') THEN
    RAISE EXCEPTION 'No se priorizó la estación de la ubicación';
  END IF;
  UPDATE catalogos_qr SET ubicacion_id=NULL WHERE id='00000000-0000-0000-0000-000000000001';
  r:=crear_pedido_mesa_qr_publico('00000000-0000-0000-0000-000000000223','[{"producto_id":1,"cantidad":1}]',NULL);
  pedido:=(r->>'id')::uuid;
  IF NOT EXISTS (SELECT 1 FROM pedidos_cocina_estaciones WHERE pedido_id=pedido AND estacion_id='general') THEN
    RAISE EXCEPTION 'No se usó la estación general';
  END IF;
END $$;
ROLLBACK;
