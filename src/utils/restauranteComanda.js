// Las opciones en distinto orden representan la misma configuración.
export function claveConfiguracionPizza(productoId, configuracion = {}) {
  return JSON.stringify([
    String(productoId),
    String(configuracion.presentacion_id ?? ''),
    [...(Array.isArray(configuracion.adicionales) ? configuracion.adicionales : [])].map(String).sort(),
    Boolean(configuracion.mitad_mitad),
    String(configuracion.observaciones || '').trim(),
  ]);
}

export function agregarLineaPizza(lineas, producto, seleccion, crearId) {
  const clave = claveConfiguracionPizza(producto.id, seleccion.configuracion_pizza);
  const indice = lineas.findIndex((linea) => linea.configuracion_pizza
    && claveConfiguracionPizza(linea.producto_id, linea.configuracion_pizza) === clave);
  if (indice >= 0) return lineas.map((linea, i) => i === indice ? { ...linea, cantidad: linea.cantidad + 1 } : linea);
  return [...lineas, {
    linea_id: crearId(), producto_id: producto.id, nombre: seleccion.nombre, codigo: producto.codigo,
    precio_unitario: Number(seleccion.precio) || 0, cantidad: 1, stock_disponible: null,
    configuracion_pizza: seleccion.configuracion_pizza,
  }];
}
