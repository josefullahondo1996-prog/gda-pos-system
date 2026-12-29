export function productoTieneConfiguracionCocina(ajustes = {}) {
  return ajustes.enable_table_qr_orders === true || ajustes.business_type === 'Restaurante';
}

export function prepararDatosAdicionalesProducto(adicionales = {}, ajustes = {}) {
  if (!productoTieneConfiguracionCocina(ajustes) || !productoEsGastronomico({ datos_adicionales: adicionales })) return { ...adicionales };
  return {
    ...adicionales,
    gastronomia_catalogo: true,
    gastronomia_configurada: true,
    gastronomia_visible_pos: adicionales.gastronomia_visible_pos ?? true,
    gastronomia_enviar_cocina: adicionales.gastronomia_enviar_cocina ?? (ajustes.pizza_send_to_kitchen !== false),
    gastronomia_estacion_id: String(adicionales.gastronomia_estacion_id || '').trim(),
    gastronomia_etiqueta_cocina: String(adicionales.gastronomia_etiqueta_cocina || '').trim() || null,
  };
}

export function productoEsGastronomico(producto = {}) {
  const adicionales = producto.datos_adicionales && typeof producto.datos_adicionales === 'object'
    ? producto.datos_adicionales
    : {};
  if (typeof adicionales.gastronomia_catalogo === 'boolean') return adicionales.gastronomia_catalogo;
  return adicionales.gastronomia_configurada === true
    || adicionales.es_pizza === true
    || Object.prototype.hasOwnProperty.call(adicionales, 'gastronomia_enviar_cocina')
    || Object.prototype.hasOwnProperty.call(adicionales, 'gastronomia_permitir_notas')
    || Object.prototype.hasOwnProperty.call(adicionales, 'gastronomia_canales')
    || Boolean(String(adicionales.gastronomia_estacion_id || '').trim())
    || Boolean(String(adicionales.gastronomia_etiqueta_cocina || '').trim());
}

export function productoVisibleEnMenuRestaurante(producto = {}) {
  const adicionales = producto.datos_adicionales && typeof producto.datos_adicionales === 'object'
    ? producto.datos_adicionales
    : {};
  return productoEsGastronomico(producto) && adicionales.gastronomia_visible_pos !== false;
}
