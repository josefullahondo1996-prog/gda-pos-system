import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, FileUp, LoaderCircle, Upload } from 'lucide-react';
import * as XLSX from 'xlsx';
import { supabase } from './supabaseClient';
import { useEmpresaInfo } from './utils/useEmpresa';

const normalizar = (valor) => String(valor ?? '').trim().toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

function prepararFilas(filas) {
  if (filas.length < 2) return { encabezados: [], registros: [], error: 'El archivo debe tener encabezados y al menos una fila de datos.' };
  const encabezados = filas[0].map(normalizar);
  if (encabezados.some((encabezado) => !encabezado) || new Set(encabezados).size !== encabezados.length) {
    return { encabezados: [], registros: [], error: 'Los encabezados están vacíos o repetidos.' };
  }
  return { encabezados, registros: filas.slice(1).map((valores, indice) => ({ numero: indice + 2, datos: Object.fromEntries(encabezados.map((clave, columna) => [clave, valores[columna] ?? ''])) })) };
}

function parsearCSV(texto) {
  const limpio = texto.replace(/^\uFEFF/, '');
  const primeraLinea = limpio.split(/\r?\n/, 1)[0] || '';
  const delimitador = [';', ',', '\t'].sort((a, b) => primeraLinea.split(b).length - primeraLinea.split(a).length)[0];
  const filas = [];
  let fila = [], celda = '', entreComillas = false;
  for (let i = 0; i < limpio.length; i += 1) {
    const caracter = limpio[i];
    if (caracter === '"') {
      if (entreComillas && limpio[i + 1] === '"') { celda += '"'; i += 1; }
      else entreComillas = !entreComillas;
    } else if (caracter === delimitador && !entreComillas) {
      fila.push(celda.trim()); celda = '';
    } else if ((caracter === '\n' || caracter === '\r') && !entreComillas) {
      if (caracter === '\r' && limpio[i + 1] === '\n') i += 1;
      fila.push(celda.trim());
      if (fila.some((valor) => valor !== '')) filas.push(fila);
      fila = []; celda = '';
    } else celda += caracter;
  }
  fila.push(celda.trim());
  if (fila.some((valor) => valor !== '')) filas.push(fila);
  return prepararFilas(filas);
}

function parsearExcel(buffer) {
  const libro = XLSX.read(buffer, { type: 'array', cellDates: false });
  const primeraHoja = libro.Sheets[libro.SheetNames[0]];
  if (!primeraHoja) return { encabezados: [], registros: [], error: 'El archivo Excel no contiene hojas para importar.' };
  const filas = XLSX.utils.sheet_to_json(primeraHoja, { header: 1, defval: '', raw: true })
    .filter((fila) => fila.some((celda) => String(celda ?? '').trim() !== ''))
    .map((fila) => fila.map((celda) => celda ?? ''));

  // Micdepos exporta un título antes de los encabezados y una fila de totales al final.
  // Detectamos ese formato por sus columnas, sin cambiar la lectura de otros Excel.
  const indiceEncabezadosMicdepos = filas.findIndex((fila) => {
    const columnas = fila.map(normalizar);
    return columnas.includes('codigo_de_contacto')
      && columnas.includes('venta_total_debida')
      && columnas.includes('saldo_de_anticipos');
  });
  if (indiceEncabezadosMicdepos >= 0) {
    const filasMicdepos = filas.slice(indiceEncabezadosMicdepos).filter((fila, indice) => (
      indice === 0 || !fila.some((celda) => /^total\s*:/i.test(String(celda ?? '').trim()))
    ));
    return prepararFilas(filasMicdepos);
  }
  return prepararFilas(filas);
}

