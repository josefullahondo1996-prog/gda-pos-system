-- Ejecutar únicamente en una instancia PostgreSQL vacía y desechable.
CREATE SCHEMA auth;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
END $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('test.uid',true),'')::uuid
$$;
CREATE FUNCTION public.tiene_permiso(text,text) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT coalesce(current_setting('test.permiso',true),'true')='true'
$$;
CREATE TABLE empresas(id uuid PRIMARY KEY, configuracion jsonb);
CREATE TABLE roles(id integer PRIMARY KEY,nombre text);CREATE TABLE usuarios(auth_user_id uuid,empresa_id uuid,activo boolean,permitir_acceso boolean,rol_id integer);
CREATE TABLE productos(id integer PRIMARY KEY,empresa_id uuid,categoria text);
CREATE TABLE pedidos(id uuid PRIMARY KEY,empresa_id uuid,origen text,mesa_id uuid,
  estado text,items jsonb,actualizado_en timestamptz,delivery_tipo text,
  delivery_estado text,delivery_actualizado_en timestamptz);
CREATE TABLE pedidos_qr_ventas(pedido_id uuid);
\ir ../database/migration_restaurante_cocina_estaciones.sql

INSERT INTO empresas VALUES ('00000000-0000-0000-0000-000000000003',
  '{"ajustes":{"enable_table_qr_orders":true,"restaurante_estaciones":[{"id":"caliente","nombre":"Caliente","categorias":["Pizza"]},{"id":"barra","nombre":"Barra","categorias":["Bebidas"]}]}}');
INSERT INTO roles VALUES (1,'Cocina'),(2,'Administrador');INSERT INTO usuarios VALUES ('00000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-000000000003',true,true,1);
INSERT INTO productos VALUES (1,'00000000-0000-0000-0000-000000000003','Pizza'),
  (2,'00000000-0000-0000-0000-000000000003','Bebidas'),
  (3,'00000000-0000-0000-0000-000000000003','Otros');
SELECT set_config('test.uid','00000000-0000-0000-0000-000000000006',false);
DO $$
DECLARE p uuid := '00000000-0000-0000-0000-000000000010';
BEGIN
  INSERT INTO pedidos(id,empresa_id,origen,estado,items)
    VALUES(p,'00000000-0000-0000-0000-000000000003','catalogo_qr','pendiente',
      '[{"producto_id":1,"cantidad":1},{"producto_id":2,"cantidad":2},{"producto_id":3,"cantidad":1}]');
  -- La creación de mesa primero inserta el pedido de catálogo y luego cambia su origen.
  UPDATE pedidos SET origen='catalogo_qr_mesa',mesa_id='00000000-0000-0000-0000-000000000004' WHERE id=p;
  IF (SELECT count(*) FROM pedidos_cocina_estaciones WHERE pedido_id=p)<>3 THEN
    RAISE EXCEPTION 'Distribución incompleta';
  END IF;
  BEGIN
    UPDATE pedidos SET estado='completado' WHERE id=p;
    RAISE EXCEPTION 'Se aceptó completar sin estaciones';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'COCINA_AVANZAR_POR_ESTACION' THEN RAISE; END IF; END;
  PERFORM set_config('test.permiso','false',true);
  BEGIN
    PERFORM avanzar_cocina_estacion(p,'caliente','en_preparacion');
    RAISE EXCEPTION 'Se aceptó un usuario sin permiso';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'COCINA_SIN_PERMISO' THEN RAISE; END IF; END;
  PERFORM set_config('test.permiso','true',true);
  PERFORM avanzar_cocina_estacion(p,'caliente','en_preparacion');
  PERFORM avanzar_cocina_estacion(p,'caliente','completado');
  IF (SELECT estado FROM pedidos WHERE id=p)<>'en_preparacion' THEN RAISE EXCEPTION 'Cuenta lista prematuramente'; END IF;
  PERFORM avanzar_cocina_estacion(p,'barra','en_preparacion');
  PERFORM avanzar_cocina_estacion(p,'barra','completado');
  PERFORM avanzar_cocina_estacion(p,'sin_asignar','en_preparacion');
  PERFORM avanzar_cocina_estacion(p,'sin_asignar','completado');
  IF (SELECT estado FROM pedidos WHERE id=p)<>'completado' THEN RAISE EXCEPTION 'No se completó la cuenta'; END IF;
  UPDATE pedidos SET items='[{"producto_id":1,"cantidad":2}]' WHERE id=p;
  IF (SELECT estado FROM pedidos WHERE id=p)<>'pendiente'
    OR (SELECT count(*) FROM pedidos_cocina_estaciones WHERE pedido_id=p)<>1
    OR NOT EXISTS (SELECT 1 FROM pedidos_cocina_estaciones WHERE pedido_id=p AND estacion_id='caliente' AND estado='pendiente')
    OR NOT EXISTS (SELECT 1 FROM pedidos_cocina_estaciones_eventos WHERE pedido_id=p AND estado='redistribuido') THEN
    RAISE EXCEPTION 'Corrección sin redistribución o historial';
  END IF;
  PERFORM set_config('test.uid','00000000-0000-0000-0000-000000000099',true);
  BEGIN
    PERFORM avanzar_cocina_estacion(p,'caliente','en_preparacion');
    RAISE EXCEPTION 'Se aceptó otro usuario';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'COCINA_SIN_PERMISO' THEN RAISE; END IF; END;
