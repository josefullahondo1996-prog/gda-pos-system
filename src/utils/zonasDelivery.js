export function validarPoligono(coordenadas) {
  if (!Array.isArray(coordenadas)) throw new Error('El archivo no contiene un polígono.');
  const puntos = coordenadas.map((p) => {
    if (!Array.isArray(p) || p[0] == null || p[1] == null) throw new Error('Coordenada inválida.');
    const [lat, lng] = p.map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error('Coordenada inválida.');
    return [lat, lng];
  });
  if (puntos.length > 1 && puntos[0][0] === puntos.at(-1)[0] && puntos[0][1] === puntos.at(-1)[1]) puntos.pop();
  if (puntos.length < 3 || puntos.length > 500 || new Set(puntos.map(String)).size < 3) throw new Error('El polígono necesita entre 3 y 500 puntos distintos.');
  return puntos;
}

export function importarGeoJson(texto) {
  const data = JSON.parse(texto);
  const geo = data.type === 'FeatureCollection' && data.features?.length === 1 ? data.features[0] : data;
  const figura = geo.type === 'Feature' ? geo.geometry : geo;
  if (figura?.type !== 'Polygon' || figura.coordinates?.length !== 1) throw new Error('Usá un único Polygon sin huecos.');
  return validarPoligono(figura.coordinates[0].map(([lng, lat]) => [lat, lng]));
}

export function importarKml(texto) {
  if (/<!DOCTYPE|<!ENTITY/i.test(texto)) throw new Error('El archivo contiene una declaración XML no admitida.');
  const doc = new DOMParser().parseFromString(texto, 'application/xml');
  const poligonos = doc.getElementsByTagName('Polygon');
  if (doc.querySelector('parsererror') || poligonos.length !== 1 || poligonos[0].getElementsByTagName('innerBoundaryIs').length) throw new Error('Usá un único polígono KML sin huecos.');
  const coords = poligonos[0].getElementsByTagName('coordinates')[0]?.textContent?.trim();
  if (!coords) throw new Error('El KML no contiene coordenadas.');
  return validarPoligono(coords.split(/\s+/).map((p) => { const [lng, lat] = p.split(','); return [lat, lng]; }));
}

export function tarifaDelivery(zona, subtotal) {
  if (!zona) return 0;
  if (zona.envio_gratis_desde != null && Number(subtotal) >= Number(zona.envio_gratis_desde)) return 0;
  return Number(zona.costo || 0);
}

export function cumpleMinimoDelivery(zona, subtotal) {
  return !zona || zona.minimo_pedido == null || Number(subtotal) >= Number(zona.minimo_pedido);
}

// Mantiene compatibilidad mientras se aplica la migración en cada entorno.
export async function listarZonasDelivery(supabase, token) {
  const actual = await supabase.rpc('listar_zonas_delivery_qr_publico_v2', { p_token: token });
  if (actual.error?.code === 'PGRST202') return supabase.rpc('listar_zonas_delivery_qr_publico', { p_token: token });
  return actual;
}
