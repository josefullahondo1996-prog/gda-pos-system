-- Requiere migration_delivery_pago_catalogo.sql.
-- Los polígonos superpuestos usan la tarifa menor. Los radios conservan sus tramos.
BEGIN;
alter table public.delivery_zonas
  add column if not exists minimo_pedido numeric(14,2),
  add column if not exists envio_gratis_desde numeric(14,2);
do $$ begin
  if not exists (select 1 from pg_constraint where conname='delivery_zonas_importes_validos' and conrelid='public.delivery_zonas'::regclass) then
    alter table public.delivery_zonas add constraint delivery_zonas_importes_validos check (
      (minimo_pedido is null or minimo_pedido >= 0) and
      (envio_gratis_desde is null or envio_gratis_desde >= 0)
    );
  end if;
end $$;
-- Las firmas anteriores compiten con los argumentos opcionales de la actual.
drop function if exists public.crear_pedido_delivery_qr_publico(uuid,text,text,jsonb,text,text,uuid);
drop function if exists public.crear_pedido_delivery_qr_publico(uuid,text,text,jsonb,text,text,uuid,numeric,numeric,boolean,text,text,numeric);
create or replace function public.crear_pedido_delivery_qr_publico(
  p_token uuid, p_cliente_nombre text, p_cliente_telefono text, p_items jsonb,
  p_nota text, p_direccion text, p_zona_id uuid,
  p_latitud numeric default null, p_longitud numeric default null,
  p_sin_ubicacion boolean default false, p_destinatario text default null,
  p_destinatario_telefono text default null, p_pago_con numeric default null,
  p_metodo_pago text default 'efectivo', p_comprobante_path text default null
) returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
declare
  v_result jsonb; v_pedido_id uuid; v_empresa uuid; v_ubicacion uuid;
  v_costo numeric := 0; v_zona_id uuid; v_distancia numeric;
  v_minimo numeric; v_gratis numeric;
  v_acepta_efectivo boolean := true; v_acepta_transferencia boolean := false;
  v_acepta_tarjeta boolean := false; v_pago_estado text := 'pendiente_cobro';
