import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarPoligono, importarGeoJson, tarifaDelivery, cumpleMinimoDelivery, listarZonasDelivery } from '../src/utils/zonasDelivery.js';
test('GeoJSON convierte longitud y latitud y elimina cierre', () => {
  assert.deepEqual(importarGeoJson('{"type":"Polygon","coordinates":[[[-57,-25],[-58,-25],[-58,-26],[-57,-25]]]}'), [[-25,-57],[-25,-58],[-26,-58]]);
  assert.throws(() => validarPoligono([[91,0],[0,0],[1,1]]));
});
test('mínimo y envío gratis se calculan sobre el subtotal', () => {
  const zona = { costo: 8000, minimo_pedido: 40000, envio_gratis_desde: 70000 };
  assert.equal(cumpleMinimoDelivery(zona, 39999), false);
  assert.equal(cumpleMinimoDelivery(zona, 40000), true);
  assert.equal(tarifaDelivery(zona, 69999), 8000);
  assert.equal(tarifaDelivery(zona, 70000), 0);
});
test('listado anterior como compatibilidad cuando falta RPC v2', async () => {
  const llamadas = [];
  const cliente = { rpc: async (nombre) => { llamadas.push(nombre); return llamadas.length === 1 ? { error: { code: 'PGRST202' } } : { data: [1] }; } };
  assert.deepEqual(await listarZonasDelivery(cliente, 'token'), { data: [1] });
  assert.equal(llamadas.length, 2);
});
