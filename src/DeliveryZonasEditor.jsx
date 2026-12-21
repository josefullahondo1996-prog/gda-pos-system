import { useEffect, useState } from 'react';
import { MapPin, Pencil, Save, Trash2 } from 'lucide-react';
import { supabase } from './supabaseClient';
import { useNotificacion } from './NotificacionContext';
import MapaDelivery from './MapaDelivery';
import { importarGeoJson, importarKml, validarPoligono } from './utils/zonasDelivery';

const vacia = () => ({ nombre: '', costo: '', minimo_pedido: '', envio_gratis_desde: '', radio_km: '', centro: null, poligono: [], ubicacion_id: '', modo: 'radio', activo: true });
const moneda = (v) => `Gs ${Number(v || 0).toLocaleString('es-PY')}`;
const campo = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';

export default function DeliveryZonasEditor({ empresaId, zonas, recargar, eliminar, guardando }) {
  const { notificar } = useNotificacion();
  const [zona, setZona] = useState(vacia);
  const [ubicaciones, setUbicaciones] = useState([]);
  const [guardandoZona, setGuardandoZona] = useState(false);
  const [versionMapa, setVersionMapa] = useState(0);
  useEffect(() => {
    if (!empresaId) return;
    supabase.from('ubicaciones_comerciales').select('id,nombre').eq('empresa_id', empresaId).eq('activo', true).order('nombre')
      .then(({ data, error }) => { if (error) notificar.error(error.message); else setUbicaciones(data || []); });
  }, [empresaId]);
  const cambiar = (datos) => setZona((actual) => ({ ...actual, ...datos }));
  const editar = (z) => {
    cambiar({ ...vacia(), ...z, costo: String(z.costo), minimo_pedido: z.minimo_pedido == null ? '' : String(z.minimo_pedido), envio_gratis_desde: z.envio_gratis_desde == null ? '' : String(z.envio_gratis_desde), radio_km: z.radio_km ? String(z.radio_km) : '',
      centro: z.centro_latitud != null && z.centro_longitud != null ? [Number(z.centro_latitud), Number(z.centro_longitud)] : null,
      modo: z.poligono?.length >= 3 ? 'poligono' : 'radio', ubicacion_id: z.ubicacion_id || '' });
    setVersionMapa((v) => v + 1);
  };
  const gps = () => {
    if (!navigator.geolocation) return notificar.error('Este dispositivo no permite obtener GPS.');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      cambiar({ centro: [coords.latitude, coords.longitude] }); setVersionMapa((v) => v + 1);
    }, () => notificar.error('No se pudo obtener el GPS. Marcá el centro en el mapa.'), { enableHighAccuracy: true, timeout: 12000 });
  };
  const importar = async (event) => {
    const archivo = event.target.files?.[0]; event.target.value = '';
    if (!archivo) return;
    try {
      if (archivo.size > 1000000) throw new Error('El archivo supera 1 MB.');
      const texto = await archivo.text();
      const poligono = archivo.name.toLowerCase().endsWith('.kml') ? importarKml(texto) : importarGeoJson(texto);
      cambiar({ modo: 'poligono', poligono, centro: poligono[0] }); setVersionMapa((v) => v + 1);
    } catch (e) { notificar.error(`No se pudo importar: ${e.message}`); }
  };
  const guardar = async (event) => {
    event.preventDefault();
    if (!empresaId || !zona.nombre.trim() || zona.costo === '' || !Number.isFinite(Number(zona.costo)) || Number(zona.costo) < 0) return;
    if ([zona.minimo_pedido, zona.envio_gratis_desde].some((v) => v !== '' && (!Number.isFinite(Number(v)) || Number(v) < 0))) return notificar.error('Los importes deben ser positivos o cero.');
    let poligono = [];
    try {
      if (zona.modo === 'poligono') poligono = validarPoligono(zona.poligono);
      else if (!zona.centro || !(Number(zona.radio_km) > 0 && Number(zona.radio_km) <= 100)) throw new Error('Ingresá centro y radio entre 0 y 100 km.');
    } catch (e) { return notificar.error(e.message); }
    const cambios = { nombre: zona.nombre.trim(), costo: Number(zona.costo),
      minimo_pedido: zona.minimo_pedido === '' ? null : Number(zona.minimo_pedido),
      envio_gratis_desde: zona.envio_gratis_desde === '' ? null : Number(zona.envio_gratis_desde), ubicacion_id: zona.ubicacion_id || null,
      radio_km: zona.modo === 'radio' ? Number(zona.radio_km) : null,
      centro_latitud: zona.modo === 'radio' ? zona.centro[0] : null,
      centro_longitud: zona.modo === 'radio' ? zona.centro[1] : null, poligono, activo: zona.activo };
    setGuardandoZona(true);
    const q = zona.id ? supabase.from('delivery_zonas').update(cambios).eq('id', zona.id).eq('empresa_id', empresaId)
      : supabase.from('delivery_zonas').insert({ ...cambios, empresa_id: empresaId });
    const { error } = await q;
    setGuardandoZona(false);
    if (error) return notificar.error(error.message);
    setZona(vacia()); setVersionMapa((v) => v + 1); await recargar(); notificar.exito('Cobertura guardada.');
  };
  return <section className="rounded-xl border bg-white p-4">
    <h3 className="flex items-center gap-2 font-black"><MapPin size={17}/>Zonas y tarifas de delivery</h3>
    <form onSubmit={guardar} className="mt-3 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-bold">Nombre<input required maxLength={80} className={campo} value={zona.nombre} onChange={(e) => cambiar({ nombre: e.target.value })}/></label>
        <label className="text-sm font-bold">Precio del envío (Gs)<input required type="number" min="0" step="1" className={campo} value={zona.costo} onChange={(e) => cambiar({ costo: e.target.value })}/></label>
        <label className="text-sm font-bold">Pedido mínimo (Gs)<input type="number" min="0" step="1" className={campo} placeholder="Sin mínimo" value={zona.minimo_pedido} onChange={(e) => cambiar({ minimo_pedido: e.target.value })}/></label>
        <label className="text-sm font-bold">Envío gratis desde (Gs)<input type="number" min="0" step="1" className={campo} placeholder="Sin promoción" value={zona.envio_gratis_desde} onChange={(e) => cambiar({ envio_gratis_desde: e.target.value })}/></label>
        <label className="text-sm font-bold">Ubicación<select className={campo} value={zona.ubicacion_id} onChange={(e) => cambiar({ ubicacion_id: e.target.value })}><option value="">Todas las ubicaciones</option>{ubicaciones.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}</select></label>
        <label className="text-sm font-bold">Tipo de cobertura<select className={campo} value={zona.modo} onChange={(e) => { cambiar({ modo: e.target.value }); setVersionMapa((v) => v + 1); }}><option value="radio">Radio en kilómetros</option><option value="poligono">Polígono</option></select></label>
      </div>
      {zona.modo === 'radio' ? <>
        <label className="block text-sm font-bold">Radio (km)<input required type="number" min="0.1" max="100" step="0.1" className={campo} value={zona.radio_km} onChange={(e) => cambiar({ radio_km: e.target.value })}/></label>
        <button type="button" onClick={gps} className="rounded border px-3 py-2 text-xs font-bold">Usar GPS del negocio</button>
        <MapaDelivery key={`radio-${versionMapa}`} modo="pin" punto={zona.centro} zonas={zonas} radioKm={zona.radio_km} onPuntoChange={(centro) => cambiar({ centro })}/>
      </> : <>
        <label className="block text-sm font-bold">Importar GeoJSON o KML<input type="file" accept=".geojson,.json,.kml" onChange={importar} className={campo}/></label>
        <MapaDelivery key={`poligono-${versionMapa}`} puntos={zona.poligono} onChange={(poligono) => cambiar({ poligono })} zonas={zonas.filter((z) => z.id !== zona.id)} centroInicial={zona.centro || zona.poligono[0]}/>
      </>}
      <div className="flex gap-2"><button disabled={guardandoZona || guardando} className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-bold text-white"><Save size={15}/>Guardar cobertura</button>
        {zona.id && <button type="button" onClick={() => { setZona(vacia()); setVersionMapa((v) => v + 1); }} className="rounded-lg border px-3 py-2 text-sm">Cancelar edición</button>}</div>
    </form>
    <div className="mt-4 divide-y rounded-lg border">{zonas.map((z) => <div key={z.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
      <span className="flex-1 font-bold">{z.nombre} · {Number(z.radio_km) > 0 ? `${z.radio_km} km` : z.poligono?.length >= 3 ? 'Polígono' : 'Tarifa anterior'}</span><span>{moneda(z.costo)}{z.minimo_pedido != null ? ' · Mín. '+moneda(z.minimo_pedido) : ''}{z.envio_gratis_desde != null ? ' · Gratis desde '+moneda(z.envio_gratis_desde) : ''}</span>
      <button type="button" onClick={() => editar(z)} title="Editar" className="rounded border p-2"><Pencil size={15}/></button>
      <button type="button" onClick={async () => { const { error } = await supabase.from('delivery_zonas').update({ activo: !z.activo }).eq('id', z.id).eq('empresa_id', empresaId); if (error) notificar.error(error.message); else await recargar(); }} className="rounded border px-2 py-2">{z.activo ? 'Pausar' : 'Activar'}</button>
      <button type="button" onClick={() => eliminar(z)} title="Eliminar" className="rounded border p-2 text-rose-700"><Trash2 size={15}/></button>
    </div>)}{!zonas.length && <p className="p-4 text-sm text-slate-500">Todavía no hay coberturas.</p>}</div>
  </section>;
}
