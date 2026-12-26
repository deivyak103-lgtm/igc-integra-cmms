import React, { useState, useEffect } from 'react';
import { db } from '../../config/firebase';
import { collection, getDocs, deleteDoc, doc } from 'firebase/firestore';
import { toast } from 'sonner';
import { hoyCaracasISO } from '../../domain/finance/treasuryMath.js';
import { exportSheetsToExcel } from '../../shared/lib/exportExcel';
import {
  getTreasuryData,
  saveTreasuryData,
  ejecutarMovimientoEnTesoreria,
  revertirMovimientoTesoreria,
  getBudgets,
  deleteBudget,
  getTransactions,
  addTransaction,
  deleteTransaction,
  getKardexValuationSummary,
  deleteKardexItem
} from '../../services/financeService';
import { getEquipment } from '../../services/assetsService';

import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  Wallet,
  Landmark,
  Users,
  Cpu,
  ClipboardList,
  ShieldAlert,
  AlertTriangle,
  Package,
  Plus,
  Edit3,
  Trash2,
  CheckCircle2,
  X,
  Eye,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Coins,
  CreditCard,
  FileSpreadsheet,
  Search,
  FileText
} from 'lucide-react';

export default function ExecutiveDashboard({
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Todas las Sedes Consolidado',
  usuarioActivo,
  esCEO = true,
  registrarAuditoriaBorrado
}) {
  const [cargando, setCargando] = useState(true);
  const [notificacion, setNotificacion] = useState('');

  // Datos Operativos, Comerciales y de Inventario
  const [presupuestos, setPresupuestos] = useState([]);
  const [transacciones, setTransacciones] = useState([]);
  const [equipos, setEquipos] = useState([]);
  const [ordenesTrabajo, setOrdenesTrabajo] = useState([]);
  const [planesPreventivos, setPlanesPreventivos] = useState([]);
  const [inventarioKardex, setInventarioKardex] = useState({
    items: [],
    totalItemsCount: 0,
    valorTotalAlmacenUSD: 0
  });

  // Estado Consolidado de Tesorería Multi-Caja
  const [tesoreria, setTesoreria] = useState(null);

  // Control del Modal Drill-Down de las 9 Tarjetas KPI
  const [kpiSeleccionadoId, setKpiSeleccionadoId] = useState(null);
  const [busquedaDrillDown, setBusquedaDrillDown] = useState('');

  // Control de Edición de Base Mínima Caja Principal USD ($4,000 editable)
  const [editandoBaseCaja, setEditandoBaseCaja] = useState(false);
  const [nuevaBaseMinimaUSD, setNuevaBaseMinimaUSD] = useState(4000);
  const [nuevoSaldoCajaUSD, setNuevoSaldoCajaUSD] = useState(0);

  // Control de Tasa BCV Referencial
  const [editandoTasa, setEditandoTasa] = useState(false);
  const [nuevaTasaBCV, setNuevaTasaBCV] = useState('');

  // Modal Unificado de Ingreso / Egreso con Selector de Cuentas Reales (Custodia, Digital o Banco Bs)
  const [modalMovimiento, setModalMovimiento] = useState({
    abierto: false,
    origenTipo: 'ACCIONISTA', // 'ACCIONISTA' | 'PLATAFORMA_USD' | 'BANCO_BS'
    cuentaId: 'acc-deivy',
    tipoMovimiento: 'INGRESO', // 'INGRESO' | 'EGRESO'
    moneda: 'USD',
    monto: '',
    concepto: '',
    registrarComoGastoOperativo: false,
    categoriaGasto: 'Repuestos, Materiales y Servicios',
    otIdVinculada: '',
    tieneFacturaFiscal: false,
    numeroFacturaFiscal: '',
    numeroControlSENIAT: '',
    proveedor: '',
    rifProveedor: '',
    ivaFacturaUSD: ''
  });

  const [modalNuevoAccionista, setModalNuevoAccionista] = useState(false);
  const [formAccionista, setFormAccionista] = useState({
    id: '',
    nombre: '',
    cargo: 'Accionista / Socio',
    saldoCustodiaUSD: ''
  });

  const [modalNuevaPlataforma, setModalNuevaPlataforma] = useState(false);
  const [formPlataforma, setFormPlataforma] = useState({
    id: '',
    nombre: '',
    tipo: 'Billetera Digital / Cripto USDT',
    titular: 'IGC INTEGRA, C.A.',
    saldoUSD: ''
  });

  const [modalNuevoBancoBs, setModalNuevoBancoBs] = useState(false);
  const [formBancoBs, setFormBancoBs] = useState({
    id: '',
    nombre: '',
    numeroCuenta: '',
    rifTitular: 'J-507899632',
    saldoInicialBs: ''
  });

  // Modal Completo para Registrar Costo Operativo / Factura de Compra / Cuenta por Pagar
  const [modalGastoOperativo, setModalGastoOperativo] = useState(false);
  const [formGasto, setFormGasto] = useState({
    tipo: 'EGRESO', // 'EGRESO' (Pagado - Descuenta de Cuenta) | 'CXP' (Cuenta por Pagar Pendiente)
    categoria: 'Repuestos, Materiales y Herramientas',
    concepto: '',
    proveedor: '',
    rifProveedor: '',
    moneda: 'USD',
    montoOriginal: '',
    origenTipoCuenta: 'ACCIONISTA', // 'ACCIONISTA' | 'BANCO_BS' | 'PLATAFORMA_USD'
    cuentaId: 'acc-deivy',
    otId: '',
    tieneFacturaFiscal: false,
    numeroFacturaFiscal: '',
    numeroControlSENIAT: '',
    ivaFacturaUSD: ''
  });

  useEffect(() => {
    cargarTodoElTablero();
  }, [sedeActivaId]);

  const mostrarAlerta = (texto) => {
    setNotificacion(texto);
    setTimeout(() => setNotificacion(''), 4200);
  };

  const ejecutarLogAuditoria = async (datos) => {
    if (typeof registrarAuditoriaBorrado === 'function') {
      await registrarAuditoriaBorrado({ ...datos, usuario: usuarioActivo });
    } else if (typeof window !== 'undefined' && typeof window.registrarAuditoriaIGC === 'function') {
      await window.registrarAuditoriaIGC({ ...datos, usuario: usuarioActivo });
    }
  };

  // ============================================================================
  // CARGA REAL DE DATOS CON ID DE FIREBASE INTACTO Y DEDUPLICACIÓN POR FOLIO
  // ============================================================================
  const cargarTodoElTablero = async () => {
    setCargando(true);
    try {
      const [
        dataTesoreria,
        listaPresupuestos,
        listaTransacciones,
        listaEquipos,
        resumenKardex
      ] = await Promise.all([
        getTreasuryData(),
        getBudgets(),
        getTransactions(),
        getEquipment(),
        getKardexValuationSummary()
      ]);

      setTesoreria(dataTesoreria);
      setNuevaBaseMinimaUSD(Number(dataTesoreria?.cajaPrincipalUSD?.baseMinimaUSD ?? 4000));
      setNuevoSaldoCajaUSD(Number(dataTesoreria?.cajaPrincipalUSD?.saldoTotalUSD ?? 0));
      const tasaCargada = Number(dataTesoreria?.tasaBCV);
      setNuevaTasaBCV(Number.isFinite(tasaCargada) && tasaCargada > 0 ? String(tasaCargada) : '');

      setPresupuestos(Array.isArray(listaPresupuestos) ? listaPresupuestos : []);
      setTransacciones(Array.isArray(listaTransacciones) ? listaTransacciones : []);
      setEquipos(Array.isArray(listaEquipos) ? listaEquipos : []);
      setInventarioKardex(
        resumenKardex || { items: [], totalItemsCount: 0, valorTotalAlmacenUSD: 0 }
      );

      // Cargar OTs respetando la lista de eliminadas y deduplicando por Folio
      let idsOtsEliminadas = new Set();
      try {
        const arrDelOT = JSON.parse(localStorage.getItem('igc_deleted_workorders_ids') || '[]');
        if (Array.isArray(arrDelOT)) idsOtsEliminadas = new Set(arrDelOT);
      } catch {
        // Ignorar
      }

      const mapaOTsPorId = new Map();
      try {
        const snapOT = await getDocs(collection(db, 'workOrders'));
        snapOT.forEach((d) => {
          const data = d.data() || {};
          if (
            !idsOtsEliminadas.has(d.id) &&
            !(data.id && idsOtsEliminadas.has(data.id)) &&
            !(data.folio && idsOtsEliminadas.has(`FOLIO_${data.folio}`))
          ) {
            mapaOTsPorId.set(d.id, { ...data, id: d.id, _firestoreId: d.id });
          }
        });
      } catch {
        // Fallback local
      }

      const otsLocales = JSON.parse(localStorage.getItem('igc_workorders_cache') || '[]');
      if (Array.isArray(otsLocales)) {
        otsLocales.forEach((ot) => {
          if (
            ot &&
            ot.id &&
            !idsOtsEliminadas.has(ot.id) &&
            !(ot.folio && idsOtsEliminadas.has(`FOLIO_${ot.folio}`)) &&
            !mapaOTsPorId.has(ot.id)
          ) {
            mapaOTsPorId.set(ot.id, ot);
          }
        });
      }

      // Deduplicar por Folio
      const mapaOTsPorFolio = new Map();
      for (const item of mapaOTsPorId.values()) {
        const claveFolio = item.folio ? String(item.folio).trim().toUpperCase() : item.id;
        if (!mapaOTsPorFolio.has(claveFolio)) {
          mapaOTsPorFolio.set(claveFolio, item);
        }
      }
      setOrdenesTrabajo(Array.from(mapaOTsPorFolio.values()));

      // Cargar Planes Preventivos respetando eliminados
      let idsPrevEliminados = new Set();
      try {
        const arrDelPr = JSON.parse(localStorage.getItem('igc_deleted_preventive_ids') || '[]');
        if (Array.isArray(arrDelPr)) idsPrevEliminados = new Set(arrDelPr);
      } catch {
        // Ignorar
      }

      const mapaPrev = new Map();
      try {
        const snapPr = await getDocs(collection(db, 'preventivePlans'));
        snapPr.forEach((d) => {
          const data = d.data() || {};
          if (!idsPrevEliminados.has(d.id) && !(data.id && idsPrevEliminados.has(data.id))) {
            mapaPrev.set(d.id, { ...data, id: d.id });
          }
        });
      } catch {
        // Fallback local
      }
      const prevLocales = JSON.parse(localStorage.getItem('igc_preventive_cache') || '[]');
      if (Array.isArray(prevLocales)) {
        prevLocales.forEach((p) => {
          if (p && p.id && !idsPrevEliminados.has(p.id) && !mapaPrev.has(p.id)) {
            mapaPrev.set(p.id, p);
          }
        });
      }
      setPlanesPreventivos(Array.from(mapaPrev.values()));
    } catch (error) {
      console.error('Error cargando ExecutiveDashboard:', error);
    } finally {
      setCargando(false);
    }
  };

  // ============================================================================
  // FILTRADO POR SEDE ACTIVA
  // ============================================================================
  const coincideConSede = (registro) => {
    if (!sedeActivaId || sedeActivaId === 'TODAS') return true;
    const idSedeReg =
      registro.sedeId ||
      registro.zoneId ||
      registro.clientId ||
      registro.ubicacionSedeId ||
      '';
    if (!idSedeReg) return true;
    return idSedeReg === sedeActivaId;
  };

  const presupuestosSede = presupuestos.filter(coincideConSede);
  const transaccionesSede = transacciones.filter(coincideConSede);
  const equiposSede = equipos.filter(coincideConSede);
  const otsSede = ordenesTrabajo.filter(coincideConSede);
  const preventivosSede = planesPreventivos.filter(coincideConSede);

  // ============================================================================
  // CÁLCULO EXACTO DE LAS 9 TARJETAS KPI (INCLUYENDO CAPITAL EN ALMACÉN KARDEX)
  // ============================================================================
  const presupuestosCobrados = presupuestosSede.filter(
    (b) => (b.estadoComercial || b.status) === 'Cobrado' || b.conciliado
  );
  const presupuestosContratados = presupuestosSede.filter((b) =>
    ['Aprobado', 'Facturado', 'Cobrado'].includes(b.estadoComercial || b.status)
  );

  // Sumar tanto propuestas cobradas completas como facturas parciales conciliadas
  const montoIngresosCobradosUSD = presupuestosSede.reduce((acc, b) => {
    if (Array.isArray(b.facturasEmitidas) && b.facturasEmitidas.length > 0) {
      const cobradoFacturas = b.facturasEmitidas
        .filter((f) => f.conciliada)
        .reduce((sum, f) => sum + Number(f.netoACobrarUSD || f.montoTotalUSD || 0), 0);
      return acc + cobradoFacturas;
    }
    if ((b.estadoComercial || b.status) === 'Cobrado' || b.conciliado) {
      return acc + Number(b.netoCobradoUSD || b.totalUSD || b.totalAmount || 0);
    }
    return acc;
  }, 0);

  const montoIngresosContratadosUSD = presupuestosContratados.reduce(
    (acc, b) => acc + Number(b.totalUSD || b.totalAmount || b.subtotalUSD || 0),
    0
  );

  const cuentasPorCobrarLista = presupuestosSede.filter((b) =>
    ['Aprobado', 'Facturado'].includes(b.estadoComercial || b.status) && !b.conciliado
  );
  const montoCxCUSD = Math.max(0, montoIngresosContratadosUSD - montoIngresosCobradosUSD);

  const cuentasPorPagarLista = transaccionesSede.filter(
    (t) => t.tipo === 'CXP' || t.type === 'PAYABLE' || t.estado === 'PENDIENTE'
  );
  const montoCxPUSD = cuentasPorPagarLista.reduce(
    (acc, t) => acc + Number(t.montoUSD || t.amount || 0),
    0
  );

  const gastosPagadosLista = transaccionesSede.filter(
    (t) => (t.tipo === 'EGRESO' || t.type === 'EXPENSE') && t.estado !== 'PENDIENTE'
  );
  const montoGastosDirectosUSD = gastosPagadosLista.reduce(
    (acc, t) => acc + Number(t.montoUSD || t.amount || 0),
    0
  );
  const montoCostosOTsUSD = otsSede.reduce(
    (acc, ot) => acc + Number(ot.costoTotalUSD || ot.totalCost || 0),
    0
  );
  const costoOperativoTotalUSD = montoGastosDirectosUSD + montoCostosOTsUSD;

  const baseIngresoRentabilidad =
    montoIngresosCobradosUSD > 0 ? montoIngresosCobradosUSD : montoIngresosContratadosUSD;
  const utilidadNetaUSD = baseIngresoRentabilidad - costoOperativoTotalUSD;
  const margenRentabilidadPct =
    baseIngresoRentabilidad > 0
      ? ((utilidadNetaUSD / baseIngresoRentabilidad) * 100).toFixed(1)
      : '0.0';

  const totalEquiposCount = equiposSede.length;
  const equiposEnServicioCount = equiposSede.filter(
    (e) => (e.estado || e.status) === 'En Servicio' || (e.estado || e.status) === 'Operativo'
  ).length;

  const totalOTsCount = otsSede.length;
  const otsTerminadasCount = otsSede.filter((o) =>
    ['Terminada', 'Cerrada', 'Ejecutado'].includes(o.estado || o.status)
  ).length;

  const totalPreventivosCount = preventivosSede.length;
  const preventivosVencidosCount = preventivosSede.filter((p) =>
    String(p.estadoAlerta || '').toUpperCase().includes('VENCIDO')
  ).length;

  const equiposEnFallaLista = equiposSede.filter((e) =>
    ['En Falla', 'Fuera de Servicio', 'Afectado', 'Inoperativo'].includes(e.estado || e.status)
  );
  const equiposEnFallaCount = equiposEnFallaLista.length;

  // ============================================================================
  // OPCIÓN B: CÁLCULOS CONSOLIDADOS AUTOMÁTICOS DE TESORERÍA MULTI-CAJA
  // (EL SALDO TOTAL EN CAJA PRINCIPAL SE ALIMENTA DE LAS 3 FUENTES REALES SIN DUPLICAR)
  // ============================================================================
  const totalCustodiaAccionistasUSD = (tesoreria?.accionistas || []).reduce(
    (acc, a) => acc + Number(a.saldoCustodiaUSD || 0),
    0
  );

  const totalPlataformasDigitalesUSD = (tesoreria?.plataformasUSD || []).reduce(
    (acc, p) => acc + Number(p.saldoUSD || 0),
    0
  );

  const totalBancosNacionalesBs = (tesoreria?.bancosNacionalesBs || []).reduce(
    (acc, b) => acc + Number(b.saldoActualBs || 0),
    0
  );

  const tasaRaw = Number(tesoreria?.tasaBCV);
  const tasaCambio = Number.isFinite(tasaRaw) && tasaRaw > 0 ? tasaRaw : null;
  const equivalenteBancosBsEnUSD =
    tasaCambio !== null ? totalBancosNacionalesBs / tasaCambio : 0;

  // Liquidez Total Consolidada = Suma única de las 3 fuentes reales (Custodia + Digital + Bancos Bs)
  const liquidezCorporativaTotalUSD = Number(
    (
      totalCustodiaAccionistasUSD +
      totalPlataformasDigitalesUSD +
      equivalenteBancosBsEnUSD
    ).toFixed(2)
  );

  // Opción B: El Saldo Total en Caja Principal toma automáticamente la Liquidez Total Consolidada
  const saldoTotalCajaUSD = liquidezCorporativaTotalUSD;
  const baseMinimaReservaUSD = Number(tesoreria?.cajaPrincipalUSD?.baseMinimaUSD ?? 4000);
  const efectivoLibreCajaUSD = Number(
    Math.max(0, saldoTotalCajaUSD - baseMinimaReservaUSD).toFixed(2)
  );
  const deficitBaseCajaUSD = Number(
    Math.max(0, baseMinimaReservaUSD - saldoTotalCajaUSD).toFixed(2)
  );

  // ============================================================================
  // MANEJADORES DE TESORERÍA, CUENTAS Y REVERSIÓN DE MOVIMIENTOS
  // ============================================================================
  const obtenerOpcionesCuentasPorTipo = (origenTipo) => {
    if (origenTipo === 'ACCIONISTA' || origenTipo === 'CAJA_USD') {
      return (tesoreria?.accionistas || []).map((a) => ({
        id: a.id,
        etiqueta: `👤 En Custodia: ${a.nombre} ($${Number(a.saldoCustodiaUSD || 0).toFixed(2)} USD)`,
        monedaDefault: 'USD'
      }));
    }
    if (origenTipo === 'PLATAFORMA_USD') {
      return (tesoreria?.plataformasUSD || []).map((p) => ({
        id: p.id,
        etiqueta: `💳 Digital: ${p.nombre} ($${Number(p.saldoUSD || 0).toFixed(2)} USD)`,
        monedaDefault: 'USD'
      }));
    }
    if (origenTipo === 'BANCO_BS') {
      return (tesoreria?.bancosNacionalesBs || []).map((b) => ({
        id: b.id,
        etiqueta: `🏦 Banco Bs: ${b.nombre} (Bs. ${Number(b.saldoActualBs || 0).toLocaleString('es-VE', {
          minimumFractionDigits: 2
        })})`,
        monedaDefault: 'BS'
      }));
    }
    return [];
  };

  const abrirModalMovimientoDirecto = ({
    origenTipo = 'ACCIONISTA',
    cuentaId = '',
    tipoMovimiento = 'INGRESO'
  }) => {
    const tipoLimpio = origenTipo === 'CAJA_USD' ? 'ACCIONISTA' : origenTipo;
    const opciones = obtenerOpcionesCuentasPorTipo(tipoLimpio);
    const idSeleccionado = cuentaId && cuentaId !== 'caja-principal-usd'
      ? cuentaId
      : opciones[0]
      ? opciones[0].id
      : 'acc-deivy';
    const monedaSugerida = tipoLimpio === 'BANCO_BS' ? 'BS' : 'USD';

    setModalMovimiento({
      abierto: true,
      origenTipo: tipoLimpio,
      cuentaId: idSeleccionado,
      tipoMovimiento,
      moneda: monedaSugerida,
      monto: '',
      concepto: '',
      registrarComoGastoOperativo: tipoMovimiento === 'EGRESO',
      categoriaGasto: 'Repuestos, Materiales y Servicios',
      otIdVinculada: '',
      tieneFacturaFiscal: false,
      numeroFacturaFiscal: '',
      numeroControlSENIAT: '',
      proveedor: '',
      rifProveedor: '',
      ivaFacturaUSD: ''
    });
  };

  const guardarConfigCajaPrincipal = async () => {
    const actualizado = {
      ...tesoreria,
      cajaPrincipalUSD: {
        saldoTotalUSD: liquidezCorporativaTotalUSD,
        baseMinimaUSD: Number(nuevaBaseMinimaUSD) || 4000,
        ultimaActualizacion: new Date().toISOString()
      }
    };
    const guardado = await saveTreasuryData(actualizado);
    setTesoreria(guardado);
    setEditandoBaseCaja(false);
    mostrarAlerta('Base Mínima Protegida actualizada y vinculada al Saldo Consolidado.');
  };

  const guardarNuevaTasaBCV = async () => {
    const tasaValidada = Number(nuevaTasaBCV);
    if (!Number.isFinite(tasaValidada) || tasaValidada <= 0) {
      toast.error('Ingresa una tasa BCV válida mayor a 0.');
      return;
    }
    const actualizado = {
      ...tesoreria,
      tasaBCV: tasaValidada
    };
    const guardado = await saveTreasuryData(actualizado);
    setTesoreria(guardado);
    setNuevaTasaBCV(String(tasaValidada));
    setEditandoTasa(false);
    mostrarAlerta(`Tasa referencial actualizada a Bs. ${tasaValidada.toFixed(2)} / USD.`);
  };

  // Ejecutar Ingreso o Egreso eligiendo Cuenta/Custodia + Factura Opcional
  const confirmarMovimientoUnificado = async (e) => {
    e.preventDefault();
    const montoNum = Number(modalMovimiento.monto);
    if (!montoNum || montoNum <= 0 || !modalMovimiento.concepto.trim()) {
      toast.error('Ingresa un monto válido mayor a 0 y el concepto detallado.');
      return;
    }
    if (
      (modalMovimiento.moneda === 'BS' || modalMovimiento.origenTipo === 'BANCO_BS') &&
      tasaCambio === null
    ) {
      toast.error(
        'Configura primero una tasa BCV válida mayor a 0 antes de registrar operaciones en Bolívares.'
      );
      return;
    }

    const otObj = ordenesTrabajo.find((o) => o.id === modalMovimiento.otIdVinculada);

    // Si es un EGRESO y está marcado para registrarse en Costos Operativos / Libro de Gastos
    if (
      modalMovimiento.tipoMovimiento === 'EGRESO' &&
      modalMovimiento.registrarComoGastoOperativo
    ) {
      const nuevaTrx = await addTransaction({
        fecha: new Date().toISOString().slice(0, 10),
        tipo: 'EGRESO',
        type: 'EXPENSE',
        estado: 'PAGADO',
        categoria: modalMovimiento.categoriaGasto || 'Gasto Operativo',
        concepto: modalMovimiento.concepto.trim(),
        proveedor: modalMovimiento.proveedor.trim() || 'Proveedor / Beneficiario',
        rifProveedor: modalMovimiento.rifProveedor.trim().toUpperCase(),
        moneda: modalMovimiento.moneda,
        montoOriginal: montoNum,
        tasaBCV: tasaCambio,
        origenTipoCuenta: modalMovimiento.origenTipo,
        cuentaId: modalMovimiento.cuentaId,
        otId: otObj?.id || '',
        otFolio: otObj?.folio || '',
        tieneFacturaFiscal: modalMovimiento.tieneFacturaFiscal,
        numeroFacturaFiscal: modalMovimiento.numeroFacturaFiscal.trim().toUpperCase(),
        numeroControlSENIAT: modalMovimiento.numeroControlSENIAT.trim().toUpperCase(),
        ivaFacturaUSD: Number(modalMovimiento.ivaFacturaUSD || 0),
        responsable: usuarioActivo?.nombre || 'Ing. Deivy Meléndez',
        sedeId: sedeActivaId === 'TODAS' ? '' : sedeActivaId
      });

      setTransacciones((prev) => [nuevaTrx, ...prev]);
      const tesoreriaActualizada = await getTreasuryData();
      setTesoreria(tesoreriaActualizada);
      setNuevoSaldoCajaUSD(Number(tesoreriaActualizada?.cajaPrincipalUSD?.saldoTotalUSD || 0));
      setModalMovimiento((prev) => ({ ...prev, abierto: false }));
      await cargarTodoElTablero();
      mostrarAlerta(
        `✅ Gasto registrado y descontado de la cuenta seleccionada${
          modalMovimiento.tieneFacturaFiscal ? ` (Factura ${modalMovimiento.numeroFacturaFiscal})` : ''
        }.`
      );
      return;
    }

    // Movimiento directo de Tesorería (Ingreso o retiro general)
    const { tesoreria: tesGuardada } = await ejecutarMovimientoEnTesoreria({
      origenTipo: modalMovimiento.origenTipo,
      cuentaId: modalMovimiento.cuentaId,
      tipoMovimiento: modalMovimiento.tipoMovimiento,
      monto: montoNum,
      moneda: modalMovimiento.moneda,
      concepto: modalMovimiento.concepto.trim(),
      responsable: usuarioActivo?.nombre || 'Ing. Deivy Meléndez',
      referenciaFactura: modalMovimiento.tieneFacturaFiscal
        ? modalMovimiento.numeroFacturaFiscal
        : '',
      otFolio: otObj?.folio || ''
    });

    setTesoreria(tesGuardada);
    setNuevoSaldoCajaUSD(Number(tesGuardada?.cajaPrincipalUSD?.saldoTotalUSD || 0));
    setModalMovimiento((prev) => ({ ...prev, abierto: false }));
    mostrarAlerta(
      `✅ ${modalMovimiento.tipoMovimiento} registrado en la cuenta seleccionada y consolidado en Caja Principal.`
    );
  };

  // Eliminar / Revertir un movimiento de la tabla de Trazabilidad de Tesorería
  const eliminarMovimientoBitacora = async (mov) => {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar este ${mov.tipoMovimiento} de ${
          mov.moneda === 'BS' ? 'Bs.' : '$'
        }${Number(mov.monto || 0).toLocaleString()} (${mov.concepto})?\n\nEl saldo se revertirá automáticamente en "${mov.cuentaNombre}".`
      )
    ) {
      return;
    }

    const actualizada = await revertirMovimientoTesoreria(mov.id);
    setTesoreria(actualizada);
    setNuevoSaldoCajaUSD(Number(actualizada?.cajaPrincipalUSD?.saldoTotalUSD || 0));

    await ejecutarLogAuditoria({
      modulo: 'Módulo 1 - Tesorería Multi-Caja',
      tipoRegistro: `Movimiento ${mov.tipoMovimiento} Revertido`,
      codigo: mov.id,
      nombre: `${mov.cuentaNombre} (${mov.moneda} ${mov.monto})`,
      detalle: `Concepto revertido: ${mov.concepto}`
    });

    mostrarAlerta(`🗑️ Movimiento eliminado y saldo revertido en "${mov.cuentaNombre}".`);
  };

  // Eliminar un Presupuesto / Ingreso (como los $4,850.00) desde el Modal de Auditoría Drill-Down
  const eliminarPresupuestoDesdeDrillDown = async (bud) => {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar el presupuesto "${bud.codigo || ''} — ${
          bud.titulo || 'Proyecto'
        }" por $${Number(bud.totalUSD || bud.netoCobradoUSD || 0).toFixed(2)} USD?`
      )
    ) {
      return;
    }

    await deleteBudget(bud.id);

    await ejecutarLogAuditoria({
      modulo: 'Módulo 1 - Auditoría de Ingresos y CxC',
      tipoRegistro: 'Presupuesto / Ingreso Eliminado',
      codigo: bud.codigo || bud.id,
      nombre: bud.titulo || 'Propuesta Comercial',
      detalle: `Cliente: ${bud.clienteNombre || 'N/A'} | Monto: $${Number(
        bud.totalUSD || 0
      ).toFixed(2)} USD`
    });

    await cargarTodoElTablero();
    mostrarAlerta(`🗑️ Presupuesto "${bud.codigo || bud.titulo}" eliminado definitivamente.`);
  };

  // Eliminar un Gasto Operativo o CxP (como los $480.00) desde el Modal de Auditoría Drill-Down
  const eliminarGastoDesdeDrillDown = async (trx) => {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar el registro "${trx.concepto}" por $${Number(
          trx.montoUSD || trx.amount || 0
        ).toFixed(2)} USD?`
      )
    ) {
      return;
    }

    await deleteTransaction(trx.id);

    await ejecutarLogAuditoria({
      modulo: 'Módulo 1 - Costos Operativos y CxP',
      tipoRegistro: 'Gasto / CxP Eliminado',
      codigo: trx.numeroFacturaFiscal || trx.id,
      nombre: trx.concepto,
      detalle: `Monto: $${Number(trx.montoUSD || 0).toFixed(2)} USD | Proveedor: ${
        trx.proveedor || 'N/A'
      }`
    });

    await cargarTodoElTablero();
    mostrarAlerta(`🗑️ Registro "${trx.concepto}" eliminado definitivamente.`);
  };

  // Eliminar un ítem del Kardex (como los $1,518.00) desde el Modal de Auditoría Drill-Down
  const eliminarItemKardexDesdeDrillDown = async (item) => {
    if (
      !window.confirm(
        `¿Deseas eliminar del Almacén Kardex el ítem "${item.codigo || ''} — ${
          item.nombre || item.descripcion
        }"?`
      )
    ) {
      return;
    }

    await deleteKardexItem(item.id);

    await ejecutarLogAuditoria({
      modulo: 'Módulo 1 - Capital en Almacén Kardex',
      tipoRegistro: 'Ítem de Kardex Eliminado',
      codigo: item.codigo || item.id,
      nombre: item.nombre || 'Material / Repuesto',
      detalle: `Stock: ${item.stockActual ?? item.cantidad ?? 0}`
    });

    await cargarTodoElTablero();
    mostrarAlerta(`🗑️ Ítem "${item.nombre || item.codigo}" eliminado del Kardex.`);
  };

  // Eliminar una OT huérfana (como la OT-00104) directamente desde el Drill-Down barriendo id y folio
  const eliminarOTDesdeDrillDown = async (ot) => {
    if (!window.confirm(`¿Eliminar definitivamente la Orden de Trabajo ${ot.folio || ot.id}?`)) {
      return;
    }

    try {
      const delArr = JSON.parse(localStorage.getItem('igc_deleted_workorders_ids') || '[]');
      const nuevoSet = new Set(Array.isArray(delArr) ? delArr : []);
      if (ot.id) nuevoSet.add(ot.id);
      if (ot._firestoreId) nuevoSet.add(ot._firestoreId);
      if (ot.folio) nuevoSet.add(`FOLIO_${ot.folio}`);
      localStorage.setItem('igc_deleted_workorders_ids', JSON.stringify(Array.from(nuevoSet)));
    } catch {
      // Ignorar
    }

    const filtradas = ordenesTrabajo.filter(
      (x) => x.id !== ot.id && x.folio !== ot.folio
    );
    setOrdenesTrabajo(filtradas);
    localStorage.setItem('igc_workorders_cache', JSON.stringify(filtradas));

    try {
      if (ot.id) {
        await deleteDoc(doc(db, 'workOrders', ot.id)).catch(() => {});
      }
      const snap = await getDocs(collection(db, 'workOrders')).catch(() => null);
      if (snap) {
        const promesas = [];
        snap.forEach((d) => {
          const data = d.data() || {};
          if (d.id === ot.id || data.id === ot.id || (ot.folio && data.folio === ot.folio)) {
            promesas.push(deleteDoc(doc(db, 'workOrders', d.id)).catch(() => {}));
          }
        });
        await Promise.all(promesas);
      }
    } catch {
      // Local
    }

    await ejecutarLogAuditoria({
      modulo: 'Módulo 1 - Auditoría de OTs',
      tipoRegistro: 'Orden de Trabajo Eliminada',
      codigo: ot.folio || ot.id,
      nombre: ot.titulo || 'OT',
      detalle: `Eliminada desde el panel de auditoría ejecutiva`
    });

    mostrarAlerta(`🗑️ Orden ${ot.folio || ot.id} eliminada definitivamente.`);
  };

  // Crear o Editar Accionista en Custodia
  const guardarAccionista = async (e) => {
    e.preventDefault();
    if (!formAccionista.nombre.trim()) return;
    const saldo = Number(formAccionista.saldoCustodiaUSD) || 0;
    const clon = { ...tesoreria };
    const existe = (clon.accionistas || []).some((a) => a.id === formAccionista.id);

    if (existe) {
      clon.accionistas = clon.accionistas.map((a) =>
        a.id === formAccionista.id
          ? {
              ...a,
              nombre: formAccionista.nombre.trim(),
              cargo: formAccionista.cargo.trim(),
              saldoCustodiaUSD: saldo
            }
          : a
      );
    } else {
      clon.accionistas = [
        ...(clon.accionistas || []),
        {
          id: 'acc-' + Date.now(),
          nombre: formAccionista.nombre.trim(),
          cargo: formAccionista.cargo.trim() || 'Accionista',
          saldoCustodiaUSD: saldo,
          ultimaOperacion: 'Incorporación de accionista al fondo en custodia'
        }
      ];
    }

    const guardado = await saveTreasuryData(clon);
    setTesoreria(guardado);
    setModalNuevoAccionista(false);
    mostrarAlerta('Ficha de custodia de accionista guardada y consolidada en Caja Principal.');
  };

  const eliminarAccionista = async (id) => {
    if (!window.confirm('¿Deseas retirar este registro de custodia de accionistas?')) return;
    const clon = {
      ...tesoreria,
      accionistas: (tesoreria.accionistas || []).filter((a) => a.id !== id)
    };
    const guardado = await saveTreasuryData(clon);
    setTesoreria(guardado);
  };

  const guardarPlataformaUSD = async (e) => {
    e.preventDefault();
    if (!formPlataforma.nombre.trim()) return;
    const saldo = Number(formPlataforma.saldoUSD) || 0;
    const clon = { ...tesoreria };
    const existe = (clon.plataformasUSD || []).some((p) => p.id === formPlataforma.id);

    if (existe) {
      clon.plataformasUSD = clon.plataformasUSD.map((p) =>
        p.id === formPlataforma.id
          ? {
              ...p,
              nombre: formPlataforma.nombre.trim(),
              tipo: formPlataforma.tipo.trim(),
              titular: formPlataforma.titular.trim(),
              saldoUSD: saldo
            }
          : p
      );
    } else {
      clon.plataformasUSD = [
        ...(clon.plataformasUSD || []),
        {
          id: 'plat-' + Date.now(),
          nombre: formPlataforma.nombre.trim(),
          tipo: formPlataforma.tipo.trim(),
          titular: formPlataforma.titular.trim(),
          saldoUSD: saldo
        }
      ];
    }

    const guardado = await saveTreasuryData(clon);
    setTesoreria(guardado);
    setModalNuevaPlataforma(false);
    mostrarAlerta('Plataforma de dólares electrónicos actualizada y consolidada.');
  };

  const eliminarPlataformaUSD = async (id) => {
    if (!window.confirm('¿Deseas eliminar esta plataforma digital?')) return;
    const clon = {
      ...tesoreria,
      plataformasUSD: (tesoreria.plataformasUSD || []).filter((p) => p.id !== id)
    };
    const guardado = await saveTreasuryData(clon);
    setTesoreria(guardado);
  };

  const guardarBancoNacionalBs = async (e) => {
    e.preventDefault();
    if (!formBancoBs.nombre.trim()) return;
    const saldoIni = Number(formBancoBs.saldoInicialBs) || 0;
    const clon = { ...tesoreria };
    const existe = (clon.bancosNacionalesBs || []).some((b) => b.id === formBancoBs.id);

    if (existe) {
      clon.bancosNacionalesBs = clon.bancosNacionalesBs.map((b) => {
        if (b.id === formBancoBs.id) {
          const ingresos = Number(b.ingresosAcumuladosBs || 0);
          const egresos = Number(b.egresosAcumuladosBs || 0);
          return {
            ...b,
            nombre: formBancoBs.nombre.trim(),
            numeroCuenta: formBancoBs.numeroCuenta.trim(),
            rifTitular: formBancoBs.rifTitular.trim(),
            saldoInicialBs: saldoIni,
            saldoActualBs: saldoIni + ingresos - egresos
          };
        }
        return b;
      });
    } else {
      clon.bancosNacionalesBs = [
        ...(clon.bancosNacionalesBs || []),
        {
          id: 'bco-' + Date.now(),
          nombre: formBancoBs.nombre.trim(),
          numeroCuenta: formBancoBs.numeroCuenta.trim() || '0100-XXXX-XXXX',
          rifTitular: formBancoBs.rifTitular.trim() || 'J-507899632',
          saldoInicialBs: saldoIni,
          ingresosAcumuladosBs: 0,
          egresosAcumuladosBs: 0,
          saldoActualBs: saldoIni
        }
      ];
    }

    const guardado = await saveTreasuryData(clon);
    setTesoreria(guardado);
    setModalNuevoBancoBs(false);
    mostrarAlerta('Cuenta bancaria nacional en Bolívares actualizada y consolidada.');
  };

  const eliminarBancoNacionalBs = async (id) => {
    if (!window.confirm('¿Deseas eliminar esta cuenta bancaria en Bolívares?')) return;
    const clon = {
      ...tesoreria,
      bancosNacionalesBs: (tesoreria.bancosNacionalesBs || []).filter((b) => b.id !== id)
    };
    const guardado = await saveTreasuryData(clon);
    setTesoreria(guardado);
  };

  // Guardar Gasto Operativo o CxP desde el botón superior "+ Registrar Costo / Factura de Gasto"
  const guardarGastoOperativoSede = async (e) => {
    e.preventDefault();
    if (!formGasto.concepto.trim() || !formGasto.montoOriginal) return;
    if (
      (formGasto.moneda === 'BS' ||
        (formGasto.tipo === 'EGRESO' && formGasto.origenTipoCuenta === 'BANCO_BS')) &&
      tasaCambio === null
    ) {
      toast.error(
        'Configura primero una tasa BCV válida mayor a 0 antes de registrar gastos en Bolívares.'
      );
      return;
    }

    const otObj = ordenesTrabajo.find((o) => o.id === formGasto.otId);

    const nuevaTrx = await addTransaction({
      fecha: new Date().toISOString().slice(0, 10),
      tipo: formGasto.tipo,
      type: formGasto.tipo === 'CXP' ? 'PAYABLE' : 'EXPENSE',
      estado: formGasto.tipo === 'CXP' ? 'PENDIENTE' : 'PAGADO',
      categoria: formGasto.categoria,
      concepto: formGasto.concepto.trim(),
      proveedor: formGasto.proveedor.trim() || 'Proveedor General',
      rifProveedor: formGasto.rifProveedor.trim().toUpperCase(),
      moneda: formGasto.moneda,
      montoOriginal: Number(formGasto.montoOriginal) || 0,
      tasaBCV: tasaCambio,
      origenTipoCuenta: formGasto.tipo === 'EGRESO' ? formGasto.origenTipoCuenta : '',
      cuentaId: formGasto.tipo === 'EGRESO' ? formGasto.cuentaId : '',
      otId: otObj?.id || '',
      otFolio: otObj?.folio || '',
      tieneFacturaFiscal: formGasto.tieneFacturaFiscal,
      numeroFacturaFiscal: formGasto.numeroFacturaFiscal.trim().toUpperCase(),
      numeroControlSENIAT: formGasto.numeroControlSENIAT.trim().toUpperCase(),
      ivaFacturaUSD: Number(formGasto.ivaFacturaUSD || 0),
      responsable: usuarioActivo?.nombre || 'Ing. Deivy Meléndez',
      sedeId: sedeActivaId === 'TODAS' ? '' : sedeActivaId
    });

    setTransacciones((prev) => [nuevaTrx, ...prev]);
    setModalGastoOperativo(false);
    setFormGasto({
      tipo: 'EGRESO',
      categoria: 'Repuestos, Materiales y Herramientas',
      concepto: '',
      proveedor: '',
      rifProveedor: '',
      moneda: 'USD',
      montoOriginal: '',
      origenTipoCuenta: 'ACCIONISTA',
      cuentaId: tesoreria?.accionistas?.[0]?.id || 'acc-deivy',
      otId: '',
      tieneFacturaFiscal: false,
      numeroFacturaFiscal: '',
      numeroControlSENIAT: '',
      ivaFacturaUSD: ''
    });

    await cargarTodoElTablero();
    mostrarAlerta(
      formGasto.tipo === 'EGRESO'
        ? `✅ Gasto registrado y descontado de "${nuevaTrx.cuentaPagadoraNombre || 'Tesorería'}".`
        : '✅ Cuenta por Pagar (CxP) registrada como pendiente.'
    );
  };

  const exportarTesoreriaExcel = async () => {
    try {
      const resumenCajas = [
        {
          Categoria: 'Caja Principal Efectivo USD (Total Consolidado)',
          Titular_Detalle: 'Suma de Custodia + Digital + Bancos Bs',
          Moneda: 'USD',
          Saldo: saldoTotalCajaUSD
        },
        {
          Categoria: 'Caja Principal - Base Mínima Intocable',
          Titular_Detalle: 'Reserva Estratégica Protegida',
          Moneda: 'USD',
          Saldo: baseMinimaReservaUSD
        },
        {
          Categoria: 'Caja Principal - Efectivo Libre Disponible',
          Titular_Detalle: 'Disponible para Reinversión y Gastos',
          Moneda: 'USD',
          Saldo: efectivoLibreCajaUSD
        },
        {
          Categoria: 'Capital en Materiales, Repuestos y Herramientas (Kardex)',
          Titular_Detalle: `${inventarioKardex.totalItemsCount} renglones en almacén`,
          Moneda: 'USD',
          Saldo: inventarioKardex.valorTotalAlmacenUSD
        },
        ...(tesoreria?.accionistas || []).map((a) => ({
          Categoria: 'Efectivo en Custodia de Accionista',
          Titular_Detalle: `${a.nombre} (${a.cargo})`,
          Moneda: 'USD',
          Saldo: Number(a.saldoCustodiaUSD || 0)
        })),
        ...(tesoreria?.plataformasUSD || []).map((p) => ({
          Categoria: 'Plataforma Electrónica USD',
          Titular_Detalle: `${p.nombre} (${p.tipo})`,
          Moneda: 'USD',
          Saldo: Number(p.saldoUSD || 0)
        })),
        ...(tesoreria?.bancosNacionalesBs || []).map((b) => ({
          Categoria: 'Banco Nacional en Bolívares',
          Titular_Detalle: `${b.nombre} (${b.numeroCuenta})`,
          Moneda: 'BS',
          Saldo: Number(b.saldoActualBs || 0)
        }))
      ];

      const bitacoraRaw = Array.isArray(tesoreria?.bitacoraMovimientos)
        ? tesoreria.bitacoraMovimientos
        : [];

      const construirHojaDinamica = (nombreHoja, filasOriginales, filaVaciaFallback) => {
        const filasBase =
          Array.isArray(filasOriginales) && filasOriginales.length > 0
            ? filasOriginales
            : [filaVaciaFallback];

        const clavesSet = new Set();
        filasBase.forEach((fila) => {
          if (fila && typeof fila === 'object') {
            Object.keys(fila).forEach((clave) => clavesSet.add(clave));
          }
        });

        const claves =
          clavesSet.size > 0 ? Array.from(clavesSet) : Object.keys(filaVaciaFallback);

        const rows = filasBase.map((fila) => {
          const normalizada = {};
          claves.forEach((clave) => {
            const val = fila?.[clave];
            if (val === undefined || val === null) {
              normalizada[clave] = '';
            } else if (typeof val === 'object' && !(val instanceof Date)) {
              normalizada[clave] = JSON.stringify(val);
            } else {
              normalizada[clave] = val;
            }
          });
          return normalizada;
        });

        const columns = claves.map((clave) => {
          const maxLen = rows.reduce((acc, r) => {
            const texto = r[clave] === null || r[clave] === undefined ? '' : String(r[clave]);
            return Math.max(acc, texto.length);
          }, clave.length);

          return {
            header: clave,
            key: clave,
            width: Math.min(44, Math.max(16, maxLen + 4)),
            ...(/saldo|monto|usd|bs|ves|total|tasa/i.test(clave) ? { numFmt: '#,##0.00' } : {})
          };
        });

        return {
          name: nombreHoja,
          columns,
          rows
        };
      };

      const hojaResumen = construirHojaDinamica('Resumen_Tesoreria', resumenCajas, {
        Categoria: 'Sin registros de tesorería',
        Titular_Detalle: '-',
        Moneda: 'USD',
        Saldo: 0
      });

      const hojaMovimientos = construirHojaDinamica('Bitacora_Movimientos', bitacoraRaw, {
        Fecha: hoyCaracasISO(),
        Estado: 'Sin movimientos registrados en bitácora'
      });

      await exportSheetsToExcel(
        `TESORERIA_CONSOLIDADA_IGC_INTEGRA_${hoyCaracasISO()}.xlsx`,
        [hojaResumen, hojaMovimientos]
      );
      toast.success('Reporte consolidado de tesorería exportado a Excel.');
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudo exportar la tesorería consolidada a Excel.'
      );
    }
  };

  // ============================================================================
  // DEFINICIÓN DE LAS 9 TARJETAS KPI INTERACTIVAS (CON BORRADO DIRECTO EN AUDITORÍA)
  // ============================================================================
  const TARJETAS_KPI = [
    {
      id: 'KPI_INGRESOS',
      titulo: '1. Ingresos Cobrados / Contratados',
      valorPrincipal: `$${montoIngresosCobradosUSD.toLocaleString('en-US', {
        minimumFractionDigits: 2
      })}`,
      subtitulo: `Contratado total: $${montoIngresosContratadosUSD.toLocaleString('en-US', {
        minimumFractionDigits: 2
      })} (${presupuestosContratados.length} proy.)`,
      colorBorde: '#059669',
      colorFondoIcono: '#dcfce7',
      colorIcono: '#059669',
      icono: DollarSign,
      descripcionAuditoria:
        'Auditoría de Presupuestos Aprobados, Facturados y Cobrados en la sede seleccionada',
      columnas: ['Código', 'Fecha', 'Cliente / Sede', 'Concepto / Proyecto', 'Estado', 'Monto Neto USD'],
      filas: presupuestosContratados.map((b) => ({
        onDelete: () => eliminarPresupuestoDesdeDrillDown(b),
        celdas: [
          b.codigo || b.code || 'S/C',
          b.fechaEmision || '2026',
          b.clienteNombre || b.clientName || 'Cliente Corporativo',
          b.titulo || b.title || 'Proyecto de Ingeniería',
          b.conciliado ? '✓ Conciliada' : b.estadoComercial || b.status || 'Aprobado',
          `$${Number(b.netoCobradoUSD || b.totalUSD || b.totalAmount || 0).toFixed(2)}`
        ]
      }))
    },
    {
      id: 'KPI_CXC_CXP',
      titulo: '2. Cuentas por Cobrar vs. Pagar',
      valorPrincipal: `CxC: $${montoCxCUSD.toLocaleString('en-US', {
        minimumFractionDigits: 2
      })}`,
      subtitulo: `Cuentas por Pagar (CxP): $${montoCxPUSD.toLocaleString('en-US', {
        minimumFractionDigits: 2
       })}`,
      colorBorde: '#0284c7',
      colorFondoIcono: '#e0f2fe',
      colorIcono: '#0284c7',
      icono: Wallet,
      descripcionAuditoria:
        'Detalle de Facturas Pendientes por Cobrar (CxC) y Compromisos por Pagar a Proveedores (CxP)',
      columnas: ['Tipo', 'Referencia / Fecha', 'Entidad / Proveedor', 'Descripción', 'Estado', 'Monto USD'],
      filas: [
        ...cuentasPorCobrarLista.map((c) => ({
          onDelete: () => eliminarPresupuestoDesdeDrillDown(c),
          celdas: [
            'CUENTA POR COBRAR (CxC)',
            c.numeroFacturaFiscal || c.codigo || 'Pendiente',
            c.clienteNombre || 'Cliente',
            c.titulo || 'Servicio de ingeniería',
            c.estadoComercial || 'Facturado',
            `$${Number(c.netoCobradoUSD || c.totalUSD || 0).toFixed(2)}`
          ]
        })),
        ...cuentasPorPagarLista.map((p) => ({
          onDelete: () => eliminarGastoDesdeDrillDown(p),
          celdas: [
            'CUENTA POR PAGAR (CxP)',
            p.numeroFacturaFiscal || p.fecha || '2026',
            p.proveedor || 'Proveedor',
            p.concepto || 'Suministro técnico',
            p.estado || 'PENDIENTE',
            `$${Number(p.montoUSD || p.amount || 0).toFixed(2)}`
          ]
        }))
      ]
    },
    {
      id: 'KPI_COSTOS_OTS',
      titulo: '3. Costos Operativos + OTs',
      valorPrincipal: `$${costoOperativoTotalUSD.toLocaleString('en-US', {
        minimumFractionDigits: 2
      })}`,
      subtitulo: `Compras/Gastos: $${montoGastosDirectosUSD.toFixed(0)} | OTs: $${montoCostosOTsUSD.toFixed(0)}`,
      colorBorde: '#ea580c',
      colorFondoIcono: '#ffedd5',
      colorIcono: '#ea580c',
      icono: TrendingDown,
      descripcionAuditoria:
        'Desglose de Egresos Operativos Directos (con su Cuenta y Factura) más el Costo en OTs. Puedes eliminar cualquier registro equivocado con el botón rojo.',
      columnas: ['Origen / Cuenta', 'Fecha / Factura', 'Categoría / Activo', 'Detalle del Costo', 'Estado', 'Costo USD'],
      filas: [
        ...gastosPagadosLista.map((g) => ({
          onDelete: () => eliminarGastoDesdeDrillDown(g),
          celdas: [
            `GASTO (${g.cuentaPagadoraNombre || 'Tesorería'})`,
            `${g.fecha || '2026'}${g.numeroFacturaFiscal ? ` • Fact: ${g.numeroFacturaFiscal}` : ' (Sin Factura)'}`,
            g.categoria || 'Logística',
            `${g.concepto || 'Compra de insumos'}${g.otFolio ? ` [Vinculado a ${g.otFolio}]` : ''}`,
            'PAGADO',
            `$${Number(g.montoUSD || g.amount || 0).toFixed(2)}`
          ]
        })),
        ...otsSede.map((ot) => ({
          onDelete: () => eliminarOTDesdeDrillDown(ot),
          celdas: [
            'ORDEN DE TRABAJO (OT)',
            ot.folio || ot.id,
            ot.equipoNombre || 'Activo Clínico',
            ot.titulo || 'Intervención técnica',
            ot.estado || 'En proceso',
            `$${Number(ot.costoTotalUSD || ot.totalCost || 0).toFixed(2)}`
          ]
        }))
      ]
    },
    {
      id: 'KPI_CAPITAL_INVENTARIO',
      titulo: '4. Capital en Materiales, Repuestos y Herramientas',
      valorPrincipal: `$${inventarioKardex.valorTotalAlmacenUSD.toLocaleString('en-US', {
        minimumFractionDigits: 2
      })}`,
      subtitulo: `${inventarioKardex.totalItemsCount} renglones en Almacén Kardex (Módulo 8)`,
      colorBorde: '#7c3aed',
      colorFondoIcono: '#f3e8ff',
      colorIcono: '#7c3aed',
      icono: Package,
      descripcionAuditoria:
        'Valorización Financiera en Dólares del Inventario Actual de Materiales, Repuestos y Herramientas en el Almacén Kardex',
      columnas: ['Código', 'Tipo / Categoría', 'Descripción de Repuesto / Material / Herramienta', 'Stock Actual', 'Costo Unit. USD', 'Valor Total USD'],
      filas: (inventarioKardex.items || []).map((item) => {
        const cant = Number(item.stockActual ?? item.cantidad ?? 0);
        const unit = Number(item.costoUnitarioUSD ?? item.precioUnitarioUSD ?? 0);
        return {
          onDelete: () => eliminarItemKardexDesdeDrillDown(item),
          celdas: [
            item.codigo || item.id,
            item.categoria || item.tipoRecurso || 'Repuesto / Material',
            item.nombre || item.descripcion || 'Ítem de almacén',
            `${cant} ${item.unidad || 'UND'}`,
            `$${unit.toFixed(2)}`,
            `$${(cant * unit).toFixed(2)}`
          ]
        };
      })
    },
    {
      id: 'KPI_UTILIDAD',
      titulo: '5. Utilidad Neta y Rentabilidad',
      valorPrincipal: `$${utilidadNetaUSD.toLocaleString('en-US', {
        minimumFractionDigits: 2
      })}`,
      subtitulo: `Margen Neto sobre Ingresos: ${margenRentabilidadPct}%`,
      colorBorde: utilidadNetaUSD >= 0 ? '#16a34a' : '#dc2626',
      colorFondoIcono: utilidadNetaUSD >= 0 ? '#dcfce7' : '#fee2e2',
      colorIcono: utilidadNetaUSD >= 0 ? '#16a34a' : '#dc2626',
      icono: TrendingUp,
      descripcionAuditoria:
        'Balance Ejecutivo de Ingresos vs. Costos de Ingeniería en la Sede Activa',
      columnas: ['Rubro Financiero', 'Alcance', 'Cantidad de Registros', 'Observación', 'Impacto', 'Monto USD'],
      filas: [
        {
          celdas: [
            'Ingresos Efectivamente Cobrados / Conciliados',
            sedeActivaNombre,
            String(presupuestosCobrados.length),
            'Entradas netas conciliadas en cuentas',
            'POSITIVO (+)',
            `$${montoIngresosCobradosUSD.toFixed(2)}`
          ]
        },
        {
          celdas: [
            'Ingresos Totales Contratados',
            sedeActivaNombre,
            String(presupuestosContratados.length),
            'Aprobados + Facturados + Cobrados',
            'REFERENCIAL',
            `$${montoIngresosContratadosUSD.toFixed(2)}`
          ]
        },
        {
          celdas: [
            'Gastos Operativos y Compras Directas',
            sedeActivaNombre,
            String(gastosPagadosLista.length),
            'Insumos, materiales y servicios',
            'NEGATIVO (-)',
            `-$${montoGastosDirectosUSD.toFixed(2)}`
          ]
        },
        {
          celdas: [
            'Costos Imputados en Órdenes de Trabajo',
            sedeActivaNombre,
            String(otsSede.length),
            'Repuestos + Horas-Hombre ejecutadas',
            'NEGATIVO (-)',
            `-$${montoCostosOTsUSD.toFixed(2)}`
          ]
        },
        {
          celdas: [
            'UTILIDAD NETA OPERATIVA',
            sedeActivaNombre,
            'Consolidado',
            `Margen de rentabilidad: ${margenRentabilidadPct}%`,
            utilidadNetaUSD >= 0 ? 'SUPERÁVIT' : 'DÉFICIT',
            `$${utilidadNetaUSD.toFixed(2)}`
          ]
        }
      ]
    },
    {
      id: 'KPI_PARQUE_TECNOLOGICO',
      titulo: '6. Parque Tecnológico Censado',
      valorPrincipal: `${totalEquiposCount} Activos`,
      subtitulo: `${equiposEnServicioCount} en servicio operativo (${
        totalEquiposCount > 0 ? Math.round((equiposEnServicioCount / totalEquiposCount) * 100) : 100
      }% disp.)`,
      colorBorde: '#4f46e5',
      colorFondoIcono: '#e0e7ff',
      colorIcono: '#4f46e5',
      icono: Cpu,
      descripcionAuditoria:
        'Inventario Maestro de Equipos Biomédicos, HVAC, Gases Medicinales e Infraestructura',
      columnas: ['Código QR', 'Nombre del Activo', 'Marca / Modelo', 'Ubicación Física', 'Criticidad NFPA 99', 'Estado'],
      filas: equiposSede.map((eq) => ({
        celdas: [
          eq.codigo || eq.code || eq.id,
          eq.nombre || eq.name || 'Equipo Técnico',
          `${eq.marca || eq.brand || 'N/A'} ${eq.modelo || eq.model || ''}`,
          eq.ubicacion || eq.location || 'Sede Principal',
          eq.criticidad || eq.criticality || 'Cat 2 General',
          eq.estado || eq.status || 'En Servicio'
        ]
      }))
    },
    {
      id: 'KPI_ORDENES_TRABAJO',
      titulo: '7. Órdenes de Trabajo (OTs)',
      valorPrincipal: `${totalOTsCount} OTs`,
      subtitulo: `${otsTerminadasCount} terminadas | ${totalOTsCount - otsTerminadasCount} activas en gestión`,
      colorBorde: '#0d9488',
      colorFondoIcono: '#ccfbf1',
      colorIcono: '#0d9488',
      icono: ClipboardList,
      descripcionAuditoria:
        'Bitácora de Órdenes de Trabajo Correctivas y Preventivas de la Sede',
      columnas: ['Folio OT', 'Fecha', 'Equipo Intervenido', 'Actividad / Diagnóstico', 'Prioridad', 'Estado Kanban'],
      filas: otsSede.map((o) => ({
        onDelete: () => eliminarOTDesdeDrillDown(o),
        celdas: [
          o.folio || o.id,
          o.fechaProgramada || o.createdAt?.slice(0, 10) || '2026',
          o.equipoNombre || o.equipmentName || 'Activo General',
          o.titulo || o.title || o.descripcion || 'Mantenimiento técnico',
          o.prioridad || o.priority || 'Alta',
          o.estado || o.status || 'Por Hacer'
        ]
      }))
    },
    {
      id: 'KPI_ALERTAS_PREVENTIVAS',
      titulo: '8. Alertas Preventivas NFPA 99',
      valorPrincipal: `${totalPreventivosCount} Planes`,
      subtitulo: `${preventivosVencidosCount} vencidos urgentes | ${
        totalPreventivosCount - preventivosVencidosCount
      } al día / próximos`,
      colorBorde: '#d97706',
      colorFondoIcono: '#fef3c7',
      colorIcono: '#d97706',
      icono: ShieldAlert,
      descripcionAuditoria:
        'Programación de Ingeniería de Confiabilidad y Rutinas Preventivas bajo Norma NFPA 99',
      columnas: ['Código Plan', 'Rutina Preventiva', 'Especialidad', 'Frecuencia', 'Próxima Fecha', 'Semáforo'],
      filas: preventivosSede.map((p) => ({
        celdas: [
          p.codigo || p.id,
          p.nombre || p.title || 'Plan Maestro',
          p.especialidad || p.specialty || 'Ingeniería Hospitalaria',
          p.frecuencia || p.frequency || 'Mensual',
          p.proximaFecha || p.nextDate || '2026-11',
          p.estadoAlerta || 'ACTIVO'
        ]
      }))
    },
    {
      id: 'KPI_EQUIPOS_FALLA',
      titulo: '9. Equipos en Falla / Críticos',
      valorPrincipal: `${equiposEnFallaCount} Afectados`,
      subtitulo:
        equiposEnFallaCount === 0
          ? '100% continuidad operativa sin fallas'
          : 'Atención prioritaria requerida en campo',
      colorBorde: '#dc2626',
      colorFondoIcono: '#fee2e2',
      colorIcono: '#dc2626',
      icono: AlertTriangle,
      descripcionAuditoria:
        'Equipos Reportados en Falla o Fuera de Servicio que Requieren Intervención Inmediata',
      columnas: ['Código', 'Equipo Afectado', 'Ubicación Crítica', 'Nivel NFPA 99', 'Costo Acumulado', 'Estado Actual'],
      filas: equiposEnFallaLista.map((e) => ({
        celdas: [
          e.codigo || e.id,
          e.nombre || e.name || 'Equipo Crítico',
          e.ubicacion || e.location || 'Área Clínica',
          e.criticidad || 'Cat 1 Cuidados Críticos',
          `$${Number(e.costoAcumuladoUSD || 0).toFixed(2)}`,
          e.estado || 'En Falla'
        ]
      }))
    }
  ];

  const kpiSeleccionado = TARJETAS_KPI.find((k) => k.id === kpiSeleccionadoId) || null;

  if (cargando || !tesoreria) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: '#475569', fontWeight: '700' }}>
        Sincronizando Inteligencia de Negocios y Tesorería Multi-Caja con Cloud Firestore...
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* BANNER SUPERIOR EJECUTIVO */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
          borderRadius: '16px',
          padding: '22px 26px',
          color: '#ffffff',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '16px',
          boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.35)'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
            <span
              style={{
                backgroundColor: '#0284c7',
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '11px',
                fontWeight: '800',
                letterSpacing: '0.5px'
              }}
            >
              MÓDULO 1 • INTELIGENCIA DE NEGOCIOS, KARDEX VALORIZADO Y TESORERÍA MULTI-CAJA
            </span>
            <span style={{ fontSize: '12px', color: '#93c5fd', fontWeight: '600' }}>
              Alcance Operativo: {sedeActivaNombre}
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: '21px', fontWeight: '800' }}>
            Tablero de Control Gerencial y Tesorería Multi-Caja — IGC INTEGRA, C.A.
          </h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: '#cbd5e1' }}>
            Cada Ingreso o Gasto pide su cuenta exacta (Bs, Efectivo USD, Custodia de Socio o Digital) + Factura Fiscal opcional
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Tasa BCV Editable en 1 Clic */}
          <div
            style={{
              backgroundColor: 'rgba(255,255,255,0.1)',
              padding: '8px 14px',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.2)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <Coins size={16} color="#38bdf8" />
            {editandoTasa ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="number"
                  step="0.01"
                  value={nuevaTasaBCV}
                  onChange={(e) => setNuevaTasaBCV(e.target.value)}
                  style={{
                    width: '75px',
                    padding: '4px 6px',
                    borderRadius: '6px',
                    border: 'none',
                    fontSize: '12px',
                    fontWeight: '700'
                  }}
                />
                <button
                  onClick={guardarNuevaTasaBCV}
                  style={{
                    backgroundColor: '#10b981',
                    color: '#ffffff',
                    border: 'none',
                    padding: '4px 8px',
                    borderRadius: '6px',
                    fontSize: '11px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  OK
                </button>
              </div>
            ) : (
              <div
                onClick={() => setEditandoTasa(true)}
                style={{ cursor: 'pointer', fontSize: '12px' }}
                title="Clic para actualizar tasa BCV"
              >
                Tasa BCV:{' '}
                <strong>
                  {tasaCambio !== null
                    ? `Bs. ${tasaCambio.toFixed(2)} / USD`
                    : 'Sin configurar'}
                </strong>{' '}
                ✎
              </div>
            )}
          </div>

          <button
            onClick={() => setModalGastoOperativo(true)}
            style={{
              padding: '10px 14px',
              backgroundColor: '#ea580c',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '12px',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Plus size={15} /> + Registrar Gasto / Compra (Con o Sin Factura)
          </button>

          <button
            onClick={exportarTesoreriaExcel}
            style={{
              padding: '10px 14px',
              backgroundColor: '#059669',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '12px',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <FileSpreadsheet size={15} /> Exportar Tesorería (.xlsx)
          </button>

          <button
            onClick={cargarTodoElTablero}
            style={{
              padding: '10px',
              backgroundColor: 'rgba(255,255,255,0.12)',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              cursor: 'pointer'
            }}
            title="Sincronizar datos ahora"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {notificacion && (
        <div
          style={{
            backgroundColor: '#ecfdf5',
            border: '1px solid #10b981',
            color: '#065f46',
            padding: '12px 18px',
            borderRadius: '10px',
            fontSize: '13px',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <CheckCircle2 size={18} />
          {notificacion}
        </div>
      )}

      {/* ========================================================================
          SECCIÓN 1: LAS 9 TARJETAS KPI INTERACTIVAS (DRILL-DOWN AL CLIC)
         ======================================================================== */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
          gap: '16px'
        }}
      >
        {TARJETAS_KPI.map((kpi) => {
          const Icono = kpi.icono;
          return (
            <div
              key={kpi.id}
              onClick={() => {
                setBusquedaDrillDown('');
                setKpiSeleccionadoId(kpi.id);
              }}
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '14px',
                padding: '18px 20px',
                borderLeft: `5px solid ${kpi.colorBorde}`,
                borderTop: '1px solid #e2e8f0',
                borderRight: '1px solid #e2e8f0',
                borderBottom: '1px solid #e2e8f0',
                cursor: 'pointer',
                boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: '10px'
                }}
              >
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: '800',
                    color: '#475569',
                    textTransform: 'uppercase'
                  }}
                >
                  {kpi.titulo}
                </span>
                <div
                  style={{
                    backgroundColor: kpi.colorFondoIcono,
                    color: kpi.colorIcono,
                    padding: '8px',
                    borderRadius: '10px'
                  }}
                >
                  <Icono size={19} />
                </div>
              </div>

              <div
                style={{
                  fontSize: '22px',
                  fontWeight: '900',
                  color: '#0f172a',
                  marginBottom: '6px'
                }}
              >
                {kpi.valorPrincipal}
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '11.5px',
                  color: '#64748b',
                  borderTop: '1px dashed #e2e8f0',
                  paddingTop: '8px',
                  marginTop: '4px'
                }}
              >
                <span>{kpi.subtitulo}</span>
                <span
                  style={{
                    color: kpi.colorIcono,
                    fontWeight: '800',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px'
                  }}
                >
                  <Eye size={13} /> Auditar
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* ========================================================================
          SECCIÓN 2: TESORERÍA GENERAL CONSOLIDADA DE IGC INTEGRA (MULTI-CAJA)
         ======================================================================== */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          border: '1px solid #cbd5e1',
          padding: '24px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '16px',
            borderBottom: '2px solid #f1f5f9',
            paddingBottom: '16px',
            marginBottom: '20px'
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
              Tesorería General Consolidada — IGC INTEGRA, C.A. (Multi-Caja & Bancos)
            </h2>
            <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
              Vinculación automática: la Caja Principal suma Custodia de Socios ($
              {totalCustodiaAccionistasUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })}) +
              Digital ($
              {totalPlataformasDigitalesUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })}) +
              Bancos Bs ($
              {equivalenteBancosBsEnUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })})
            </p>
          </div>

          <div
            style={{
              backgroundColor: '#f0fdf4',
              border: '1px solid #86efac',
              padding: '10px 18px',
              borderRadius: '12px',
              textAlign: 'right'
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: '800', color: '#166534' }}>
              LIQUIDEZ TOTAL CONSOLIDADA (EQUIV. USD)
            </div>
            <div style={{ fontSize: '22px', fontWeight: '900', color: '#15803d' }}>
              ${liquidezCorporativaTotalUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
            </div>
          </div>
        </div>

        {/* BLOQUE 2.1: CAJA PRINCIPAL DE EFECTIVO USD */}
        <div
          style={{
            background: 'linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%)',
            border: '1px solid #bfdbfe',
            borderRadius: '14px',
            padding: '20px',
            marginBottom: '24px'
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '14px',
              marginBottom: '16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  backgroundColor: '#1d4ed8',
                  color: '#ffffff',
                  padding: '10px',
                  borderRadius: '10px'
                }}
              >
                <DollarSign size={22} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#1e3a8a' }}>
                  1. Caja Principal de Efectivo USD (Fondo Base Mínimo Editable)
                </h3>
                <span style={{ fontSize: '12px', color: '#475569' }}>
                  Protege la base mínima y separa automáticamente el Efectivo Libre Disponible para Reinversión y Gastos
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                onClick={() => setEditandoBaseCaja(!editandoBaseCaja)}
                style={{
                  padding: '8px 14px',
                  backgroundColor: '#ffffff',
                  color: '#1e3a8a',
                  border: '1px solid #93c5fd',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Edit3 size={14} /> Ajustar Base Mínima (${baseMinimaReservaUSD.toLocaleString()})
              </button>

              <button
                onClick={() =>
                  abrirModalMovimientoDirecto({
                    origenTipo: 'ACCIONISTA',
                    cuentaId: tesoreria?.accionistas?.[0]?.id || 'acc-deivy',
                    tipoMovimiento: 'INGRESO'
                  })
                }
                style={{
                  padding: '8px 14px',
                  backgroundColor: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <ArrowUpRight size={15} /> + Registrar Ingreso (Elegir Cuenta)
              </button>

              <button
                onClick={() =>
                  abrirModalMovimientoDirecto({
                    origenTipo: 'ACCIONISTA',
                    cuentaId: tesoreria?.accionistas?.[0]?.id || 'acc-deivy',
                    tipoMovimiento: 'EGRESO'
                  })
                }
                style={{
                  padding: '8px 14px',
                  backgroundColor: '#dc2626',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <ArrowDownRight size={15} /> - Registrar Gasto / Salida (Elegir Cuenta)
              </button>
            </div>
          </div>

          {editandoBaseCaja && (
            <div
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #93c5fd',
                borderRadius: '10px',
                padding: '14px',
                marginBottom: '16px',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'flex-end',
                gap: '16px'
              }}
            >
              <div>
                <label style={labelSmallStyle}>Umbral Base Mínimo Protegido (USD)</label>
                <input
                  type="number"
                  step="0.01"
                  value={nuevaBaseMinimaUSD}
                  onChange={(e) => setNuevaBaseMinimaUSD(e.target.value)}
                  style={inputSmallStyle}
                />
              </div>
              <div>
                <label style={labelSmallStyle}>
                  Saldo Total Consolidado en Caja Principal (Automático)
                </label>
                <input
                  type="text"
                  readOnly
                  value={`$${saldoTotalCajaUSD.toLocaleString('en-US', {
                    minimumFractionDigits: 2
                  })} USD`}
                  style={{
                    ...inputSmallStyle,
                    backgroundColor: '#f1f5f9',
                    fontWeight: '800',
                    color: '#0369a1'
                  }}
                />
              </div>
              <button
                onClick={guardarConfigCajaPrincipal}
                style={{
                  padding: '9px 18px',
                  backgroundColor: '#1d4ed8',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: '700',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                Guardar Parámetros en Nube
              </button>
            </div>
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '14px'
            }}
          >
            <div style={cardCajaStyle('#ffffff', '#cbd5e1')}>
              <span style={{ fontSize: '11px', fontWeight: '700', color: '#475569' }}>
                SALDO TOTAL EN CAJA PRINCIPAL
              </span>
              <div style={{ fontSize: '22px', fontWeight: '900', color: '#0f172a', marginTop: '4px' }}>
                ${saldoTotalCajaUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
              </div>
              <span style={{ fontSize: '11px', color: '#64748b' }}>
                Suma consolidada automática (Custodia + Digital + Bancos Bs)
              </span>
            </div>

            <div style={cardCajaStyle('#eff6ff', '#93c5fd')}>
              <span style={{ fontSize: '11px', fontWeight: '700', color: '#1e40af' }}>
                FONDO BASE MÍNIMO INTOCABLE
              </span>
              <div style={{ fontSize: '22px', fontWeight: '900', color: '#1d4ed8', marginTop: '4px' }}>
                ${baseMinimaReservaUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
              </div>
              <span style={{ fontSize: '11px', color: '#1e40af' }}>
                Reserva estratégica protegida (Editable)
              </span>
            </div>

            <div
              style={cardCajaStyle(
                efectivoLibreCajaUSD > 0 ? '#ecfdf5' : '#fef2f2',
                efectivoLibreCajaUSD > 0 ? '#6ee7b7' : '#fca5a5'
              )}
            >
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: '800',
                  color: efectivoLibreCajaUSD > 0 ? '#065f46' : '#991b1b'
                }}
              >
                EFECTIVO LIBRE DISPONIBLE (REINVERSIÓN / GASTOS)
              </span>
              <div
                style={{
                  fontSize: '22px',
                  fontWeight: '900',
                  color: efectivoLibreCajaUSD > 0 ? '#059669' : '#dc2626',
                  marginTop: '4px'
                }}
              >
                ${efectivoLibreCajaUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
              </div>
              <span style={{ fontSize: '11px', color: '#475569' }}>
                {deficitBaseCajaUSD > 0
                  ? `⚠️ Faltan $${deficitBaseCajaUSD.toFixed(2)} para cubrir la base mínima`
                  : 'Excedente libre sobre la base mínima de reserva'}
              </span>
            </div>
          </div>
        </div>

        {/* BLOQUES 2.2 Y 2.3: CUSTODIA DE ACCIONISTAS + DÓLARES ELECTRÓNICOS */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))',
            gap: '20px',
            marginBottom: '24px'
          }}
        >
          {/* 2.2 EFECTIVO EN CUSTODIA DE ACCIONISTAS */}
          <div
            style={{
              border: '1px solid #e2e8f0',
              borderRadius: '14px',
              padding: '18px',
              backgroundColor: '#f8fafc'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '14px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Users size={19} color="#0284c7" />
                <div>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800' }}>
                    2. Efectivo en Custodia de Accionistas
                  </h3>
                  <span style={{ fontSize: '11.5px', color: '#64748b' }}>
                    Total en custodia:{' '}
                    <strong>
                      ${totalCustodiaAccionistasUSD.toLocaleString('en-US', {
                        minimumFractionDigits: 2
                      })}{' '}
                      USD
                    </strong>
                  </span>
                </div>
              </div>

              <button
                onClick={() => {
                  setFormAccionista({
                    id: '',
                    nombre: '',
                    cargo: 'Accionista / Socio',
                    saldoCustodiaUSD: ''
                  });
                  setModalNuevoAccionista(true);
                }}
                style={btnMiniAddStyle}
              >
                <Plus size={14} /> + Accionista
              </button>
            </div>

            <div style={{ display: 'grid', gap: '10px' }}>
              {(tesoreria.accionistas || []).map((acc) => (
                <div
                  key={acc.id}
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '12px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: '800', fontSize: '13.5px', color: '#0f172a' }}>
                      {acc.nombre}
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>{acc.cargo}</div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ textAlign: 'right', marginRight: '6px' }}>
                      <div style={{ fontSize: '16px', fontWeight: '900', color: '#0369a1' }}>
                        ${Number(acc.saldoCustodiaUSD || 0).toLocaleString('en-US', {
                          minimumFractionDigits: 2
                        })}
                      </div>
                      <span style={{ fontSize: '10px', color: '#94a3b8' }}>En Custodia USD</span>
                    </div>

                    <button
                      title="Registrar Aporte / Ingreso a Custodia"
                      onClick={() =>
                        abrirModalMovimientoDirecto({
                          origenTipo: 'ACCIONISTA',
                          cuentaId: acc.id,
                          tipoMovimiento: 'INGRESO'
                        })
                      }
                      style={btnIconGreen}
                    >
                      +
                    </button>

                    <button
                      title="Registrar Gasto / Salida pagada desde la Custodia de este Socio"
                      onClick={() =>
                        abrirModalMovimientoDirecto({
                          origenTipo: 'ACCIONISTA',
                          cuentaId: acc.id,
                          tipoMovimiento: 'EGRESO'
                        })
                      }
                      style={btnIconRed}
                    >
                      -
                    </button>

                    <button
                      title="Editar monto o datos del accionista"
                      onClick={() => {
                        setFormAccionista({
                          id: acc.id,
                          nombre: acc.nombre,
                          cargo: acc.cargo,
                          saldoCustodiaUSD: acc.saldoCustodiaUSD
                        });
                        setModalNuevoAccionista(true);
                      }}
                      style={btnIconNeutral}
                    >
                      <Edit3 size={13} />
                    </button>

                    <button
                      title="Eliminar registro"
                      onClick={() => eliminarAccionista(acc.id)}
                      style={btnIconNeutral}
                    >
                      <Trash2 size={13} color="#dc2626" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2.3 DÓLARES ELECTRÓNICOS / PLATAFORMAS DIGITALES */}
          <div
            style={{
              border: '1px solid #e2e8f0',
              borderRadius: '14px',
              padding: '18px',
              backgroundColor: '#f8fafc'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '14px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CreditCard size={19} color="#7c3aed" />
                <div>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800' }}>
                    3. Dólares Electrónicos / Plataformas (Binance USDT)
                  </h3>
                  <span style={{ fontSize: '11.5px', color: '#64748b' }}>
                    Total digital:{' '}
                    <strong>
                      ${totalPlataformasDigitalesUSD.toLocaleString('en-US', {
                        minimumFractionDigits: 2
                      })}{' '}
                      USD
                    </strong>
                  </span>
                </div>
              </div>

              <button
                onClick={() => {
                  setFormPlataforma({
                    id: '',
                    nombre: '',
                    tipo: 'Cripto USDT / Billetera Digital',
                    titular: 'IGC INTEGRA, C.A.',
                    saldoUSD: ''
                  });
                  setModalNuevaPlataforma(true);
                }}
                style={btnMiniAddStyle}
              >
                <Plus size={14} /> + Plataforma
              </button>
            </div>

            <div style={{ display: 'grid', gap: '10px' }}>
              {(tesoreria.plataformasUSD || []).map((plat) => (
                <div
                  key={plat.id}
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '12px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: '800', fontSize: '13.5px', color: '#0f172a' }}>
                      {plat.nombre}
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      {plat.tipo} • {plat.titular}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ textAlign: 'right', marginRight: '6px' }}>
                      <div style={{ fontSize: '16px', fontWeight: '900', color: '#6d28d9' }}>
                        ${Number(plat.saldoUSD || 0).toLocaleString('en-US', {
                          minimumFractionDigits: 2
                        })}
                      </div>
                      <span style={{ fontSize: '10px', color: '#94a3b8' }}>Saldo USDT / USD</span>
                    </div>

                    <button
                      title="Registrar Ingreso en Plataforma"
                      onClick={() =>
                        abrirModalMovimientoDirecto({
                          origenTipo: 'PLATAFORMA_USD',
                          cuentaId: plat.id,
                          tipoMovimiento: 'INGRESO'
                        })
                      }
                      style={btnIconGreen}
                    >
                      +
                    </button>

                    <button
                      title="Registrar Gasto / Egreso desde Plataforma"
                      onClick={() =>
                        abrirModalMovimientoDirecto({
                          origenTipo: 'PLATAFORMA_USD',
                          cuentaId: plat.id,
                          tipoMovimiento: 'EGRESO'
                        })
                      }
                      style={btnIconRed}
                    >
                      -
                    </button>

                    <button
                      title="Editar Plataforma"
                      onClick={() => {
                        setFormPlataforma({
                          id: plat.id,
                          nombre: plat.nombre,
                          tipo: plat.tipo,
                          titular: plat.titular,
                          saldoUSD: plat.saldoUSD
                        });
                        setModalNuevaPlataforma(true);
                      }}
                      style={btnIconNeutral}
                    >
                      <Edit3 size={13} />
                    </button>

                    <button
                      title="Eliminar Plataforma"
                      onClick={() => eliminarPlataformaUSD(plat.id)}
                      style={btnIconNeutral}
                    >
                      <Trash2 size={13} color="#dc2626" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* BLOQUE 2.4: BANCOS NACIONALES EN BOLÍVARES */}
        <div
          style={{
            border: '1px solid #cbd5e1',
            borderRadius: '14px',
            padding: '18px',
            backgroundColor: '#f8fafc',
            marginBottom: '24px'
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              marginBottom: '14px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Landmark size={20} color="#0f766e" />
              <div>
                <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800', color: '#0f172a' }}>
                  4. Bancos Nacionales en Bolívares (Banco de Venezuela, Mercantil y Nuevos Bancos)
                </h3>
                <span style={{ fontSize: '12px', color: '#475569' }}>
                  Consolidado en Bs.:{' '}
                  <strong>
                    Bs.{' '}
                    {totalBancosNacionalesBs.toLocaleString('es-VE', {
                      minimumFractionDigits: 2
                    })}
                  </strong>{' '}
                  (Equivalente a tasa BCV:{' '}
                  <strong>
                    {tasaCambio !== null
                      ? `$${equivalenteBancosBsEnUSD.toFixed(2)} USD`
                      : 'Sin tasa BCV'}
                  </strong>)
                </span>
              </div>
            </div>

            <button
              onClick={() => {
                setFormBancoBs({
                  id: '',
                  nombre: '',
                  numeroCuenta: '',
                  rifTitular: 'J-507899632',
                  saldoInicialBs: ''
                });
                setModalNuevoBancoBs(true);
              }}
              style={btnMiniAddStyle}
            >
              <Plus size={14} /> + Agregar Banco Nacional en Bs.
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                backgroundColor: '#ffffff',
                borderRadius: '10px',
                overflow: 'hidden',
                fontSize: '12.5px'
              }}
            >
              <thead>
                <tr style={{ backgroundColor: '#e2e8f0', textAlign: 'left' }}>
                  <th style={thStyle}>Institución Bancaria / N° Cuenta</th>
                  <th style={thStyle}>Saldo Inicial (Bs.)</th>
                  <th style={thStyle}>Ingresos Acumulados (+)</th>
                  <th style={thStyle}>Egresos Auditados (-)</th>
                  <th style={thStyle}>Saldo Actual Disponible (Bs.)</th>
                  <th style={thStyle}>Equiv. USD (BCV)</th>
                  <th style={thStyle}>Operaciones</th>
                </tr>
              </thead>
              <tbody>
                {(tesoreria.bancosNacionalesBs || []).map((bco) => {
                  const eqUSD =
                    tasaCambio !== null ? Number(bco.saldoActualBs || 0) / tasaCambio : 0;
                  return (
                    <tr key={bco.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: '800', color: '#0f172a' }}>{bco.nombre}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          Cta: {bco.numeroCuenta} • RIF: {bco.rifTitular}
                        </div>
                      </td>
                      <td style={tdStyle}>
                        Bs.{' '}
                        {Number(bco.saldoInicialBs || 0).toLocaleString('es-VE', {
                          minimumFractionDigits: 2
                        })}
                      </td>
                      <td style={{ ...tdStyle, color: '#059669', fontWeight: '700' }}>
                        + Bs.{' '}
                        {Number(bco.ingresosAcumuladosBs || 0).toLocaleString('es-VE', {
                          minimumFractionDigits: 2
                        })}
                      </td>
                      <td style={{ ...tdStyle, color: '#dc2626', fontWeight: '700' }}>
                        - Bs.{' '}
                        {Number(bco.egresosAcumuladosBs || 0).toLocaleString('es-VE', {
                          minimumFractionDigits: 2
                        })}
                      </td>
                      <td style={{ ...tdStyle, fontWeight: '900', color: '#0f172a', fontSize: '13.5px' }}>
                        Bs.{' '}
                        {Number(bco.saldoActualBs || 0).toLocaleString('es-VE', {
                          minimumFractionDigits: 2
                        })}
                      </td>
                      <td style={{ ...tdStyle, fontWeight: '700', color: '#0369a1' }}>
                        ${eqUSD.toFixed(2)} USD
                      </td>
                      <td style={tdStyle}>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            onClick={() =>
                              abrirModalMovimientoDirecto({
                                origenTipo: 'BANCO_BS',
                                cuentaId: bco.id,
                                tipoMovimiento: 'INGRESO'
                              })
                            }
                            style={btnIconGreen}
                            title="Registrar Ingreso en Bolívares"
                          >
                            + Ingreso
                          </button>

                          <button
                            onClick={() =>
                              abrirModalMovimientoDirecto({
                                origenTipo: 'BANCO_BS',
                                cuentaId: bco.id,
                                tipoMovimiento: 'EGRESO'
                              })
                            }
                            style={btnIconRed}
                            title="Registrar Egreso / Pago en Bolívares"
                          >
                            - Egreso
                          </button>

                          <button
                            onClick={() => {
                              setFormBancoBs({
                                id: bco.id,
                                nombre: bco.nombre,
                                numeroCuenta: bco.numeroCuenta,
                                rifTitular: bco.rifTitular,
                                saldoInicialBs: bco.saldoInicialBs
                              });
                              setModalNuevoBancoBs(true);
                            }}
                            style={btnIconNeutral}
                            title="Editar Saldo Inicial o Datos del Banco"
                          >
                            <Edit3 size={13} />
                          </button>

                          <button
                            onClick={() => eliminarBancoNacionalBs(bco.id)}
                            style={btnIconNeutral}
                            title="Eliminar Banco"
                          >
                            <Trash2 size={13} color="#dc2626" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* BLOQUE 2.5: BITÁCORA AUDITADA DE MOVIMIENTOS DE TESORERÍA CON BOTÓN DE REVERSIÓN/BORRADO */}
        <div>
          <h3 style={{ margin: '0 0 12px 0', fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
            5. Trazabilidad y Destino Exacto de Fondos (Con opción de Revertir / Eliminar Asientos)
          </h3>
          <div style={{ overflowX: 'auto', maxHeight: '300px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                  <th style={thStyle}>Fecha</th>
                  <th style={thStyle}>Caja / Banco / Custodia</th>
                  <th style={thStyle}>Tipo</th>
                  <th style={thStyle}>Concepto y Destino Auditado</th>
                  <th style={thStyle}>Autorizado por</th>
                  <th style={thStyle}>Monto</th>
                  <th style={thStyle}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {(tesoreria.bitacoraMovimientos || []).length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                      Sin movimientos registrados en la bitácora de tesorería.
                    </td>
                  </tr>
                ) : (
                  (tesoreria.bitacoraMovimientos || []).slice(0, 30).map((mov) => (
                    <tr key={mov.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={tdStyle}>{mov.fecha}</td>
                      <td style={{ ...tdStyle, fontWeight: '700' }}>{mov.cuentaNombre}</td>
                      <td style={tdStyle}>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: '999px',
                            fontSize: '10.5px',
                            fontWeight: '800',
                            backgroundColor:
                              mov.tipoMovimiento === 'INGRESO' ? '#dcfce7' : '#fee2e2',
                            color: mov.tipoMovimiento === 'INGRESO' ? '#166534' : '#991b1b'
                          }}
                        >
                          {mov.tipoMovimiento}
                        </span>
                      </td>
                      <td style={tdStyle}>{mov.concepto}</td>
                      <td style={tdStyle}>{mov.responsable}</td>
                      <td
                        style={{
                          ...tdStyle,
                          fontWeight: '800',
                          color: mov.tipoMovimiento === 'INGRESO' ? '#059669' : '#dc2626'
                        }}
                      >
                        {mov.tipoMovimiento === 'INGRESO' ? '+' : '-'}{' '}
                        {mov.moneda === 'BS' ? 'Bs. ' : '$'}
                        {Number(mov.monto || 0).toLocaleString('en-US', {
                          minimumFractionDigits: 2
                        })}{' '}
                        {mov.moneda}
                      </td>
                      <td style={tdStyle}>
                        <button
                          type="button"
                          onClick={() => eliminarMovimientoBitacora(mov)}
                          title="Eliminar este movimiento y revertir su impacto en el saldo de la cuenta"
                          style={{
                            padding: '5px 8px',
                            backgroundColor: '#fee2e2',
                            color: '#991b1b',
                            border: 'none',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '11px',
                            fontWeight: '800'
                          }}
                        >
                          <Trash2 size={12} /> Revertir
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ========================================================================
          MODAL DRILL-DOWN DE AUDITORÍA DE LAS 9 TARJETAS KPI (CON BOTÓN 🗑️ POR FILA)
         ======================================================================== */}
      {kpiSeleccionado && (
        <div style={modalOverlayStyle}>
          <div style={{ ...modalCardStyle, maxWidth: '1020px' }}>
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                color: '#ffffff',
                padding: '18px 24px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <span
                  style={{
                    fontSize: '11px',
                    color: '#38bdf8',
                    fontWeight: '800',
                    textTransform: 'uppercase'
                  }}
                >
                  AUDITORÍA DRILL-DOWN EN TIEMPO REAL • SEDE: {sedeActivaNombre}
                </span>
                <h2 style={{ margin: '2px 0 0 0', fontSize: '18px', fontWeight: '800' }}>
                  {kpiSeleccionado.titulo} — {kpiSeleccionado.valorPrincipal}
                </h2>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#cbd5e1' }}>
                  {kpiSeleccionado.descripcionAuditoria}
                </p>
              </div>

              <button
                onClick={() => setKpiSeleccionadoId(null)}
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  border: 'none',
                  color: '#ffffff',
                  padding: '8px',
                  borderRadius: '8px',
                  cursor: 'pointer'
                }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '20px 24px', overflowY: 'auto', maxHeight: '72vh' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '14px',
                  gap: '12px'
                }}
              >
                <div style={{ position: 'relative', flex: 1 }}>
                  <Search
                    size={16}
                    style={{
                      position: 'absolute',
                      left: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: '#64748b'
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Filtrar registros dentro de esta auditoría..."
                    value={busquedaDrillDown}
                    onChange={(e) => setBusquedaDrillDown(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 12px 9px 36px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13px',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
                <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569' }}>
                  Total registros origen: {kpiSeleccionado.filas.length}
                </span>
              </div>

              {kpiSeleccionado.filas.length === 0 ? (
                <div
                  style={{
                    padding: '36px',
                    textAlign: 'center',
                    backgroundColor: '#f8fafc',
                    borderRadius: '12px',
                    color: '#64748b'
                  }}
                >
                  No existen registros asociados a este indicador en la sede seleccionada (En 0).
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                        {kpiSeleccionado.columnas.map((col, idx) => (
                          <th key={idx} style={thStyle}>
                            {col}
                          </th>
                        ))}
                        {kpiSeleccionado.filas.some((f) => typeof f.onDelete === 'function') && (
                          <th style={thStyle}>Eliminar</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {kpiSeleccionado.filas
                        .filter((filaObj) =>
                          (filaObj.celdas || [])
                            .join(' ')
                            .toLowerCase()
                            .includes(busquedaDrillDown.toLowerCase())
                        )
                        .map((filaObj, rIdx) => (
                          <tr key={rIdx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                            {(filaObj.celdas || []).map((celda, cIdx) => (
                              <td
                                key={cIdx}
                                style={{
                                  ...tdStyle,
                                  fontWeight:
                                    cIdx === 0 || cIdx === filaObj.celdas.length - 1
                                      ? '700'
                                      : '400'
                                }}
                              >
                                {celda}
                              </td>
                            ))}
                            {kpiSeleccionado.filas.some(
                              (f) => typeof f.onDelete === 'function'
                            ) && (
                              <td style={tdStyle}>
                                {typeof filaObj.onDelete === 'function' && (
                                  <button
                                    type="button"
                                    onClick={filaObj.onDelete}
                                    style={{
                                      padding: '5px 9px',
                                      backgroundColor: '#fee2e2',
                                      color: '#991b1b',
                                      border: 'none',
                                      borderRadius: '6px',
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      fontSize: '11px',
                                      fontWeight: '800'
                                    }}
                                  >
                                    <Trash2 size={12} /> Borrar
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL UNIFICADO PARA REGISTRAR INGRESO O GASTO ELIGIENDO CUENTA / CUSTODIA
         ======================================================================== */}
      {modalMovimiento.abierto && (
        <div style={modalOverlayStyle}>
          <div style={{ ...modalCardStyle, maxWidth: '580px', maxHeight: '92vh', overflowY: 'auto' }}>
            <div
              style={{
                backgroundColor:
                  modalMovimiento.tipoMovimiento === 'INGRESO' ? '#065f46' : '#991b1b',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <div style={{ fontSize: '10.5px', opacity: 0.9, fontWeight: '800' }}>
                  TRAZABILIDAD CONTABLE MULTI-CUENTA • TASA BCV:{' '}
                  {tasaCambio !== null ? `Bs. ${tasaCambio.toFixed(2)}/USD` : 'SIN CONFIGURAR'}
                </div>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  {modalMovimiento.tipoMovimiento === 'INGRESO'
                    ? 'Registrar INGRESO — Selecciona a qué Cuenta o Custodia Entra'
                    : 'Registrar EGRESO / GASTO — Selecciona de qué Cuenta o Custodia Sale'}
                </h3>
              </div>
              <button
                onClick={() => setModalMovimiento({ ...modalMovimiento, abierto: false })}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#ffffff',
                  cursor: 'pointer'
                }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={confirmarMovimientoUnificado} style={{ padding: '20px' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '12px',
                  marginBottom: '14px'
                }}
              >
                <div>
                  <label style={labelSmallStyle}>
                    1. {modalMovimiento.tipoMovimiento === 'INGRESO' ? '¿A dónde ingresa?' : '¿De dónde sale el dinero?'} *
                  </label>
                  <select
                    value={modalMovimiento.origenTipo}
                    onChange={(e) => {
                      const nuevoTipo = e.target.value;
                      const opciones = obtenerOpcionesCuentasPorTipo(nuevoTipo);
                      setModalMovimiento({
                        ...modalMovimiento,
                        origenTipo: nuevoTipo,
                        cuentaId: opciones[0] ? opciones[0].id : '',
                        moneda: nuevoTipo === 'BANCO_BS' ? 'BS' : 'USD'
                      });
                    }}
                    style={{ ...inputSmallStyle, fontWeight: '800' }}
                  >
                    <option value="ACCIONISTA">👤 En Custodia de Directivo / Socio</option>
                    <option value="BANCO_BS">🏦 Cuenta Bancaria Nacional (Bolívares Bs.)</option>
                    <option value="PLATAFORMA_USD">💳 Plataforma Digital (Binance USDT / Zelle)</option>
                  </select>
                </div>

                <div>
                  <label style={labelSmallStyle}>2. Cuenta / Custodia Específica *</label>
                  <select
                    value={modalMovimiento.cuentaId}
                    onChange={(e) =>
                      setModalMovimiento({ ...modalMovimiento, cuentaId: e.target.value })
                    }
                    style={{ ...inputSmallStyle, fontWeight: '800', color: '#0369a1' }}
                  >
                    {obtenerOpcionesCuentasPorTipo(modalMovimiento.origenTipo).map((op) => (
                      <option key={op.id} value={op.id}>
                        {op.etiqueta}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelSmallStyle}>Moneda de la Operación *</label>
                  <select
                    value={modalMovimiento.moneda}
                    onChange={(e) =>
                      setModalMovimiento({ ...modalMovimiento, moneda: e.target.value })
                    }
                    style={inputSmallStyle}
                  >
                    <option value="USD">Dólares ($ USD)</option>
                    <option value="BS">Bolívares (Bs. — Convierte a Tasa BCV)</option>
                  </select>
                </div>

                <div>
                  <label style={labelSmallStyle}>
                    Monto en {modalMovimiento.moneda} *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={modalMovimiento.monto}
                    onChange={(e) =>
                      setModalMovimiento({ ...modalMovimiento, monto: e.target.value })
                    }
                    style={{ ...inputSmallStyle, fontWeight: '900' }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={labelSmallStyle}>
                  Concepto y Detalle Exacto para Auditoría *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Pago de repuestos / Cobro de anticipo / Aporte de socio..."
                  value={modalMovimiento.concepto}
                  onChange={(e) =>
                    setModalMovimiento({ ...modalMovimiento, concepto: e.target.value })
                  }
                  style={inputSmallStyle}
                />
              </div>

              {/* Si es un EGRESO, permitir imputarlo a Costos Operativos, vincularlo a una OT y anexar Factura Opcional */}
              {modalMovimiento.tipoMovimiento === 'EGRESO' && (
                <div
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '12px',
                    marginBottom: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px'
                  }}
                >
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: '12px',
                      fontWeight: '800',
                      color: '#0f172a',
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={modalMovimiento.registrarComoGastoOperativo}
                      onChange={(e) =>
                        setModalMovimiento({
                          ...modalMovimiento,
                          registrarComoGastoOperativo: e.target.checked
                        })
                      }
                    />
                    Sumar este egreso a la tarjeta "3. Costos Operativos + OTs" de la sede
                  </label>

                  {modalMovimiento.registrarComoGastoOperativo && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div>
                        <label style={labelSmallStyle}>Categoría del Gasto</label>
                        <input
                          type="text"
                          value={modalMovimiento.categoriaGasto}
                          onChange={(e) =>
                            setModalMovimiento({
                              ...modalMovimiento,
                              categoriaGasto: e.target.value
                            })
                          }
                          style={inputSmallStyle}
                        />
                      </div>

                      <div>
                        <label style={labelSmallStyle}>Vincular a Orden de Trabajo (Opcional)</label>
                        <select
                          value={modalMovimiento.otIdVinculada}
                          onChange={(e) =>
                            setModalMovimiento({
                              ...modalMovimiento,
                              otIdVinculada: e.target.value
                            })
                          }
                          style={inputSmallStyle}
                        >
                          <option value="">-- Gasto General (Sin OT específica) --</option>
                          {ordenesTrabajo.map((ot) => (
                            <option key={ot.id} value={ot.id}>
                              {ot.folio} — {ot.equipoNombre}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: '12px',
                      fontWeight: '800',
                      color: '#0369a1',
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={modalMovimiento.tieneFacturaFiscal}
                      onChange={(e) =>
                        setModalMovimiento({
                          ...modalMovimiento,
                          tieneFacturaFiscal: e.target.checked
                        })
                      }
                    />
                    🧾 ¿Posee Factura Fiscal de Compra/Gasto? (Opcional — Para Libro SENIAT)
                  </label>

                  {modalMovimiento.tieneFacturaFiscal && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '10px',
                        backgroundColor: '#eff6ff',
                        padding: '10px',
                        borderRadius: '8px',
                        border: '1px solid #93c5fd'
                      }}
                    >
                      <div>
                        <label style={labelSmallStyle}>N° Factura Fiscal *</label>
                        <input
                          type="text"
                          required={modalMovimiento.tieneFacturaFiscal}
                          placeholder="Ej: FAC-004120"
                          value={modalMovimiento.numeroFacturaFiscal}
                          onChange={(e) =>
                            setModalMovimiento({
                              ...modalMovimiento,
                              numeroFacturaFiscal: e.target.value
                            })
                          }
                          style={inputSmallStyle}
                        />
                      </div>
                      <div>
                        <label style={labelSmallStyle}>N° Control SENIAT</label>
                        <input
                          type="text"
                          placeholder="Ej: 00-089122"
                          value={modalMovimiento.numeroControlSENIAT}
                          onChange={(e) =>
                            setModalMovimiento({
                              ...modalMovimiento,
                              numeroControlSENIAT: e.target.value
                            })
                          }
                          style={inputSmallStyle}
                        />
                      </div>
                      <div>
                        <label style={labelSmallStyle}>Proveedor / Razón Social</label>
                        <input
                          type="text"
                          placeholder="Nombre del proveedor"
                          value={modalMovimiento.proveedor}
                          onChange={(e) =>
                            setModalMovimiento({
                              ...modalMovimiento,
                              proveedor: e.target.value
                            })
                          }
                          style={inputSmallStyle}
                        />
                      </div>
                      <div>
                        <label style={labelSmallStyle}>RIF Proveedor</label>
                        <input
                          type="text"
                          placeholder="J-00000000-0"
                          value={modalMovimiento.rifProveedor}
                          onChange={(e) =>
                            setModalMovimiento({
                              ...modalMovimiento,
                              rifProveedor: e.target.value
                            })
                          }
                          style={inputSmallStyle}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                style={{
                  width: '100%',
                  padding: '12px',
                  backgroundColor:
                    modalMovimiento.tipoMovimiento === 'INGRESO' ? '#059669' : '#dc2626',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: '800',
                  cursor: 'pointer'
                }}
              >
                Confirmar y Auditar {modalMovimiento.tipoMovimiento}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR ACCIONISTA */}
      {modalNuevoAccionista && (
        <div style={modalOverlayStyle}>
          <div style={{ ...modalCardStyle, maxWidth: '440px' }}>
            <div
              style={{
                backgroundColor: '#0f172a',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800' }}>
                Custodia de Efectivo — Accionista
              </h3>
              <button
                onClick={() => setModalNuevoAccionista(false)}
                style={{ background: 'transparent', border: 'none', color: '#ffffff', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={guardarAccionista} style={{ padding: '20px' }}>
              <div style={{ marginBottom: '12px' }}>
                <label style={labelSmallStyle}>Nombre del Accionista *</label>
                <input
                  type="text"
                  required
                  value={formAccionista.nombre}
                  onChange={(e) =>
                    setFormAccionista({ ...formAccionista, nombre: e.target.value })
                  }
                  style={inputSmallStyle}
                />
              </div>
              <div style={{ marginBottom: '12px' }}>
                <label style={labelSmallStyle}>Cargo / Rol Societario *</label>
                <input
                  type="text"
                  required
                  value={formAccionista.cargo}
                  onChange={(e) =>
                    setFormAccionista({ ...formAccionista, cargo: e.target.value })
                  }
                  style={inputSmallStyle}
                />
              </div>
              <div style={{ marginBottom: '18px' }}>
                <label style={labelSmallStyle}>Saldo en Custodia (USD) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formAccionista.saldoCustodiaUSD}
                  onChange={(e) =>
                    setFormAccionista({
                      ...formAccionista,
                      saldoCustodiaUSD: e.target.value
                    })
                  }
                  style={inputSmallStyle}
                />
              </div>
              <button
                type="submit"
                style={{
                  width: '100%',
                  padding: '11px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                Guardar Custodia de Accionista
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR PLATAFORMA DIGITAL USD */}
      {modalNuevaPlataforma && (
        <div style={modalOverlayStyle}>
          <div style={{ ...modalCardStyle, maxWidth: '440px' }}>
            <div
              style={{
                backgroundColor: '#4c1d95',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800' }}>
                Plataforma Digital / Dólares Electrónicos
              </h3>
              <button
                onClick={() => setModalNuevaPlataforma(false)}
                style={{ background: 'transparent', border: 'none', color: '#ffffff', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={guardarPlataformaUSD} style={{ padding: '20px' }}>
              <div style={{ marginBottom: '12px' }}>
                <label style={labelSmallStyle}>Nombre de la Plataforma (Ej: Binance USDT) *</label>
                <input
                  type="text"
                  required
                  value={formPlataforma.nombre}
                  onChange={(e) =>
                    setFormPlataforma({ ...formPlataforma, nombre: e.target.value })
                  }
                  style={inputSmallStyle}
                />
              </div>
              <div style={{ marginBottom: '12px' }}>
                <label style={labelSmallStyle}>Tipo de Billetera</label>
                <input
                  type="text"
                  value={formPlataforma.tipo}
                  onChange={(e) =>
                    setFormPlataforma({ ...formPlataforma, tipo: e.target.value })
                  }
                  style={inputSmallStyle}
                />
              </div>
              <div style={{ marginBottom: '18px' }}>
                <label style={labelSmallStyle}>Saldo Disponible (USD / USDT) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formPlataforma.saldoUSD}
                  onChange={(e) =>
                    setFormPlataforma({ ...formPlataforma, saldoUSD: e.target.value })
                  }
                  style={inputSmallStyle}
                />
              </div>
              <button
                type="submit"
                style={{
                  width: '100%',
                  padding: '11px',
                  backgroundColor: '#6d28d9',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                Guardar Plataforma Digital
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR BANCO NACIONAL EN BOLÍVARES */}
      {modalNuevoBancoBs && (
        <div style={modalOverlayStyle}>
          <div style={{ ...modalCardStyle, maxWidth: '460px' }}>
            <div
              style={{
                backgroundColor: '#0f766e',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800' }}>
                Cuenta Bancaria Nacional en Bolívares
              </h3>
              <button
                onClick={() => setModalNuevoBancoBs(false)}
                style={{ background: 'transparent', border: 'none', color: '#ffffff', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={guardarBancoNacionalBs} style={{ padding: '20px' }}>
              <div style={{ marginBottom: '12px' }}>
                <label style={labelSmallStyle}>Nombre del Banco (Ej: Banco de Venezuela) *</label>
                <input
                  type="text"
                  required
                  value={formBancoBs.nombre}
                  onChange={(e) =>
                    setFormBancoBs({ ...formBancoBs, nombre: e.target.value })
                  }
                  style={inputSmallStyle}
                />
              </div>
              <div style={{ marginBottom: '12px' }}>
                <label style={labelSmallStyle}>Número de Cuenta Corriente</label>
                <input
                  type="text"
                  placeholder="0102-XXXX-XXXX-XXXX"
                  value={formBancoBs.numeroCuenta}
                  onChange={(e) =>
                    setFormBancoBs({ ...formBancoBs, numeroCuenta: e.target.value })
                  }
                  style={inputSmallStyle}
                />
              </div>
              <div style={{ marginBottom: '18px' }}>
                <label style={labelSmallStyle}>Saldo Inicial Auditado en Bolívares (Bs.) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formBancoBs.saldoInicialBs}
                  onChange={(e) =>
                    setFormBancoBs({ ...formBancoBs, saldoInicialBs: e.target.value })
                  }
                  style={inputSmallStyle}
                />
              </div>
              <button
                type="submit"
                style={{
                  width: '100%',
                  padding: '11px',
                  backgroundColor: '#0f766e',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                Guardar Cuenta Bancaria en Bs.
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL REGISTRAR GASTO OPERATIVO / COMPRA (CON CUENTA PAGADORA Y FACTURA OPCIONAL)
         ======================================================================== */}
      {modalGastoOperativo && (
        <div style={modalOverlayStyle}>
          <div style={{ ...modalCardStyle, maxWidth: '580px', maxHeight: '92vh', overflowY: 'auto' }}>
            <div
              style={{
                backgroundColor: '#ea580c',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <div style={{ fontSize: '10.5px', fontWeight: '800', opacity: 0.9 }}>
                  CONTROL INTEGRADO DE GASTOS, ÓRDENES DE TRABAJO Y TESORERÍA
                </div>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '15.5px', fontWeight: '800' }}>
                  Registrar Gasto Operativo, Compra de Repuestos o Cuenta por Pagar (CxP)
                </h3>
              </div>
              <button
                onClick={() => setModalGastoOperativo(false)}
                style={{ background: 'transparent', border: 'none', color: '#ffffff', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={guardarGastoOperativoSede} style={{ padding: '20px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelSmallStyle}>1. Modalidad del Gasto *</label>
                  <select
                    value={formGasto.tipo}
                    onChange={(e) => setFormGasto({ ...formGasto, tipo: e.target.value })}
                    style={{ ...inputSmallStyle, fontWeight: '800' }}
                  >
                    <option value="EGRESO">
                      ✅ Gasto Pagado de Inmediato (Descuenta de Custodia / Banco Bs / Plataforma)
                    </option>
                    <option value="CXP">
                      ⏳ Cuenta por Pagar Pendiente a Proveedor (Crédito CxP — Aún no pagado)
                    </option>
                  </select>
                </div>

                {formGasto.tipo === 'EGRESO' && (
                  <>
                    <div>
                      <label style={labelSmallStyle}>2. ¿De dónde sale el dinero? *</label>
                      <select
                        value={formGasto.origenTipoCuenta}
                        onChange={(e) => {
                          const nuevoOrigen = e.target.value;
                          const opciones = obtenerOpcionesCuentasPorTipo(nuevoOrigen);
                          setFormGasto({
                            ...formGasto,
                            origenTipoCuenta: nuevoOrigen,
                            cuentaId: opciones[0] ? opciones[0].id : '',
                            moneda: nuevoOrigen === 'BANCO_BS' ? 'BS' : 'USD'
                          });
                        }}
                        style={{ ...inputSmallStyle, fontWeight: '800' }}
                      >
                        <option value="ACCIONISTA">👤 En Custodia de Directivo / Socio</option>
                        <option value="BANCO_BS">🏦 Banco Nacional en Bolívares (Bs.)</option>
                        <option value="PLATAFORMA_USD">💳 Plataforma Digital (USDT / Zelle)</option>
                      </select>
                    </div>

                    <div>
                      <label style={labelSmallStyle}>Cuenta / Custodia Específica *</label>
                      <select
                        value={formGasto.cuentaId}
                        onChange={(e) =>
                          setFormGasto({ ...formGasto, cuentaId: e.target.value })
                        }
                        style={{ ...inputSmallStyle, fontWeight: '800', color: '#0369a1' }}
                      >
                        {obtenerOpcionesCuentasPorTipo(formGasto.origenTipoCuenta).map((op) => (
                          <option key={op.id} value={op.id}>
                            {op.etiqueta}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div>
                  <label style={labelSmallStyle}>Categoría Técnica *</label>
                  <input
                    type="text"
                    required
                    value={formGasto.categoria}
                    onChange={(e) => setFormGasto({ ...formGasto, categoria: e.target.value })}
                    style={inputSmallStyle}
                  />
                </div>

                <div>
                  <label style={labelSmallStyle}>Vincular a Orden de Trabajo (Opcional)</label>
                  <select
                    value={formGasto.otId}
                    onChange={(e) => setFormGasto({ ...formGasto, otId: e.target.value })}
                    style={inputSmallStyle}
                  >
                    <option value="">-- Sin OT (Gasto General de Sede) --</option>
                    {ordenesTrabajo.map((ot) => (
                      <option key={ot.id} value={ot.id}>
                        {ot.folio} — {ot.equipoNombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelSmallStyle}>Moneda del Pago *</label>
                  <select
                    value={formGasto.moneda}
                    onChange={(e) => setFormGasto({ ...formGasto, moneda: e.target.value })}
                    style={inputSmallStyle}
                  >
                    <option value="USD">Dólares ($ USD)</option>
                    <option value="BS">Bolívares (Bs. — Convierte a Tasa BCV)</option>
                  </select>
                </div>

                <div>
                  <label style={labelSmallStyle}>Monto Total ({formGasto.moneda}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formGasto.montoOriginal}
                    onChange={(e) =>
                      setFormGasto({ ...formGasto, montoOriginal: e.target.value })
                    }
                    style={{ ...inputSmallStyle, fontWeight: '900' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelSmallStyle}>Concepto Detallado del Gasto / Material *</label>
                  <input
                    type="text"
                    required
                    placeholder="Descripción de materiales, repuestos, herramientas o servicio..."
                    value={formGasto.concepto}
                    onChange={(e) => setFormGasto({ ...formGasto, concepto: e.target.value })}
                    style={inputSmallStyle}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: '12px',
                      fontWeight: '800',
                      color: '#0369a1',
                      cursor: 'pointer',
                      marginTop: '4px'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={formGasto.tieneFacturaFiscal}
                      onChange={(e) =>
                        setFormGasto({ ...formGasto, tieneFacturaFiscal: e.target.checked })
                      }
                    />
                    <FileText size={15} /> ¿Este gasto tiene Factura Fiscal de Compra? (Opcional — Despliega datos SENIAT)
                  </label>
                </div>

                {formGasto.tieneFacturaFiscal && (
                  <div
                    style={{
                      gridColumn: '1 / -1',
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '10px',
                      backgroundColor: '#eff6ff',
                      padding: '12px',
                      borderRadius: '10px',
                      border: '1px solid #93c5fd'
                    }}
                  >
                    <div>
                      <label style={labelSmallStyle}>N° Factura de Compra *</label>
                      <input
                        type="text"
                        required={formGasto.tieneFacturaFiscal}
                        placeholder="Ej: FAC-009812"
                        value={formGasto.numeroFacturaFiscal}
                        onChange={(e) =>
                          setFormGasto({ ...formGasto, numeroFacturaFiscal: e.target.value })
                        }
                        style={inputSmallStyle}
                      />
                    </div>
                    <div>
                      <label style={labelSmallStyle}>N° Control SENIAT</label>
                      <input
                        type="text"
                        placeholder="Ej: 00-045120"
                        value={formGasto.numeroControlSENIAT}
                        onChange={(e) =>
                          setFormGasto({ ...formGasto, numeroControlSENIAT: e.target.value })
                        }
                        style={inputSmallStyle}
                      />
                    </div>
                    <div>
                      <label style={labelSmallStyle}>Proveedor / Razón Social *</label>
                      <input
                        type="text"
                        required={formGasto.tieneFacturaFiscal}
                        placeholder="Ej: Suministros Electromédicos, C.A."
                        value={formGasto.proveedor}
                        onChange={(e) =>
                          setFormGasto({ ...formGasto, proveedor: e.target.value })
                        }
                        style={inputSmallStyle}
                      />
                    </div>
                    <div>
                      <label style={labelSmallStyle}>RIF del Proveedor</label>
                      <input
                        type="text"
                        placeholder="J-00000000-0"
                        value={formGasto.rifProveedor}
                        onChange={(e) =>
                          setFormGasto({ ...formGasto, rifProveedor: e.target.value })
                        }
                        style={inputSmallStyle}
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                style={{
                  width: '100%',
                  padding: '12px',
                  backgroundColor: '#ea580c',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: '800',
                  cursor: 'pointer'
                }}
              >
                Guardar Gasto y Actualizar Saldos
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const cardCajaStyle = (bg, border) => ({
  backgroundColor: bg,
  border: `1px solid ${border}`,
  borderRadius: '12px',
  padding: '14px 16px'
});

const labelSmallStyle = {
  display: 'block',
  fontSize: '11px',
  fontWeight: '700',
  color: '#334155',
  marginBottom: '4px',
  textTransform: 'uppercase'
};

const inputSmallStyle = {
  width: '100%',
  padding: '8px 12px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '13px',
  boxSizing: 'border-box'
};

const btnMiniAddStyle = {
  padding: '6px 12px',
  backgroundColor: '#0f172a',
  color: '#ffffff',
  border: 'none',
  borderRadius: '8px',
  fontSize: '11.5px',
  fontWeight: '700',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '4px'
};

const btnIconGreen = {
  padding: '5px 9px',
  backgroundColor: '#dcfce7',
  color: '#166534',
  border: '1px solid #86efac',
  borderRadius: '6px',
  fontWeight: '800',
  fontSize: '11.5px',
  cursor: 'pointer'
};

const btnIconRed = {
  padding: '5px 9px',
  backgroundColor: '#fee2e2',
  color: '#991b1b',
  border: '1px solid #fca5a5',
  borderRadius: '6px',
  fontWeight: '800',
  fontSize: '11.5px',
  cursor: 'pointer'
};

const btnIconNeutral = {
  padding: '5px 8px',
  backgroundColor: '#f1f5f9',
  color: '#334155',
  border: '1px solid #cbd5e1',
  borderRadius: '6px',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center'
};

const thStyle = {
  padding: '10px 12px',
  borderBottom: '2px solid #cbd5e1',
  fontSize: '11px',
  fontWeight: '800',
  color: '#334155',
  textTransform: 'uppercase'
};

const tdStyle = {
  padding: '10px 12px',
  verticalAlign: 'middle'
};

const modalOverlayStyle = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(15, 23, 42, 0.72)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 9999,
  padding: '20px'
};

const modalCardStyle = {
  backgroundColor: '#ffffff',
  borderRadius: '16px',
  width: '100%',
  overflow: 'hidden',
  boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)'
};