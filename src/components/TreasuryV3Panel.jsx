import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  Wallet,
  Landmark,
  Banknote,
  Users,
  Smartphone,
  Plus,
  ArrowDownCircle,
  ArrowUpCircle,
  ArrowLeftRight,
  RefreshCw,
  RotateCcw,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Search,
  X,
  Link2,
  TrendingUp,
  ShieldCheck,
  Sliders
} from 'lucide-react';
import DynamicCatalogSelect from './DynamicCatalogSelect';
import { getMasterCatalogs, DEFAULT_CATALOGS } from '../services/catalogsService';
import {
  ACCOUNT_TYPES,
  getTasaBcvActual,
  saveTasaBcvActual,
  getTreasuryAccountsV3,
  saveTreasuryAccountV3,
  getTreasuryMovementsV3,
  registerTreasuryMovementV3,
  annulTreasuryMovementV3,
  getMasterBudgetsV3,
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

export default function TreasuryV3Panel({
  usuarioActivo,
  esCEO = false,
  registrarAuditoriaBorrado
}) {
  const [cuentas, setCuentas] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [presupuestos, setPresupuestos] = useState([]);
  const [tasaBcv, setTasaBcv] = useState(null);
  const [tasaInput, setTasaInput] = useState('');
  const [tasaLoadError, setTasaLoadError] = useState('');
  const [catalogos, setCatalogos] = useState(DEFAULT_CATALOGS);
  const [cargando, setCargando] = useState(true);
  const [alerta, setAlerta] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Filtros del libro de movimientos
  const [filtroTipo, setFiltroTipo] = useState('TODOS');
  const [filtroCuenta, setFiltroCuenta] = useState('TODAS');
  const [busqueda, setBusqueda] = useState('');
  const [mostrarAnulados, setMostrarAnulados] = useState(false);

  // Modal de movimiento (SALDO_INICIAL | INGRESO | EGRESO | TRANSFERENCIA)
  const [modalMov, setModalMov] = useState({ abierto: false, tipo: 'INGRESO' });
  const [guardandoMov, setGuardandoMov] = useState(false);
  const [formMov, setFormMov] = useState({
    fecha: hoyISO(),
    cuentaId: '',
    cuentaDestinoId: '',
    montoOriginal: '',
    montoDestino: '',
    tasaBcvAplicada: '',
    categoria: '',
    concepto: '',
    referencia: '',
    vinculadoPresupuesto: false,
    presupuestoId: '',
    tipoPago: 'ANTICIPO'
  });

  // Modal de cuenta nueva / editar base minima
  const [modalCuentaAbierto, setModalCuentaAbierto] = useState(false);
  const [formCuenta, setFormCuenta] = useState({
    nombre: '',
    tipo: 'BANCO_BS',
    moneda: 'BS',
    titular: 'IGC INTEGRA, C.A.',
    detalle: ''
  });
  const [modalBaseMinima, setModalBaseMinima] = useState({ abierto: false, valor: '4000' });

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
      const [ctas, movs, pres, tasa, cats] = await Promise.all([
        getTreasuryAccountsV3(),
        getTreasuryMovementsV3(),
        getMasterBudgetsV3(),
        getTasaBcvActual().catch((err) => {
          setTasaLoadError(err?.message || 'Error consultando tasa BCV');
          return null;
        }),
        getMasterCatalogs()
      ]);
      setCuentas(ctas);
      setMovimientos(movs);
      setPresupuestos(pres);
      setTasaBcv(tasa);
      setTasaInput(tasa !== null && Number.isFinite(Number(tasa)) ? String(tasa) : '');
      if (cats?.listas) setCatalogos(cats.listas);
    } catch (err) {
      setErrorMsg(err?.message || 'Error cargando Tesorería Multi-Caja desde Firestore.');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarTodo();
    const onRefresh = () => cargarTodo();
    const onCatUpd = (ev) => {
      if (ev?.detail?.listas) setCatalogos(ev.detail.listas);
    };
    window.addEventListener('igc-treasury-v3-updated', onRefresh);
    window.addEventListener('igc-catalogs-updated', onCatUpd);
    return () => {
      window.removeEventListener('igc-treasury-v3-updated', onRefresh);
      window.removeEventListener('igc-catalogs-updated', onCatUpd);
    };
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
    const map = {};
    snapshot.cuentas.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [snapshot.cuentas]);

  const presupuestosSeleccionables = useMemo(
    () =>
      (snapshot.presupuestosEnriquecidos || []).filter(
        (p) => !['RECHAZADO', 'ANULADO'].includes(p.estado)
      ),
    [snapshot.presupuestosEnriquecidos]
  );

  const abrirModalMovimiento = (tipo, cuentaPreseleccionada = '') => {
    const defaultCta = cuentaPreseleccionada || cuentasActivas[0]?.id || '';
    const otraCta = cuentasActivas.find((c) => c.id !== defaultCta)?.id || '';
    const catDefault =
      tipo === 'SALDO_INICIAL'
        ? 'Saldo Inicial / Apertura'
        : tipo === 'INGRESO'
        ? (catalogos.categoriasIngreso || DEFAULT_CATALOGS.categoriasIngreso)[0]
        : tipo === 'EGRESO'
        ? (catalogos.categoriasEgreso || DEFAULT_CATALOGS.categoriasEgreso)[0]
        : 'Transferencia Interna';

    setFormMov({
      fecha: hoyISO(),
      cuentaId: defaultCta,
      cuentaDestinoId: otraCta,
      montoOriginal: '',
      montoDestino: '',
      tasaBcvAplicada: tasaBcv !== null ? String(tasaBcv) : '',
      categoria: catDefault,
      concepto: tipo === 'SALDO_INICIAL' ? 'Carga de saldo actual real de caja/cuenta' : '',
      referencia: '',
      vinculadoPresupuesto: false,
      presupuestoId: '',
      tipoPago: 'ANTICIPO'
    });
    setModalMov({ abierto: true, tipo });
    setErrorMsg('');
  };

  const guardarTasaBcv = async () => {
    try {
      const nueva = await saveTasaBcvActual(tasaInput, usuarioActivo);
      setTasaBcv(nueva);
      setTasaInput(String(nueva));
      setTasaLoadError('');
      window.dispatchEvent(new CustomEvent('igc-treasury-v3-updated'));
      notificar(`Tasa BCV actualizada a ${nueva.toFixed(2)} Bs/USD (asientos históricos preservados).`);
    } catch (err) {
      setErrorMsg(err?.message || 'Error guardando tasa BCV.');
    }
  };

  const guardarBaseMinima = async (e) => {
    e.preventDefault();
    const cajaUsd = cuentas.find((c) => c.tipo === 'CAJA_USD');
    if (!cajaUsd) return;
    try {
      await saveTreasuryAccountV3({
        ...cajaUsd,
        baseMinimaUsd: Math.max(0, Number(modalBaseMinima.valor) || 0)
      });
      setModalBaseMinima({ abierto: false, valor: modalBaseMinima.valor });
      await cargarTodo();
      notificar('Fondo de reserva mínima actualizado correctamente.');
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo actualizar la base mínima.');
    }
  };

  const manejarCrearCuenta = async (e) => {
    e.preventDefault();
    try {
      const creada = await saveTreasuryAccountV3(formCuenta);
      setModalCuentaAbierto(false);
      setFormCuenta({
        nombre: '',
        tipo: 'BANCO_BS',
        moneda: 'BS',
        titular: 'IGC INTEGRA, C.A.',
        detalle: ''
      });
      await cargarTodo();
      notificar(`Cuenta "${creada.nombre}" agregada a Tesorería.`);
    } catch (err) {
      setErrorMsg(err?.message || 'Error creando la cuenta.');
    }
  };

  const manejarGuardarMovimiento = async (e) => {
    e.preventDefault();
    setGuardandoMov(true);
    setErrorMsg('');
    try {
      const ctaOrig = mapaCuentas[formMov.cuentaId];
      const ctaDest = mapaCuentas[formMov.cuentaDestinoId];
      const presObj = presupuestosSeleccionables.find((p) => p.id === formMov.presupuestoId);

      await registerTreasuryMovementV3({
        tipo: modalMov.tipo,
        fecha: formMov.fecha,
        cuentaId: formMov.cuentaId,
        cuentaDestinoId: modalMov.tipo === 'TRANSFERENCIA' ? formMov.cuentaDestinoId : '',
        moneda: ctaOrig?.moneda || 'USD',
        monedaDestino: ctaDest?.moneda || '',
        montoOriginal: formMov.montoOriginal,
        montoDestino: formMov.montoDestino,
        tasaBcvAplicada: formMov.tasaBcvAplicada,
        categoria: formMov.categoria,
        concepto: formMov.concepto,
        referencia: formMov.referencia,
        vinculadoPresupuesto:
          (modalMov.tipo === 'INGRESO' || modalMov.tipo === 'EGRESO') &&
          formMov.vinculadoPresupuesto &&
          Boolean(formMov.presupuestoId),
        presupuestoId: formMov.presupuestoId,
        presupuestoCodigo: presObj?.codigo || '',
        clienteNombre: presObj?.clienteNombre || '',
        tipoPago: formMov.tipoPago,
        usuarioActivo
      });

      setModalMov({ abierto: false, tipo: 'INGRESO' });
      await cargarTodo();
      window.dispatchEvent(new CustomEvent('igc-treasury-v3-updated'));
      notificar('Asiento registrado en Tesorería Multi-Caja y sincronizado en Firestore.');
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo registrar el movimiento.');
    } finally {
      setGuardandoMov(false);
    }
  };

  const manejarRevertirMovimiento = async (mov) => {
    const motivo = window.prompt(
      `¿Confirmas anular/revertir el asiento "${mov.concepto}"?\nEscribe el motivo obligatorio (mínimo 10 caracteres, quedará registrado en auditoría):`,
      ''
    );
    if (motivo === null) return;
    try {
      if (motivo.trim().length < 10) {
        throw new Error('El motivo de anulación es obligatorio y debe tener al menos 10 caracteres.');
      }
      await annulTreasuryMovementV3(mov.id, usuarioActivo, motivo);
      await cargarTodo();
      window.dispatchEvent(new CustomEvent('igc-treasury-v3-updated'));
      notificar('Asiento revertido y documentado en bitácora.');
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo revertir el movimiento.');
    }
  };

  const exportarTesoreriaExcel = () => {
    const wb = XLSX.utils.book_new();
    const hojaCuentas = cuentasActivas.map((c) => ({
      Cuenta: c.nombre,
      Grupo: ACCOUNT_TYPES[c.tipo]?.label || c.tipo,
      Moneda: c.moneda,
      Saldo_Inicial: c.saldoInicial,
      Ingresos: c.ingresos,
      Egresos: c.egresos,
      Saldo_Actual: c.saldoActual,
      Equivalente_USD_Hoy: c.equivalenteUsd,
      Tasa_BCV_Ref: snapshot.tasaBcvActual ?? 'SIN_CONFIGURAR'
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hojaCuentas), 'Saldos_Cuentas');

    const hojaMovs = movimientos.map((m) => ({
      Fecha: m.fecha,
      Estado: m.anulado ? 'ANULADO' : 'ACTIVO',
      Tipo: m.tipo,
      Cuenta_Origen: mapaCuentas[m.cuentaId]?.nombre || m.cuentaId,
      Cuenta_Destino: m.cuentaDestinoId ? mapaCuentas[m.cuentaDestinoId]?.nombre || m.cuentaDestinoId : '',
      Categoria: m.categoria,
      Concepto: m.concepto,
      Referencia: m.referencia || '',
      Presupuesto_Vinculado: m.presupuestoCodigo || '',
      Cliente: m.clienteNombre || '',
      Moneda: m.moneda,
      Monto_Original: m.montoOriginal,
      Tasa_BCV_Congelada: m.tasaBcvAplicada,
      Equivalente_USD: m.equivalenteUsd,
      Registrado_Por: m.usuarioNombre || m.usuarioEmail
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hojaMovs), 'Libro_Movimientos');
    XLSX.writeFile(wb, `TESORERIA_IGC_INTEGRA_${hoyISO()}.xlsx`);
    notificar('Archivo Excel de Tesorería descargado.');
  };

  const movimientosFiltrados = useMemo(() => {
    return movimientos.filter((m) => {
      if (!mostrarAnulados && m.anulado) return false;
      if (filtroTipo !== 'TODOS' && m.tipo !== filtroTipo) return false;
      if (
        filtroCuenta !== 'TODAS' &&
        m.cuentaId !== filtroCuenta &&
        m.cuentaDestinoId !== filtroCuenta
      ) {
        return false;
      }
      if (busqueda.trim()) {
        const q = busqueda.toLowerCase();
        const txt = `${m.concepto || ''} ${m.categoria || ''} ${m.referencia || ''} ${m.presupuestoCodigo || ''} ${m.clienteNombre || ''} ${mapaCuentas[m.cuentaId]?.nombre || ''}`.toLowerCase();
        if (!txt.includes(q)) return false;
      }
      return true;
    });
  }, [movimientos, mostrarAnulados, filtroTipo, filtroCuenta, busqueda, mapaCuentas]);

  const ctaOrigenSel = mapaCuentas[formMov.cuentaId];
  const ctaDestSel = mapaCuentas[formMov.cuentaDestinoId];
  const requiereTasa =
    ctaOrigenSel?.moneda === 'BS' ||
    (modalMov.tipo === 'TRANSFERENCIA' && ctaDestSel?.moneda === 'BS');

  const equivalentePreviewUsd = (() => {
    const monto = Number(formMov.montoOriginal) || 0;
    const tasa = Number(formMov.tasaBcvAplicada) || 0;
    if (!monto) return 0;
    if (ctaOrigenSel?.moneda === 'BS') return tasa > 0 ? monto / tasa : 0;
    return monto;
  })();

  const renderBloqueCuentas = (titulo, subtitulo, tipoFiltro, Icono, colorAcento) => {
    const lista = cuentasActivas.filter((c) => c.tipo === tipoFiltro);
    return (
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #cbd5e1',
          borderRadius: '12px',
          overflow: 'hidden'
        }}
      >
        <div
          style={{
            padding: '12px 16px',
            backgroundColor: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Icono size={18} color={colorAcento} />
            <div>
              <div style={{ fontSize: '13.5px', fontWeight: '800', color: '#0f172a' }}>{titulo}</div>
              <div style={{ fontSize: '11px', color: '#64748b' }}>{subtitulo}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setFormCuenta({
                nombre: '',
                tipo: tipoFiltro,
                moneda: ACCOUNT_TYPES[tipoFiltro]?.monedaDefault || 'USD',
                titular: 'IGC INTEGRA, C.A.',
                detalle: ''
              });
              setModalCuentaAbierto(true);
            }}
            style={{
              padding: '5px 10px',
              backgroundColor: '#0f172a',
              color: '#ffffff',
              border: 'none',
              borderRadius: '7px',
              fontSize: '11px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <Plus size={13} /> Agregar
          </button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left', color: '#475569' }}>
                <th style={thStyle}>Cuenta / Titular</th>
                <th style={thStyle}>Saldo Inicial</th>
                <th style={thStyle}>Ingresos (+)</th>
                <th style={thStyle}>Egresos (-)</th>
                <th style={thStyle}>Saldo Actual</th>
                <th style={thStyle}>Equiv. USD</th>
                <th style={thStyle}>Operaciones</th>
              </tr>
            </thead>
            <tbody>
              {lista.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '16px', textAlign: 'center', color: '#64748b' }}>
                    Sin cuentas registradas en este grupo.
                  </td>
                </tr>
              ) : (
                lista.map((c) => {
                  const esBs = c.moneda === 'BS';
                  const f = esBs ? fmtBs : fmtUsd;
                  return (
                    <tr key={c.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: '800', color: '#0f172a' }}>{c.nombre}</div>
                        <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                          {c.titular} {c.detalle ? `• ${c.detalle}` : ''}
                        </div>
                      </td>
                      <td style={tdStyle}>{f(c.saldoInicial)}</td>
                      <td style={{ ...tdStyle, color: '#059669', fontWeight: '700' }}>
                        +{f(c.ingresos)}
                      </td>
                      <td style={{ ...tdStyle, color: '#dc2626', fontWeight: '700' }}>
                        -{f(c.egresos)}
                      </td>
                      <td style={{ ...tdStyle, fontWeight: '900', color: '#0f172a' }}>
                        {f(c.saldoActual)}
                      </td>
                      <td style={{ ...tdStyle, fontWeight: '800', color: '#0369a1' }}>
                        {esBs && !snapshot.tasaBcvValida ? 'Sin tasa BCV' : fmtUsd(c.equivalenteUsd)}
                      </td>
                      <td style={tdStyle}>
                        <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => abrirModalMovimiento('SALDO_INICIAL', c.id)}
                            style={btnMini('#f1f5f9', '#334155', '#cbd5e1')}
                            title="Cargar saldo manual actual"
                          >
                            Saldo
                          </button>
                          <button
                            type="button"
                            onClick={() => abrirModalMovimiento('INGRESO', c.id)}
                            style={btnMini('#ecfdf5', '#065f46', '#86efac')}
                          >
                            + Ingreso
                          </button>
                          <button
                            type="button"
                            onClick={() => abrirModalMovimiento('EGRESO', c.id)}
                            style={btnMini('#fef2f2', '#991b1b', '#fca5a5')}
                          >
                            - Egreso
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
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* CABECERA EJECUTIVA + TASA BCV + BOTONES PRINCIPALES */}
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
          gap: '14px'
        }}
      >
        <div>
          <div style={{ fontSize: '11px', fontWeight: '800', color: '#38bdf8', letterSpacing: '0.5px' }}>
            TESORERÍA MULTI-CAJA v3.0 • CONTABILIDAD REAL SIN DUPLICACIÓN
          </div>
          <h1 style={{ margin: '3px 0 0 0', fontSize: '19px', fontWeight: '800' }}>
            Control Consolidado de Cajas (USD / Bs), Bancos y Flujo Operativo — IGC INTEGRA, C.A.
          </h1>
          <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '3px' }}>
            Cada asiento en Bs congela su tasa BCV histórica • Los saldos iniciales y transferencias no alteran ventas ni rentabilidad
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.2)',
              padding: '6px 10px',
              borderRadius: '8px'
            }}
          >
            <span style={{ fontSize: '11px', fontWeight: '700', color: '#cbd5e1' }}>Tasa BCV:</span>
            <input
              type="number"
              step="0.01"
              placeholder="Sin fijar"
              value={tasaInput}
              onChange={(e) => setTasaInput(e.target.value)}
              style={{
                width: '78px',
                padding: '4px 6px',
                borderRadius: '6px',
                border: '1px solid #475569',
                backgroundColor: '#1e293b',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: '800'
              }}
            />
            <button
              type="button"
              onClick={guardarTasaBcv}
              style={{
                padding: '5px 9px',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: '800',
                cursor: 'pointer'
              }}
            >
              Fijar
            </button>
          </div>

          <button
            type="button"
            onClick={() => abrirModalMovimiento('SALDO_INICIAL')}
            style={btnHeader('#334155', '#ffffff')}
          >
            <Sliders size={14} /> Cargar Saldo Actual
          </button>

          <button
            type="button"
            onClick={() => abrirModalMovimiento('INGRESO')}
            style={btnHeader('#059669', '#ffffff')}
          >
            <ArrowDownCircle size={14} /> + Ingreso / Abono
          </button>

          <button
            type="button"
            onClick={() => abrirModalMovimiento('EGRESO')}
            style={btnHeader('#dc2626', '#ffffff')}
          >
            <ArrowUpCircle size={14} /> - Egreso / Costo
          </button>

          <button
            type="button"
            onClick={() => abrirModalMovimiento('TRANSFERENCIA')}
            style={btnHeader('#0284c7', '#ffffff')}
          >
            <ArrowLeftRight size={14} /> Transferir / Cambiar
          </button>

          <button
            type="button"
            onClick={exportarTesoreriaExcel}
            style={btnHeader('#ffffff', '#0f172a')}
          >
            <FileSpreadsheet size={14} color="#059669" /> Excel
          </button>

          <button
            type="button"
            onClick={cargarTodo}
            style={btnHeader('rgba(255,255,255,0.12)', '#ffffff')}
            title="Recargar datos desde Firestore"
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
      {(tasaBcv === null || !snapshot.tasaBcvValida || tasaLoadError) && (
        <div style={{ backgroundColor: '#fffbeb', border: '1px solid #f59e0b', color: '#92400e', padding: '10px 14px', borderRadius: '10px', fontSize: '12.5px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertTriangle size={16} />{' '}
          {tasaLoadError
            ? `No se pudo cargar la tasa BCV (${tasaLoadError}). Ingresa y fija una tasa BCV vigente para valorizar saldos en Bs.`
            : 'Tasa BCV no configurada: ingresa y fija la tasa BCV vigente en la cabecera para valorizar cuentas en Bs.'}
        </div>
      )}

      {/* KPIs FINANCIEROS REALES (SIN DUPLICAR CUSTODIA CON CAJA) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))',
          gap: '12px'
        }}
      >
        <div style={kpiCard('#059669')}>
          <div style={kpiTitle}>Liquidez Total Real Consolidada</div>
          <div style={{ ...kpiVal, color: '#065f46' }}>{fmtUsd(snapshot.liquidezTotalUsd)}</div>
          <div style={kpiSub}>
            Caja USD {fmtUsd(snapshot.totalesGrupo.cajaUsd)} • Custodia {fmtUsd(snapshot.totalesGrupo.custodiaUsd)} • Bs eq.{' '}
            {snapshot.tasaBcvValida
              ? fmtUsd(snapshot.totalesGrupo.cajaBsUsd + snapshot.totalesGrupo.bancosBsUsd)
              : 'Pendiente tasa BCV'}
            {snapshot.variacionCambiariaNoRealizadaUsd !== null &&
            snapshot.variacionCambiariaNoRealizadaUsd !== undefined
              ? ` • Var. camb.: ${fmtUsd(snapshot.variacionCambiariaNoRealizadaUsd)}`
              : ''}
          </div>
        </div>

        <div style={kpiCard('#0284c7')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={kpiTitle}>Efectivo Libre vs. Reserva Mínima</div>
            <button
              type="button"
              onClick={() =>
                setModalBaseMinima({ abierto: true, valor: String(snapshot.baseMinimaUsd) })
              }
              style={{
                border: 'none',
                background: '#e0f2fe',
                color: '#0369a1',
                fontSize: '10px',
                fontWeight: '800',
                padding: '2px 7px',
                borderRadius: '6px',
                cursor: 'pointer'
              }}
            >
              Base: {fmtUsd(snapshot.baseMinimaUsd)}
            </button>
          </div>
          <div style={{ ...kpiVal, color: snapshot.deficitReservaUsd > 0 ? '#dc2626' : '#0369a1' }}>
            {snapshot.deficitReservaUsd > 0
              ? `Déficit -${fmtUsd(snapshot.deficitReservaUsd)}`
              : fmtUsd(snapshot.efectivoLibreUsd)}
          </div>
          <div style={kpiSub}>Disponible para inversión / distribución sobre reserva base</div>
        </div>

        <div style={kpiCard('#10b981')}>
          <div style={kpiTitle}>Ingresos Operativos Cobrados</div>
          <div style={kpiVal}>{fmtUsd(snapshot.ingresosOperativosUsd)}</div>
          <div style={kpiSub}>
            Excluye saldos iniciales ({fmtUsd(snapshot.saldosInicialesUsd)}) y transferencias
          </div>
        </div>

        <div style={kpiCard('#f59e0b')}>
          <div style={kpiTitle}>Cuentas por Cobrar (CxC Activas)</div>
          <div style={{ ...kpiVal, color: '#b45309' }}>{fmtUsd(snapshot.totalPorCobrarUsd)}</div>
          <div style={kpiSub}>Saldo pendiente en presupuestos aprobados / facturados</div>
        </div>

        <div style={kpiCard('#dc2626')}>
          <div style={kpiTitle}>Egresos Operativos Registrados</div>
          <div style={{ ...kpiVal, color: '#991b1b' }}>{fmtUsd(snapshot.egresosOperativosUsd)}</div>
          <div style={kpiSub}>
            Flujo neto operativo: {fmtUsd(snapshot.utilidadOperativaCajaUsd)}
          </div>
        </div>
      </div>

      {cargando ? (
        <div style={{ padding: '40px', textAlign: 'center', backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #cbd5e1', color: '#64748b', fontWeight: '700' }}>
          Cargando cuentas, saldos y libro de Tesorería Multi-Caja...
        </div>
      ) : (
        <>
          {/* BLOQUES DE CUENTAS INDEPENDIENTES */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))', gap: '14px' }}>
            {renderBloqueCuentas(
              '1. Caja Principal Efectivo (USD)',
              'Efectivo físico corporativo en divisas (independiente de Custodia de Accionistas)',
              'CAJA_USD',
              Wallet,
              '#0284c7'
            )}
            {renderBloqueCuentas(
              '2. Caja Principal Efectivo (Bs)',
              'Efectivo físico en bolívares valorizado a tasa BCV vigente',
              'CAJA_BS',
              Banknote,
              '#059669'
            )}
          </div>

          {renderBloqueCuentas(
            '3. Bancos Nacionales en Bolívares (Bs)',
            `Consolidado Bancos: ${fmtBs(snapshot.totalesGrupo.bancosBs)} (Equiv. ${fmtUsd(snapshot.totalesGrupo.bancosBsUsd)} a ${snapshot.tasaBcvActual} Bs/USD)`,
            'BANCO_BS',
            Landmark,
            '#0f766e'
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))', gap: '14px' }}>
            {renderBloqueCuentas(
              '4. Efectivo en Custodia de Accionistas',
              `Total en custodia: ${fmtUsd(snapshot.totalesGrupo.custodiaUsd)} (separado de Caja Física)`,
              'CUSTODIA_ACCIONISTA',
              Users,
              '#4f46e5'
            )}
            {renderBloqueCuentas(
              '5. Billeteras / Plataformas Digitales',
              `Total digital: ${fmtUsd(snapshot.totalesGrupo.plataformasUsd)} (Binance USDT, Zelle, Zinli)`,
              'PLATAFORMA_DIGITAL',
              Smartphone,
              '#d97706'
            )}
          </div>

          {/* LIBRO DE TRAZABILIDAD DE MOVIMIENTOS */}
          <div
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '12px',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                padding: '14px 16px',
                backgroundColor: '#f8fafc',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap'
              }}
            >
              <div>
                <div style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                  Libro de Trazabilidad y Asientos de Tesorería ({movimientosFiltrados.length})
                </div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>
                  Cada asiento conserva su tasa BCV original, vínculo comercial y auditoría de usuario
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={13}
                    style={{ position: 'absolute', left: '9px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }}
                  />
                  <input
                    type="text"
                    placeholder="Buscar concepto, presupuesto..."
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    style={{
                      padding: '6px 10px 6px 28px',
                      borderRadius: '7px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px'
                    }}
                  />
                </div>

                <select
                  value={filtroTipo}
                  onChange={(e) => setFiltroTipo(e.target.value)}
                  style={selectFilterStyle}
                >
                  <option value="TODOS">Todos los Tipos</option>
                  <option value="INGRESO">Ingresos / Abonos</option>
                  <option value="EGRESO">Egresos / Costos</option>
                  <option value="SALDO_INICIAL">Saldos Iniciales</option>
                  <option value="TRANSFERENCIA">Transferencias</option>
                </select>

                <select
                  value={filtroCuenta}
                  onChange={(e) => setFiltroCuenta(e.target.value)}
                  style={selectFilterStyle}
                >
                  <option value="TODAS">Todas las Cuentas</option>
                  {cuentasActivas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>

                <label style={{ fontSize: '11.5px', fontWeight: '700', color: '#475569', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={mostrarAnulados}
                    onChange={(e) => setMostrarAnulados(e.target.checked)}
                  />
                  Ver anulados
                </label>
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left', color: '#475569' }}>
                    <th style={thStyle}>Fecha</th>
                    <th style={thStyle}>Tipo</th>
                    <th style={thStyle}>Cuenta(s)</th>
                    <th style={thStyle}>Concepto / Vínculo Comercial</th>
                    <th style={thStyle}>Monto Original</th>
                    <th style={thStyle}>Tasa Congelada</th>
                    <th style={thStyle}>Equiv. USD</th>
                    <th style={thStyle}>Registró</th>
                    <th style={thStyle}>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {movimientosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                        No hay asientos registrados con estos filtros. Usa "Cargar Saldo Actual" o "+ Ingreso / Abono" arriba.
                      </td>
                    </tr>
                  ) : (
                    movimientosFiltrados.slice(0, 150).map((m) => {
                      const badgeColors = {
                        INGRESO: { bg: '#dcfce7', fg: '#166534' },
                        EGRESO: { bg: '#fee2e2', fg: '#991b1b' },
                        SALDO_INICIAL: { bg: '#e0f2fe', fg: '#0369a1' },
                        TRANSFERENCIA: { bg: '#f3e8ff', fg: '#6d28d9' }
                      }[m.tipo] || { bg: '#f1f5f9', fg: '#334155' };

                      const nombreOrig = mapaCuentas[m.cuentaId]?.nombre || m.cuentaId;
                      const nombreDest = m.cuentaDestinoId
                        ? mapaCuentas[m.cuentaDestinoId]?.nombre || m.cuentaDestinoId
                        : '';

                      return (
                        <tr
                          key={m.id}
                          style={{
                            borderBottom: '1px solid #e2e8f0',
                            opacity: m.anulado ? 0.5 : 1,
                            textDecoration: m.anulado ? 'line-through' : 'none',
                            backgroundColor: m.anulado ? '#fafafa' : '#ffffff'
                          }}
                        >
                          <td style={{ ...tdStyle, fontFamily: 'monospace', fontWeight: '700' }}>
                            {m.fecha}
                          </td>
                          <td style={tdStyle}>
                            <span
                              style={{
                                backgroundColor: badgeColors.bg,
                                color: badgeColors.fg,
                                padding: '3px 7px',
                                borderRadius: '6px',
                                fontSize: '10.5px',
                                fontWeight: '800'
                              }}
                            >
                              {m.tipo}
                            </span>
                          </td>
                          <td style={tdStyle}>
                            <div style={{ fontWeight: '700', color: '#0f172a' }}>{nombreOrig}</div>
                            {nombreDest && (
                              <div style={{ fontSize: '10.5px', color: '#6d28d9', fontWeight: '700' }}>
                                → {nombreDest}
                              </div>
                            )}
                          </td>
                          <td style={tdStyle}>
                            <div style={{ fontWeight: '700', color: '#0f172a' }}>{m.concepto}</div>
                            <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                              {m.categoria} {m.referencia ? `• Ref: ${m.referencia}` : ''}
                            </div>
                            {m.vinculadoPresupuesto && m.presupuestoCodigo && (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  marginTop: '3px',
                                  backgroundColor: '#eff6ff',
                                  color: '#1d4ed8',
                                  border: '1px solid #bfdbfe',
                                  padding: '1px 6px',
                                  borderRadius: '5px',
                                  fontSize: '10px',
                                  fontWeight: '800'
                                }}
                              >
                                <Link2 size={10} /> {m.presupuestoCodigo} ({m.tipoPago || 'VINCULADO'})
                                {m.clienteNombre ? ` — ${m.clienteNombre}` : ''}
                              </span>
                            )}
                          </td>
                          <td style={{ ...tdStyle, fontWeight: '800' }}>
                            {m.moneda === 'BS' ? fmtBs(m.montoOriginal) : fmtUsd(m.montoOriginal)}
                            {m.tipo === 'TRANSFERENCIA' && m.montoDestino > 0 && m.moneda !== m.monedaDestino && (
                              <div style={{ fontSize: '10.5px', color: '#6d28d9' }}>
                                → {m.monedaDestino === 'BS' ? fmtBs(m.montoDestino) : fmtUsd(m.montoDestino)}
                              </div>
                            )}
                          </td>
                          <td style={{ ...tdStyle, fontSize: '11px', color: '#475569' }}>
                            {m.moneda === 'BS' || m.monedaDestino === 'BS'
                              ? `${Number(m.tasaBcvAplicada || 0).toFixed(2)} Bs/$`
                              : '1.00 USD'}
                          </td>
                          <td
                            style={{
                              ...tdStyle,
                              fontWeight: '900',
                              color:
                                m.tipo === 'EGRESO'
                                  ? '#dc2626'
                                  : m.tipo === 'INGRESO'
                                  ? '#059669'
                                  : '#0f172a'
                            }}
                          >
                            {m.tipo === 'EGRESO' ? '-' : m.tipo === 'INGRESO' ? '+' : ''}
                            {fmtUsd(m.equivalenteUsd)}
                          </td>
                          <td style={{ ...tdStyle, fontSize: '11px', color: '#475569' }}>
                            {m.usuarioNombre || m.usuarioEmail}
                          </td>
                          <td style={tdStyle}>
                            {!m.anulado ? (
                              <button
                                type="button"
                                onClick={() => manejarRevertirMovimiento(m)}
                                style={btnMini('#fef2f2', '#991b1b', '#fecaca')}
                                title="Anular y revertir este asiento con auditoría"
                              >
                                <RotateCcw size={11} /> Revertir
                              </button>
                            ) : (
                              <span style={{ fontSize: '10.5px', color: '#94a3b8', fontWeight: '700' }}>
                                Anulado
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* MODAL REGISTRAR MOVIMIENTO (SALDO INICIAL / INGRESO / EGRESO / TRANSFERENCIA) */}
      {modalMov.abierto && (
        <div style={modalOverlayStyle}>
          <div style={{ ...modalCardStyle, maxWidth: '640px' }}>
            <div style={modalHeaderStyle}>
              <div>
                <div style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '800' }}>
                  ASIENTO CONTABLE MULTI-CAJA • FIRESTORE
                </div>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  {modalMov.tipo === 'SALDO_INICIAL' && 'Cargar Saldo Inicial / Monto Actual Real'}
                  {modalMov.tipo === 'INGRESO' && 'Registrar Ingreso o Abono de Cliente'}
                  {modalMov.tipo === 'EGRESO' && 'Registrar Egreso o Costo Directo'}
                  {modalMov.tipo === 'TRANSFERENCIA' && 'Transferencia Interna / Cambio de Divisas'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalMov({ ...modalMov, abierto: false })}
                style={btnCloseModal}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={manejarGuardarMovimiento} style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {errorMsg && (
                <div style={{ backgroundColor: '#fef2f2', border: '1px solid #f87171', color: '#991b1b', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: '700' }}>
                  {errorMsg}
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={labelStyle}>Fecha de Operación *</label>
                  <input
                    type="date"
                    required
                    value={formMov.fecha}
                    onChange={(e) => setFormMov({ ...formMov, fecha: e.target.value })}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>
                    {modalMov.tipo === 'TRANSFERENCIA' ? 'Cuenta Origen *' : 'Cuenta / Caja / Banco *'}
                  </label>
                  <select
                    required
                    value={formMov.cuentaId}
                    onChange={(e) => setFormMov({ ...formMov, cuentaId: e.target.value })}
                    style={inputStyle}
                  >
                    {cuentasActivas.map((c) => (
                      <option key={c.id} value={c.id}>
                        [{c.moneda}] {c.nombre} (Saldo: {c.moneda === 'BS' ? fmtBs(c.saldoActual) : fmtUsd(c.saldoActual)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {modalMov.tipo === 'TRANSFERENCIA' && (
                <div>
                  <label style={labelStyle}>Cuenta Destino *</label>
                  <select
                    required
                    value={formMov.cuentaDestinoId}
                    onChange={(e) => setFormMov({ ...formMov, cuentaDestinoId: e.target.value })}
                    style={inputStyle}
                  >
                    {cuentasActivas
                      .filter((c) => c.id !== formMov.cuentaId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          [{c.moneda}] {c.nombre}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: requiereTasa ? '1fr 1fr 1fr' : '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={labelStyle}>
                    Monto ({ctaOrigenSel?.moneda || 'USD'}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="0.00"
                    value={formMov.montoOriginal}
                    onChange={(e) => setFormMov({ ...formMov, montoOriginal: e.target.value })}
                    style={{ ...inputStyle, fontWeight: '800' }}
                  />
                </div>

                {requiereTasa && (
                  <div>
                    <label style={labelStyle}>Tasa BCV / Cambio (Congelada) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={formMov.tasaBcvAplicada}
                      onChange={(e) => setFormMov({ ...formMov, tasaBcvAplicada: e.target.value })}
                      style={inputStyle}
                    />
                  </div>
                )}

                <div>
                  <label style={labelStyle}>Equivalente USD (Calculado)</label>
                  <input
                    type="text"
                    readOnly
                    value={fmtUsd(equivalentePreviewUsd)}
                    style={{ ...inputStyle, backgroundColor: '#f1f5f9', fontWeight: '800', color: '#0369a1' }}
                  />
                </div>
              </div>

              {modalMov.tipo === 'TRANSFERENCIA' &&
                ctaOrigenSel &&
                ctaDestSel &&
                ctaOrigenSel.moneda !== ctaDestSel.moneda && (
                  <div>
                    <label style={labelStyle}>
                      Monto exacto recibido en Destino ({ctaDestSel.moneda}) — Opcional (si difiere del cálculo BCV)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Dejar vacío para calcular automático con la tasa"
                      value={formMov.montoDestino}
                      onChange={(e) => setFormMov({ ...formMov, montoDestino: e.target.value })}
                      style={inputStyle}
                    />
                  </div>
                )}

              {(modalMov.tipo === 'INGRESO' || modalMov.tipo === 'EGRESO') && (
                <div>
                  <label style={labelStyle}>Categoría (Catálogo Dinámico)</label>
                  <DynamicCatalogSelect
                    catalogKey={modalMov.tipo === 'INGRESO' ? 'categoriasIngreso' : 'categoriasEgreso'}
                    value={formMov.categoria}
                    onChange={(val) => setFormMov({ ...formMov, categoria: val })}
                    options={
                      modalMov.tipo === 'INGRESO'
                        ? catalogos.categoriasIngreso || DEFAULT_CATALOGS.categoriasIngreso
                        : catalogos.categoriasEgreso || DEFAULT_CATALOGS.categoriasEgreso
                    }
                    onCatalogUpdated={(cat) => cat?.listas && setCatalogos(cat.listas)}
                    placeholder="Crear nueva categoría..."
                  />
                </div>
              )}

              {/* INTERRUPTOR CRITICO: VINCULAR O NO A PRESUPUESTO EMITIDO */}
              {(modalMov.tipo === 'INGRESO' || modalMov.tipo === 'EGRESO') && (
                <div
                  style={{
                    backgroundColor: '#eff6ff',
                    border: '1.5px solid #93c5fd',
                    borderRadius: '10px',
                    padding: '12px'
                  }}
                >
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: '12.5px',
                      fontWeight: '800',
                      color: '#1e3a8a',
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={formMov.vinculadoPresupuesto}
                      onChange={(e) =>
                        setFormMov({
                          ...formMov,
                          vinculadoPresupuesto: e.target.checked,
                          presupuestoId: e.target.checked
                            ? formMov.presupuestoId || presupuestosSeleccionables[0]?.id || ''
                            : ''
                        })
                      }
                    />
                    {modalMov.tipo === 'INGRESO'
                      ? '¿Vincular este ingreso a un Presupuesto Emitido (pago/abono de cliente)?'
                      : '¿Imputar este egreso como Costo Directo de un Presupuesto / Proyecto?'}
                  </label>

                  {formMov.vinculadoPresupuesto && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: modalMov.tipo === 'INGRESO' ? '2fr 1fr' : '1fr',
                        gap: '10px',
                        marginTop: '10px'
                      }}
                    >
                      <div>
                        <label style={labelStyle}>Seleccionar Presupuesto *</label>
                        <select
                          required={formMov.vinculadoPresupuesto}
                          value={formMov.presupuestoId}
                          onChange={(e) => setFormMov({ ...formMov, presupuestoId: e.target.value })}
                          style={{ ...inputStyle, backgroundColor: '#ffffff' }}
                        >
                          <option value="">-- Seleccionar Presupuesto --</option>
                          {presupuestosSeleccionables.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.codigo} — {p.clienteNombre} | Total: {fmtUsd(p.totalUsd)} | Pendiente: {fmtUsd(p.saldoPendienteUsd)}
                            </option>
                          ))}
                        </select>
                      </div>

                      {modalMov.tipo === 'INGRESO' && (
                        <div>
                          <label style={labelStyle}>Tipo de Pago</label>
                          <select
                            value={formMov.tipoPago}
                            onChange={(e) => setFormMov({ ...formMov, tipoPago: e.target.value })}
                            style={{ ...inputStyle, backgroundColor: '#ffffff' }}
                          >
                            <option value="ANTICIPO">Anticipo</option>
                            <option value="ABONO">Abono Parcial</option>
                            <option value="CIERRE">Pago Final / Cierre</option>
                            <option value="FACTURA">Cancelación Factura</option>
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px' }}>
                <div>
                  <label style={labelStyle}>Concepto / Descripción *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Anticipo 50% mantenimiento secador / Pago banco..."
                    value={formMov.concepto}
                    onChange={(e) => setFormMov({ ...formMov, concepto: e.target.value })}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>N° Referencia (Opcional)</label>
                  <input
                    type="text"
                    placeholder="Ej: 0045921"
                    value={formMov.referencia}
                    onChange={(e) => setFormMov({ ...formMov, referencia: e.target.value })}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setModalMov({ ...modalMov, abierto: false })}
                  style={btnMini('#f1f5f9', '#334155', '#cbd5e1', '9px 16px')}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoMov}
                  style={{
                    padding: '9px 18px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '12.5px',
                    fontWeight: '800',
                    cursor: 'pointer'
                  }}
                >
                  {guardandoMov ? 'Guardando...' : 'Confirmar y Registrar Asiento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL AGREGAR NUEVA CUENTA / BANCO */}
      {modalCuentaAbierto && (
        <div style={modalOverlayStyle}>
          <div style={{ ...modalCardStyle, maxWidth: '480px' }}>
            <div style={modalHeaderStyle}>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800' }}>
                Agregar Cuenta Financiera / Banco a Tesorería
              </h3>
              <button type="button" onClick={() => setModalCuentaAbierto(false)} style={btnCloseModal}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={manejarCrearCuenta} style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '11px' }}>
              <div>
                <label style={labelStyle}>Tipo de Cuenta *</label>
                <select
                  value={formCuenta.tipo}
                  onChange={(e) => {
                    const t = e.target.value;
                    setFormCuenta({
                      ...formCuenta,
                      tipo: t,
                      moneda: ACCOUNT_TYPES[t]?.monedaDefault || 'USD'
                    });
                  }}
                  style={inputStyle}
                >
                  {Object.entries(ACCOUNT_TYPES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px' }}>
                <div>
                  <label style={labelStyle}>Nombre de la Cuenta / Banco *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Banesco Cuenta Jurídica / Caja Chica Bs"
                    value={formCuenta.nombre}
                    onChange={(e) => setFormCuenta({ ...formCuenta, nombre: e.target.value })}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Moneda *</label>
                  <select
                    value={formCuenta.moneda}
                    onChange={(e) => setFormCuenta({ ...formCuenta, moneda: e.target.value })}
                    style={inputStyle}
                  >
                    <option value="USD">USD ($)</option>
                    <option value="BS">Bolívares (Bs)</option>
                  </select>
                </div>
              </div>
              <div>
                <label style={labelStyle}>Titular</label>
                <input
                  type="text"
                  value={formCuenta.titular}
                  onChange={(e) => setFormCuenta({ ...formCuenta, titular: e.target.value })}
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Detalle / Últimos 4 dígitos</label>
                <input
                  type="text"
                  placeholder="Ej: N° 0134-XXXX-8890"
                  value={formCuenta.detalle}
                  onChange={(e) => setFormCuenta({ ...formCuenta, detalle: e.target.value })}
                  style={inputStyle}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button type="button" onClick={() => setModalCuentaAbierto(false)} style={btnMini('#f1f5f9', '#334155', '#cbd5e1', '8px 14px')}>
                  Cancelar
                </button>
                <button type="submit" style={{ padding: '8px 16px', backgroundColor: '#059669', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: '800', cursor: 'pointer' }}>
                  Guardar Cuenta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDITAR RESERVA BASE MINIMA */}
      {modalBaseMinima.abierto && (
        <div style={modalOverlayStyle}>
          <div style={{ ...modalCardStyle, maxWidth: '400px' }}>
            <div style={modalHeaderStyle}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800' }}>
                Ajustar Fondo de Reserva Mínima (USD)
              </h3>
              <button type="button" onClick={() => setModalBaseMinima({ ...modalBaseMinima, abierto: false })} style={btnCloseModal}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={guardarBaseMinima} style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={labelStyle}>Reserva Mínima Operativa (USD)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={modalBaseMinima.valor}
                  onChange={(e) => setModalBaseMinima({ ...modalBaseMinima, valor: e.target.value })}
                  style={inputStyle}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" onClick={() => setModalBaseMinima({ ...modalBaseMinima, abierto: false })} style={btnMini('#f1f5f9', '#334155', '#cbd5e1', '8px 14px')}>
                  Cancelar
                </button>
                <button type="submit" style={{ padding: '8px 16px', backgroundColor: '#0284c7', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: '800', cursor: 'pointer' }}>
                  Actualizar Base
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const kpiCard = (borderColor) => ({
  backgroundColor: '#ffffff',
  border: '1px solid #cbd5e1',
  borderLeft: `4px solid ${borderColor}`,
  borderRadius: '10px',
  padding: '13px 15px'
});
const kpiTitle = { fontSize: '11px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' };
const kpiVal = { fontSize: '21px', fontWeight: '900', color: '#0f172a', margin: '4px 0' };
const kpiSub = { fontSize: '10.5px', color: '#64748b' };
const thStyle = { padding: '9px 11px', borderBottom: '1.5px solid #cbd5e1', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase' };
const tdStyle = { padding: '9px 11px', verticalAlign: 'middle' };
const labelStyle = { display: 'block', fontSize: '11px', fontWeight: '700', color: '#334155', marginBottom: '4px', textTransform: 'uppercase' };
const inputStyle = { width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', boxSizing: 'border-box' };
const selectFilterStyle = { padding: '6px 9px', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '12px', backgroundColor: '#ffffff' };
const btnHeader = (bg, color) => ({
  padding: '7px 12px',
  backgroundColor: bg,
  color,
  border: 'none',
  borderRadius: '8px',
  fontSize: '11.5px',
  fontWeight: '800',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '5px'
});
const btnMini = (bg, color, border, padding = '4px 8px') => ({
  padding,
  backgroundColor: bg,
  color,
  border: `1px solid ${border}`,
  borderRadius: '6px',
  fontSize: '11px',
  fontWeight: '800',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px'
});
const modalOverlayStyle = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(15, 23, 42, 0.72)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 9999,
  padding: '16px'
};
const modalCardStyle = {
  backgroundColor: '#ffffff',
  borderRadius: '14px',
  width: '100%',
  maxHeight: '90vh',
  overflowY: 'auto',
  boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)'
};
const modalHeaderStyle = {
  backgroundColor: '#0f172a',
  color: '#ffffff',
  padding: '14px 20px',
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center'
};
const btnCloseModal = {
  background: 'rgba(255,255,255,0.14)',
  border: 'none',
  color: '#ffffff',
  padding: '6px',
  borderRadius: '7px',
  cursor: 'pointer'
};
