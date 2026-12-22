import test from 'node:test';
import assert from 'node:assert/strict';
import { idImpresora, planificarImpresionCocina } from '../src/utils/restauranteImpresion.js';
import { buildEscPosKitchenTicket } from '../src/utils/escposPrinter.js';

test('separa las líneas y respeta la impresora y la pausa de cada estación', () => {
  const pedido = { id: 'p', items: [{ nombre: 'Pizza' }, { nombre: 'Agua' }] };
  const tareas = [
    { pedido_id: 'p', estacion_id: 'c', estacion_nombre: 'Cocina', items: [pedido.items[0]] },
    { pedido_id: 'p', estacion_id: 'b', estacion_nombre: 'Bar', items: [pedido.items[1]] },
  ];
  const impresoras = [{ id: 'uno' }, { id: 'dos' }];
  const estaciones = [{ id: 'c', impresora_id: 'uno' }, { id: 'b', impresora_id: 'dos', impresion_pausada: true }];
  const plan = planificarImpresionCocina(pedido, tareas, estaciones, impresoras, null);
  assert.equal(plan.trabajos.length, 1);
  assert.deepEqual(plan.trabajos[0].pedido.items, [pedido.items[0]]);
  assert.equal(idImpresora(plan.trabajos[0].impresora), 'uno');
  assert.deepEqual(plan.avisos, []);
});

test('una impresora configurada ausente genera aviso y no redirige el ticket', () => {
  const plan = planificarImpresionCocina({ id: 'p' },
    [{ pedido_id: 'p', estacion_id: 'c', estacion_nombre: 'Cocina', items: [] }],
    [{ id: 'c', impresora_id: 'inexistente' }], [], { id: 'general' });
  assert.equal(plan.trabajos.length, 0);
  assert.equal(plan.avisos.length, 1);
});

test('el ticket de cocina imprime la etiqueta configurada en el producto', () => {
  const bytes = Buffer.from(buildEscPosKitchenTicket({
    numero_pedido: 'KOT-1',
    items: [{ nombre: 'Hamburguesa', cantidad: 1, etiqueta_cocina: 'Sin cebolla' }],
  }), 'base64');
  const texto = bytes.toString('latin1');
  assert.match(texto, /HAMBURGUESA/);
  assert.match(texto, /Sin cebolla/);
});
