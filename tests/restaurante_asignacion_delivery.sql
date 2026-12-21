-- Solo en una base desechable con las migraciones de Restaurante y fixture del flujo.
BEGIN;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS delivery_aceptado_en timestamptz;
INSERT INTO roles(id,nombre,empresa_id) VALUES (91,'Administrador','00000000-0000-0000-0000-000000000003');
UPDATE usuarios SET rol_id=91 WHERE auth_user_id='00000000-0000-0000-0000-000000000006';
INSERT INTO usuarios(auth_user_id,empresa_id,activo,permitir_acceso)
VALUES ('00000000-0000-0000-0000-000000000211','00000000-0000-0000-0000-000000000003',true,true);
INSERT INTO delivery_repartidores(empresa_id,usuario_auth_id)
VALUES ('00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000211');
INSERT INTO delivery_zonas(id,empresa_id,nombre,costo)
VALUES ('00000000-0000-0000-0000-000000000212','00000000-0000-0000-0000-000000000003','Zona manual',5000);
SELECT set_config('test.uid','00000000-0000-0000-0000-000000000006',true);
DO $$
DECLARE r jsonb; pedido uuid;
BEGIN
  r:=crear_pedido_delivery_qr_publico('00000000-0000-0000-0000-000000000002','Cliente prueba','0986123456','[{"producto_id":1,"cantidad":1}]',NULL,'Calle 123','00000000-0000-0000-0000-000000000212');
  pedido:=(r->>'id')::uuid;
  BEGIN
    PERFORM asignar_repartidor_restaurante(pedido,'00000000-0000-0000-0000-000000000299');
    RAISE EXCEPTION 'Se aceptó un repartidor inexistente';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'REPARTIDOR_NO_DISPONIBLE' THEN RAISE; END IF; END;
  PERFORM asignar_repartidor_restaurante(pedido,'00000000-0000-0000-0000-000000000211');
  IF NOT EXISTS (SELECT 1 FROM pedidos WHERE id=pedido AND delivery_estado='asignado' AND delivery_repartidor_id='00000000-0000-0000-0000-000000000211') THEN RAISE EXCEPTION 'Asignación no guardada'; END IF;
  UPDATE pedidos SET delivery_aceptado_en=now() WHERE id=pedido;
  PERFORM asignar_repartidor_restaurante(pedido,NULL);
  IF (SELECT delivery_aceptado_en FROM pedidos WHERE id=pedido) IS NOT NULL THEN RAISE EXCEPTION 'Aceptación anterior conservada'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pedidos WHERE id=pedido AND delivery_repartidor_id IS NULL AND delivery_estado='recibido') THEN RAISE EXCEPTION 'No se retiró la asignación'; END IF;
  PERFORM asignar_repartidor_restaurante(pedido,'00000000-0000-0000-0000-000000000211');
  PERFORM set_config('test.uid','00000000-0000-0000-0000-000000000211',true);
  BEGIN
    PERFORM asignar_repartidor_restaurante(pedido,'00000000-0000-0000-0000-000000000211');
    RAISE EXCEPTION 'Se aceptó un usuario sin permiso';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'DELIVERY_SIN_PERMISO' THEN RAISE; END IF; END;
END $$;
ROLLBACK;