const valor = (datos, ...claves) => {
  for (const clave of claves) if (datos[clave] !== undefined) return String(datos[clave]).trim();
  return '';
};
const numero = (dato) => {
  if (dato === '') return 0;
  let texto = String(dato).trim();
  if (!texto) return 0;
  const negativo = /^\s*-|\(/.test(texto);
  texto = texto
    .replace(/\b(?:gs|pyg)\b/gi, '')
    .replace(/guaran[ií]es?/gi, '')
    .replace(/[^0-9.,]/g, '')
    .replace(/\s/g, '');
  if (!texto) return 0;
  const ultimaComa = texto.lastIndexOf(','), ultimoPunto = texto.lastIndexOf('.');
  if (ultimaComa >= 0 && ultimoPunto >= 0) {
    const decimal = ultimaComa > ultimoPunto ? ',' : '.';
    texto = texto.replace(/[.,]/g, (separador) => separador === decimal ? '.' : '');
  } else if (ultimaComa >= 0) {
    texto = /,\d{1,2}$/.test(texto) ? texto.replace(',', '.') : texto.replaceAll(',', '');
  } else if ((texto.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(texto)) {
    texto = texto.replaceAll('.', '');
  }
  const valorNumerico = Number(texto);
  return Number.isFinite(valorNumerico) ? (negativo ? -valorNumerico : valorNumerico) : Number.NaN;
};

const fechaISO = (dato) => {
  if (dato === '' || dato == null) return null;
  if (typeof dato === 'number' && Number.isFinite(dato)) {
    const fecha = XLSX.SSF.parse_date_code(dato);
    return fecha ? `${fecha.y}-${String(fecha.m).padStart(2, '0')}-${String(fecha.d).padStart(2, '0')}` : null;
  }
  const texto = String(dato).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
  const partes = texto.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
  if (!partes) return null;
  const [, dia, mes, anio] = partes;
  const fecha = new Date(Number(anio), Number(mes) - 1, Number(dia));
  return fecha.getFullYear() === Number(anio) && fecha.getMonth() === Number(mes) - 1 && fecha.getDate() === Number(dia)
    ? `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}` : null;
};

export default function ImportarDatos({ tipo = 'productos' }) {
  const { id: empresaId } = useEmpresaInfo();
  const [tipoContacto, setTipoContacto] = useState('clientes');
  const esProducto = tipo === 'productos';
  const tipoImportacion = tipo === 'contactos' ? tipoContacto : tipo;
  const [archivo, setArchivo] = useState('');
  const [encabezados, setEncabezados] = useState([]);
  const [registros, setRegistros] = useState([]);
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const esExportMicdepos = tipoImportacion === 'clientes'
    && encabezados.includes('codigo_de_contacto')
    && encabezados.includes('venta_total_debida')
    && encabezados.includes('saldo_de_anticipos');

  const preparados = useMemo(() => registros.map((registro) => {
    const d = registro.datos;
    const nombreEmpresa = valor(d, 'nombre_de_la_empresa', 'empresa');
    const nombre = valor(d, 'nombre', 'producto', 'cliente', 'proveedor', 'nombre_contacto') || nombreEmpresa;
    const codigo = valor(d, 'codigo', 'sku', 'codigo_producto', 'sku_codigo_de_barras');
    const fechaVencimiento = valor(d, 'fecha_vencimiento', 'fecha_caducidad', 'vencimiento');
    const documento = valor(d, 'documento', 'ruc', 'documento_nro', 'documento_n', 'cedula');
    const saldoInicial = numero(valor(d, 'saldo_inicial', 'saldo_apertura'));
    const anticipos = numero(valor(d, 'saldo_de_anticipos'));
    const ventasDebidas = numero(valor(d, 'venta_total_debida'));
    const devolucionesVencidas = numero(valor(d, 'total_de_devolucion_de_venta_vencida'));
    const saldoApertura = esExportMicdepos
      ? saldoInicial + ventasDebidas - anticipos - devolucionesVencidas
      : saldoInicial;
    const limiteRaw = valor(d, 'limite_de_credito', 'limite_credito');
    const limiteCredito = !limiteRaw || /sin\s+l[ií]mite/i.test(limiteRaw)
      ? 'Sin límite'
      : `${numero(limiteRaw)} Gs`;
    const terminoRaw = valor(d, 'termino_de_pago_credito', 'termino_de_pago');
    const plazo = terminoRaw.replace(/\s+/g, ' ').trim().match(/^(\d+)\s*(d[ií]as?|mes(?:es)?)$/i);
    const terminoPago = plazo
      ? `${plazo[1]} ${/^d/i.test(plazo[2]) ? (plazo[1] === '1' ? 'Día' : 'Días') : (plazo[1] === '1' ? 'Mes' : 'Meses')}`
      : terminoRaw || null;
    const codigoOrigen = valor(d, 'codigo_de_contacto');
    const codigoCliente = esExportMicdepos
      ? `MCD-${empresaId?.slice(0, 8) || 'EMPRESA'}-${String(registro.numero).padStart(4, '0')}-${codigoOrigen || 'SIN-CODIGO'}`
      : valor(d, 'codigo_cliente') || null;
    const fechaAlta = fechaISO(valor(d, 'anadido'));
    const notaImportacion = esExportMicdepos
      ? `Migración Micdepos · Saldo inicial: ${saldoInicial} Gs · Venta debida: ${ventasDebidas} Gs · Anticipos: ${anticipos} Gs · Devoluciones vencidas: ${devolucionesVencidas} Gs`
      : null;
    const fila = esProducto
      ? { empresa_id: empresaId, nombre, codigo: codigo || null, descripcion: valor(d, 'descripcion', 'detalle', 'subcategoria') || null, categoria: valor(d, 'categoria') || null, marca: valor(d, 'marca') || null, unidad: valor(d, 'unidad') || 'UNID', precio_compra: numero(valor(d, 'precio_compra', 'costo', 'compra', 'compra_gs')), precio_venta: numero(valor(d, 'precio_venta', 'precio', 'venta', 'venta_gs')), fecha_vencimiento: fechaISO(fechaVencimiento), stock_actual: 0, administra_stock: true }
      : tipoImportacion === 'clientes'
        ? { empresa_id: empresaId, tipo_contacto: 'Clientes', codigo_cliente: codigoCliente, nombre, nombre_empresa: nombreEmpresa || valor(d, 'nombre_empresa') || null, tipo_documento: valor(d, 'tipo_documento') || null, documento_nro: documento || null, celular: valor(d, 'celular', 'telefono', 'telefono_movil') || null, email: valor(d, 'email', 'correo') || null, direccion: valor(d, 'direccion') || null, grupo_clientes: valor(d, 'grupo_de_clientes', 'grupo_clientes') || null, saldo_apertura: saldoApertura, limite_credito: limiteCredito, termino_pago: terminoPago, notas: notaImportacion, ...(fechaAlta ? { created_at: `${fechaAlta}T00:00:00.000Z` } : {}) }
        : { empresa_id: empresaId, empresa: valor(d, 'empresa', 'nombre_empresa') || nombre, nombre_contacto: valor(d, 'nombre_contacto', 'nombre', 'proveedor') || nombre, email: valor(d, 'email', 'correo') || null, ruc: valor(d, 'ruc') || null, documento: documento || null, termino_pago: valor(d, 'termino_pago') || null };
    const errores = [];
    if (!nombre) errores.push('Falta el nombre.');
    if (esProducto && !Number.isFinite(fila.precio_compra + fila.precio_venta)) errores.push('Los precios deben ser números válidos.');
    if (esProducto && (fila.precio_compra < 0 || fila.precio_venta < 0)) errores.push('Los precios no pueden ser negativos.');
    if (esProducto && fechaVencimiento && !fechaISO(fechaVencimiento)) errores.push('La fecha de vencimiento debe ser AAAA-MM-DD o DD/MM/AAAA.');
    if (esExportMicdepos && ![saldoInicial, anticipos, ventasDebidas, devolucionesVencidas].every(Number.isFinite)) errores.push('El saldo del archivo contiene un importe inválido.');
    if (esExportMicdepos && !Number.isFinite(numero(limiteRaw)) && limiteRaw && !/sin\s+l[ií]mite/i.test(limiteRaw)) errores.push('El límite de crédito contiene un importe inválido.');
    return { numero: registro.numero, fila, errores };
  }), [registros, empresaId, esProducto, tipoImportacion, esExportMicdepos]);

  const leerArchivo = async (event) => {
    const file = event.target.files?.[0];
    setError(''); setResultado(null); setRegistros([]); setEncabezados([]); setArchivo('');
    if (!file) return;
    const esExcel = /\.(xlsx?|xlsm)$/i.test(file.name);
    const esCSV = /\.csv$/i.test(file.name) || ['text/csv', 'application/vnd.ms-excel'].includes(file.type);
    if (!esCSV && !esExcel) { setError('Elegí un archivo CSV o Excel (.xlsx, .xls).'); return; }
    let parsed;
    try {
      parsed = esExcel ? parsearExcel(await file.arrayBuffer()) : parsearCSV(await file.text());
    } catch (err) {
      setError(`No se pudo leer el archivo: ${err.message}`); return;
    }
    if (parsed.error) { setError(parsed.error); return; }
    const requeridos = esProducto ? ['nombre', 'producto'] : ['nombre', 'cliente', 'proveedor', 'nombre_contacto', 'empresa'];
    if (!parsed.encabezados.some((header) => requeridos.includes(header))) {
      setError(`No encuentro una columna de nombre. Encabezados admitidos: nombre, ${esProducto ? 'producto, codigo, categoria, marca, unidad, precio_compra, precio_venta' : 'documento, celular, email, direccion'}.`); return;
    }
    setArchivo(file.name); setEncabezados(parsed.encabezados); setRegistros(parsed.registros);
  };

  const importar = async () => {
    if (!empresaId || !preparados.length) return;
    const validos = preparados.filter((fila) => fila.errores.length === 0);
    if (!validos.length) return setError('No hay filas válidas para importar.');
    setGuardando(true); setError('');
    try {
      const tabla = esProducto ? 'productos' : tipoImportacion === 'clientes' ? 'clientes' : 'proveedores';
      const { data: existentes, error: errorExistentes } = esProducto
        ? await supabase.from(tabla).select('codigo').eq('empresa_id', empresaId)
        : tipoImportacion === 'clientes'
          ? await supabase.from(tabla).select(esExportMicdepos ? 'documento_nro,codigo_cliente' : 'documento_nro').eq('empresa_id', empresaId)
          : await supabase.from(tabla).select('documento, ruc').eq('empresa_id', empresaId);
      if (errorExistentes) throw errorExistentes;
      const clavesExistentes = new Set((existentes || []).flatMap((fila) => esProducto ? [fila.codigo] : tipoImportacion === 'clientes'
        ? (esExportMicdepos ? [fila.codigo_cliente] : [fila.documento_nro])
        : [fila.documento, fila.ruc]).filter(Boolean).map((clave) => String(clave).trim().toLocaleLowerCase('es')));
      const documentosExistentes = new Map();
      if (esExportMicdepos) {
        for (const fila of existentes || []) {
          const documento = String(fila.documento_nro || '').trim().toLocaleLowerCase('es');
          if (documento) documentosExistentes.set(documento, (documentosExistentes.get(documento) || 0) + 1);
        }
      }
      const documentosYaEmparejados = new Map();
      const clavesArchivo = new Set();
      const aImportar = [];
      let duplicados = 0;
      for (const item of validos) {
        if (esExportMicdepos) {
          const documento = String(item.fila.documento_nro || '').trim().toLocaleLowerCase('es');
          const cantidadExistente = documentosExistentes.get(documento) || 0;
          const cantidadEmparejada = documentosYaEmparejados.get(documento) || 0;
          if (documento && cantidadEmparejada < cantidadExistente) {
            documentosYaEmparejados.set(documento, cantidadEmparejada + 1);
            duplicados += 1;
            continue;
          }
        }
        const clave = esProducto ? item.fila.codigo : tipoImportacion === 'clientes'
          ? (esExportMicdepos ? item.fila.codigo_cliente : item.fila.documento_nro)
          : (item.fila.documento || item.fila.ruc);
        const normalizada = String(clave || '').trim().toLocaleLowerCase('es');
        if (normalizada && (clavesExistentes.has(normalizada) || (!esExportMicdepos && clavesArchivo.has(normalizada)))) { duplicados += 1; continue; }
        if (normalizada && !esExportMicdepos) clavesArchivo.add(normalizada);
        aImportar.push(item);
      }
      let insertados = 0; const fallidos = [];
      for (let inicio = 0; inicio < aImportar.length; inicio += 50) {
        const lote = aImportar.slice(inicio, inicio + 50);
        const { error: errorInsertar } = await supabase.from(tabla).insert(lote.map((item) => item.fila));
        if (errorInsertar) {
          // Reintentar de a una fila para conservar las filas válidas del lote e informar las rechazadas.
          for (let indice = 0; indice < lote.length; indice += 1) {
            const { error: errorFila } = await supabase.from(tabla).insert([lote[indice].fila]);
            if (errorFila) fallidos.push({ fila: lote[indice].numero, motivo: errorFila.message });
            else insertados += 1;
          }
        } else insertados += lote.length;
      }
      setResultado({ insertados, duplicados, invalidos: preparados.filter((fila) => fila.errores.length).length, fallidos });
    } catch (err) { setError(`No se pudo importar: ${err.message}`); }
    finally { setGuardando(false); }
  };

  return <div className="mx-auto max-w-6xl space-y-5">
    <div><p className="text-xs font-bold uppercase tracking-widest text-orange-600">Datos del negocio</p><h1 className="mt-1 text-2xl font-black text-slate-900">Importar {esProducto ? 'productos' : tipoImportacion}</h1><p className="mt-2 text-sm text-slate-500">Carga un CSV o Excel, revisa cada fila y confirma la importación. Se lee la primera hoja y no se modifica el stock existente.</p></div>
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      {tipo === 'contactos' && <label className="mb-4 block max-w-sm text-xs font-bold text-slate-600">Tipo de contacto<select value={tipoContacto} onChange={(event) => { setTipoContacto(event.target.value); setRegistros([]); setResultado(null); }} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="clientes">Clientes</option><option value="proveedores">Proveedores</option></select></label>}
      <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center hover:border-orange-400 hover:bg-orange-50/30"><FileUp size={27} className="text-orange-500"/><span className="mt-2 text-sm font-bold text-slate-800">Seleccionar archivo CSV o Excel</span><span className="mt-1 text-xs text-slate-500">{archivo || 'CSV, Excel .xlsx/.xls. En Excel se lee la primera hoja.'}</span><input type="file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={leerArchivo}/></label>
      <p className="mt-3 text-xs text-slate-500">Columnas {esProducto ? 'admitidas: nombre o producto, codigo, descripcion, categoria, marca, unidad, precio_compra o Compra (Gs.), precio_venta o Venta (Gs.)' : 'admitidas: nombre, empresa, documento, ruc, celular, email, direccion, termino_pago'}.</p>
      {esExportMicdepos && <p className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs leading-relaxed text-blue-900">Exportación Micdepos detectada. Se conservarán las filas repetidas dentro del archivo; los documentos que ya estén en esta empresa se omitirán para evitar duplicados. El saldo de apertura será: saldo inicial + ventas debidas − anticipos − devoluciones vencidas. No se crearán ventas ni movimientos de caja. Este Excel no contiene imágenes de clientes.</p>}
    </section>
    {error && <div role="alert" className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={18} className="shrink-0"/>{error}</div>}
    {resultado && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><div className="flex items-center gap-2 font-bold"><CheckCircle2 size={18}/>Importación procesada</div><p className="mt-2">Guardados: {resultado.insertados} · Duplicados omitidos: {resultado.duplicados} · Filas inválidas: {resultado.invalidos} · Rechazados por la base: {resultado.fallidos.length}</p>{resultado.fallidos.length > 0 && <ul className="mt-2 max-h-32 list-inside list-disc overflow-auto text-xs">{resultado.fallidos.map((fila) => <li key={`${fila.fila}-${fila.motivo}`}>Fila {fila.fila}: {fila.motivo}</li>)}</ul>}</div>}
    {!!preparados.length && <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4"><div><h2 className="font-bold text-slate-900">Vista previa</h2><p className="text-xs text-slate-500">{preparados.length} filas · {encabezados.join(', ')}</p></div><button type="button" onClick={importar} disabled={guardando || !empresaId || !preparados.some((fila) => !fila.errores.length)} className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-600 disabled:opacity-50">{guardando ? <><LoaderCircle size={16} className="animate-spin"/>Importando…</> : <><Upload size={16}/>Confirmar importación</>}</button></div><div className="max-h-[55vh] overflow-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead className="sticky top-0 bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="px-4 py-3">Fila</th><th className="px-4 py-3">Nombre</th><th className="px-4 py-3">Código / documento</th>{esExportMicdepos && <th className="px-4 py-3 text-right">Saldo inicial consolidado</th>}<th className="px-4 py-3">Estado</th></tr></thead><tbody className="divide-y divide-slate-100">{preparados.map((fila) => <tr key={fila.numero}><td className="px-4 py-2.5 text-slate-500">{fila.numero}</td><td className="px-4 py-2.5 font-medium">{fila.fila.nombre || fila.fila.empresa || '—'}</td><td className="px-4 py-2.5 text-slate-600">{fila.fila.codigo || fila.fila.codigo_cliente || fila.fila.documento_nro || fila.fila.documento || fila.fila.ruc || '—'}</td>{esExportMicdepos && <td className="px-4 py-2.5 text-right">{Number(fila.fila.saldo_apertura || 0).toLocaleString('es-PY')} Gs</td>}<td className="px-4 py-2.5">{fila.errores.length ? <span className="text-red-600">{fila.errores.join(' ')}</span> : <span className="text-emerald-700">Lista para importar</span>}</td></tr>)}</tbody></table></div></section>}
  </div>;
}