begin
  if length(btrim(coalesce(p_direccion,''))) < 5 or length(p_direccion) > 300 then raise exception 'DIRECCION_INVALIDA'; end if;
  if (p_latitud is null) <> (p_longitud is null) then raise exception 'UBICACION_INVALIDA'; end if;
  if p_latitud is not null and (p_latitud < -90 or p_latitud > 90 or p_longitud < -180 or p_longitud > 180) then raise exception 'UBICACION_INVALIDA'; end if;
  if p_destinatario is not null and length(btrim(p_destinatario)) > 120 then raise exception 'DESTINATARIO_INVALIDO'; end if;
  if p_destinatario_telefono is not null and length(btrim(p_destinatario_telefono)) > 30 then raise exception 'TELEFONO_DESTINATARIO_INVALIDO'; end if;
  if p_destinatario_telefono is not null and length(regexp_replace(p_destinatario_telefono,'[^0-9]','','g')) < 8 then raise exception 'TELEFONO_DESTINATARIO_INVALIDO'; end if;
  if coalesce(p_metodo_pago,'') not in ('efectivo','transferencia','tarjeta') then raise exception 'METODO_PAGO_INVALIDO'; end if;

  select empresa_id, ubicacion_id into v_empresa, v_ubicacion from public.catalogos_qr
    where public_token=p_token and estado='Activo' and (expira_el is null or expira_el >= current_date);
  if not found then raise exception 'CATALOGO_NO_DISPONIBLE'; end if;
  select coalesce(acepta_efectivo,true),coalesce(acepta_transferencia,false),coalesce(acepta_tarjeta,false)
    into v_acepta_efectivo,v_acepta_transferencia,v_acepta_tarjeta
    from public.delivery_pago_configuracion where empresa_id=v_empresa;
  if not found then
    v_acepta_efectivo := true;
    v_acepta_transferencia := false;
    v_acepta_tarjeta := false;
  end if;
  if p_metodo_pago='efectivo' and not v_acepta_efectivo then raise exception 'METODO_PAGO_NO_DISPONIBLE'; end if;
  if p_metodo_pago='transferencia' and not v_acepta_transferencia then raise exception 'METODO_PAGO_NO_DISPONIBLE'; end if;
  if p_metodo_pago='tarjeta' and not v_acepta_tarjeta then raise exception 'METODO_PAGO_NO_DISPONIBLE'; end if;

  if p_metodo_pago='transferencia' then
    if p_comprobante_path is null or p_comprobante_path !~ ('^'||p_token::text||'/[0-9a-fA-F-]{36}\.(jpg|jpeg|png|webp)$') then
      raise exception 'COMPROBANTE_REQUERIDO';
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id='delivery-comprobantes' and o.name=p_comprobante_path) then
      raise exception 'COMPROBANTE_NO_ENCONTRADO';
    end if;
    v_pago_estado := 'comprobante_recibido';
  elsif p_comprobante_path is not null then
    raise exception 'COMPROBANTE_NO_ESPERADO';
  end if;

  if p_latitud is not null then
    select z.id,z.costo,public.delivery_distancia_km(p_latitud,p_longitud,z.centro_latitud,z.centro_longitud)
      into v_zona_id,v_costo,v_distancia
    from public.delivery_zonas z
    where z.empresa_id=v_empresa and z.activo and (z.ubicacion_id is null or z.ubicacion_id=v_ubicacion)
      and z.radio_km is not null and z.centro_latitud is not null
      and public.delivery_distancia_km(p_latitud,p_longitud,z.centro_latitud,z.centro_longitud)<=z.radio_km
    order by z.radio_km asc,(z.ubicacion_id is not null) desc,z.id limit 1;
  end if;
  if v_zona_id is null and p_latitud is not null then
    select z.id,z.costo into v_zona_id,v_costo from public.delivery_zonas z
    where z.empresa_id=v_empresa and z.activo and (z.ubicacion_id is null or z.ubicacion_id=v_ubicacion)
      and jsonb_array_length(coalesce(z.poligono,'[]'::jsonb))>=3
      and public.delivery_punto_en_poligono(z.poligono,p_latitud,p_longitud)
    order by z.costo asc,(z.ubicacion_id is not null) desc,z.id limit 1;
  end if;
  if v_zona_id is null and p_zona_id is not null then
    select z.id,z.costo into v_zona_id,v_costo from public.delivery_zonas z
    where z.id=p_zona_id and z.empresa_id=v_empresa and z.activo
      and (z.ubicacion_id is null or z.ubicacion_id=v_ubicacion)
      and z.radio_km is null and jsonb_array_length(coalesce(z.poligono,'[]'::jsonb))<3;
  end if;
  if v_zona_id is null and not coalesce(p_sin_ubicacion,false) then
    if p_latitud is null then raise exception 'UBICACION_REQUERIDA'; else raise exception 'ZONA_FUERA_DE_COBERTURA'; end if;
  end if;
  v_costo := coalesce(v_costo,0);
  if p_pago_con is not null and (p_pago_con<0 or p_pago_con>999999999999) then raise exception 'MONTO_EFECTIVO_INVALIDO'; end if;

  v_result := public.crear_pedido_catalogo_qr_publico(p_token,p_cliente_nombre,p_cliente_telefono,p_items,p_nota);
  v_pedido_id := (v_result->>'id')::uuid;
  if v_zona_id is not null then
    select minimo_pedido,envio_gratis_desde into v_minimo,v_gratis
      from public.delivery_zonas where id=v_zona_id and empresa_id=v_empresa;
    if v_minimo is not null and (v_result->>'total')::numeric < v_minimo then
      raise exception 'PEDIDO_MINIMO_NO_ALCANZADO';
    end if;
    if v_gratis is not null and (v_result->>'total')::numeric >= v_gratis then v_costo := 0; end if;
  end if;

  if p_metodo_pago='efectivo' and p_pago_con is not null and p_pago_con<(v_result->>'total')::numeric+v_costo then raise exception 'EFECTIVO_INSUFICIENTE'; end if;
  update public.pedidos set delivery_tipo='delivery',delivery_direccion=btrim(p_direccion),delivery_zona_id=v_zona_id,
    delivery_costo=v_costo,delivery_estado='recibido',delivery_actualizado_en=now(),
    delivery_latitud=p_latitud,delivery_longitud=p_longitud,delivery_distancia_km=v_distancia,
    delivery_sin_ubicacion=coalesce(p_sin_ubicacion,false),
    delivery_destinatario=nullif(btrim(coalesce(p_destinatario,'')),''),
    delivery_destinatario_telefono=nullif(btrim(coalesce(p_destinatario_telefono,'')),''),
    delivery_pago_con=case when p_metodo_pago='efectivo' then p_pago_con else null end,
    delivery_metodo_pago=p_metodo_pago,delivery_pago_estado=v_pago_estado,
    delivery_comprobante_path=p_comprobante_path,total=total+v_costo
  where id=v_pedido_id and empresa_id=v_empresa;
  return v_result||jsonb_build_object('total',(v_result->>'total')::numeric+v_costo,
    'delivery_costo',v_costo,'delivery_zona_id',v_zona_id,'delivery_distancia_km',v_distancia,
    'delivery_metodo_pago',p_metodo_pago,'delivery_pago_estado',v_pago_estado);
