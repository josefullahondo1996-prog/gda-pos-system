export function productoTieneConfiguracionCocina(ajustes = {}) {
  return ajustes.enable_table_qr_orders === true || ajustes.business_type === 'Restaurante';
}

export function prepararDatosAdicionalesProducto(adicionales = {}, ajustes = {}) {
  if (!productoTieneConfiguracionCocina(ajustes)) return { ...adicionales };
  return {
    ...adicionales,
    gastronomia_configurada: true,
    gastronomia_visible_pos: adicionales.gastronomia_visible_pos ?? true,
    gastronomia_enviar_cocina: adicionales.gastronomia_enviar_cocina ?? (ajustes.pizza_send_to_kitchen !== false),
    gastronomia_estacion_id: String(adicionales.gastronomia_estacion_id || '').trim(),
    gastronomia_etiqueta_cocina: String(adicionales.gastronomia_etiqueta_cocina || '').trim() || null,
  };
}

export function productoVisibleEnMenuRestaurante(producto = {}) {
  const adicionales = producto.datos_adicionales && typeof producto.datos_adicionales === 'object'
    ? producto.datos_adicionales
    : {};
  const configuracionGastronomica = adicionales.gastronomia_configurada === true
    || Object.prototype.hasOwnProperty.call(adicionales, 'gastronomia_enviar_cocina')
    || Boolean(String(adicionales.gastronomia_estacion_id || '').trim())
    || Boolean(String(adicionales.gastronomia_etiqueta_cocina || '').trim());
  return configuracionGastronomica && adicionales.gastronomia_visible_pos !== false;
}
