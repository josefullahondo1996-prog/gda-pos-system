import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';

const dinero = (n) => 'Gs '+Math.round(Number(n || 0)).toLocaleString('es-PY');
const estilosImpresion = '@media print { body > *:not(.restaurante-precuenta-print) { display: none !important; } body * { visibility: hidden !important; } .restaurante-precuenta-print, .restaurante-precuenta-print * { visibility: visible !important; } .restaurante-precuenta-print { position: absolute !important; inset: 0 auto auto 0 !important; display: block !important; width: 100% !important; padding: 0 !important; background: white !important; } .restaurante-precuenta-print section { max-height: none !important; overflow: visible !important; box-shadow: none !important; } .restaurante-precuenta-acciones { display: none !important; } }';

export default function RestaurantePrecuenta({ cuenta, onClose }) {
  if (!cuenta) return null;
  const lineas = cuenta.pedidos.flatMap((p) => (Array.isArray(p.items) ? p.items : []).map((i, index) => ({
    ...i, clave: p.id+'-'+index, importe: Number(i.subtotal ?? Number(i.precio_unitario || 0)*Number(i.cantidad || 0))
  })));
  const total = cuenta.pedidos.reduce((s, p) => s+Number(p.total || 0), 0);
  return createPortal(<div className="restaurante-precuenta-print fixed inset-0 z-[120] grid place-items-center bg-slate-950/60 p-4">
    <style>{estilosImpresion}</style>
    <section role="dialog" aria-modal="true" aria-labelledby="precuenta-titulo" className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-5 text-slate-900 shadow-xl">
      <header className="flex items-start justify-between gap-3">
        <div><h2 id="precuenta-titulo" className="text-xl font-bold">Pre-cuenta · {cuenta.mesa_nombre}</h2><p className="text-sm text-slate-600">Resumen antes del cobro</p></div>
        <button type="button" onClick={onClose} aria-label="Cerrar pre-cuenta" className="restaurante-precuenta-acciones rounded p-2"><X size={18}/></button>
      </header>
      <div className="mt-4 divide-y border-y border-slate-200">{lineas.map((l) => <div key={l.clave} className="flex justify-between gap-3 py-2 text-sm"><span>{l.cantidad} × {l.nombre}</span><span className="whitespace-nowrap">{dinero(l.importe)}</span></div>)}</div>
      <div className="mt-3 flex justify-between text-lg font-bold"><span>Total</span><span>{dinero(total)}</span></div>
      <p className="mt-2 text-xs text-slate-500">Documento informativo. El cobro y la factura se registran desde Caja/POS.</p>
      <footer className="restaurante-precuenta-acciones mt-4 flex justify-end gap-2"><button type="button" onClick={onClose} className="rounded border px-3 py-2 text-sm">Cerrar</button><button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded bg-slate-900 px-3 py-2 text-sm font-bold text-white"><Printer size={16}/>Imprimir</button></footer>
    </section>
  </div>, document.body);
}