end; $$;
revoke all on function public.crear_pedido_delivery_qr_publico(uuid,text,text,jsonb,text,text,uuid,numeric,numeric,boolean,text,text,numeric,text,text) from public;
grant execute on function public.crear_pedido_delivery_qr_publico(uuid,text,text,jsonb,text,text,uuid,numeric,numeric,boolean,text,text,numeric,text,text) to anon,authenticated;

create or replace function public.listar_zonas_delivery_qr_publico_v2(p_token uuid)
returns table(id uuid,nombre text,costo numeric,poligono jsonb,centro_latitud numeric,centro_longitud numeric,radio_km numeric,minimo_pedido numeric,envio_gratis_desde numeric,ubicacion_id uuid)
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select z.id,z.nombre,z.costo,z.poligono,z.centro_latitud,z.centro_longitud,z.radio_km,z.minimo_pedido,z.envio_gratis_desde,z.ubicacion_id
  from public.delivery_zonas z join public.catalogos_qr c on c.empresa_id=z.empresa_id
  where c.public_token=p_token and c.estado='Activo' and (c.expira_el is null or c.expira_el>=current_date)
    and z.activo and (z.ubicacion_id is null or z.ubicacion_id=c.ubicacion_id)
  order by z.radio_km nulls last,z.nombre;
$$;
revoke all on function public.listar_zonas_delivery_qr_publico_v2(uuid) from public;
grant execute on function public.listar_zonas_delivery_qr_publico_v2(uuid) to anon,authenticated;


-- Asignación interna. El pedido ya existe y la asignación puede reintentarse sin duplicarlo.
create or replace function public.asignar_repartidor_restaurante(p_pedido_id uuid,p_repartidor_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare p public.pedidos%rowtype;
begin
  select * into p from public.pedidos where id=p_pedido_id for update;
  if not found or not public.delivery_usuario_puede_administrar(p.empresa_id) then raise exception 'DELIVERY_SIN_PERMISO'; end if;
  if p.delivery_tipo is distinct from 'delivery' or p.estado='cancelado' or p.delivery_estado in ('entregado','cancelado') then raise exception 'DELIVERY_NO_ASIGNABLE'; end if;
  if p_repartidor_id is not null and not exists (select 1 from public.delivery_repartidores d join public.usuarios u on u.auth_user_id=d.usuario_auth_id and u.empresa_id=d.empresa_id
    where d.empresa_id=p.empresa_id and d.usuario_auth_id=p_repartidor_id and d.activo and u.activo and u.permitir_acceso) then raise exception 'REPARTIDOR_NO_DISPONIBLE'; end if;
  if p.delivery_repartidor_id is not distinct from p_repartidor_id then return; end if;
  update public.pedidos set delivery_repartidor_id=p_repartidor_id,
    delivery_estado=case when p_repartidor_id is not null then 'asignado'
      when p.estado='completado' then 'listo' when p.estado='en_preparacion' then 'preparando' else 'recibido' end,
    delivery_actualizado_en=now()
    where id=p.id and empresa_id=p.empresa_id;
  -- La aceptación pertenece al repartidor anterior si cambia la asignación.
  if exists (select 1 from pg_attribute where attrelid='public.pedidos'::regclass and attname='delivery_aceptado_en' and not attisdropped) then
    execute 'update public.pedidos set delivery_aceptado_en=null where id=$1' using p.id;
  end if;
end $$;
revoke all on function public.asignar_repartidor_restaurante(uuid,uuid) from public,anon;
grant execute on function public.asignar_repartidor_restaurante(uuid,uuid) to authenticated;

notify pgrst,'reload schema';
COMMIT;