END $$;

-- El avance conserva la fase de entrega y admite el rol administrador existente.SELECT set_config('test.uid','00000000-0000-0000-0000-000000000006',false);SELECT set_config('test.permiso','false',false);UPDATE usuarios SET rol_id=2 WHERE auth_user_id='00000000-0000-0000-0000-000000000006';DO $$DECLARE p uuid := '00000000-0000-0000-0000-000000000020';BEGIN  INSERT INTO pedidos(id,empresa_id,origen,estado,items,delivery_tipo,delivery_estado)    VALUES(p,'00000000-0000-0000-0000-000000000003','catalogo_qr','pendiente',      '[{"producto_id":1,"cantidad":1}]','delivery','recibido');  PERFORM avanzar_cocina_estacion(p,'caliente','en_preparacion');  IF (SELECT delivery_estado FROM pedidos WHERE id=p)<>'preparando' THEN RAISE EXCEPTION 'Entrega sin preparar'; END IF;  PERFORM avanzar_cocina_estacion(p,'caliente','completado');  IF (SELECT delivery_estado FROM pedidos WHERE id=p)<>'listo' THEN RAISE EXCEPTION 'Entrega sin marcar lista'; END IF;END $$;-- Los pedidos de otros comercios mantienen su flujo habitual.
INSERT INTO empresas VALUES ('00000000-0000-0000-0000-000000000099', '{"ajustes":{}}');
INSERT INTO pedidos(id,empresa_id,origen,estado,items,delivery_tipo)
  VALUES ('00000000-0000-0000-0000-000000000098','00000000-0000-0000-0000-000000000099',
    'catalogo_qr','pendiente','[{"producto_id":1,"cantidad":1}]','retiro');
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pedidos_cocina_estaciones WHERE pedido_id='00000000-0000-0000-0000-000000000098') THEN
    RAISE EXCEPTION 'Se modificó un comercio sin restaurante';
  END IF;
  UPDATE pedidos SET estado='completado' WHERE id='00000000-0000-0000-0000-000000000098';
END $$;

-- Las consultas directas tambien respetan permisos y empresa.
INSERT INTO usuarios VALUES ('00000000-0000-0000-0000-000000000007','00000000-0000-0000-0000-000000000003',true,true,1);
SELECT set_config('test.uid','00000000-0000-0000-0000-000000000007',false);
SELECT set_config('test.permiso','false',false);
SET ROLE authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.pedidos_cocina_estaciones) THEN RAISE EXCEPTION 'Lectura sin permiso'; END IF;
  IF EXISTS (SELECT 1 FROM public.pedidos_cocina_estaciones_eventos) THEN RAISE EXCEPTION 'Historial sin permiso'; END IF;
END $$;
RESET ROLE;
SELECT set_config('test.permiso','true',false);
SET ROLE authenticated;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.pedidos_cocina_estaciones) THEN RAISE EXCEPTION 'Lectura autorizada ausente'; END IF;
END $$;
RESET ROLE;
