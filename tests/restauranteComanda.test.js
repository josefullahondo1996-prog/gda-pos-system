import test from 'node:test';
import assert from 'node:assert/strict';
import { agregarLineaPizza, claveConfiguracionPizza } from '../src/utils/restauranteComanda.js';

const producto = { id: 12, codigo: 'P12' };
const seleccion = (tamano, adicionales = [], observaciones = '') => ({
  nombre: `Pizza ${tamano}`, precio: 25000,
  configuracion_pizza: { presentacion_id: tamano, adicionales, observaciones, mitad_mitad: false },
});

test('conserva distintas variantes del mismo producto', () => {
  const primera = agregarLineaPizza([], producto, seleccion('familiar'), () => '1');
  const segunda = agregarLineaPizza(primera, producto, seleccion('personal'), () => '2');
  assert.equal(segunda.length, 2);
  assert.equal(segunda[0].configuracion_pizza.presentacion_id, 'familiar');
  assert.equal(segunda[1].configuracion_pizza.presentacion_id, 'personal');
});

test('agrupa configuraciones iguales aunque cambie el orden de adicionales', () => {
  const primera = agregarLineaPizza([], producto, seleccion('familiar', ['b', 'a']), () => '1');
  const segunda = agregarLineaPizza(primera, producto, seleccion('familiar', ['a', 'b']), () => '2');
  assert.equal(segunda.length, 1);
  assert.equal(segunda[0].cantidad, 2);
  assert.equal(primera[0].cantidad, 1);
});

test('las notas distinguen las líneas', () => {
  assert.notEqual(claveConfiguracionPizza(12, seleccion('p', [], 'sin cebolla').configuracion_pizza),
    claveConfiguracionPizza(12, seleccion('p', [], 'con cebolla').configuracion_pizza));
});
