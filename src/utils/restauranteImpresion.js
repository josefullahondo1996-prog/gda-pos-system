export const idImpresora = (p) => String(p?.id || `${p?.name || ''}-${p?.ip || ''}`);

// Las tareas persistidas determinan qué productos corresponden a cada estación.
export function planificarImpresionCocina(pedido, tareas, estaciones, impresoras, predeterminada) {
  const propias = (tareas || []).filter((t) => t.pedido_id === pedido.id);
  const trabajos = [];
  const avisos = [];
  if (!propias.length) {
    if (predeterminada) trabajos.push({ pedido, impresora: predeterminada });
    else avisos.push('No hay impresora predeterminada para la comanda.');
    return { trabajos, avisos };
  }
  for (const tarea of propias) {
    const estacion = estaciones.find((e) => String(e.id) === String(tarea.estacion_id));
    if (estacion?.impresion_pausada) continue;
    const impresora = estacion?.impresora_id
      ? impresoras.find((p) => idImpresora(p) === String(estacion.impresora_id))
      : predeterminada;
    if (!impresora) {
      avisos.push(`Falta impresora para ${tarea.estacion_nombre || 'la estación'}.`);
      continue;
    }
    trabajos.push({ pedido: { ...pedido, items: tarea.items, estacion_nombre: tarea.estacion_nombre }, impresora });
  }
  return { trabajos, avisos };
}
