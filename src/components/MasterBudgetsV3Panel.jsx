import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  Plus,
  Search,
  RefreshCw,
  FileSpreadsheet,
  Receipt,
  TrendingUp,
  Eye,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  X,
  ArrowDownCircle,
  ArrowUpCircle,
  FileText,
  History
} from 'lucide-react';
import DynamicCatalogSelect from './DynamicCatalogSelect';
import { getMasterCatalogs, DEFAULT_CATALOGS } from '../services/catalogsService';
import { getZones } from '../services/assetsService';
import {
  BUDGET_STATES,
  getTasaBcvActual,
  getTreasuryAccountsV3,
  getTreasuryMovementsV3,
  getMasterBudgetsV3,
  saveMasterBudgetV3,
  registerTreasuryMovementV3,
  addSeniatInvoiceToBudgetV3,
  computeTreasurySnapshotV3
} from '../services/treasuryV3Service';

const fmtUsd = (n) =>
  `$${Number(n || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

const fmtBs = (n) =>
  `Bs. ${Number(n || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

const hoyISO = () => new Date().toISOString().slice(0, 10);

const STATE_BADGE = {
  EMITIDO: { bg: '#f1f5f9', fg: '#334155', label: 'Emitido' },
  APROBADO: { bg: '#e0f2fe', fg: '#0369a1', label: 'Aprobado' },
  EN_EJECUCION: { bg: '#fef3c7', fg: '#92400e', label: 'En Ejecución' },
  EJECUTADO: { bg: '#ede9fe', fg: '#5b21b6', label: 'Ejecutado' },
  FACTURADO: { bg: '#dbeafe', fg: '#1d4ed8', label: 'Facturado' },
  COBRADO_TOTAL: { bg: '#dcfce7', fg: '#166534', label: 'Cobrado Total' },
  RECHAZADO: { bg: '#fee2e2', fg: '#991b1b', label: 'Rechazado' },
  ANULADO: { bg: '#f3f4f6', fg: '#6b7280', label: 'Anulado' }
};

const ORIGIN_BADGE = {
  SERVICIOS_APU: { bg: '#f3e8ff', fg: '#6d28d9', label: 'M6 Servicios / APU' },
  VENTA_EQUIPOS: { bg: '#ecfdf5', fg: '#047857', label: 'M12 Venta Equipos' },
  HISTORICO: { bg: '#fff7ed', fg: '#c2410c', label: 'Histórico' }
};

export default function MasterBudgetsV3Panel({
  usuarioActivo,
  modoInicial = 'COMERCIAL'
}) {
  const [subVista, setSubVista] = useState(
    modoInicial === 'FISCAL' ? 'LIBRO_SENIAT' : 'CARTERA'
  );
  const [presupuestos, setPresupuestos] = useState([]);
  const [cuentas, setCuentas] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [sedesClientes, setSedesClientes] = useState([]);
  const [catalogos, setCatalogos] = useState(DEFAULT_CATALOGS);
  const [tasaBcv, setTasaBcv] = useState(null);
  const [tasaLoadError, setTasaLoadError] = useState('');

  const [cargando, setCargando] = useState(true);
  const [alerta, setAlerta] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Filtros
  const [busqueda, setBusqueda] = useState('');
  const [filtroOrigen, setFiltroOrigen] = useState('TODOS');
  const [filtroEstado, setFiltroEstado] = useState('TODOS');

  // Modales
  const [modalPresupuesto, setModalPresupuesto] = useState({ abierto: false, modoEdicion: false });
  const [formPres, setFormPres] = useState({
    id: '',
    legacySourceId: '',
    origen: 'HISTORICO',
    codigo: '',
    fechaEmision: hoyISO(),
    clienteNombre: '',
    clienteRif: '',
    titulo: '',
    subtotalUsd: '',
    aplicaIva: true,
    estado: 'EJECUTADO',
    esHistorico: true,
    sinDesgloseHistorico: true,
    cobradoPrevioUsd: '',
    costoHistoricoEstimadoUsd: '',
    observaciones: ''
  });

  const [modalPago, setModalPago] = useState({ abierto: false, tipo: 'INGRESO', presupuesto: null });
  const [formPago, setFormPago] = useState({
    fecha: hoyISO(),
    cuentaId: '',
    montoOriginal: '',
    tasaBcvAplicada: '',
    tipoPago: 'ANTICIPO',
    categoria: '',
    concepto: '',
    referencia: ''
  });

  const [modalFactura, setModalFactura] = useState({ abierto: false, presupuesto: null });
  const [formFactura, setFormFactura] = useState({
    fechaEmision: hoyISO(),
    numeroFactura: '',
    numeroControl: '',
    tasaBcv: '',
    baseImponibleUsd: '',
    ivaUsd: '',
    retencionIvaPct: '75',
    retencionIslrPct: '2',
    igtfUsd: '0',
    observaciones: ''
  });

  const [detallePresupuesto, setDetallePresupuesto] = useState(null);

  const notificar = (txt) => {
    setAlerta(txt);
    setErrorMsg('');
    setTimeout(() => setAlerta(''), 4200);
  };

  const cargarTodo = async () => {
    setCargando(true);
    setErrorMsg('');
    setTasaLoadError('');
    try {
      const [pres, ctas, movs, tasa, zonas, cats] = await Promise.all([
        getMasterBudgetsV3(),
        getTreasuryAccountsV3(),
        getTreasuryMovementsV3(),
        getTasaBcvActual().catch((err) => {
          setTasaLoadError(err?.message || 'Error consultando tasa BCV');
          return null;
        }),
        getZones().catch(() => []),
        getMasterCatalogs().catch(() => null)
      ]);
      setPresupuestos(pres);
      setCuentas(ctas);
      setMovimientos(movs);
      setTasaBcv(tasa);
      const raices = (zonas || []).filter(
        (z) => !z.parentId || z.parentId === 'ROOT' || z.tipo === 'SEDE' || z.tipo === 'CLIENTE'
      );
      setSedesClientes(raices);
      if (cats?.listas) setCatalogos(cats.listas);
    } catch (err) {
      setErrorMsg(err?.message || 'Error cargando Centro Maestro de Presupuestos.');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarTodo();
    const onRefresh = () => cargarTodo();
    window.addEventListener('igc-treasury-v3-updated', onRefresh);
    return () => window.removeEventListener('igc-treasury-v3-updated', onRefresh);
  }, []);

  const snapshot = useMemo(
    () => computeTreasurySnapshotV3(cuentas, movimientos, tasaBcv, presupuestos),
    [cuentas, movimientos, tasaBcv, presupuestos]
  );

  const cuentasActivas = useMemo(
    () => snapshot.cuentas.filter((c) => c.activa !== false),
    [snapshot.cuentas]
  );

  const mapaCuentas = useMemo(() => {
    const m = {};
    snapshot.cuentas.forEach((c) => {
      m[c.id] = c;
    });
    return m;
  }, [snapshot.cuentas]);

  const carteraEnriquecida = snapshot.presupuestosEnriquecidos || [];

  const carteraFiltrada = useMemo(() => {
    return carteraEnriquecida.filter((p) => {
      if (filtroOrigen !== 'TODOS' && p.origen !== filtroOrigen) return false;
      if (filtroEstado !== 'TODOS' && p.estado !== filtroEstado) return false;
      if (busqueda.trim()) {
        const q = busqueda.toLowerCase();
        const txt = `${p.codigo || ''} ${p.clienteNombre || ''} ${p.clienteRif || ''} ${p.titulo || ''}`.toLowerCase();
        if (!txt.includes(q)) return false;
      }
      return true;
    });
  }, [carteraEnriquecida, filtroOrigen, filtroEstado, busqueda]);

  const todasLasFacturasSeniat = useMemo(() => {
    const lista = [];
    carteraEnriquecida.forEach((p) => {
      (p.facturasSeniat || []).forEach((f) => {
        lista.push({ ...f, presupuestoCodigo: f.presupuestoCodigo || p.codigo, clienteNombre: f.clienteNombre || p.clienteNombre });
      });
    });
    return lista.sort((a, b) => String(b.fechaEmision || '').localeCompare(String(a.fechaEmision || '')));
  }, [carteraEnriquecida]);

  // Resumen ejecutivo de cartera
  const resumen = useMemo(() => {
    const activos = carteraEnriquecida.filter((p) => !['RECHAZADO', 'ANULADO'].includes(p.estado));
    const totalPresupuestado = activos.reduce((a, p) => a + (Number(p.totalUsd) || 0), 0);
    const totalCobrado = activos.reduce((a, p) => a + (Number(p.cobradoTotalUsd) || 0), 0);
    const totalPendiente = activos
      .filter((p) => ['APROBADO', 'EN_EJECUCION', 'EJECUTADO', 'FACTURADO'].includes(p.estado))
      .reduce((a, p) => a + (Number(p.saldoPendienteUsd) || 0), 0);
    const totalFacturado = todasLasFacturasSeniat.reduce((a, f) => a + (Number(f.totalFacturadoUsd) || 0), 0);
    const conDesglose = activos.filter((p) => !p.sinDesgloseHistorico && p.utilidadNetaUsd !== null);
    const utilidadMedida = conDesglose.reduce((a, p) => a + (Number(p.utilidadNetaUsd) || 0), 0);
    return { totalPresupuestado, totalCobrado, totalPendiente, totalFacturado, utilidadMedida, count: activos.length };
  }, [carteraEnriquecida, todasLasFacturasSeniat]);

  const abrirNuevoPresupuesto = (esHist = true) => {
    setFormPres({
      id: '',
      legacySourceId: '',
      origen: esHist ? 'HISTORICO' : 'SERVICIOS_APU',
      codigo: `PRES-2026-${String(carteraEnriquecida.length + 1).padStart(3, '0')}`,
      fechaEmision: hoyISO(),
      clienteNombre: '',
      clienteRif: '',
      titulo: '',
      subtotalUsd: '',
      aplicaIva: true,
      estado: esHist ? 'FACTURADO' : 'EMITIDO',
      esHistorico: esHist,
      sinDesgloseHistorico: esHist,
      cobradoPrevioUsd: '',
      costoHistoricoEstimadoUsd: '',
      observaciones: ''
    });
    setModalPresupuesto({ abierto: true, modoEdicion: false });
  };

  const abrirEditarPresupuesto = (p) => {
    setFormPres({
      id: p.soloLecturaLegacy ? '' : p.id,
      legacySourceId: p.legacySourceId || (p.soloLecturaLegacy ? p.id.replace(/^(m6-|m12-)/, '') : ''),
      origen: p.origen || 'SERVICIOS_APU',
      codigo: p.codigo || '',
      fechaEmision: p.fechaEmision || hoyISO(),
      clienteNombre: p.clienteNombre || '',
      clienteRif: p.clienteRif || '',
      titulo: p.titulo || '',
      subtotalUsd: String(p.subtotalUsd ?? p.totalUsd ?? ''),
      aplicaIva: Boolean(p.ivaUsd > 0 || p.aplicaIva),
      estado: p.estado || 'EMITIDO',
      esHistorico: Boolean(p.esHistorico),
      sinDesgloseHistorico: Boolean(p.sinDesgloseHistorico),
      cobradoPrevioUsd: String(p.cobradoPrevioUsd || ''),
      costoHistoricoEstimadoUsd: String(p.costoHistoricoEstimadoUsd || ''),
      observaciones: p.observaciones || ''
    });
    setModalPresupuesto({ abierto: true, modoEdicion: true });
  };

  const manejarGuardarPresupuesto = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const sub = Number(formPres.subtotalUsd) || 0;
      const iva = formPres.aplicaIva ? Number((sub * 0.16).toFixed(2)) : 0;
      const tot = Number((sub + iva).toFixed(2));
      await saveMasterBudgetV3(
        {
          ...formPres,
          subtotalUsd: sub,
          ivaUsd: iva,
          totalUsd: tot,
          cobradoPrevioUsd: formPres.esHistorico ? Number(formPres.cobradoPrevioUsd) || 0 : 0,
          costoHistoricoEstimadoUsd: formPres.sinDesgloseHistorico
            ? 0
            : Number(formPres.costoHistoricoEstimadoUsd) || 0
        },
        usuarioActivo
      );
      setModalPresupuesto({ abierto: false, modoEdicion: false });
      await cargarTodo();
      window.dispatchEvent(new CustomEvent('igc-treasury-v3-updated'));
      notificar(`Presupuesto ${formPres.codigo} guardado en la Cartera Maestra.`);
    } catch (err) {
      setErrorMsg(err?.message || 'Error guardando el presupuesto.');
    }
  };

  const abrirModalMovimientoPresupuesto = (p, tipo) => {
    const defaultCta = cuentasActivas[0]?.id || '';
    setFormPago({
      fecha: hoyISO(),
      cuentaId: defaultCta,
      montoOriginal: tipo === 'INGRESO' && p.saldoPendienteUsd > 0 ? String(p.saldoPendienteUsd) : '',
      tasaBcvAplicada: tasaBcv !== null ? String(tasaBcv) : '',
      tipoPago: p.cobradoTotalUsd > 0 ? 'ABONO' : 'ANTICIPO',
      categoria:
        tipo === 'INGRESO'
          ? (catalogos.categoriasIngreso || DEFAULT_CATALOGS.categoriasIngreso)[0]
          : (catalogos.categoriasEgreso || DEFAULT_CATALOGS.categoriasEgreso)[0],
      concepto:
        tipo === 'INGRESO'
          ? `Pago cliente ${p.clienteNombre} — ${p.codigo}`
          : `Costo directo ${p.codigo} — ${p.clienteNombre}`,
      referencia: ''
    });
    setErrorMsg('');
    setModalPago({ abierto: true, tipo, presupuesto: p });
  };

  const manejarGuardarPagoOCosto = async (e) => {
    e.preventDefault();
    const p = modalPago.presupuesto;
    if (!p) return;
    setErrorMsg('');
    try {
      // Si viene de legacy, promoverlo a presupuestos_maestro para conservar trazabilidad estable
      let presTarget = p;
      if (p.soloLecturaLegacy) {
        presTarget = await saveMasterBudgetV3({ ...p, soloLecturaLegacy: false }, usuarioActivo);
      }
      const cta = mapaCuentas[formPago.cuentaId];
      await registerTreasuryMovementV3({
        tipo: modalPago.tipo,
        fecha: formPago.fecha,
        cuentaId: formPago.cuentaId,
        moneda: cta?.moneda || 'USD',
        montoOriginal: formPago.montoOriginal,
        tasaBcvAplicada: formPago.tasaBcvAplicada,
        categoria: formPago.categoria,
        concepto: formPago.concepto,
        referencia: formPago.referencia,
        vinculadoPresupuesto: true,
        presupuestoId: presTarget.id,
        presupuestoCodigo: presTarget.codigo,
        clienteNombre: presTarget.clienteNombre,
        tipoPago: formPago.tipoPago,
        usuarioActivo
      });

      // Si es un pago final y cubre el saldo pendiente, ofrecer o actualizar estado si esta en EMITIDO
      if (modalPago.tipo === 'INGRESO') {
        const tasaUsada = Number(formPago.tasaBcvAplicada) || Number(tasaBcv) || 0;
        const eq = cta?.moneda === 'BS'
          ? (tasaUsada > 0 ? (Number(formPago.montoOriginal) || 0) / tasaUsada : 0)
          : Number(formPago.montoOriginal) || 0;
        const nuevoCobrado = (Number(p.cobradoTotalUsd) || 0) + eq;
        let nuevoEstado = presTarget.estado;
        if (nuevoCobrado >= (Number(presTarget.totalUsd) || 0) - 0.01 && presTarget.totalUsd > 0) {
          nuevoEstado = 'COBRADO_TOTAL';
        } else if (presTarget.estado === 'EMITIDO') {
          nuevoEstado = 'APROBADO';
        }
        if (nuevoEstado !== presTarget.estado) {
          await saveMasterBudgetV3({ ...presTarget, estado: nuevoEstado }, usuarioActivo);
        }
      }

      setModalPago({ abierto: false, tipo: 'INGRESO', presupuesto: null });
      await cargarTodo();
      window.dispatchEvent(new CustomEvent('igc-treasury-v3-updated'));
      notificar(
        modalPago.tipo === 'INGRESO'
          ? `Abono registrado en Tesorería y aplicado a ${presTarget.codigo}.`
          : `Costo directo registrado en Tesorería e imputado a ${presTarget.codigo}.`
      );
    } catch (err) {
      setErrorMsg(err?.message || 'Error registrando el asiento vinculado.');
    }
  };

  const abrirModalFacturaSeniat = (p) => {
    const base = Number(p.subtotalUsd || p.totalUsd || 0);
    const iva = Number((base * 0.16).toFixed(2));
    setFormFactura({
      fechaEmision: hoyISO(),
      numeroFactura: '',
      numeroControl: '',
      tasaBcv: tasaBcv !== null ? String(tasaBcv) : '',
      baseImponibleUsd: String(base),
      ivaUsd: String(iva),
      retencionIvaPct: '75',
      retencionIslrPct: '2',
      igtfUsd: '0',
      observaciones: ''
    });
    setErrorMsg('');
    setModalFactura({ abierto: true, presupuesto: p });
  };

  const manejarGuardarFactura = async (e) => {
    e.preventDefault();
    const p = modalFactura.presupuesto;
    if (!p) return;
    setErrorMsg('');
    try {
      await addSeniatInvoiceToBudgetV3(p, formFactura, usuarioActivo);
      setModalFactura({ abierto: false, presupuesto: null });
      await cargarTodo();
      window.dispatchEvent(new CustomEvent('igc-treasury-v3-updated'));
      notificar(`Factura SENIAT N° ${formFactura.numeroFactura} asociada a ${p.codigo}.`);
    } catch (err) {
      setErrorMsg(err?.message || 'Error registrando la factura SENIAT.');
    }
  };

  const exportarCarteraExcel = () => {
    const wb = XLSX.utils.book_new();
    const hojaCartera = carteraFiltrada.map((p) => ({
      Codigo: p.codigo,
      Origen: ORIGIN_BADGE[p.origen]?.label || p.origen,
      Fecha: p.fechaEmision,
      Cliente: p.clienteNombre,
      RIF: p.clienteRif || '',
      Alcance: p.titulo,
      Estado: STATE_BADGE[p.estado]?.label || p.estado,
      Subtotal_USD: p.subtotalUsd,
      IVA_USD: p.ivaUsd,
      Total_USD: p.totalUsd,
      Cobrado_Previo_Historico_USD: p.cobradoPrevioUsd || 0,
      Cobrado_Tesoreria_USD: p.cobradoTesoreriaUsd,
      Total_Cobrado_USD: p.cobradoTotalUsd,
      Saldo_Pendiente_CxC_USD: p.saldoPendienteUsd,
      Costos_Imputados_USD: p.sinDesgloseHistorico ? 'Sin desglose' : p.costoTotalImputadoUsd,
      Utilidad_Neta_USD: p.sinDesgloseHistorico ? 'Sin desglose' : p.utilidadNetaUsd,
      Margen_Real_Pct: p.sinDesgloseHistorico ? 'N/A' : `${p.margenRealPct}%`,
      Total_Facturado_SENIAT_USD: p.totalFacturadoSeniatUsd
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hojaCartera), 'Cartera_Presupuestos');

    const hojaSeniat = todasLasFacturasSeniat.map((f) => ({
      Fecha: f.fechaEmision,
      Nro_Factura: f.numeroFactura,
      Nro_Control: f.numeroControl,
      Presupuesto: f.presupuestoCodigo,
      Cliente: f.clienteNombre,
      RIF: f.clienteRif,
      Tasa_BCV: f.tasaBcv,
      Base_Imponible_USD: f.baseImponibleUsd,
      IVA_16_USD: f.ivaUsd,
      Retencion_IVA_Pct: f.retencionIvaPct,
      Retencion_IVA_USD: f.retencionIvaUsd,
      Retencion_ISLR_Pct: f.retencionIslrPct,
      Retencion_ISLR_USD: f.retencionIslrUsd,
      IGTF_3_USD: f.igtfUsd,
      Total_Facturado_USD: f.totalFacturadoUsd,
      Total_Facturado_Bs: f.totalFacturadoBs,
      Neto_A_Cobrar_USD: f.netoACobrarUsd
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hojaSeniat), 'Libro_Ventas_SENIAT');

    XLSX.writeFile(wb, `CARTERA_COMERCIAL_SENIAT_IGC_${hoyISO()}.xlsx`);
    notificar('Excel de Cartera Maestra y Libro SENIAT descargado.');
  };

  const ctaPagoSel = mapaCuentas[formPago.cuentaId];
  const subPreview = Number(formPres.subtotalUsd) || 0;
  const ivaPreview = formPres.aplicaIva ? subPreview * 0.16 : 0;
  const totalPreview = subPreview + ivaPreview;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* CABECERA MAESTRA */}
      <div
        style={{
          backgroundColor: '#0f172a',
          color: '#ffffff',
          borderRadius: '14px',
          padding: '18px 22px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px'
        }}
      >
        <div>
          <div style={{ fontSize: '11px', fontWeight: '800', color: '#38bdf8' }}>
            CARTERA COMERCIAL UNIFICADA (MÓDULO 6 + MÓDULO 12 + HISTÓRICOS + SENIAT)
          </div>
          <h1 style={{ margin: '3px 0 0 0', fontSize: '19px', fontWeight: '800' }}>
            Control Maestro de Presupuestos, Anticipos, Rentabilidad y Facturación SENIAT
          </h1>
          <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '3px' }}>
            Registra presupuestos históricos o activos, controla abonos parciales conectados a Tesorería y emite facturas SENIAT independientes
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => abrirNuevoPresupuesto(true)}
            style={btnHead('#f59e0b', '#0f172a')}
          >
            <History size={14} /> + Cargar Presupuesto Histórico
          </button>

          <button
            type="button"
            onClick={() => abrirNuevoPresupuesto(false)}
            style={btnHead('#0284c7', '#ffffff')}
          >
            <Plus size={14} /> + Nuevo Presupuesto Rápido
          </button>

          <button
            type="button"
            onClick={exportarCarteraExcel}
            style={btnHead('#ffffff', '#0f172a')}
          >
            <FileSpreadsheet size={14} color="#059669" /> Excel Cartera + SENIAT
          </button>

          <button
            type="button"
            onClick={cargarTodo}
            style={btnHead('rgba(255,255,255,0.14)', '#ffffff')}
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {alerta && (
        <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #10b981', color: '#065f46', padding: '10px 14px', borderRadius: '10px', fontSize: '12.5px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CheckCircle2 size={16} /> {alerta}
        </div>
      )}
      {errorMsg && (
        <div style={{ backgroundColor: '#fef2f2', border: '1px solid #f87171', color: '#991b1b', padding: '10px 14px', borderRadius: '10px', fontSize: '12.5px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertTriangle size={16} /> {errorMsg}
        </div>
      )}
      {(tasaBcv === null || tasaLoadError) && (
        <div style={{ backgroundColor: '#fffbeb', border: '1px solid #f59e0b', color: '#92400e', padding: '9px 14px', borderRadius: '10px', fontSize: '12px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertTriangle size={15} />{' '}
          {tasaLoadError
            ? `Aviso: no se pudo obtener la tasa BCV (${tasaLoadError}). Ingresa la tasa BCV manualmente al registrar cobros en Bs o facturas SENIAT.`
            : 'Aviso: no hay tasa BCV general configurada en Tesorería. Deberás indicar la tasa BCV del día al emitir facturas SENIAT o movimientos en Bs.'}
        </div>
      )}

      {/* KPIs COMERCIALES Y FISCALES */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
        <div style={kpiCard('#0284c7')}>
          <div style={kpiLbl}>Cartera Emitida / Activa ({resumen.count})</div>
          <div style={kpiVal}>{fmtUsd(resumen.totalPresupuestado)}</div>
          <div style={kpiSub}>Suma unificada M6 + M12 + Históricos</div>
        </div>
        <div style={kpiCard('#059669')}>
          <div style={kpiLbl}>Total Cobrado Acumulado</div>
          <div style={{ ...kpiVal, color: '#065f46' }}>{fmtUsd(resumen.totalCobrado)}</div>
          <div style={kpiSub}>Anticipos, abonos y cobros previos</div>
        </div>
        <div style={kpiCard('#f59e0b')}>
          <div style={kpiLbl}>Por Cobrar Activo (CxC)</div>
          <div style={{ ...kpiVal, color: '#b45309' }}>{fmtUsd(resumen.totalPendiente)}</div>
          <div style={kpiSub}>Saldo vivo en obras/ventas aprobadas</div>
        </div>
        <div style={kpiCard('#4f46e5')}>
          <div style={kpiLbl}>Facturado SENIAT ({todasLasFacturasSeniat.length})</div>
          <div style={{ ...kpiVal, color: '#4338ca' }}>{fmtUsd(resumen.totalFacturado)}</div>
          <div style={kpiSub}>Facturas fiscales asociadas</div>
        </div>
        <div style={kpiCard('#10b981')}>
          <div style={kpiLbl}>Utilidad Neta Medida</div>
          <div style={{ ...kpiVal, color: resumen.utilidadMedida >= 0 ? '#065f46' : '#dc2626' }}>
            {fmtUsd(resumen.utilidadMedida)}
          </div>
          <div style={kpiSub}>Excluye históricos sin desglose de costos</div>
        </div>
      </div>

      {/* SELECTOR SUB-VISTA: CARTERA MAESTRA VS LIBRO SENIAT */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setSubVista('CARTERA')}
          style={{
            padding: '8px 14px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            backgroundColor: subVista === 'CARTERA' ? '#0f172a' : '#ffffff',
            color: subVista === 'CARTERA' ? '#ffffff' : '#334155',
            fontSize: '12px',
            fontWeight: '800',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <TrendingUp size={14} /> Cartera Maestra y Rentabilidad ({carteraEnriquecida.length})
        </button>

        <button
          type="button"
          onClick={() => setSubVista('LIBRO_SENIAT')}
          style={{
            padding: '8px 14px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            backgroundColor: subVista === 'LIBRO_SENIAT' ? '#0f172a' : '#ffffff',
            color: subVista === 'LIBRO_SENIAT' ? '#ffffff' : '#334155',
            fontSize: '12px',
            fontWeight: '800',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <Receipt size={14} /> Libro de Facturas SENIAT ({todasLasFacturasSeniat.length})
        </button>
      </div>

      {subVista === 'CARTERA' ? (
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '12px', overflow: 'hidden' }}>
          <div
            style={{
              padding: '12px 16px',
              backgroundColor: '#f8fafc',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              flexWrap: 'wrap'
            }}
          >
            <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
              <input
                type="text"
                placeholder="Buscar por código, cliente, RIF o alcance..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                style={{
                  width: '100%',
                  padding: '7px 10px 7px 32px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '12px',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <select value={filtroOrigen} onChange={(e) => setFiltroOrigen(e.target.value)} style={selectSm}>
                <option value="TODOS">Todos los Orígenes</option>
                <option value="SERVICIOS_APU">M6 Servicios / APU</option>
                <option value="VENTA_EQUIPOS">M12 Venta Equipos</option>
                <option value="HISTORICO">Históricos</option>
              </select>

              <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)} style={selectSm}>
                <option value="TODOS">Todos los Estados</option>
                {BUDGET_STATES.map((st) => (
                  <option key={st} value={st}>
                    {STATE_BADGE[st]?.label || st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left', color: '#475569' }}>
                  <th style={thStyle}>Oferta / Fecha</th>
                  <th style={thStyle}>Cliente / Alcance</th>
                  <th style={thStyle}>Estado</th>
                  <th style={thStyle}>Total USD</th>
                  <th style={thStyle}>Cobrado / CxC</th>
                  <th style={thStyle}>Costos / Utilidad Real</th>
                  <th style={thStyle}>SENIAT</th>
                  <th style={thStyle}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {cargando ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '26px', textAlign: 'center', color: '#64748b' }}>
                      Sincronizando Cartera Comercial Unificada...
                    </td>
                  </tr>
                ) : carteraFiltrada.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '28px', textAlign: 'center', color: '#64748b' }}>
                      No hay presupuestos registrados con estos filtros. Usa "+ Cargar Presupuesto Histórico" o "+ Nuevo Presupuesto Rápido".
                    </td>
                  </tr>
                ) : (
                  carteraFiltrada.map((p) => {
                    const st = STATE_BADGE[p.estado] || STATE_BADGE.EMITIDO;
                    const org = ORIGIN_BADGE[p.origen] || ORIGIN_BADGE.SERVICIOS_APU;
                    return (
                      <tr key={p.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: '900', color: '#0369a1', fontFamily: 'monospace' }}>
                            {p.codigo}
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#64748b' }}>{p.fechaEmision}</div>
                          <span
                            style={{
                              display: 'inline-block',
                              marginTop: '3px',
                              backgroundColor: org.bg,
                              color: org.fg,
                              padding: '1px 6px',
                              borderRadius: '5px',
                              fontSize: '9.5px',
                              fontWeight: '800'
                            }}
                          >
                            {org.label}
                          </span>
                        </td>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: '800', color: '#0f172a' }}>{p.clienteNombre}</div>
                          {p.clienteRif && (
                            <div style={{ fontSize: '10.5px', color: '#475569' }}>RIF: {p.clienteRif}</div>
                          )}
                          <div style={{ fontSize: '11px', color: '#64748b', maxWidth: '250px' }}>
                            {p.titulo}
                          </div>
                        </td>
                        <td style={tdStyle}>
                          <span
                            style={{
                              backgroundColor: st.bg,
                              color: st.fg,
                              padding: '3px 8px',
                              borderRadius: '999px',
                              fontSize: '10.5px',
                              fontWeight: '800'
                            }}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: '900', color: '#0f172a' }}>{fmtUsd(p.totalUsd)}</div>
                          {p.ivaUsd > 0 && (
                            <div style={{ fontSize: '10px', color: '#64748b' }}>
                              Sub: {fmtUsd(p.subtotalUsd)} + IVA
                            </div>
                          )}
                        </td>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: '800', color: '#059669' }}>
                            Cobrado: {fmtUsd(p.cobradoTotalUsd)} ({p.avanceCobroPct}%)
                          </div>
                          <div style={{ fontSize: '11px', fontWeight: '800', color: p.saldoPendienteUsd > 0 ? '#b45309' : '#64748b' }}>
                            Pendiente: {fmtUsd(p.saldoPendienteUsd)}
                          </div>
                          <div style={{ width: '100%', height: '5px', backgroundColor: '#e2e8f0', borderRadius: '99px', marginTop: '4px', overflow: 'hidden' }}>
                            <div style={{ width: `${p.avanceCobroPct}%`, height: '100%', backgroundColor: '#10b981' }} />
                          </div>
                        </td>
                        <td style={tdStyle}>
                          {p.sinDesgloseHistorico ? (
                            <span style={{ fontSize: '11px', color: '#64748b', fontStyle: 'italic' }}>
                              Histórico sin desglose
                            </span>
                          ) : (
                            <>
                              <div style={{ fontSize: '11px', color: '#dc2626', fontWeight: '700' }}>
                                Costos: {fmtUsd(p.costoTotalImputadoUsd)}
                              </div>
                              <div style={{ fontWeight: '900', color: (p.utilidadNetaUsd || 0) >= 0 ? '#065f46' : '#dc2626' }}>
                                Utilidad: {fmtUsd(p.utilidadNetaUsd)} ({p.margenRealPct}%)
                              </div>
                            </>
                          )}
                        </td>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: '800', color: '#4338ca' }}>
                            {(p.facturasSeniat || []).length} Fact.
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                            {fmtUsd(p.totalFacturadoSeniatUsd)}
                          </div>
                        </td>
                        <td style={tdStyle}>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => abrirModalMovimientoPresupuesto(p, 'INGRESO')}
                              style={btnTiny('#ecfdf5', '#065f46', '#86efac')}
                              title="Registrar anticipo o abono del cliente"
                            >
                              <ArrowDownCircle size={11} /> Abono
                            </button>
                            <button
                              type="button"
                              onClick={() => abrirModalMovimientoPresupuesto(p, 'EGRESO')}
                              style={btnTiny('#fef2f2', '#991b1b', '#fca5a5')}
                              title="Imputar costo directo a este presupuesto"
                            >
                              <ArrowUpCircle size={11} /> Costo
                            </button>
                            <button
                              type="button"
                              onClick={() => abrirModalFacturaSeniat(p)}
                              style={btnTiny('#eef2ff', '#3730a3', '#c7d2fe')}
                              title="Asociar factura fiscal SENIAT"
                            >
                              <Receipt size={11} /> Factura
                            </button>
                            <button
                              type="button"
                              onClick={() => setDetallePresupuesto(p)}
                              style={btnTiny('#f1f5f9', '#0f172a', '#cbd5e1')}
                              title="Ver trazabilidad completa"
                            >
                              <Eye size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => abrirEditarPresupuesto(p)}
                              style={btnTiny('#e0f2fe', '#0369a1', '#bae6fd')}
                              title="Editar presupuesto"
                            >
                              <Edit3 size={11} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* SUB-VISTA LIBRO DE FACTURAS SENIAT */
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '12px', overflow: 'hidden' }}>
          <div style={{ padding: '14px 16px', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                Libro Consolidado de Facturas de Venta SENIAT ({todasLasFacturasSeniat.length})
              </div>
              <div style={{ fontSize: '11px', color: '#64748b' }}>
                Control fiscal con N° Control, Base Imponible, IVA 16%, Retenciones IVA/ISLR e IGTF 3%
              </div>
            </div>
            <button type="button" onClick={exportarCarteraExcel} style={btnHead('#059669', '#ffffff')}>
              <FileSpreadsheet size={14} /> Exportar Libro SENIAT (.xlsx)
            </button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left', color: '#475569' }}>
                  <th style={thStyle}>Fecha</th>
                  <th style={thStyle}>Factura / Control</th>
                  <th style={thStyle}>Presupuesto / Cliente</th>
                  <th style={thStyle}>Base + IVA</th>
                  <th style={thStyle}>Ret. IVA / ISLR</th>
                  <th style={thStyle}>IGTF 3%</th>
                  <th style={thStyle}>Total Facturado</th>
                  <th style={thStyle}>Neto a Cobrar</th>
                </tr>
              </thead>
              <tbody>
                {todasLasFacturasSeniat.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '26px', textAlign: 'center', color: '#64748b' }}>
                      Aún no has asociado facturas SENIAT. Desde la pestaña Cartera Maestra haz clic en "Factura" en cualquier presupuesto.
                    </td>
                  </tr>
                ) : (
                  todasLasFacturasSeniat.map((f) => (
                    <tr key={f.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ ...tdStyle, fontFamily: 'monospace' }}>{f.fechaEmision}</td>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: '900', color: '#0f172a' }}>Fac: {f.numeroFactura}</div>
                        <div style={{ fontSize: '10.5px', color: '#64748b' }}>Ctrl: {f.numeroControl || 'N/A'}</div>
                      </td>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: '800', color: '#0369a1' }}>{f.presupuestoCodigo}</div>
                        <div style={{ fontSize: '11px', color: '#0f172a' }}>{f.clienteNombre}</div>
                      </td>
                      <td style={tdStyle}>
                        <div>Base: {fmtUsd(f.baseImponibleUsd)}</div>
                        <div style={{ fontSize: '10.5px', color: '#475569' }}>IVA: {fmtUsd(f.ivaUsd)}</div>
                      </td>
                      <td style={tdStyle}>
                        <div style={{ color: '#b45309', fontWeight: '700' }}>
                          IVA ({f.retencionIvaPct}%): -{fmtUsd(f.retencionIvaUsd)}
                        </div>
                        <div style={{ fontSize: '10.5px', color: '#92400e' }}>
                          ISLR ({f.retencionIslrPct}%): -{fmtUsd(f.retencionIslrUsd)}
                        </div>
                      </td>
                      <td style={tdStyle}>{fmtUsd(f.igtfUsd)}</td>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: '900', color: '#0f172a' }}>{fmtUsd(f.totalFacturadoUsd)}</div>
                        <div style={{ fontSize: '10.5px', color: '#475569' }}>{fmtBs(f.totalFacturadoBs)}</div>
                      </td>
                      <td style={{ ...tdStyle, fontWeight: '900', color: '#059669' }}>
                        {fmtUsd(f.netoACobrarUsd)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR PRESUPUESTO (HISTORICO O NUEVO) */}
      {modalPresupuesto.abierto && (
        <div style={overlayStyle}>
          <div style={{ ...cardStyle, maxWidth: '680px' }}>
            <div style={headModalStyle}>
              <div>
                <div style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '800' }}>
                  CARTERA MAESTRA UNIFICADA • FIRESTORE
                </div>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  {modalPresupuesto.modoEdicion
                    ? `Editar Presupuesto ${formPres.codigo}`
                    : formPres.esHistorico
                    ? 'Cargar Presupuesto Histórico (Emitido / Ejecutado / Facturado)'
                    : 'Registrar Nuevo Presupuesto en Cartera Maestra'}
                </h3>
              </div>
              <button type="button" onClick={() => setModalPresupuesto({ abierto: false, modoEdicion: false })} style={btnClose}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={manejarGuardarPresupuesto} style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={lbl}>N° Presupuesto / Oferta *</label>
                  <input
                    type="text"
                    required
                    value={formPres.codigo}
                    onChange={(e) => setFormPres({ ...formPres, codigo: e.target.value })}
                    style={{ ...inp, fontWeight: '800' }}
                  />
                </div>
                <div>
                  <label style={lbl}>Fecha de Emisión *</label>
                  <input
                    type="date"
                    required
                    value={formPres.fechaEmision}
                    onChange={(e) => setFormPres({ ...formPres, fechaEmision: e.target.value })}
                    style={inp}
                  />
                </div>
                <div>
                  <label style={lbl}>Origen Comercial</label>
                  <select
                    value={formPres.origen}
                    onChange={(e) => setFormPres({ ...formPres, origen: e.target.value })}
                    style={inp}
                  >
                    <option value="HISTORICO">Histórico</option>
                    <option value="SERVICIOS_APU">M6 Servicios / APU</option>
                    <option value="VENTA_EQUIPOS">M12 Venta Equipos</option>
                  </select>
                </div>
              </div>

              {sedesClientes.length > 0 && (
                <div>
                  <label style={lbl}>Autocompletar desde Cliente / Sede Registrada (Opcional)</label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const s = sedesClientes.find((x) => x.id === e.target.value);
                      if (s) {
                        setFormPres({
                          ...formPres,
                          clienteNombre: s.nombre || '',
                          clienteRif: s.rifCliente || ''
                        });
                      }
                    }}
                    style={inp}
                  >
                    <option value="">-- Escribir cliente manual o elegir sede registrada --</option>
                    {sedesClientes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nombre} {s.rifCliente ? `(${s.rifCliente})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px' }}>
                <div>
                  <label style={lbl}>Cliente / Empresa *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Clínica Vista California, C.A."
                    value={formPres.clienteNombre}
                    onChange={(e) => setFormPres({ ...formPres, clienteNombre: e.target.value })}
                    style={inp}
                  />
                </div>
                <div>
                  <label style={lbl}>RIF Cliente</label>
                  <input
                    type="text"
                    placeholder="J-00000000-0"
                    value={formPres.clienteRif}
                    onChange={(e) => setFormPres({ ...formPres, clienteRif: e.target.value })}
                    style={inp}
                  />
                </div>
              </div>

              <div>
                <label style={lbl}>Alcance / Descripción del Trabajo o Suministro *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Mantenimiento mayor secador Bottarini EDT7 + cambio de válvulas"
                  value={formPres.titulo}
                  onChange={(e) => setFormPres({ ...formPres, titulo: e.target.value })}
                  style={inp}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', alignItems: 'end' }}>
                <div>
                  <label style={lbl}>Subtotal (USD) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formPres.subtotalUsd}
                    onChange={(e) => setFormPres({ ...formPres, subtotalUsd: e.target.value })}
                    style={{ ...inp, fontWeight: '800' }}
                  />
                </div>
                <div>
                  <label style={lbl}>Estado Actual *</label>
                  <select
                    value={formPres.estado}
                    onChange={(e) => setFormPres({ ...formPres, estado: e.target.value })}
                    style={inp}
                  >
                    {BUDGET_STATES.map((st) => (
                      <option key={st} value={st}>
                        {STATE_BADGE[st]?.label || st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '800', color: '#0f172a', paddingBottom: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={formPres.aplicaIva}
                      onChange={(e) => setFormPres({ ...formPres, aplicaIva: e.target.checked })}
                    />
                    +16% IVA ({fmtUsd(totalPreview)})
                  </label>
                </div>
              </div>

              {/* BLOQUE HISTORICO / CONTROL DE SALDOS PREVIOS SIN DUPLICAR CAJA */}
              <div style={{ backgroundColor: '#fff7ed', border: '1.5px solid #fdba74', borderRadius: '10px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: '800', color: '#9a3412', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formPres.esHistorico}
                    onChange={(e) => setFormPres({ ...formPres, esHistorico: e.target.checked })}
                  />
                  Es presupuesto histórico (sus pagos anteriores ya están incluidos en mi Saldo Inicial de Caja)
                </label>

                {formPres.esHistorico && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div>
                      <label style={lbl}>Monto Ya Cobrado Antes de Hoy (USD)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00 (No altera caja actual)"
                        value={formPres.cobradoPrevioUsd}
                        onChange={(e) => setFormPres({ ...formPres, cobradoPrevioUsd: e.target.value })}
                        style={{ ...inp, backgroundColor: '#ffffff' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', fontWeight: '800', color: '#7c2d12', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={formPres.sinDesgloseHistorico}
                          onChange={(e) => setFormPres({ ...formPres, sinDesgloseHistorico: e.target.checked })}
                        />
                        No tengo desglose de costos/utilidad histórica
                      </label>
                    </div>
                  </div>
                )}

                {!formPres.sinDesgloseHistorico && (
                  <div>
                    <label style={lbl}>Costo Directo Base / Estimado Previo (USD)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00 (Se sumará a egresos futuros vinculados)"
                      value={formPres.costoHistoricoEstimadoUsd}
                      onChange={(e) => setFormPres({ ...formPres, costoHistoricoEstimadoUsd: e.target.value })}
                      style={{ ...inp, backgroundColor: '#ffffff' }}
                    />
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" onClick={() => setModalPresupuesto({ abierto: false, modoEdicion: false })} style={btnTiny('#f1f5f9', '#334155', '#cbd5e1', '8px 16px')}>
                  Cancelar
                </button>
                <button type="submit" style={{ padding: '9px 18px', backgroundColor: '#0284c7', color: '#ffffff', border: 'none', borderRadius: '8px', fontWeight: '800', cursor: 'pointer' }}>
                  Guardar Presupuesto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL REGISTRAR ABONO O COSTO DIRECTO VINCULADO A PRESUPUESTO */}
      {modalPago.abierto && modalPago.presupuesto && (
        <div style={overlayStyle}>
          <div style={{ ...cardStyle, maxWidth: '580px' }}>
            <div style={headModalStyle}>
              <div>
                <div style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '800' }}>
                  CONEXIÓN DIRECTA A TESORERÍA MULTI-CAJA
                </div>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '15.5px', fontWeight: '800' }}>
                  {modalPago.tipo === 'INGRESO'
                    ? `Registrar Pago / Abono — ${modalPago.presupuesto.codigo}`
                    : `Imputar Costo Directo — ${modalPago.presupuesto.codigo}`}
                </h3>
              </div>
              <button type="button" onClick={() => setModalPago({ abierto: false, tipo: 'INGRESO', presupuesto: null })} style={btnClose}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={manejarGuardarPagoOCosto} style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '11px' }}>
              {errorMsg && (
                <div style={{ backgroundColor: '#fef2f2', border: '1px solid #f87171', color: '#991b1b', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: '700' }}>
                  {errorMsg}
                </div>
              )}
              <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px', fontSize: '12px' }}>
                <strong>{modalPago.presupuesto.clienteNombre}</strong> • Total: <strong>{fmtUsd(modalPago.presupuesto.totalUsd)}</strong> • Cobrado: <strong style={{ color: '#059669' }}>{fmtUsd(modalPago.presupuesto.cobradoTotalUsd)}</strong> • Pendiente: <strong style={{ color: '#b45309' }}>{fmtUsd(modalPago.presupuesto.saldoPendienteUsd)}</strong>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={lbl}>Fecha *</label>
                  <input type="date" required value={formPago.fecha} onChange={(e) => setFormPago({ ...formPago, fecha: e.target.value })} style={inp} />
                </div>
                <div>
                  <label style={lbl}>{modalPago.tipo === 'INGRESO' ? 'Cuenta donde entra el dinero *' : 'Cuenta de donde sale el gasto *'}</label>
                  <select required value={formPago.cuentaId} onChange={(e) => setFormPago({ ...formPago, cuentaId: e.target.value })} style={inp}>
                    {cuentasActivas.map((c) => (
                      <option key={c.id} value={c.id}>
                        [{c.moneda}] {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: ctaPagoSel?.moneda === 'BS' ? '1fr 1fr 1fr' : '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={lbl}>Monto ({ctaPagoSel?.moneda || 'USD'}) *</label>
                  <input type="number" step="0.01" min="0.01" required value={formPago.montoOriginal} onChange={(e) => setFormPago({ ...formPago, montoOriginal: e.target.value })} style={{ ...inp, fontWeight: '800' }} />
                </div>
                {ctaPagoSel?.moneda === 'BS' && (
                  <div>
                    <label style={lbl}>Tasa BCV del Día *</label>
                    <input type="number" step="0.01" min="0.01" required value={formPago.tasaBcvAplicada} onChange={(e) => setFormPago({ ...formPago, tasaBcvAplicada: e.target.value })} style={inp} />
                  </div>
                )}
                {modalPago.tipo === 'INGRESO' ? (
                  <div>
                    <label style={lbl}>Tipo de Abono</label>
                    <select value={formPago.tipoPago} onChange={(e) => setFormPago({ ...formPago, tipoPago: e.target.value })} style={inp}>
                      <option value="ANTICIPO">Anticipo</option>
                      <option value="ABONO">Abono Parcial</option>
                      <option value="CIERRE">Pago Final / Cierre</option>
                      <option value="FACTURA">Cancelación Factura</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label style={lbl}>N° Referencia</label>
                    <input type="text" value={formPago.referencia} onChange={(e) => setFormPago({ ...formPago, referencia: e.target.value })} style={inp} />
                  </div>
                )}
              </div>

              <div>
                <label style={lbl}>Categoría</label>
                <DynamicCatalogSelect
                  catalogKey={modalPago.tipo === 'INGRESO' ? 'categoriasIngreso' : 'categoriasEgreso'}
                  value={formPago.categoria}
                  onChange={(val) => setFormPago({ ...formPago, categoria: val })}
                  options={
                    modalPago.tipo === 'INGRESO'
                      ? catalogos.categoriasIngreso || DEFAULT_CATALOGS.categoriasIngreso
                      : catalogos.categoriasEgreso || DEFAULT_CATALOGS.categoriasEgreso
                  }
                  onCatalogUpdated={(cat) => cat?.listas && setCatalogos(cat.listas)}
                />
              </div>

              <div>
                <label style={lbl}>Concepto *</label>
                <input type="text" required value={formPago.concepto} onChange={(e) => setFormPago({ ...formPago, concepto: e.target.value })} style={inp} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" onClick={() => setModalPago({ abierto: false, tipo: 'INGRESO', presupuesto: null })} style={btnTiny('#f1f5f9', '#334155', '#cbd5e1', '8px 14px')}>
                  Cancelar
                </button>
                <button type="submit" style={{ padding: '9px 18px', backgroundColor: modalPago.tipo === 'INGRESO' ? '#059669' : '#dc2626', color: '#ffffff', border: 'none', borderRadius: '8px', fontWeight: '800', cursor: 'pointer' }}>
                  {modalPago.tipo === 'INGRESO' ? 'Registrar Abono en Tesorería' : 'Imputar Costo Directo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ASOCIAR FACTURA FISCAL SENIAT */}
      {modalFactura.abierto && modalFactura.presupuesto && (
        <div style={overlayStyle}>
          <div style={{ ...cardStyle, maxWidth: '580px' }}>
            <div style={headModalStyle}>
              <div>
                <div style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '800' }}>
                  FACTURACIÓN FISCAL SENIAT • VENEZUELA
                </div>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '15.5px', fontWeight: '800' }}>
                  Asociar Factura SENIAT — {modalFactura.presupuesto.codigo}
                </h3>
              </div>
              <button type="button" onClick={() => setModalFactura({ abierto: false, presupuesto: null })} style={btnClose}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={manejarGuardarFactura} style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '11px' }}>
              {errorMsg && (
                <div style={{ backgroundColor: '#fef2f2', border: '1px solid #f87171', color: '#991b1b', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: '700' }}>
                  {errorMsg}
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={lbl}>N° Factura *</label>
                  <input type="text" required placeholder="000015" value={formFactura.numeroFactura} onChange={(e) => setFormFactura({ ...formFactura, numeroFactura: e.target.value })} style={{ ...inp, fontWeight: '800' }} />
                </div>
                <div>
                  <label style={lbl}>N° Control *</label>
                  <input type="text" required placeholder="00-000015" value={formFactura.numeroControl} onChange={(e) => setFormFactura({ ...formFactura, numeroControl: e.target.value })} style={inp} />
                </div>
                <div>
                  <label style={lbl}>Fecha Factura *</label>
                  <input type="date" required value={formFactura.fechaEmision} onChange={(e) => setFormFactura({ ...formFactura, fechaEmision: e.target.value })} style={inp} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={lbl}>Base Imponible (USD) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formFactura.baseImponibleUsd}
                    onChange={(e) => {
                      const b = Number(e.target.value) || 0;
                      setFormFactura({ ...formFactura, baseImponibleUsd: e.target.value, ivaUsd: (b * 0.16).toFixed(2) });
                    }}
                    style={inp}
                  />
                </div>
                <div>
                  <label style={lbl}>IVA 16% (USD)</label>
                  <input type="number" step="0.01" value={formFactura.ivaUsd} onChange={(e) => setFormFactura({ ...formFactura, ivaUsd: e.target.value })} style={inp} />
                </div>
                <div>
                  <label style={lbl}>Tasa BCV Factura *</label>
                  <input type="number" step="0.01" required value={formFactura.tasaBcv} onChange={(e) => setFormFactura({ ...formFactura, tasaBcv: e.target.value })} style={inp} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={lbl}>Retención IVA (%)</label>
                  <select value={formFactura.retencionIvaPct} onChange={(e) => setFormFactura({ ...formFactura, retencionIvaPct: e.target.value })} style={inp}>
                    <option value="0">0% (No Especial)</option>
                    <option value="75">75% (Contrib. Especial)</option>
                    <option value="100">100%</option>
                  </select>
                </div>
                <div>
                  <label style={lbl}>Retención ISLR (%)</label>
                  <select value={formFactura.retencionIslrPct} onChange={(e) => setFormFactura({ ...formFactura, retencionIslrPct: e.target.value })} style={inp}>
                    <option value="0">0%</option>
                    <option value="2">2% (Persona Jurídica)</option>
                    <option value="3">3%</option>
                    <option value="5">5%</option>
                  </select>
                </div>
                <div>
                  <label style={lbl}>IGTF 3% (USD)</label>
                  <input type="number" step="0.01" min="0" value={formFactura.igtfUsd} onChange={(e) => setFormFactura({ ...formFactura, igtfUsd: e.target.value })} style={inp} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button type="button" onClick={() => setModalFactura({ abierto: false, presupuesto: null })} style={btnTiny('#f1f5f9', '#334155', '#cbd5e1', '8px 14px')}>
                  Cancelar
                </button>
                <button type="submit" style={{ padding: '9px 18px', backgroundColor: '#4338ca', color: '#ffffff', border: 'none', borderRadius: '8px', fontWeight: '800', cursor: 'pointer' }}>
                  Registrar Factura SENIAT
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DETALLE COMPLETO DE TRAZABILIDAD DEL PRESUPUESTO */}
      {detallePresupuesto && (
        <div style={overlayStyle}>
          <div style={{ ...cardStyle, maxWidth: '720px' }}>
            <div style={headModalStyle}>
              <div>
                <div style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '800' }}>
                  AUDITORÍA FINANCIERA POR PRESUPUESTO
                </div>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  {detallePresupuesto.codigo} — {detallePresupuesto.clienteNombre}
                </h3>
              </div>
              <button type="button" onClick={() => setDetallePresupuesto(null)} style={btnClose}>
                <X size={18} />
              </button>
            </div>
            <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '12.5px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
                <div style={miniStat}><span>Total</span><strong>{fmtUsd(detallePresupuesto.totalUsd)}</strong></div>
                <div style={miniStat}><span>Cobrado</span><strong style={{ color: '#059669' }}>{fmtUsd(detallePresupuesto.cobradoTotalUsd)}</strong></div>
                <div style={miniStat}><span>Costos</span><strong style={{ color: '#dc2626' }}>{detallePresupuesto.sinDesgloseHistorico ? 'N/D' : fmtUsd(detallePresupuesto.costoTotalImputadoUsd)}</strong></div>
                <div style={miniStat}><span>Utilidad</span><strong style={{ color: '#0369a1' }}>{detallePresupuesto.sinDesgloseHistorico ? 'N/D' : `${fmtUsd(detallePresupuesto.utilidadNetaUsd)} (${detallePresupuesto.margenRealPct}%)`}</strong></div>
              </div>

              <div>
                <div style={{ fontWeight: '800', marginBottom: '6px', color: '#065f46' }}>
                  Abonos y Pagos Vinculados ({(detallePresupuesto.abonosVinculados || []).length})
                </div>
                {(detallePresupuesto.abonosVinculados || []).length === 0 ? (
                  <div style={{ color: '#64748b', fontSize: '11.5px' }}>
                    Sin abonos registrados en Tesorería v3 {detallePresupuesto.cobradoPrevioUsd > 0 ? `(Cobro histórico previo: ${fmtUsd(detallePresupuesto.cobradoPrevioUsd)})` : ''}.
                  </div>
                ) : (
                  detallePresupuesto.abonosVinculados.map((a) => (
                    <div key={a.id} style={{ padding: '7px 10px', border: '1px solid #d1fae5', borderRadius: '7px', marginBottom: '5px', display: 'flex', justifyContent: 'space-between' }}>
                      <span>{a.fecha} • {a.tipoPago} • {a.concepto} ({mapaCuentas[a.cuentaId]?.nombre || a.cuentaId})</span>
                      <strong style={{ color: '#059669' }}>+{fmtUsd(a.equivalenteUsd)}</strong>
                    </div>
                  ))
                )}
              </div>

              <div>
                <div style={{ fontWeight: '800', marginBottom: '6px', color: '#991b1b' }}>
                  Egresos / Costos Directos Imputados ({(detallePresupuesto.egresosVinculados || []).length})
                </div>
                {(detallePresupuesto.egresosVinculados || []).length === 0 ? (
                  <div style={{ color: '#64748b', fontSize: '11.5px' }}>Sin egresos imputados desde Tesorería v3.</div>
                ) : (
                  detallePresupuesto.egresosVinculados.map((eg) => (
                    <div key={eg.id} style={{ padding: '7px 10px', border: '1px solid #fee2e2', borderRadius: '7px', marginBottom: '5px', display: 'flex', justifyContent: 'space-between' }}>
                      <span>{eg.fecha} • {eg.categoria} • {eg.concepto}</span>
                      <strong style={{ color: '#dc2626' }}>-{fmtUsd(eg.equivalenteUsd)}</strong>
                    </div>
                  ))
                )}
              </div>

              <div>
                <div style={{ fontWeight: '800', marginBottom: '6px', color: '#3730a3' }}>
                  Facturas SENIAT Asociadas ({(detallePresupuesto.facturasSeniat || []).length})
                </div>
                {(detallePresupuesto.facturasSeniat || []).length === 0 ? (
                  <div style={{ color: '#64748b', fontSize: '11.5px' }}>Sin facturas fiscales registradas aún.</div>
                ) : (
                  detallePresupuesto.facturasSeniat.map((f) => (
                    <div key={f.id} style={{ padding: '7px 10px', border: '1px solid #e0e7ff', borderRadius: '7px', marginBottom: '5px', display: 'flex', justifyContent: 'space-between' }}>
                      <span>{f.fechaEmision} • Factura #{f.numeroFactura} (Ctrl {f.numeroControl || 'N/A'})</span>
                      <strong>{fmtUsd(f.totalFacturadoUsd)} (Neto: {fmtUsd(f.netoACobrarUsd)})</strong>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const kpiCard = (c) => ({ backgroundColor: '#fff', border: '1px solid #cbd5e1', borderLeft: `4px solid ${c}`, borderRadius: '10px', padding: '12px 14px' });
const kpiLbl = { fontSize: '10.5px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' };
const kpiVal = { fontSize: '20px', fontWeight: '900', color: '#0f172a', margin: '4px 0' };
const kpiSub = { fontSize: '10.5px', color: '#64748b' };
const thStyle = { padding: '9px 11px', borderBottom: '1.5px solid #cbd5e1', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase' };
const tdStyle = { padding: '9px 11px', verticalAlign: 'middle' };
const selectSm = { padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px', backgroundColor: '#ffffff' };
const lbl = { display: 'block', fontSize: '11px', fontWeight: '700', color: '#334155', marginBottom: '4px', textTransform: 'uppercase' };
const inp = { width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', boxSizing: 'border-box' };
const btnHead = (bg, color) => ({ padding: '8px 12px', backgroundColor: bg, color, border: 'none', borderRadius: '8px', fontSize: '11.5px', fontWeight: '800', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' });
const btnTiny = (bg, color, border, padding = '4px 7px') => ({ padding, backgroundColor: bg, color, border: `1px solid ${border}`, borderRadius: '6px', fontSize: '11px', fontWeight: '800', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '3px' });
const overlayStyle = { position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '16px' };
const cardStyle = { backgroundColor: '#ffffff', borderRadius: '14px', width: '100%', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)' };
const headModalStyle = { backgroundColor: '#0f172a', color: '#ffffff', padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' };
const btnClose = { background: 'rgba(255,255,255,0.14)', border: 'none', color: '#ffffff', padding: '6px', borderRadius: '7px', cursor: 'pointer' };
const miniStat = { backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: '2px' };
