-- Prueba aislada para PostgreSQL. Ejecutar únicamente en una base desechable.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA auth;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
END $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('test.uid', true), '')::uuid
$$;
CREATE TABLE public.catalogos_qr (
  id uuid PRIMARY KEY, public_token uuid, empresa_id uuid, ubicacion_id uuid,
  estado text, expira_el date, categoria text[] DEFAULT '{}', marca text[] DEFAULT '{}',
  precio_min numeric, precio_max numeric
);
CREATE TABLE public.ubicaciones_comerciales (id uuid, empresa_id uuid, activo boolean);
CREATE TABLE public.productos (
  id integer PRIMARY KEY, empresa_id uuid, nombre text, codigo text, categoria text, marca text,
  activo boolean, stock_actual numeric, precio_venta numeric
);
CREATE TABLE public.producto_stock_ubicacion (producto_id integer, empresa_id uuid, ubicacion_id uuid, cantidad numeric);
CREATE TABLE public.pizzas (id uuid, empresa_id uuid, producto_id integer, activo boolean, visible_catalogo boolean);
CREATE FUNCTION public.precio_pizza_linea(uuid, integer, jsonb) RETURNS numeric LANGUAGE sql AS $$
  SELECT (CASE $3->>'presentacion_id' WHEN 'familiar' THEN 30000 WHEN 'personal' THEN 15000 END)::numeric
$$;
CREATE TABLE public.catalogos_qr_mesas (id uuid PRIMARY KEY, catalogo_id uuid);
CREATE TABLE public.pedidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid, numero_pedido text,
  cliente_nombre text, cliente_telefono text, estado text, items jsonb, total numeric, nota text,
  ubicacion_id uuid, origen text, mesa_id uuid, actualizado_en timestamptz
);
CREATE TABLE public.pedidos_qr_ventas (pedido_id uuid PRIMARY KEY);
CREATE TABLE public.usuarios (auth_user_id uuid, empresa_id uuid, activo boolean, permitir_acceso boolean);
CREATE TABLE public.pedidos_qr_cambios (
  pedido_id uuid, empresa_id uuid, usuario_id uuid, motivo text, items_anteriores jsonb,
  total_anterior numeric, nota_anterior text, items_nuevos jsonb, total_nuevo numeric, nota_nueva text
);
\ir ../database/migration_restaurante_variantes_comanda.sql

INSERT INTO public.catalogos_qr (id,public_token,empresa_id,estado) VALUES
  ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003','Activo');
INSERT INTO public.catalogos_qr_mesas VALUES ('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001');
INSERT INTO public.productos VALUES
  (1,'00000000-0000-0000-0000-000000000003','Pizza','P1',NULL,NULL,true,0,10000),
  (2,'00000000-0000-0000-0000-000000000003','Bebida','B1',NULL,NULL,true,3,5000);
INSERT INTO public.pizzas VALUES ('00000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000003',1,true,true);
INSERT INTO public.usuarios VALUES ('00000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-000000000003',true,true);
SELECT set_config('test.uid','00000000-0000-0000-0000-000000000006',false);
DO $$
DECLARE resultado jsonb; pedido uuid; total numeric; items jsonb;
BEGIN
  resultado := public.crear_pedido_catalogo_qr_publico('00000000-0000-0000-0000-000000000002','Mesa 1','00000000',
    '[{"producto_id":1,"cantidad":1,"configuracion_pizza":{"presentacion_id":"familiar"}},
      {"producto_id":1,"cantidad":1,"configuracion_pizza":{"presentacion_id":"personal"}}]',NULL);
  IF (resultado->>'total')::numeric <> 45000 THEN RAISE EXCEPTION 'Total de variantes incorrecto'; END IF;
  pedido := (resultado->>'id')::uuid;
  UPDATE public.pedidos SET origen='catalogo_qr_mesa',mesa_id='00000000-0000-0000-0000-000000000004',estado='completado' WHERE id=pedido;
  total := public.corregir_pedido_qr_mesa_variantes(pedido,
    '[{"producto_id":1,"cantidad":2,"configuracion_pizza":{"presentacion_id":"personal"}}]',NULL,'Cambio solicitado');
  SELECT p.items INTO items FROM public.pedidos p WHERE p.id=pedido AND p.estado='pendiente';
  IF total <> 30000 OR items IS NULL OR items->0->'configuracion_pizza'->>'presentacion_id' <> 'personal'
     OR (SELECT count(*) FROM public.pedidos_qr_cambios WHERE pedido_id=pedido) <> 1 THEN
    RAISE EXCEPTION 'Corrección o historial incorrectos';
  END IF;
  BEGIN
    PERFORM public.crear_pedido_catalogo_qr_publico('00000000-0000-0000-0000-000000000002','Mesa 1','00000000',
      '[{"producto_id":2,"cantidad":2},{"producto_id":2,"cantidad":2}]',NULL);
    RAISE EXCEPTION 'Se aceptó stock insuficiente';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'STOCK_INSUFICIENTE:%' THEN RAISE; END IF;
  END;
  PERFORM set_config('test.uid','00000000-0000-0000-0000-000000000099',false);
  BEGIN
    PERFORM public.corregir_pedido_qr_mesa_variantes(pedido,'[{"producto_id":2,"cantidad":1}]',NULL,'Sin acceso');
    RAISE EXCEPTION 'Se aceptó un usuario ajeno';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'USUARIO_SIN_ACCESO_A_PEDIDO_QR' THEN RAISE; END IF;
  END;
END $$;
