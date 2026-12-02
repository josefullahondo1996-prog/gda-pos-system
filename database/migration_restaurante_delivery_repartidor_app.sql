-- Funciones seguras para la app movil PyPos Delivery.
-- Aplicar despues de migration_restaurante_delivery_cobro_facturacion.sql.
-- No abre acceso directo de escritura del repartidor a pedidos ni a usuarios.

ALTER TABLE public.delivery_repartidores
  ADD COLUMN IF NOT EXISTS en_linea boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS en_linea_actualizado_en timestamptz;

ALTER TABLE public.pedidos
  ADD COLUMN IF NOT EXISTS delivery_aceptado_en timestamptz,
  ADD COLUMN IF NOT EXISTS delivery_calificacion_repartidor smallint
    CHECK (delivery_calificacion_repartidor IS NULL OR delivery_calificacion_repartidor BETWEEN 1 AND 5);

ALTER TABLE public.pedidos_delivery_eventos
  DROP CONSTRAINT IF EXISTS pedidos_delivery_eventos_evento_check;
ALTER TABLE public.pedidos_delivery_eventos
  ADD CONSTRAINT pedidos_delivery_eventos_evento_check
    CHECK (evento IN ('pedido_recibido','estado_cambiado','pedido_cancelado','repartidor_cambiado','pedido_aceptado_repartidor'));

CREATE OR REPLACE FUNCTION public.registrar_evento_pedido_delivery()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE v_evento text;
BEGIN
  IF NEW.delivery_tipo IS DISTINCT FROM 'delivery' THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    v_evento := 'pedido_recibido';
  ELSIF OLD.delivery_tipo IS DISTINCT FROM NEW.delivery_tipo THEN
    v_evento := 'pedido_recibido';
  ELSIF OLD.delivery_estado IS DISTINCT FROM NEW.delivery_estado THEN
    v_evento := CASE WHEN NEW.delivery_estado = 'cancelado' THEN 'pedido_cancelado' ELSE 'estado_cambiado' END;
  ELSIF OLD.delivery_repartidor_id IS DISTINCT FROM NEW.delivery_repartidor_id THEN
    v_evento := 'repartidor_cambiado';
  ELSIF OLD.delivery_aceptado_en IS NULL AND NEW.delivery_aceptado_en IS NOT NULL THEN
    v_evento := 'pedido_aceptado_repartidor';
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO public.pedidos_delivery_eventos (
    empresa_id, pedido_id, numero_pedido, evento,
    estado_anterior, estado_nuevo, repartidor_anterior_id, repartidor_nuevo_id,
    motivo, usuario_id
  ) VALUES (
    NEW.empresa_id, NEW.id, NEW.numero_pedido, v_evento,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.delivery_estado END,
    NEW.delivery_estado,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.delivery_repartidor_id END,
    NEW.delivery_repartidor_id,
    CASE WHEN NEW.delivery_estado = 'cancelado' THEN nullif(btrim(coalesce(NEW.delivery_cancelado_motivo,'')), '') ELSE NULL END,
    auth.uid()
  );
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.registrar_evento_pedido_delivery() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.configurar_estado_repartidor_delivery(p_empresa_id uuid, p_en_linea boolean)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE v_repartidor public.delivery_repartidores%rowtype;
BEGIN
  IF auth.uid() IS NULL OR p_empresa_id IS NULL OR p_en_linea IS NULL THEN
    RAISE EXCEPTION 'ESTADO_REPARTIDOR_INVALIDO';
  END IF;

  UPDATE public.delivery_repartidores d
  SET en_linea = p_en_linea,
      en_linea_actualizado_en = now()
  FROM public.usuarios u
  WHERE d.usuario_auth_id = auth.uid()
    AND d.empresa_id = p_empresa_id
    AND d.activo IS TRUE
    AND u.auth_user_id = auth.uid()
    AND u.empresa_id = d.empresa_id
    AND u.activo IS TRUE
    AND u.permitir_acceso IS TRUE
  RETURNING d.* INTO v_repartidor;

  IF NOT FOUND THEN RAISE EXCEPTION 'REPARTIDOR_NO_HABILITADO'; END IF;
  RETURN jsonb_build_object('en_linea', v_repartidor.en_linea,
    'actualizado_en', v_repartidor.en_linea_actualizado_en);
