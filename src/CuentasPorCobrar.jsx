import { useEffect, useState } from 'react';
import { supabase } from './supabaseClient';
import { useEmpresaInfo } from './utils/useEmpresa';
import { registrarPagoCliente } from './utils/registrarPagoCliente';

const estadosSinCobro = new Set(['anulada', 'anulado', 'devuelta', 'devolucion', 'cotizacion']);
const estadoNormalizado = (valor) => String(valor || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLowerCase();

const formatGs = (valor) => `Gs ${Number(valor || 0).toLocaleString('es-PY')}`;

export default function CuentasPorCobrar() {
  const { id: empresaId } = useEmpresaInfo();
  const [deudas, setDeudas] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [cuentasCaja, setCuentasCaja] = useState([]);
  const [cuentaPagoId, setCuentaPagoId] = useState('');
  const [metodoPago, setMetodoPago] = useState('Efectivo');
  const [montoPago, setMontoPago] = useState({});
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');
  const [errorCaja, setErrorCaja] = useState('');
  const [guardandoId, setGuardandoId] = useState(null);

  const cargarDatos = async () => {
    if (!empresaId) return;
    setCargando(true);
    setErrorCarga('');

    const [ventasResult, clientesResult, cuentasResult] = await Promise.all([
      supabase
        .from('ventas')
        .select('id, cliente, total, saldo_pendiente, monto_pagado, estado_pago, fecha')
        .eq('empresa_id', empresaId)
        .gt('saldo_pendiente', 0)
        .order('fecha', { ascending: true }),
      supabase
        .from('clientes')
        .select('id, nombre, nombre_empresa')
        .eq('empresa_id', empresaId),
      supabase
        .from('cuentas_caja')
        .select('id, nombre, saldo, moneda')
        .eq('empresa_id', empresaId)
        .eq('activo', true)
        .order('nombre'),
    ]);

    if (ventasResult.error) {
      setErrorCarga(`No se pudieron cargar las facturas pendientes: ${ventasResult.error.message}`);
      setDeudas([]);
    } else {
      setDeudas((ventasResult.data || []).filter((venta) => !estadosSinCobro.has(estadoNormalizado(venta.estado_pago))));
    }

    if (clientesResult.error) {
      setClientes([]);
    } else {
      setClientes(clientesResult.data || []);
    }

    if (cuentasResult.error) {
      setCuentasCaja([]);
      setErrorCaja(`No se pudieron cargar las cuentas de Caja/Banco: ${cuentasResult.error.message}`);
    } else {
      const disponibles = cuentasResult.data || [];
      setCuentasCaja(disponibles);
      setErrorCaja('');
      setCuentaPagoId((actual) => (
        disponibles.some((cuenta) => cuenta.id === actual)
          ? actual
          : (disponibles.length === 1 ? disponibles[0].id : '')
      ));
    }

    setCargando(false);
  };

  useEffect(() => {
    if (empresaId) void cargarDatos();
  }, [empresaId]);

  const manejarCambioInput = (id, valor) => {
    setMontoPago((actual) => ({ ...actual, [id]: valor }));
  };

  const buscarClienteId = (nombreVenta) => {
    if (!nombreVenta) return null;
    const cliente = clientes.find((item) => item.nombre === nombreVenta || item.nombre_empresa === nombreVenta);
    return cliente?.id || null;
  };

  const registrarPago = async (venta) => {
    const abono = Number(montoPago[venta.id]);
    const saldo = Number(venta.saldo_pendiente || 0);

    if (!Number.isFinite(abono) || abono <= 0) {
      alert('Ingresa un monto válido.');
      return;
    }
    if (abono > saldo) {
      alert('El abono no puede superar el saldo pendiente de esta factura.');
      return;
    }
    if (cuentasCaja.length > 0 && !cuentaPagoId) {
      alert('Selecciona la cuenta de Caja/Banco donde ingresó el pago.');
      return;
    }

    setGuardandoId(venta.id);
    try {
      const cuentaElegida = cuentaPagoId ? cuentasCaja.find((cuenta) => cuenta.id === cuentaPagoId) : null;
      const resultado = await registrarPagoCliente({
        empresaId,
        clienteId: buscarClienteId(venta.cliente),
        ventaId: venta.id,
        monto: abono,
        metodoPago,
        nota: `Abono registrado desde Cuentas por Cobrar · Factura ${venta.id}`,
        cuentaPago: cuentaElegida?.nombre || null,
        cuentaId: cuentaElegida?.id || null,
      });

      setMontoPago((actual) => ({ ...actual, [venta.id]: '' }));
      await cargarDatos();
      const sinAplicar = Number(resultado?.monto_sin_aplicar) || 0;
      if (sinAplicar > 0) {
        alert(`El pago quedó registrado; ${formatGs(sinAplicar)} no se aplicaron a esta factura. Actualiza la cuenta antes de continuar.`);
      } else if (!cuentaElegida) {
        alert('El pago quedó aplicado a la factura, pero no se movió el saldo de Caja/Banco porque no hay una cuenta activa.');
      } else {
        alert('Pago registrado y aplicado a la factura.');
      }
    } catch (error) {
      alert(`Error al registrar el pago: ${error.message}`);
    } finally {
      setGuardandoId(null);
    }
  };

  const totalPendiente = deudas.reduce((total, venta) => total + (Number(venta.saldo_pendiente) || 0), 0);

  return (
    <div className="mx-auto mt-6 max-w-6xl rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Cuentas por cobrar</h2>
          <p className="mt-1 text-sm text-slate-500">Registra abonos y aplícalos a la factura seleccionada.</p>
        </div>
        <div className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900">
          Pendiente: <strong>{formatGs(totalPendiente)}</strong>
        </div>
      </div>

      <div className="mb-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          Método de pago
          <select className="mt-1 block w-full rounded-md border border-slate-300 bg-white p-2" value={metodoPago} onChange={(event) => setMetodoPago(event.target.value)}>
            <option>Efectivo</option>
            <option>Transferencia</option>
            <option>Tarjeta</option>
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Cuenta donde ingresó
          <select className="mt-1 block w-full rounded-md border border-slate-300 bg-white p-2" value={cuentaPagoId} onChange={(event) => setCuentaPagoId(event.target.value)}>
            <option value="">Sin movimiento en Caja/Banco</option>
            {cuentasCaja.map((cuenta) => <option key={cuenta.id} value={cuenta.id}>{cuenta.nombre}{cuenta.moneda ? ` · ${cuenta.moneda}` : ''}</option>)}
          </select>
        </label>
        {errorCaja && <p className="sm:col-span-2 text-xs text-amber-700">{errorCaja}</p>}
        {!cuentaPagoId && !errorCaja && <p className="sm:col-span-2 text-xs text-amber-700">Sin seleccionar cuenta, el pago se aplicará a la factura, pero no aumentará el saldo de Caja/Banco.</p>}
      </div>

      {errorCarga && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errorCarga}</div>}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <th className="px-3 py-3">Cliente</th>
              <th className="px-3 py-3">Factura</th>
              <th className="px-3 py-3 text-right">Total</th>
              <th className="px-3 py-3 text-right">Saldo pendiente</th>
              <th className="px-3 py-3">Abono (Gs)</th>
              <th className="px-3 py-3">Acción</th>
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr><td colSpan="6" className="py-10 text-center text-sm text-slate-500">Cargando cuentas por cobrar…</td></tr>
            ) : deudas.length === 0 ? (
              <tr><td colSpan="6" className="py-10 text-center text-sm text-slate-500">No hay facturas con saldo pendiente.</td></tr>
            ) : deudas.map((venta) => (
              <tr key={venta.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-3 font-medium text-slate-800">{venta.cliente || 'Cliente sin identificar'}</td>
                <td className="px-3 py-3 text-slate-600">#{venta.id}{venta.fecha ? ` · ${new Date(venta.fecha).toLocaleDateString('es-PY')}` : ''}</td>
                <td className="px-3 py-3 text-right text-slate-600">{formatGs(venta.total)}</td>
                <td className="px-3 py-3 text-right font-semibold text-red-700">{formatGs(venta.saldo_pendiente)}</td>
                <td className="px-3 py-3">
                  <input
                    type="number"
                    min="1"
                    max={Number(venta.saldo_pendiente || 0)}
                    step="1"
                    placeholder="Monto a pagar"
                    className="w-36 rounded-md border border-slate-300 px-2 py-1.5"
                    value={montoPago[venta.id] || ''}
                    onChange={(event) => manejarCambioInput(venta.id, event.target.value)}
                  />
                </td>
                <td className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => registrarPago(venta)}
                    disabled={guardandoId === venta.id}
                    className="rounded-md bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60"
                  >
                    {guardandoId === venta.id ? 'Guardando…' : 'Abonar'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-xs text-slate-500">
        Los saldos iniciales importados se cobran desde la ficha del cliente en Clientes; ese cobro reduce la deuda de apertura en su cuenta corriente.
      </p>
    </div>
  );
}
