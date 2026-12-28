-- Solo para una instancia PostgreSQL local vacía y descartable.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-000000000001'::uuid $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
END $$;
CREATE TABLE public.usuarios(auth_user_id uuid,empresa_id uuid,activo boolean,permitir_acceso boolean);
CREATE TABLE public.catalogos_qr_mesas(id uuid PRIMARY KEY);
CREATE TABLE public.pedidos(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),empresa_id uuid,numero_pedido text,cliente_nombre text,cliente_telefono text,estado text,items jsonb,total numeric,nota text,ubicacion_id uuid,origen text,mesa_id uuid,mesa_nombre text,actualizado_en timestamptz);
CREATE TABLE public.pedidos_qr_ventas(pedido_id uuid PRIMARY KEY,empresa_id uuid,venta_id text,estado_pago text);
CREATE TABLE public.pedidos_qr_cambios(pedido_id uuid,empresa_id uuid,usuario_id uuid,motivo text,items_anteriores jsonb,total_anterior numeric,nota_anterior text,items_nuevos jsonb,total_nuevo numeric,nota_nueva text);
CREATE TABLE public.ventas_prueba(id text);
CREATE FUNCTION public.registrar_venta(jsonb,jsonb,uuid) RETURNS text LANGUAGE plpgsql AS $$
BEGIN INSERT INTO public.ventas_prueba VALUES ('venta-prueba'); RETURN 'venta-prueba'; END $$;
\ir ../supabase/migrations/20261223000000_restaurante_cobro_aparte.sql
INSERT INTO usuarios VALUES ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002',true,true);
INSERT INTO catalogos_qr_mesas VALUES ('00000000-0000-0000-0000-000000000003');
INSERT INTO pedidos(id,empresa_id,numero_pedido,estado,items,total,origen,mesa_id,mesa_nombre)
VALUES('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000002','MESA-1','completado',
'[{"producto_id":"1","cantidad":1,"precio_unitario":100,"subtotal":100},{"producto_id":"2","cantidad":1,"precio_unitario":200,"subtotal":200}]',300,'catalogo_qr_mesa','00000000-0000-0000-0000-000000000003','Mesa 1');
SELECT registrar_venta_pedidos_qr_aparte(
'[{"pedido_id":"00000000-0000-0000-0000-000000000004","lineas":[{"indice":0,"item":{"producto_id":"1","cantidad":1,"precio_unitario":100,"subtotal":100}}]}]',
'{"empresa_id":"00000000-0000-0000-0000-000000000002","estado_pago":"Pagado","total":100}',
'[{"producto_id":"1","cantidad":1,"precio_unitario":100,"subtotal":100}]',null);
DO $$ BEGIN
IF (SELECT total FROM pedidos WHERE id='00000000-0000-0000-0000-000000000004') <> 200
 OR (SELECT count(*) FROM pedidos_qr_ventas) <> 1 OR (SELECT count(*) FROM ventas_prueba) <> 1
 THEN RAISE EXCEPTION 'Resultado parcial incorrecto'; END IF;
END $$;
DO $$ BEGIN
  BEGIN
    PERFORM registrar_venta_pedidos_qr_aparte(
      '[{"pedido_id":"00000000-0000-0000-0000-000000000004","lineas":[{"indice":0,"item":{"producto_id":"1","cantidad":1,"precio_unitario":100,"subtotal":100}}]}]',
      '{"empresa_id":"00000000-0000-0000-0000-000000000002","estado_pago":"Pagado","total":100}',
      '[{"producto_id":"1","cantidad":1,"precio_unitario":100,"subtotal":100}]',NULL);
    RAISE EXCEPTION 'Se aceptó una selección desactualizada';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'PEDIDO_QR_CUENTA_CAMBIO' THEN RAISE; END IF;
  END;
  IF (SELECT count(*) FROM ventas_prueba) <> 1 THEN RAISE EXCEPTION 'Venta duplicada'; END IF;
END $$;
SELECT registrar_venta_pedidos_qr_aparte(
'[{"pedido_id":"00000000-0000-0000-0000-000000000004","lineas":[{"indice":0,"item":{"producto_id":"2","cantidad":1,"precio_unitario":200,"subtotal":200}}]}]',
'{"empresa_id":"00000000-0000-0000-0000-000000000002","estado_pago":"Pagado","total":200}',
'[{"producto_id":"2","cantidad":1,"precio_unitario":200,"subtotal":200}]',null);
DO $$ BEGIN IF (SELECT count(*) FROM pedidos_qr_ventas) <> 2 THEN RAISE EXCEPTION 'Saldo incorrecto'; END IF; END $$;