END;
$$;
REVOKE ALL ON FUNCTION public.configurar_estado_repartidor_delivery(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.configurar_estado_repartidor_delivery(uuid,boolean) TO authenticated;

-- La asignacion del pedido sigue siendo del administrador. El repartidor solo
-- puede aceptar el pedido que ya se le asigno y que todavia no confirmo.
CREATE OR REPLACE FUNCTION public.aceptar_pedido_delivery_repartidor(p_pedido_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE v_pedido public.pedidos%rowtype;
BEGIN
  IF auth.uid() IS NULL OR p_pedido_id IS NULL THEN RAISE EXCEPTION 'PEDIDO_INVALIDO'; END IF;

  SELECT p.* INTO v_pedido
  FROM public.pedidos p
  JOIN public.delivery_repartidores d
    ON d.empresa_id = p.empresa_id AND d.usuario_auth_id = auth.uid()
    AND d.activo IS TRUE AND d.en_linea IS TRUE
  JOIN public.usuarios u
    ON u.empresa_id = p.empresa_id AND u.auth_user_id = auth.uid()
    AND u.activo IS TRUE AND u.permitir_acceso IS TRUE
  WHERE p.id = p_pedido_id
    AND p.delivery_tipo = 'delivery'
    AND p.delivery_repartidor_id = auth.uid()
  FOR UPDATE OF p;

  IF NOT FOUND THEN RAISE EXCEPTION 'PEDIDO_NO_ASIGNADO_O_REPARTIDOR_FUERA_DE_LINEA'; END IF;
  IF v_pedido.estado = 'cancelado' OR v_pedido.delivery_estado IN ('cancelado','entregado','en_camino') THEN
    RAISE EXCEPTION 'PEDIDO_NO_DISPONIBLE';
  END IF;
  IF v_pedido.delivery_aceptado_en IS NOT NULL THEN
    RETURN jsonb_build_object('id',v_pedido.id,'numero_pedido',v_pedido.numero_pedido,
      'delivery_aceptado_en',v_pedido.delivery_aceptado_en);
  END IF;

  UPDATE public.pedidos
  SET delivery_aceptado_en = now(), delivery_actualizado_en = now()
  WHERE id = v_pedido.id AND empresa_id = v_pedido.empresa_id
  RETURNING * INTO v_pedido;

  RETURN jsonb_build_object('id',v_pedido.id,'numero_pedido',v_pedido.numero_pedido,
    'delivery_aceptado_en',v_pedido.delivery_aceptado_en);
END;
$$;
REVOKE ALL ON FUNCTION public.aceptar_pedido_delivery_repartidor(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aceptar_pedido_delivery_repartidor(uuid) TO authenticated;

-- Refuerza el inicio del viaje: el pedido debe estar asignado, aceptado y listo.
CREATE OR REPLACE FUNCTION public.actualizar_estado_pedido_delivery_repartidor(
  p_pedido_id uuid,
  p_estado_nuevo text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE v_pedido public.pedidos%rowtype;
BEGIN
  IF auth.uid() IS NULL OR p_pedido_id IS NULL OR p_estado_nuevo IS DISTINCT FROM 'en_camino' THEN
    RAISE EXCEPTION 'ESTADO_INVALIDO_USE_FINALIZAR_ENTREGA_PARA_ENTREGAR';
  END IF;
  SELECT p.* INTO v_pedido
  FROM public.pedidos p
  JOIN public.delivery_repartidores d ON d.empresa_id=p.empresa_id
    AND d.usuario_auth_id=auth.uid() AND d.activo IS TRUE
  JOIN public.usuarios u ON u.empresa_id=p.empresa_id
    AND u.auth_user_id=auth.uid() AND u.activo IS TRUE AND u.permitir_acceso IS TRUE
  WHERE p.id=p_pedido_id AND p.delivery_tipo='delivery'
    AND p.delivery_repartidor_id=auth.uid()
  FOR UPDATE OF p;
  IF NOT FOUND THEN RAISE EXCEPTION 'PEDIDO_DELIVERY_NO_ASIGNADO'; END IF;
  IF v_pedido.delivery_aceptado_en IS NULL THEN RAISE EXCEPTION 'PEDIDO_DELIVERY_NO_ACEPTADO'; END IF;
  IF v_pedido.estado <> 'completado' OR v_pedido.delivery_estado NOT IN ('asignado','listo') THEN
    RAISE EXCEPTION 'PEDIDO_DELIVERY_NO_LISTO_PARA_SALIR';
  END IF;
  UPDATE public.pedidos SET delivery_estado='en_camino', delivery_actualizado_en=now()
    WHERE id=v_pedido.id AND empresa_id=v_pedido.empresa_id;
  RETURN jsonb_build_object('id',v_pedido.id,'numero_pedido',v_pedido.numero_pedido,'delivery_estado','en_camino');
END;
$$;
REVOKE ALL ON FUNCTION public.actualizar_estado_pedido_delivery_repartidor(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.actualizar_estado_pedido_delivery_repartidor(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.calificar_entrega_delivery_repartidor(
  p_pedido_id uuid,
  p_calificacion smallint
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE v_pedido public.pedidos%rowtype;
BEGIN
  IF auth.uid() IS NULL OR p_pedido_id IS NULL OR p_calificacion IS NULL OR p_calificacion NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION 'CALIFICACION_DELIVERY_INVALIDA';
  END IF;
  UPDATE public.pedidos p
  SET delivery_calificacion_repartidor = p_calificacion
  FROM public.delivery_repartidores d, public.usuarios u
  WHERE p.id = p_pedido_id
    AND p.delivery_tipo = 'delivery'
    AND p.delivery_estado = 'entregado'
    AND p.delivery_repartidor_id = auth.uid()
    AND d.empresa_id = p.empresa_id AND d.usuario_auth_id = auth.uid() AND d.activo IS TRUE
    AND u.empresa_id = p.empresa_id AND u.auth_user_id = auth.uid()
    AND u.activo IS TRUE AND u.permitir_acceso IS TRUE
  RETURNING p.* INTO v_pedido;
  IF NOT FOUND THEN RAISE EXCEPTION 'ENTREGA_NO_DISPONIBLE_PARA_CALIFICAR'; END IF;
  RETURN jsonb_build_object('id', v_pedido.id, 'calificacion', v_pedido.delivery_calificacion_repartidor);
END;
$$;
REVOKE ALL ON FUNCTION public.calificar_entrega_delivery_repartidor(uuid,smallint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.calificar_entrega_delivery_repartidor(uuid,smallint) TO authenticated;
