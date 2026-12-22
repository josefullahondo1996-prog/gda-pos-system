import test from 'node:test';
import assert from 'node:assert/strict';
import { prepararDatosAdicionalesProducto, productoTieneConfiguracionCocina, productoVisibleEnMenuRestaurante } from '../src/utils/restauranteProducto.js';

test('muestra configuración de cocina al habilitar Restaurante o elegir tipo Restaurante', () => {
  assert.equal(productoTieneConfiguracionCocina({ enable_table_qr_orders: true, business_type: 'Repuestos' }), true);
  assert.equal(productoTieneConfiguracionCocina({ business_type: 'Restaurante' }), true);
  assert.equal(productoTieneConfiguracionCocina({ business_type: 'Repuestos' }), false);
});

test('guarda destino y etiqueta, y conserva el estado explícito de envío a cocina', () => {
  const datos = prepararDatosAdicionalesProducto({
    gastronomia_enviar_cocina: false,
    gastronomia_estacion_id: '  plancha  ',
    gastronomia_etiqueta_cocina: '  Sin cebolla  ',
  }, { enable_table_qr_orders: true });

  assert.equal(datos.gastronomia_configurada, true);
  assert.equal(datos.gastronomia_enviar_cocina, false);
  assert.equal(datos.gastronomia_estacion_id, 'plancha');
  assert.equal(datos.gastronomia_etiqueta_cocina, 'Sin cebolla');
});

test('un producto nuevo queda habilitado para cocina por defecto', () => {
  const datos = prepararDatosAdicionalesProducto({}, { enable_table_qr_orders: true });
  assert.equal(datos.gastronomia_enviar_cocina, true);
  assert.equal(datos.gastronomia_visible_pos, true);
  assert.equal(datos.gastronomia_estacion_id, '');
  assert.equal(datos.gastronomia_etiqueta_cocina, null);
});

test('el POS Restaurante muestra solo productos configurados y habilitados para su menú', () => {
  assert.equal(productoVisibleEnMenuRestaurante({ datos_adicionales: {} }), false);
  assert.equal(productoVisibleEnMenuRestaurante({ datos_adicionales: { gastronomia_configurada: true } }), true);
  assert.equal(productoVisibleEnMenuRestaurante({ datos_adicionales: { gastronomia_enviar_cocina: false } }), true);
  assert.equal(productoVisibleEnMenuRestaurante({ datos_adicionales: { gastronomia_configurada: true, gastronomia_visible_pos: false } }), false);
  const oculto = prepararDatosAdicionalesProducto({ gastronomia_visible_pos: false }, { enable_table_qr_orders: true });
  assert.equal(productoVisibleEnMenuRestaurante({ datos_adicionales: oculto }), false);
});
