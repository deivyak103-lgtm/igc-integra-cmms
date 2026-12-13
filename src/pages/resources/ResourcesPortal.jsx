import React, { useState, useEffect } from 'react';
import { db } from '../../config/firebase';
import {
  collection,
  getDocs,
  setDoc,
  deleteDoc,
  doc
} from 'firebase/firestore';
import * as XLSX from 'xlsx';
import CorporateLogo from '../../components/CorporateLogo';
import DynamicCatalogSelect from '../../components/DynamicCatalogSelect';
import { getMasterCatalogs, DEFAULT_CATALOGS } from '../../services/catalogsService';
import { getTreasuryData, addTransaction } from '../../services/financeService';

import {
  PackageSearch,
  Building2,
  Users,
  Plus,
  Search,
  Edit3,
  Trash2,
  Printer,
  FileSpreadsheet,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
  X,
  Wrench,
  Package,
  Cpu
} from 'lucide-react';

const STORAGE_KEYS = {
  INVENTORY: 'igc_kardex_inventory_v2',
  INVENTORY_SYNC_MOD1: 'igc_kardex_cache_v1',
  SUPPLIERS: 'igc_suppliers_directory_v2',
  PERSONNEL: 'igc_personnel_directory_v2',
  KARDEX_LOGS: 'igc_kardex_movements_v2',
  DELETED_SUPPLIERS: 'igc_deleted_suppliers_ids',
  DELETED_KARDEX: 'igc_deleted_kardex_ids',
  DELETED_PERSONNEL: 'igc_deleted_personnel_ids'
};

const TIPOS_RECURSO_ALMACEN = [
  { id: 'REPUESTO', etiqueta: '⚙️ Repuesto Técnico / Componente' },
  { id: 'MATERIAL', etiqueta: '🧱 Material / Insumo / Consumible' },
  { id: 'HERRAMIENTA', etiqueta: '🛠️ Herramienta / Instrumento de Medición' }
];

const ESPECIALIDADES_PROVEEDOR = [
  'Climatización, Chillers y Gases Refrigerantes (HVAC)',
  'Gases Medicinales, Bombas de Vacío y Tomas NFPA 99',
  'Electromedicina, Sensores y Repuestos Biomédicos',
  'Materiales Eléctricos, Plantas de Emergencia y Tableros',
  'Acero Inoxidable, Corte Láser y Señalética Hospitalaria',
  'Pinturas Epóxicas, Pisos Conductivos y Obras Civiles',
  'Ferretería Industrial, Bombas Hidroneumáticas y Valvulería',
  'Laboratorio de Metrología y Calibración Certificada'
];

const CATEGORIAS_REPUESTOS = [
  'Repuestos HVAC y Agua Helada',
  'Kits Gases Medicinales y Vacío NFPA 99',
  'Componentes Electromédicos',
  'Potencia Eléctrica y Automatización',
  'Insumos Obras Civiles y Pintura Epóxica',
  'Herramientas e Instrumentos de Diagnóstico',
  'Sellos Mecánicos, Rodamientos y Correas',
  'Filtros Absolutos HEPA / Prefiltros'
];

const formatearFechaDDMMYYYY = (fechaISO) => {
  if (!fechaISO) return '15/11/2026';
  const partes = String(fechaISO).slice(0, 10).split('-');
  if (partes.length === 3) return `${partes[2]}/${partes[1]}/${partes[0]}`;
  return fechaISO;
};

const obtenerSetBorrados = (key) => {
  try {
    const arr = JSON.parse(localStorage.getItem(key) || '[]');
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
};

const agregarIdsBorrados = (key, ids = []) => {
  try {
    const setActual = obtenerSetBorrados(key);
    ids.forEach((id) => {
      if (id) setActual.add(id);
    });
    localStorage.setItem(key, JSON.stringify(Array.from(setActual)));
  } catch {
    // Ignorar
  }
};

export default function ResourcesPortal({
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Todas las Sedes Consolidado',
  usuarioActivo,
  esCEO = true,
  registrarAuditoriaBorrado
}) {
  // Navegación principal del Módulo 8: 'PROVEEDORES' | 'KARDEX' | 'CAPITAL_HUMANO'
  const [catalogos, setCatalogos] = useState(DEFAULT_CATALOGS);
  const listaRubrosProveedor = catalogos.rubrosProveedores || ESPECIALIDADES_PROVEEDOR;
  const listaCategoriasKardex = catalogos.categoriasKardex || CATEGORIAS_REPUESTOS;

  useEffect(() => {
    let activo = true;
    getMasterCatalogs().then((res) => {
      if (activo && res?.listas) setCatalogos(res.listas);
    });
    const onCatUpdate = (ev) => {
      if (ev?.detail?.listas) setCatalogos(ev.detail.listas);
    };
    window.addEventListener('igc-catalogs-updated', onCatUpdate);
    return () => {
      activo = false;
      window.removeEventListener('igc-catalogs-updated', onCatUpdate);
    };
  }, []);

  const [pestanaActiva, setPestanaActiva] = useState('PROVEEDORES');

  const [inventario, setInventario] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [personal, setPersonal] = useState([]);
  const [movimientosKardex, setMovimientosKardex] = useState([]);
  const [ordenesTrabajo, setOrdenesTrabajo] = useState([]);
  const [tesoreria, setTesoreria] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [notificacion, setNotificacion] = useState('');
  const [busqueda, setBusqueda] = useState('');

  // Control de Impresión PDF Limpia (1 Sola Página Organizada)
  const [modoImpresionPDF, setModoImpresionPDF] = useState('FICHA_PROVEEDOR');
  const [proveedorParaImprimir, setProveedorParaImprimir] = useState(null);

  // Estados de Proveedores
  const [modalProveedorAbierto, setModalProveedorAbierto] = useState(false);
  const [modoEdicionProveedor, setModoEdicionProveedor] = useState(false);
  const [formProveedor, setFormProveedor] = useState({
    id: '',
    codigo: 'PROV-001',
    razonSocial: '',
    rif: 'J-',
    atencionContacto: '',
    telefono: '',
    email: '',
    direccionFiscal: '',
    especialidad: ESPECIALIDADES_PROVEEDOR[0],
    condicionPago: 'Contado / Crédito 15 Días',
    datosBancarios: '',
    calificacion: 'A+ (Homologado NFPA 99)',
    notas: ''
  });

  // Estados de Almacén Kardex (Repuestos, Materiales y Herramientas)
  const [modalRepuestoAbierto, setModalRepuestoAbierto] = useState(false);
  const [modoEdicionRepuesto, setModoEdicionRepuesto] = useState(false);
  const [formRepuesto, setFormRepuesto] = useState({
    id: '',
    codigo: '',
    tipoRecurso: 'REPUESTO', // 'REPUESTO' | 'MATERIAL' | 'HERRAMIENTA'
    nombre: '',
    categoria: CATEGORIAS_REPUESTOS[0],
    ubicacionAlmacen: 'Estante A-01',
    stockActual: 1,
    stockMinimo: 2,
    unidad: 'UND',
    costoUnitarioUSD: '',
    proveedorId: '',
    descontarCompraDeTesoreria: false,
    origenTipoCuenta: 'CAJA_USD',
    cuentaId: 'caja-principal-usd',
    tieneFacturaFiscal: false,
    numeroFacturaFiscal: '',
    numeroControlSENIAT: ''
  });

  const [modalMovimientoKardex, setModalMovimientoKardex] = useState({
    abierto: false,
    repuesto: null,
    tipo: 'SALIDA', // 'ENTRADA' | 'SALIDA'
    cantidad: 1,
    otIdDestino: '',
    referenciaOT: '',
    observacion: '',
    descontarCompraDeTesoreria: false,
    origenTipoCuenta: 'CAJA_USD',
    cuentaId: 'caja-principal-usd',
    tieneFacturaFiscal: false,
    numeroFacturaFiscal: '',
    numeroControlSENIAT: ''
  });

  // Estados de Capital Humano
  const [modalPersonalAbierto, setModalPersonalAbierto] = useState(false);
  const [modoEdicionPersonal, setModoEdicionPersonal] = useState(false);
  const [formPersonal, setFormPersonal] = useState({
    id: '',
    nombre: '',
    cedula: 'V-',
    fechaNacimiento: '',
    sexo: 'Masculino',
    direccion: '',
    telefono: '',
    email: '',
    cargo: '',
    especialidad: ESPECIALIDADES_PROVEEDOR[0],
    costoHoraUSD: 15,
    tarifaVentaHoraUSD: 35,
    estado: 'Activo'
  });

  useEffect(() => {
    cargarTodoLogisticaYRRHH();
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

  // Sincroniza el inventario en ambas claves para que el Módulo 1 siempre lea el monto exacto
  const guardarInventarioSincronizado = (listaInv) => {
    const segura = Array.isArray(listaInv) ? listaInv : [];
    setInventario(segura);
    localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(segura));
    localStorage.setItem(STORAGE_KEYS.INVENTORY_SYNC_MOD1, JSON.stringify(segura));
  };

  // ============================================================================
  // CARGA DE PROVEEDORES, KARDEX Y PERSONAL SIN SEMILLAS ZOMBIES
  // ============================================================================
  const cargarTodoLogisticaYRRHH = async () => {
    setCargando(true);
    try {
      const dataTes = await getTreasuryData();
      setTesoreria(dataTes);

      const otsLocales = JSON.parse(localStorage.getItem('igc_workorders_cache') || '[]');
      setOrdenesTrabajo(Array.isArray(otsLocales) ? otsLocales : []);

      // 1. Proveedores respetando lista negra de borrados
      const delProv = obtenerSetBorrados(STORAGE_KEYS.DELETED_SUPPLIERS);
      const mapaProv = new Map();
      try {
        const snapP = await getDocs(collection(db, 'suppliers'));
        snapP.forEach((d) => {
          if (!delProv.has(d.id)) {
            mapaProv.set(d.id, { id: d.id, ...d.data() });
          }
        });
      } catch {
        // Fallback local
      }
      const provLocales = JSON.parse(localStorage.getItem(STORAGE_KEYS.SUPPLIERS) || '[]');
      if (Array.isArray(provLocales)) {
        provLocales.forEach((loc) => {
          if (loc && loc.id && !delProv.has(loc.id) && !mapaProv.has(loc.id)) {
            mapaProv.set(loc.id, loc);
          }
        });
      }
      const listaProv = Array.from(mapaProv.values());
      setProveedores(listaProv);
      localStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(listaProv));

      // 2. Inventario Kardex respetando lista negra de borrados
      const delKdx = obtenerSetBorrados(STORAGE_KEYS.DELETED_KARDEX);
      const mapaInv = new Map();
      try {
        const [snapInv, snapKdx] = await Promise.all([
          getDocs(collection(db, 'inventory')).catch(() => null),
          getDocs(collection(db, 'kardexItems')).catch(() => null)
        ]);
        if (snapInv) {
          snapInv.forEach((d) => {
            if (!delKdx.has(d.id)) mapaInv.set(d.id, { id: d.id, ...d.data() });
          });
        }
        if (snapKdx) {
          snapKdx.forEach((d) => {
            if (!delKdx.has(d.id) && !mapaInv.has(d.id)) {
              mapaInv.set(d.id, { id: d.id, ...d.data() });
            }
          });
        }
      } catch {
        // Fallback local
      }

      const invLocales = JSON.parse(localStorage.getItem(STORAGE_KEYS.INVENTORY) || '[]');
      if (Array.isArray(invLocales)) {
        invLocales.forEach((loc) => {
          if (loc && loc.id && !delKdx.has(loc.id) && !mapaInv.has(loc.id)) {
            mapaInv.set(loc.id, loc);
          }
        });
      }
      const listaInv = Array.from(mapaInv.values());
      guardarInventarioSincronizado(listaInv);

      const logsLocales = JSON.parse(localStorage.getItem(STORAGE_KEYS.KARDEX_LOGS) || '[]');
      setMovimientosKardex(Array.isArray(logsLocales) ? logsLocales : []);

      // 3. Personal respetando lista negra de borrados
      const delPer = obtenerSetBorrados(STORAGE_KEYS.DELETED_PERSONNEL);
      const mapaPer = new Map();
      try {
        const snapPer = await getDocs(collection(db, 'personnel'));
        snapPer.forEach((d) => {
          if (!delPer.has(d.id)) mapaPer.set(d.id, { id: d.id, ...d.data() });
        });
      } catch {
        // Fallback local
      }
      const perLocales = JSON.parse(localStorage.getItem(STORAGE_KEYS.PERSONNEL) || '[]');
      if (Array.isArray(perLocales)) {
        perLocales.forEach((loc) => {
          if (loc && loc.id && !delPer.has(loc.id) && !mapaPer.has(loc.id)) {
            mapaPer.set(loc.id, loc);
          }
        });
      }
      const listaPer = Array.from(mapaPer.values());
      setPersonal(listaPer);
      localStorage.setItem(STORAGE_KEYS.PERSONNEL, JSON.stringify(listaPer));
    } catch (error) {
      console.error('Error cargando Módulo 8:', error);
    } finally {
      setCargando(false);
    }
  };

  // ============================================================================
  // MANEJADORES DE PROVEEDORES (CON BORRADO REAL EN FIREBASE + BITÁCORA CEO)
  // ============================================================================
  const abrirModalNuevoProveedor = () => {
    setModoEdicionProveedor(false);
    setFormProveedor({
      id: '',
      codigo: `PROV-${String(proveedores.length + 1).padStart(3, '0')}`,
      razonSocial: '',
      rif: 'J-',
      atencionContacto: '',
      telefono: '',
      email: '',
      direccionFiscal: '',
      especialidad: ESPECIALIDADES_PROVEEDOR[0],
      condicionPago: 'Contado / Crédito 15 Días',
      datosBancarios: '',
      calificacion: 'A+ (Homologado NFPA 99)',
      notas: ''
    });
    setModalProveedorAbierto(true);
  };

  const abrirModalEditarProveedor = (prov) => {
    setModoEdicionProveedor(true);
    setFormProveedor({
      id: prov.id,
      codigo: prov.codigo || 'PROV-001',
      razonSocial: prov.razonSocial || '',
      rif: prov.rif || 'J-',
      atencionContacto: prov.atencionContacto || '',
      telefono: prov.telefono || '',
      email: prov.email || '',
      direccionFiscal: prov.direccionFiscal || '',
      especialidad: prov.especialidad || ESPECIALIDADES_PROVEEDOR[0],
      condicionPago: prov.condicionPago || 'Contado',
      datosBancarios: prov.datosBancarios || '',
      calificacion: prov.calificacion || 'A+ (Homologado NFPA 99)',
      notas: prov.notas || ''
    });
    setModalProveedorAbierto(true);
  };

  const guardarProveedor = async (e) => {
    e.preventDefault();
    if (!formProveedor.razonSocial.trim() || !formProveedor.rif.trim()) {
      alert('La Razón Social y el RIF Fiscal del proveedor son obligatorios.');
      return;
    }

    const idDoc = modoEdicionProveedor && formProveedor.id ? formProveedor.id : 'prov-' + Date.now();
    const payload = {
      ...formProveedor,
      id: idDoc,
      codigo: formProveedor.codigo.trim().toUpperCase(),
      razonSocial: formProveedor.razonSocial.trim().toUpperCase(),
      rif: formProveedor.rif.trim().toUpperCase(),
      atencionContacto: formProveedor.atencionContacto.trim(),
      telefono: formProveedor.telefono.trim(),
      email: formProveedor.email.trim().toLowerCase(),
      direccionFiscal: formProveedor.direccionFiscal.trim(),
      datosBancarios: formProveedor.datosBancarios.trim(),
      updatedAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, 'suppliers', idDoc), payload, { merge: true });
    } catch {
      // Sincronizado localmente
    }

    const nuevaLista = modoEdicionProveedor
      ? proveedores.map((p) => (p.id === idDoc ? payload : p))
      : [payload, ...proveedores.filter((p) => p.id !== idDoc)];

    setProveedores(nuevaLista);
    localStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(nuevaLista));
    setModalProveedorAbierto(false);
    mostrarAlerta(
      `Proveedor "${payload.razonSocial}" (${payload.rif}) guardado en el directorio corporativo.`
    );
  };

  const eliminarProveedor = async (prov) => {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar definitivamente al proveedor "${prov.razonSocial}" (${prov.codigo})?`
      )
    ) {
      return;
    }

    agregarIdsBorrados(STORAGE_KEYS.DELETED_SUPPLIERS, [prov.id]);
    const filtrados = proveedores.filter((p) => p.id !== prov.id);
    setProveedores(filtrados);
    localStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(filtrados));

    try {
      await deleteDoc(doc(db, 'suppliers', prov.id)).catch(() => {});
    } catch {
      // Ignorar
    }

    await ejecutarLogAuditoria({
      modulo: 'Módulo 8 - Directorio de Proveedores',
      tipoRegistro: 'Proveedor Eliminado',
      codigo: prov.codigo,
      nombre: prov.razonSocial,
      detalle: `RIF: ${prov.rif} | Especialidad: ${prov.especialidad}`
    });

    mostrarAlerta(`🗑️ Proveedor "${prov.razonSocial}" eliminado definitivamente.`);
  };

  // ============================================================================
  // MANEJADORES DE ALMACÉN KARDEX (CON CONEXIÓN A TESORERÍA Y ÓRDENES DE TRABAJO)
  // ============================================================================
  const abrirModalNuevoRepuesto = () => {
    setModoEdicionRepuesto(false);
    const provDefault = proveedores[0];
    setFormRepuesto({
      id: '',
      codigo: `KDX-${String(inventario.length + 1).padStart(3, '0')}`,
      tipoRecurso: 'REPUESTO',
      nombre: '',
      categoria: CATEGORIAS_REPUESTOS[0],
      ubicacionAlmacen: 'Estante A-01',
      stockActual: 1,
      stockMinimo: 2,
      unidad: 'UND',
      costoUnitarioUSD: '',
      proveedorId: provDefault?.id || '',
      descontarCompraDeTesoreria: false,
      origenTipoCuenta: 'CAJA_USD',
      cuentaId: 'caja-principal-usd',
      tieneFacturaFiscal: false,
      numeroFacturaFiscal: '',
      numeroControlSENIAT: ''
    });
    setModalRepuestoAbierto(true);
  };

  const abrirModalEditarRepuesto = (item) => {
    setModoEdicionRepuesto(true);
    setFormRepuesto({
      id: item.id,
      codigo: item.codigo || '',
      tipoRecurso: item.tipoRecurso || 'REPUESTO',
      nombre: item.nombre || '',
      categoria: item.categoria || CATEGORIAS_REPUESTOS[0],
      ubicacionAlmacen: item.ubicacionAlmacen || 'Estante Principal',
      stockActual: Number(item.stockActual) || 0,
      stockMinimo: Number(item.stockMinimo) || 1,
      unidad: item.unidad || 'UND',
      costoUnitarioUSD: Number(item.costoUnitarioUSD) || 0,
      proveedorId: item.proveedorId || proveedores[0]?.id || '',
      descontarCompraDeTesoreria: false,
      origenTipoCuenta: 'CAJA_USD',
      cuentaId: 'caja-principal-usd',
      tieneFacturaFiscal: false,
      numeroFacturaFiscal: '',
      numeroControlSENIAT: ''
    });
    setModalRepuestoAbierto(true);
  };

  const guardarRepuestoKardex = async (e) => {
    e.preventDefault();
    if (!formRepuesto.nombre.trim() || !formRepuesto.codigo.trim()) {
      alert('El Código Kardex y el Nombre del Repuesto/Material/Herramienta son obligatorios.');
      return;
    }

    const provObj = proveedores.find((p) => p.id === formRepuesto.proveedorId);
    const idDoc = modoEdicionRepuesto && formRepuesto.id ? formRepuesto.id : 'rep-' + Date.now();
    const stockNum = Number(formRepuesto.stockActual) || 0;
    const costoUnit = Number(formRepuesto.costoUnitarioUSD) || 0;

    const payload = {
      id: idDoc,
      codigo: formRepuesto.codigo.trim().toUpperCase(),
      tipoRecurso: formRepuesto.tipoRecurso || 'REPUESTO',
      nombre: formRepuesto.nombre.trim(),
      categoria: formRepuesto.categoria,
      ubicacionAlmacen: formRepuesto.ubicacionAlmacen.trim(),
      stockActual: stockNum,
      stockMinimo: Number(formRepuesto.stockMinimo) || 1,
      unidad: formRepuesto.unidad || 'UND',
      costoUnitarioUSD: costoUnit,
      proveedorId: provObj?.id || '',
      proveedorNombre: provObj?.razonSocial || 'Proveedor General',
      proveedorRif: provObj?.rif || 'N/A',
      updatedAt: new Date().toISOString()
    };

    try {
      await Promise.all([
        setDoc(doc(db, 'inventory', idDoc), payload, { merge: true }).catch(() => {}),
        setDoc(doc(db, 'kardexItems', idDoc), payload, { merge: true }).catch(() => {})
      ]);
    } catch {
      // Sincronizado localmente
    }

    const nuevaLista = modoEdicionRepuesto
      ? inventario.map((x) => (x.id === idDoc ? payload : x))
      : [payload, ...inventario.filter((x) => x.id !== idDoc)];

    guardarInventarioSincronizado(nuevaLista);

    // Si es un ingreso nuevo y marcó descontar la compra de Tesorería / Registrar Factura
    if (!modoEdicionRepuesto && formRepuesto.descontarCompraDeTesoreria && stockNum * costoUnit > 0) {
      const montoTotalCompra = Number((stockNum * costoUnit).toFixed(2));
      await addTransaction({
        fecha: new Date().toISOString().slice(0, 10),
        tipo: 'EGRESO',
        type: 'EXPENSE',
        estado: 'PAGADO',
        categoria: `Compra de Almacén (${payload.tipoRecurso})`,
        concepto: `Ingreso Kardex ${payload.codigo}: ${payload.nombre} (${stockNum} ${payload.unidad})`,
        proveedor: payload.proveedorNombre,
        rifProveedor: payload.proveedorRif,
        moneda: 'USD',
        montoOriginal: montoTotalCompra,
        tasaBCV: Number(tesoreria?.tasaBCV || 45.5),
        origenTipoCuenta: formRepuesto.origenTipoCuenta,
        cuentaId: formRepuesto.cuentaId,
        tieneFacturaFiscal: formRepuesto.tieneFacturaFiscal,
        numeroFacturaFiscal: formRepuesto.numeroFacturaFiscal.trim().toUpperCase(),
        numeroControlSENIAT: formRepuesto.numeroControlSENIAT.trim().toUpperCase(),
        responsable: usuarioActivo?.nombre || 'Ing. Deivy Meléndez',
        sedeId: sedeActivaId === 'TODAS' ? '' : sedeActivaId
      });
    }

    setModalRepuestoAbierto(false);
    mostrarAlerta(
      `✅ Ítem "${payload.codigo}" guardado en Almacén Kardex y sincronizado con el Panel Principal.`
    );
  };

  const eliminarRepuestoKardex = async (item) => {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar "${item.codigo} — ${item.nombre}" del Almacén Kardex?`
      )
    ) {
      return;
    }

    agregarIdsBorrados(STORAGE_KEYS.DELETED_KARDEX, [item.id]);
    const filtrados = inventario.filter((x) => x.id !== item.id);
    guardarInventarioSincronizado(filtrados);

    try {
      await Promise.all([
        deleteDoc(doc(db, 'inventory', item.id)).catch(() => {}),
        deleteDoc(doc(db, 'kardexItems', item.id)).catch(() => {})
      ]);
    } catch {
      // Ignorar
    }

    await ejecutarLogAuditoria({
      modulo: 'Módulo 8 - Almacén Kardex',
      tipoRegistro: `${item.tipoRecurso || 'Repuesto'} Eliminado`,
      codigo: item.codigo,
      nombre: item.nombre,
      detalle: `Stock al borrar: ${item.stockActual} ${item.unidad} ($${Number(
        item.costoUnitarioUSD || 0
      ).toFixed(2)} c/u)`
    });

    mostrarAlerta(`🗑️ Ítem "${item.codigo}" eliminado del Almacén Kardex.`);
  };

  const registrarMovimientoEntradaSalida = async (e) => {
    e.preventDefault();
    const {
      repuesto,
      tipo,
      cantidad,
      otIdDestino,
      referenciaOT,
      observacion,
      descontarCompraDeTesoreria,
      origenTipoCuenta,
      cuentaId,
      tieneFacturaFiscal,
      numeroFacturaFiscal,
      numeroControlSENIAT
    } = modalMovimientoKardex;
    if (!repuesto) return;

    const cantNum = Math.max(1, Number(cantidad) || 1);
    if (tipo === 'SALIDA' && cantNum > Number(repuesto.stockActual)) {
      alert(`Stock insuficiente. Disponible actual: ${repuesto.stockActual} ${repuesto.unidad}.`);
      return;
    }

    const nuevoStock =
      tipo === 'ENTRADA'
        ? Number(repuesto.stockActual) + cantNum
        : Number(repuesto.stockActual) - cantNum;

    const actualizado = {
      ...repuesto,
      stockActual: nuevoStock,
      updatedAt: new Date().toISOString()
    };

    try {
      await Promise.all([
        setDoc(doc(db, 'inventory', repuesto.id), actualizado, { merge: true }).catch(() => {}),
        setDoc(doc(db, 'kardexItems', repuesto.id), actualizado, { merge: true }).catch(() => {})
      ]);
    } catch {
      // Local
    }

    const nuevaListaInv = inventario.map((x) => (x.id === repuesto.id ? actualizado : x));
    guardarInventarioSincronizado(nuevaListaInv);

    const costoUnit = Number(repuesto.costoUnitarioUSD) || 0;
    const costoTotalMovimientoUSD = Number((cantNum * costoUnit).toFixed(2));
    const otObj = ordenesTrabajo.find((o) => o.id === otIdDestino);

    // Si es una SALIDA vinculada a una Orden de Trabajo, imputar el repuesto y su costo a la OT
    if (tipo === 'SALIDA' && otObj) {
      const otsGuardadas = JSON.parse(localStorage.getItem('igc_workorders_cache') || '[]');
      const nuevasOTs = (Array.isArray(otsGuardadas) ? otsGuardadas : []).map((o) => {
        if (o.id === otObj.id) {
          const recursosPrevios = Array.isArray(o.recursosCampo) ? o.recursosCampo : [];
          const nuevoRecursoOT = {
            id: 'rec-kdx-' + Date.now(),
            codigoKardex: repuesto.codigo,
            nombre: `${repuesto.codigo} — ${repuesto.nombre}`,
            cantidad: cantNum,
            costoUnitarioUSD: costoUnit,
            costoTotalUSD: costoTotalMovimientoUSD,
            horasHombre: 0,
            fecha: new Date().toISOString().slice(0, 10)
          };
          const nuevoCostoOT = Number(
            (Number(o.costoTotalUSD || 0) + costoTotalMovimientoUSD).toFixed(2)
          );
          const otModificada = {
            ...o,
            costoTotalUSD: nuevoCostoOT,
            recursosCampo: [nuevoRecursoOT, ...recursosPrevios]
          };
          setDoc(doc(db, 'workOrders', o.id), otModificada, { merge: true }).catch(() => {});
          return otModificada;
        }
        return o;
      });
      localStorage.setItem('igc_workorders_cache', JSON.stringify(nuevasOTs));
      setOrdenesTrabajo(nuevasOTs);
    }

    // Si es una ENTRADA (compra de stock) y eligió descontar de una Cuenta / Registrar Factura
    if (tipo === 'ENTRADA' && descontarCompraDeTesoreria && costoTotalMovimientoUSD > 0) {
      await addTransaction({
        fecha: new Date().toISOString().slice(0, 10),
        tipo: 'EGRESO',
        type: 'EXPENSE',
        estado: 'PAGADO',
        categoria: `Reposición de Almacén (${repuesto.tipoRecurso || 'REPUESTO'})`,
        concepto: `Compra Kardex (+${cantNum} ${repuesto.unidad}) de ${repuesto.codigo} — ${repuesto.nombre}`,
        proveedor: repuesto.proveedorNombre || 'Proveedor General',
        rifProveedor: repuesto.proveedorRif || '',
        moneda: 'USD',
        montoOriginal: costoTotalMovimientoUSD,
        tasaBCV: Number(tesoreria?.tasaBCV || 45.5),
        origenTipoCuenta,
        cuentaId,
        tieneFacturaFiscal,
        numeroFacturaFiscal: numeroFacturaFiscal.trim().toUpperCase(),
        numeroControlSENIAT: numeroControlSENIAT.trim().toUpperCase(),
        responsable: usuarioActivo?.nombre || 'Ing. Deivy Meléndez',
        sedeId: sedeActivaId === 'TODAS' ? '' : sedeActivaId
      });
    }

    const nuevoLog = {
      id: 'klog-' + Date.now(),
      fecha: new Date().toISOString().slice(0, 10),
      codigoRepuesto: repuesto.codigo,
      nombreRepuesto: repuesto.nombre,
      tipo,
      cantidad: cantNum,
      costoTotalUSD: costoTotalMovimientoUSD,
      stockResultante: nuevoStock,
      referenciaOT: otObj ? otObj.folio : referenciaOT.trim() || sedeActivaNombre,
      observacion: observacion.trim() || `${tipo} de almacén`,
      responsable: usuarioActivo?.nombre || 'Ing. Deivy Meléndez'
    };

    const nuevosLogs = [nuevoLog, ...movimientosKardex];
    setMovimientosKardex(nuevosLogs);
    localStorage.setItem(STORAGE_KEYS.KARDEX_LOGS, JSON.stringify(nuevosLogs));

    setModalMovimientoKardex({
      abierto: false,
      repuesto: null,
      tipo: 'SALIDA',
      cantidad: 1,
      otIdDestino: '',
      referenciaOT: '',
      observacion: '',
      descontarCompraDeTesoreria: false,
      origenTipoCuenta: 'CAJA_USD',
      cuentaId: 'caja-principal-usd',
      tieneFacturaFiscal: false,
      numeroFacturaFiscal: '',
      numeroControlSENIAT: ''
    });

    mostrarAlerta(
      `✅ ${tipo} Kardex registrada (${cantNum} ${repuesto.unidad} = $${costoTotalMovimientoUSD.toFixed(
        2
      )} USD). Nuevo stock de ${repuesto.codigo}: ${nuevoStock}.`
    );
  };

  // ============================================================================
  // MANEJADORES DE CAPITAL HUMANO Y TABULADOR HH (CON BORRADO REAL)
  // ============================================================================
  const guardarEspecialistaRRHH = async (e) => {
    e.preventDefault();
    if (!formPersonal.nombre.trim() || !formPersonal.cedula.trim()) {
      alert('El Nombre y la Cédula del especialista son obligatorios.');
      return;
    }

    const idDoc = modoEdicionPersonal && formPersonal.id ? formPersonal.id : 'per-' + Date.now();
    const payload = {
      ...formPersonal,
      id: idDoc,
      nombre: formPersonal.nombre.trim(),
      cedula: formPersonal.cedula.trim().toUpperCase(),
      costoHoraUSD: Number(formPersonal.costoHoraUSD) || 15,
      tarifaVentaHoraUSD: Number(formPersonal.tarifaVentaHoraUSD) || 35
    };

    try {
      await setDoc(doc(db, 'personnel', idDoc), payload, { merge: true });
    } catch {
      // Local
    }

    const nuevaLista = modoEdicionPersonal
      ? personal.map((p) => (p.id === idDoc ? payload : p))
      : [payload, ...personal.filter((p) => p.id !== idDoc)];

    setPersonal(nuevaLista);
    localStorage.setItem(STORAGE_KEYS.PERSONNEL, JSON.stringify(nuevaLista));
    setModalPersonalAbierto(false);
    mostrarAlerta(`Ficha de Capital Humano de "${payload.nombre}" guardada.`);
  };

  const eliminarEspecialistaRRHH = async (per) => {
    if (!window.confirm(`¿Deseas eliminar a "${per.nombre}" del tabulador de Capital Humano?`)) {
      return;
    }

    agregarIdsBorrados(STORAGE_KEYS.DELETED_PERSONNEL, [per.id]);
    const filtrados = personal.filter((p) => p.id !== per.id);
    setPersonal(filtrados);
    localStorage.setItem(STORAGE_KEYS.PERSONNEL, JSON.stringify(filtrados));

    try {
      await deleteDoc(doc(db, 'personnel', per.id)).catch(() => {});
    } catch {
      // Ignorar
    }

    await ejecutarLogAuditoria({
      modulo: 'Módulo 8 - Capital Humano (HH)',
      tipoRegistro: 'Especialista Eliminado',
      codigo: per.cedula,
      nombre: per.nombre,
      detalle: `Cargo: ${per.cargo}`
    });

    mostrarAlerta(`🗑️ Especialista "${per.nombre}" eliminado.`);
  };

  // Vaciar a 0 la pestaña activa del Módulo 8
  const vaciarPestanaActivaACero = async () => {
    if (pestanaActiva === 'PROVEEDORES') {
      if (
        !window.confirm(
          '⚠️ ¿Deseas eliminar TODOS los proveedores para dejar el directorio en 0 absoluto?'
        )
      ) {
        return;
      }
      const ids = proveedores.map((p) => p.id);
      agregarIdsBorrados(STORAGE_KEYS.DELETED_SUPPLIERS, [
        ...ids,
        'prov-001',
        'prov-002',
        'prov-003'
      ]);
      setProveedores([]);
      localStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify([]));
      for (const idB of ids) {
        await deleteDoc(doc(db, 'suppliers', idB)).catch(() => {});
      }
      await ejecutarLogAuditoria({
        modulo: 'Módulo 8 - Directorio de Proveedores',
        tipoRegistro: 'Vaciado Total de Proveedores a Cero',
        codigo: 'RESET-PROV',
        nombre: 'Todos los Proveedores',
        detalle: `Se eliminaron ${ids.length} proveedores.`
      });
      mostrarAlerta('✅ Directorio de Proveedores en 0 absoluto.');
    } else if (pestanaActiva === 'KARDEX') {
      if (
        !window.confirm(
          '⚠️ ¿Deseas eliminar TODOS los repuestos, materiales y herramientas para dejar el Almacén Kardex en $0.00?'
        )
      ) {
        return;
      }
      const ids = inventario.map((i) => i.id);
      agregarIdsBorrados(STORAGE_KEYS.DELETED_KARDEX, [
        ...ids,
        'rep-001',
        'rep-002',
        'rep-003'
      ]);
      guardarInventarioSincronizado([]);
      for (const idB of ids) {
        await Promise.all([
          deleteDoc(doc(db, 'inventory', idB)).catch(() => {}),
          deleteDoc(doc(db, 'kardexItems', idB)).catch(() => {})
        ]);
      }
      await ejecutarLogAuditoria({
        modulo: 'Módulo 8 - Almacén Kardex',
        tipoRegistro: 'Vaciado Total de Almacén Kardex a Cero',
        codigo: 'RESET-KARDEX',
        nombre: 'Todo el Inventario Kardex',
        detalle: `Se vaciaron ${ids.length} ítems de almacén.`
      });
      mostrarAlerta('✅ Almacén Kardex en 0 absoluto ($0.00 USD).');
    } else if (pestanaActiva === 'CAPITAL_HUMANO') {
      if (!window.confirm('⚠️ ¿Deseas vaciar el listado de Capital Humano a 0?')) return;
      const ids = personal.map((p) => p.id);
      agregarIdsBorrados(STORAGE_KEYS.DELETED_PERSONNEL, [
        ...ids,
        'per-001',
        'per-002',
        'per-003'
      ]);
      setPersonal([]);
      localStorage.setItem(STORAGE_KEYS.PERSONNEL, JSON.stringify([]));
      for (const idB of ids) {
        await deleteDoc(doc(db, 'personnel', idB)).catch(() => {});
      }
      mostrarAlerta('✅ Listado de Capital Humano en 0.');
    }
  };

  const exportarExcelModulo8 = () => {
    const wb = XLSX.utils.book_new();
    const wsProv = XLSX.utils.json_to_sheet(proveedores);
    XLSX.utils.book_append_sheet(wb, wsProv, 'Proveedores_Homologados');

    const wsInv = XLSX.utils.json_to_sheet(inventario);
    XLSX.utils.book_append_sheet(wb, wsInv, 'Almacen_Kardex');

    const wsPer = XLSX.utils.json_to_sheet(personal);
    XLSX.utils.book_append_sheet(wb, wsPer, 'Capital_Humano_HH');

    XLSX.writeFile(
      wb,
      `LOGISTICA_PROVEEDORES_KARDEX_IGC_INTEGRA_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const imprimirFichaProveedorPDF = (prov) => {
    setModoImpresionPDF('FICHA_PROVEEDOR');
    setProveedorParaImprimir(prov);
    setTimeout(() => {
      window.print();
    }, 220);
  };

  const imprimirReporteGeneralPDF = (tipoReporte = 'DIRECTORIO_GENERAL') => {
    setModoImpresionPDF(tipoReporte);
    setTimeout(() => {
      window.print();
    }, 220);
  };

  // Cálculos de Valorización por Tipo de Recurso (Repuestos, Materiales y Herramientas)
  const valorTotalInventarioUSD = inventario.reduce(
    (acc, it) => acc + (Number(it.stockActual) || 0) * (Number(it.costoUnitarioUSD) || 0),
    0
  );
  const valorSoloRepuestosUSD = inventario
    .filter((it) => !it.tipoRecurso || it.tipoRecurso === 'REPUESTO')
    .reduce(
      (acc, it) => acc + (Number(it.stockActual) || 0) * (Number(it.costoUnitarioUSD) || 0),
      0
    );
  const valorSoloMaterialesUSD = inventario
    .filter((it) => it.tipoRecurso === 'MATERIAL')
    .reduce(
      (acc, it) => acc + (Number(it.stockActual) || 0) * (Number(it.costoUnitarioUSD) || 0),
      0
    );
  const valorSoloHerramientasUSD = inventario
    .filter((it) => it.tipoRecurso === 'HERRAMIENTA')
    .reduce(
      (acc, it) => acc + (Number(it.stockActual) || 0) * (Number(it.costoUnitarioUSD) || 0),
      0
    );

  const itemsBajoMinimoCount = inventario.filter(
    (it) => Number(it.stockActual) <= Number(it.stockMinimo)
  ).length;

  const proveedoresFiltrados = proveedores.filter((p) =>
    `${p.codigo || ''} ${p.razonSocial || ''} ${p.rif || ''} ${p.atencionContacto || ''} ${
      p.especialidad || ''
    }`
      .toLowerCase()
      .includes(busqueda.toLowerCase())
  );

  const inventarioFiltrado = inventario.filter((it) =>
    `${it.codigo || ''} ${it.nombre || ''} ${it.tipoRecurso || ''} ${it.categoria || ''} ${
      it.proveedorNombre || ''
    }`
      .toLowerCase()
      .includes(busqueda.toLowerCase())
  );

  const personalFiltrado = personal.filter((per) =>
    `${per.nombre || ''} ${per.cedula || ''} ${per.cargo || ''} ${per.especialidad || ''}`
      .toLowerCase()
      .includes(busqueda.toLowerCase())
  );

  const firmaCEOImagen = localStorage.getItem('igc_firma_ceo_base64') || '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <style>{`
        @media print {
          @page {
            size: portrait;
            margin: 10mm 12mm;
          }
          html, body, #root, main {
            display: block !important;
            width: 100% !important;
            max-width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print {
            display: none !important;
          }
          .only-print-corporate {
            display: block !important;
            width: 100% !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
            padding: 2mm 4mm !important;
            background: #ffffff !important;
            font-family: Calibri, 'Segoe UI', Arial, sans-serif !important;
            color: #000000 !important;
          }
        }
        .only-print-corporate {
          display: none;
        }
      `}</style>

      {/* ========================================================================
          PLANTILLA OFICIAL DE IMPRESIÓN PDF
         ======================================================================== */}
      <div className="only-print-corporate">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px'
          }}
        >
          <div>
            <CorporateLogo height={62} />
            <div
              style={{
                fontSize: '12px',
                fontWeight: '600',
                color: '#000000',
                marginTop: '2px',
                paddingLeft: '4px'
              }}
            >
              Rif: J-507899632
            </div>
          </div>

          <div
            style={{
              fontSize: '18px',
              fontWeight: '800',
              textAlign: 'center',
              letterSpacing: '0.5px',
              color: '#000000'
            }}
          >
            {modoImpresionPDF === 'FICHA_PROVEEDOR'
              ? 'FICHA DE PROVEEDOR'
              : modoImpresionPDF === 'REPORTE_KARDEX'
              ? 'INVENTARIO VALORIZADO KARDEX'
              : 'DIRECTORIO DE PROVEEDORES'}
          </div>

          <div
            style={{
              border: '1.5px solid #5b9bd5',
              borderRadius: '14px',
              padding: '8px 14px',
              minWidth: '205px',
              fontSize: '12px',
              lineHeight: '1.45',
              color: '#000000'
            }}
          >
            <div style={{ fontWeight: '800', textDecoration: 'underline' }}>
              Fecha: {formatearFechaDDMMYYYY(new Date().toISOString().slice(0, 10))}
            </div>
            {modoImpresionPDF === 'FICHA_PROVEEDOR' && proveedorParaImprimir ? (
              <>
                <div style={{ fontWeight: '800' }}>
                  At´n: {proveedorParaImprimir.atencionContacto || 'Gerencia Comercial'}
                </div>
                <div style={{ fontWeight: '800' }}>
                  Código N°: {proveedorParaImprimir.codigo}
                </div>
              </>
            ) : (
              <>
                <div style={{ fontWeight: '800' }}>Proveedores: {proveedores.length}</div>
                <div style={{ fontWeight: '800' }}>
                  Capital Kardex: ${valorTotalInventarioUSD.toFixed(2)} US$
                </div>
              </>
            )}
          </div>
        </div>

        {modoImpresionPDF === 'FICHA_PROVEEDOR' && proveedorParaImprimir && (
          <div>
            <div
              style={{
                border: '1.5px solid #5b9bd5',
                borderRadius: '18px',
                padding: '12px 18px',
                width: '100%',
                boxSizing: 'border-box',
                marginBottom: '14px',
                fontSize: '12.5px',
                lineHeight: '1.45',
                color: '#000000'
              }}
            >
              <div style={{ fontWeight: '800' }}>Proveedor Homologado:</div>
              <div style={{ fontWeight: '900', fontSize: '14px', textTransform: 'uppercase' }}>
                {proveedorParaImprimir.razonSocial}
              </div>
              <div>
                <strong>Rif:</strong> {proveedorParaImprimir.rif}
              </div>
              <div>
                <strong>Dirección Fiscal:</strong> {proveedorParaImprimir.direccionFiscal}
              </div>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '24px',
                  marginTop: '6px'
                }}
              >
                <span style={{ fontWeight: '800', textDecoration: 'underline' }}>
                  Telefonos: {proveedorParaImprimir.telefono || 'N/A'}
                </span>
                <span style={{ fontWeight: '800', textDecoration: 'underline' }}>
                  E-mail: {proveedorParaImprimir.email || 'N/A'}
                </span>
                <span style={{ fontWeight: '800' }}>
                  Contacto (At´n:): {proveedorParaImprimir.atencionContacto || 'N/A'}
                </span>
              </div>
            </div>

            <table
              style={{
                width: '100%',
                tableLayout: 'fixed',
                borderCollapse: 'collapse',
                fontSize: '12px',
                marginBottom: '16px'
              }}
            >
              <thead>
                <tr
                  style={{
                    backgroundColor: '#dce6f1',
                    borderTop: '1.5px solid #8ea9db',
                    borderBottom: '1.5px solid #8ea9db'
                  }}
                >
                  <th style={{ ...thOfficialPrint, width: '28%' }}>Parámetro de Homologación</th>
                  <th style={{ ...thOfficialPrint, width: '72%' }}>
                    Información Registrada en IGC INTEGRA, C.A.
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={tdOfficialLabel}>Especialidad / Rubro Técnico</td>
                  <td style={{ ...tdOfficialValue, fontWeight: '800' }}>
                    {proveedorParaImprimir.especialidad}
                  </td>
                </tr>
                <tr>
                  <td style={tdOfficialLabel}>Calificación de Auditoría</td>
                  <td style={{ ...tdOfficialValue, fontWeight: '800', color: '#065f46' }}>
                    {proveedorParaImprimir.calificacion || 'A+ (Homologado NFPA 99)'}
                  </td>
                </tr>
                <tr>
                  <td style={tdOfficialLabel}>Condición de Pago</td>
                  <td style={tdOfficialValue}>
                    {proveedorParaImprimir.condicionPago || 'Contado / Orden de Compra'}
                  </td>
                </tr>
                <tr>
                  <td style={tdOfficialLabel}>Datos Bancarios / Pago Móvil / USDT</td>
                  <td style={{ ...tdOfficialValue, fontWeight: '700' }}>
                    {proveedorParaImprimir.datosBancarios || 'Por suministrar'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {modoImpresionPDF !== 'FICHA_PROVEEDOR' && (
          <table
            style={{
              width: '100%',
              tableLayout: 'fixed',
              borderCollapse: 'collapse',
              fontSize: '11px',
              marginBottom: '20px'
            }}
          >
            <thead>
              <tr
                style={{
                  backgroundColor: '#dce6f1',
                  borderTop: '1.5px solid #8ea9db',
                  borderBottom: '1.5px solid #8ea9db'
                }}
              >
                {modoImpresionPDF === 'REPORTE_KARDEX' ? (
                  <>
                    <th style={{ ...thOfficialPrint, width: '14%' }}>Código</th>
                    <th style={{ ...thOfficialPrint, width: '14%' }}>Tipo</th>
                    <th style={{ ...thOfficialPrint, width: '34%' }}>Descripción</th>
                    <th style={{ ...thOfficialPrint, width: '12%' }}>Stock</th>
                    <th style={{ ...thOfficialPrint, width: '13%' }}>Unit. US$</th>
                    <th style={{ ...thOfficialPrint, width: '13%' }}>Total US$</th>
                  </>
                ) : (
                  <>
                    <th style={{ ...thOfficialPrint, width: '12%' }}>Código</th>
                    <th style={{ ...thOfficialPrint, width: '26%' }}>Razón Social / RIF</th>
                    <th style={{ ...thOfficialPrint, width: '22%' }}>At´n / Teléfonos</th>
                    <th style={{ ...thOfficialPrint, width: '22%' }}>Especialidad</th>
                    <th style={{ ...thOfficialPrint, width: '18%' }}>Condición Pago</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {modoImpresionPDF === 'REPORTE_KARDEX'
                ? inventario.map((it) => (
                    <tr key={it.id}>
                      <td style={{ ...tdOfficialValue, fontWeight: '800' }}>{it.codigo}</td>
                      <td style={tdOfficialValue}>{it.tipoRecurso || 'REPUESTO'}</td>
                      <td style={tdOfficialValue}>{it.nombre}</td>
                      <td style={{ ...tdOfficialValue, textAlign: 'center', fontWeight: '800' }}>
                        {it.stockActual} {it.unidad}
                      </td>
                      <td style={{ ...tdOfficialValue, textAlign: 'right' }}>
                        ${Number(it.costoUnitarioUSD || 0).toFixed(2)}
                      </td>
                      <td style={{ ...tdOfficialValue, textAlign: 'right', fontWeight: '800' }}>
                        ${(Number(it.stockActual || 0) * Number(it.costoUnitarioUSD || 0)).toFixed(2)}
                      </td>
                    </tr>
                  ))
                : proveedores.map((p) => (
                    <tr key={p.id}>
                      <td style={{ ...tdOfficialValue, fontWeight: '800' }}>{p.codigo}</td>
                      <td style={tdOfficialValue}>
                        <div style={{ fontWeight: '800' }}>{p.razonSocial}</div>
                        <div style={{ fontSize: '10px' }}>RIF: {p.rif}</div>
                      </td>
                      <td style={tdOfficialValue}>
                        <div>At´n: {p.atencionContacto}</div>
                        <div>Tel: {p.telefono}</div>
                      </td>
                      <td style={tdOfficialValue}>{p.especialidad}</td>
                      <td style={tdOfficialValue}>{p.condicionPago}</td>
                    </tr>
                  ))}
            </tbody>
          </table>
        )}

        <div style={{ marginTop: '28px', display: 'flex', justifyContent: 'center' }}>
          <div style={{ textAlign: 'center', width: '280px' }}>
            {firmaCEOImagen && (
              <img
                src={firmaCEOImagen}
                alt="Firma CEO"
                style={{
                  maxHeight: '58px',
                  maxWidth: '210px',
                  objectFit: 'contain',
                  margin: '0 auto -4px auto',
                  display: 'block'
                }}
              />
            )}
            <div
              style={{
                borderTop: '1.5px solid #000000',
                paddingTop: '5px',
                fontWeight: '900',
                fontSize: '12px',
                color: '#000000'
              }}
            >
              Ing. Deivy Meléndez
            </div>
            <div style={{ fontSize: '11px', fontWeight: '700', color: '#1e293b' }}>
              Presidente / CEO — IGC INTEGRA, C.A.
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================
          CABECERA INTERACTIVA DEL MÓDULO 8 EN PANTALLA
         ======================================================================== */}
      <div
        className="no-print"
        style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
          borderRadius: '16px',
          padding: '20px 24px',
          color: '#ffffff',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '16px',
          boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.3)'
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
                fontWeight: '800'
              }}
            >
              MÓDULO 8 • ALMACÉN KARDEX (MATERIALES / REPUESTOS / HERRAMIENTAS), PROVEEDORES Y RRHH
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>
            Directorio de Proveedores, Almacén Kardex Valorizado y Tabulador de Especialistas (HH)
          </h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              backgroundColor: 'rgba(255,255,255,0.12)',
              padding: '4px',
              borderRadius: '10px',
              gap: '4px'
            }}
          >
            <button
              onClick={() => setPestanaActiva('PROVEEDORES')}
              style={btnTabStyle(pestanaActiva === 'PROVEEDORES')}
            >
              <Building2 size={14} /> 1. Proveedores ({proveedores.length})
            </button>

            <button
              onClick={() => setPestanaActiva('KARDEX')}
              style={btnTabStyle(pestanaActiva === 'KARDEX')}
            >
              <PackageSearch size={14} /> 2. Almacén Kardex ({inventario.length})
            </button>

            <button
              onClick={() => setPestanaActiva('CAPITAL_HUMANO')}
              style={btnTabStyle(pestanaActiva === 'CAPITAL_HUMANO')}
            >
              <Users size={14} /> 3. Capital Humano ({personal.length})
            </button>
          </div>

          {pestanaActiva === 'PROVEEDORES' && (
            <>
              <button
                onClick={abrirModalNuevoProveedor}
                style={{
                  padding: '10px 14px',
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  fontSize: '12px',
                  fontWeight: '900',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Plus size={16} /> + Registrar Proveedor
              </button>
              <button
                onClick={() => imprimirReporteGeneralPDF('DIRECTORIO_GENERAL')}
                style={{
                  padding: '10px 14px',
                  backgroundColor: '#ffffff',
                  color: '#0f172a',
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
                <Printer size={15} color="#0284c7" /> PDF Directorio
              </button>
            </>
          )}

          {pestanaActiva === 'KARDEX' && (
            <>
              <button
                onClick={abrirModalNuevoRepuesto}
                style={{
                  padding: '10px 14px',
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  fontSize: '12px',
                  fontWeight: '900',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Plus size={16} /> + Nuevo Repuesto / Material / Herramienta
              </button>
              <button
                onClick={() => imprimirReporteGeneralPDF('REPORTE_KARDEX')}
                style={{
                  padding: '10px 14px',
                  backgroundColor: '#ffffff',
                  color: '#0f172a',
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
                <Printer size={15} color="#0284c7" /> PDF Kardex
              </button>
            </>
          )}

          {pestanaActiva === 'CAPITAL_HUMANO' && (
            <button
              onClick={() => {
                setModoEdicionPersonal(false);
                setFormPersonal({
                  id: '',
                  nombre: '',
                  cedula: 'V-',
                  fechaNacimiento: '',
                  sexo: 'Masculino',
                  direccion: '',
                  telefono: '',
                  email: '',
                  cargo: '',
                  especialidad: ESPECIALIDADES_PROVEEDOR[0],
                  costoHoraUSD: 15,
                  tarifaVentaHoraUSD: 35,
                  estado: 'Activo'
                });
                setModalPersonalAbierto(true);
              }}
              style={{
                padding: '10px 16px',
                backgroundColor: '#10b981',
                color: '#ffffff',
                border: 'none',
                borderRadius: '10px',
                fontSize: '12px',
                fontWeight: '900',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Plus size={16} /> + Nuevo Especialista HH
            </button>
          )}

          <button
            onClick={exportarExcelModulo8}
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
              gap: '5px'
            }}
          >
            <FileSpreadsheet size={15} /> Excel
          </button>

          
        </div>
      </div>

      {notificacion && (
        <div
          className="no-print"
          style={{
            backgroundColor: '#ecfdf5',
            border: '1px solid #10b981',
            color: '#065f46',
            padding: '11px 16px',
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

      {/* TARJETAS DE CAPITAL EN MATERIALES, REPUESTOS Y HERRAMIENTAS (SINCRONIZADAS CON MÓDULO 1) */}
      <div
        className="no-print"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '12px'
        }}
      >
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '14px 16px',
            border: '1px solid #cbd5e1',
            borderLeft: '5px solid #7c3aed'
          }}
        >
          <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b' }}>
            CAPITAL TOTAL EN ALMACÉN KARDEX
          </div>
          <div style={{ fontSize: '21px', fontWeight: '900', color: '#0f172a', margin: '3px 0' }}>
            ${valorTotalInventarioUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
          </div>
          <div style={{ fontSize: '11px', color: '#7c3aed', fontWeight: '700' }}>
            {inventario.length} renglones (Sincronizado con Módulo 1)
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '14px 16px',
            border: '1px solid #cbd5e1',
            borderLeft: '5px solid #0284c7'
          }}
        >
          <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b' }}>
            1. DINERO EN REPUESTOS TÉCNICOS
          </div>
          <div style={{ fontSize: '20px', fontWeight: '900', color: '#0369a1', margin: '3px 0' }}>
            ${valorSoloRepuestosUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
          </div>
          <div style={{ fontSize: '11px', color: '#475569' }}>
            Kits NFPA 99, HVAC y Electromedicina
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '14px 16px',
            border: '1px solid #cbd5e1',
            borderLeft: '5px solid #059669'
          }}
        >
          <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b' }}>
            2. DINERO EN MATERIALES E INSUMOS
          </div>
          <div style={{ fontSize: '20px', fontWeight: '900', color: '#059669', margin: '3px 0' }}>
            ${valorSoloMaterialesUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
          </div>
          <div style={{ fontSize: '11px', color: '#475569' }}>
            Tuberías, pinturas epóxicas y consumibles
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '14px 16px',
            border: '1px solid #cbd5e1',
            borderLeft: '5px solid #ea580c'
          }}
        >
          <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b' }}>
            3. DINERO EN HERRAMIENTAS Y EQUIPOS
          </div>
          <div style={{ fontSize: '20px', fontWeight: '900', color: '#ea580c', margin: '3px 0' }}>
            ${valorSoloHerramientasUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
          </div>
          <div style={{ fontSize: '11px', color: '#475569' }}>
            Instrumentos de medición y herramientas
          </div>
        </div>
      </div>

      {/* Buscador General del Módulo 8 */}
      <div
        className="no-print"
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #cbd5e1',
          padding: '12px 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px'
        }}
      >
        <div style={{ position: 'relative', flex: 1 }}>
          <Search
            size={15}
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
            placeholder="Buscar proveedor por RIF, Razón Social, o buscar repuesto, material, herramienta o personal..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ ...inputFormStyle, paddingLeft: '34px' }}
          />
        </div>

        {itemsBajoMinimoCount > 0 && (
          <span style={{ color: '#dc2626', fontSize: '12px', fontWeight: '800' }}>
            ⚠️ {itemsBajoMinimoCount} Ítem(s) en Punto de Reorden
          </span>
        )}
      </div>

      {/* ========================================================================
          PESTAÑA 1: DIRECTORIO COMPLETO DE PROVEEDORES
         ======================================================================== */}
      {pestanaActiva === 'PROVEEDORES' && (
        <div className="no-print" style={{ display: 'grid', gap: '14px' }}>
          {proveedoresFiltrados.length === 0 ? (
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '14px',
                border: '1px solid #cbd5e1',
                padding: '36px 20px',
                textAlign: 'center',
                color: '#64748b'
              }}
            >
              No hay proveedores registrados (Directorio en 0). Haz clic en "+ Registrar Proveedor" arriba a la derecha.
            </div>
          ) : (
            proveedoresFiltrados.map((prov) => (
              <div
                key={prov.id}
                style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '14px',
                  border: '1px solid #cbd5e1',
                  borderLeft: '6px solid #0284c7',
                  padding: '18px 20px',
                  boxShadow: '0 4px 6px rgba(0,0,0,0.04)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '16px'
                }}
              >
                <div style={{ flex: '1 1 520px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontFamily: 'monospace',
                        fontWeight: '900',
                        fontSize: '13px',
                        backgroundColor: '#e0f2fe',
                        color: '#0369a1',
                        padding: '3px 8px',
                        borderRadius: '6px'
                      }}
                    >
                      {prov.codigo}
                    </span>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '900', color: '#0f172a' }}>
                      {prov.razonSocial}
                    </h3>
                    <span
                      style={{
                        backgroundColor: '#f1f5f9',
                        border: '1px solid #cbd5e1',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        fontSize: '11.5px',
                        fontWeight: '900',
                        color: '#0f172a'
                      }}
                    >
                      RIF: {prov.rif}
                    </span>
                    <span
                      style={{
                        backgroundColor: '#dcfce7',
                        color: '#166534',
                        padding: '2px 8px',
                        borderRadius: '999px',
                        fontSize: '10.5px',
                        fontWeight: '800'
                      }}
                    >
                      {prov.calificacion || 'Homologado'}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                      gap: '8px',
                      marginTop: '12px',
                      fontSize: '12px',
                      color: '#334155'
                    }}
                  >
                    <div>
                      <strong>👤 Contacto Atención (At´n:):</strong>{' '}
                      <span style={{ color: '#0f172a', fontWeight: '800' }}>
                        {prov.atencionContacto || 'Sin especificar'}
                      </span>
                    </div>
                    <div>
                      <strong>📞 Teléfonos / WhatsApp:</strong> {prov.telefono || 'N/A'}
                    </div>
                    <div>
                      <strong>✉️ E-mail Corporativo:</strong> {prov.email || 'N/A'}
                    </div>
                    <div>
                      <strong>🛠️ Especialidad:</strong>{' '}
                      <span style={{ color: '#0f766e', fontWeight: '700' }}>
                        {prov.especialidad}
                      </span>
                    </div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <strong>📍 Dirección Fiscal:</strong> {prov.direccionFiscal}
                    </div>
                    <div
                      style={{
                        gridColumn: '1 / -1',
                        backgroundColor: '#f8fafc',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0'
                      }}
                    >
                      <strong>🏦 Datos Bancarios / Pago Móvil / USDT:</strong>{' '}
                      {prov.datosBancarios || 'Por registrar'} •{' '}
                      <strong style={{ color: '#0369a1' }}>
                        Condición: {prov.condicionPago}
                      </strong>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => imprimirFichaProveedorPDF(prov)}
                    style={btnActionSmall('#0f172a', '#ffffff')}
                  >
                    <Printer size={13} /> Ficha PDF (1 Pág.)
                  </button>

                  <button
                    onClick={() => abrirModalEditarProveedor(prov)}
                    style={btnActionSmall('#e0f2fe', '#0369a1')}
                  >
                    <Edit3 size={13} /> Editar Proveedor
                  </button>

                  <button
                    onClick={() => eliminarProveedor(prov)}
                    style={btnActionSmall('#fee2e2', '#991b1b')}
                    title="Eliminar proveedor definitivamente"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ========================================================================
          PESTAÑA 2: ALMACÉN KARDEX (REPUESTOS, MATERIALES Y HERRAMIENTAS)
         ======================================================================== */}
      {pestanaActiva === 'KARDEX' && (
        <div
          className="no-print"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            border: '1px solid #cbd5e1',
            overflow: 'hidden'
          }}
        >
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                  <th style={thStyle}>Código / Tipo / Ítem</th>
                  <th style={thStyle}>Proveedor Asignado (RIF)</th>
                  <th style={thStyle}>Ubicación</th>
                  <th style={thStyle}>Stock Actual / Mínimo</th>
                  <th style={thStyle}>Costo Unit. / Valor Total</th>
                  <th style={thStyle}>Operaciones Kardex</th>
                </tr>
              </thead>
              <tbody>
                {inventarioFiltrado.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
                      El Almacén Kardex está en 0 ($0.00 USD). Haz clic en "+ Nuevo Repuesto / Material / Herramienta".
                    </td>
                  </tr>
                ) : (
                  inventarioFiltrado.map((it) => {
                    const bajoStock = Number(it.stockActual) <= Number(it.stockMinimo);
                    const provAsociado = proveedores.find((p) => p.id === it.proveedorId);
                    const tipoEtiqueta =
                      it.tipoRecurso === 'MATERIAL'
                        ? '🧱 MATERIAL'
                        : it.tipoRecurso === 'HERRAMIENTA'
                        ? '🛠️ HERRAMIENTA'
                        : '⚙️ REPUESTO';

                    return (
                      <tr key={it.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={tdStyle}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span
                              style={{
                                fontFamily: 'monospace',
                                fontWeight: '900',
                                color: '#0369a1'
                              }}
                            >
                              {it.codigo}
                            </span>
                            <span
                              style={{
                                fontSize: '9.5px',
                                fontWeight: '800',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                backgroundColor: '#f1f5f9',
                                color: '#334155'
                              }}
                            >
                              {tipoEtiqueta}
                            </span>
                          </div>
                          <div style={{ fontWeight: '800', color: '#0f172a', marginTop: '2px' }}>
                            {it.nombre}
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#64748b' }}>{it.categoria}</div>
                        </td>

                        <td style={tdStyle}>
                          <div style={{ fontWeight: '800', color: '#0f172a' }}>
                            {provAsociado ? provAsociado.razonSocial : it.proveedorNombre || 'N/A'}
                          </div>
                          <div style={{ fontSize: '11px', color: '#475569' }}>
                            RIF: {provAsociado ? provAsociado.rif : it.proveedorRif || 'N/A'}
                          </div>
                        </td>

                        <td style={tdStyle}>{it.ubicacionAlmacen}</td>

                        <td style={tdStyle}>
                          <span
                            style={{
                              padding: '4px 9px',
                              borderRadius: '999px',
                              fontWeight: '900',
                              fontSize: '11.5px',
                              backgroundColor: bajoStock ? '#fee2e2' : '#dcfce7',
                              color: bajoStock ? '#991b1b' : '#166534'
                            }}
                          >
                            {it.stockActual} {it.unidad} {bajoStock ? '⚠️ REORDEN' : ''}
                          </span>
                          <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '3px' }}>
                            Mínimo requerido: {it.stockMinimo} {it.unidad}
                          </div>
                        </td>

                        <td style={tdStyle}>
                          <div style={{ fontWeight: '800' }}>
                            ${Number(it.costoUnitarioUSD || 0).toFixed(2)} USD
                          </div>
                          <div style={{ fontSize: '11px', color: '#059669', fontWeight: '900' }}>
                            Valor Stock: $
                            {(
                              Number(it.stockActual || 0) * Number(it.costoUnitarioUSD || 0)
                            ).toFixed(2)}
                          </div>
                        </td>

                        <td style={tdStyle}>
                          <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                            <button
                              onClick={() =>
                                setModalMovimientoKardex({
                                  abierto: true,
                                  repuesto: it,
                                  tipo: 'ENTRADA',
                                  cantidad: 1,
                                  otIdDestino: '',
                                  referenciaOT: '',
                                  observacion: '',
                                  descontarCompraDeTesoreria: false,
                                  origenTipoCuenta: 'CAJA_USD',
                                  cuentaId: 'caja-principal-usd',
                                  tieneFacturaFiscal: false,
                                  numeroFacturaFiscal: '',
                                  numeroControlSENIAT: ''
                                })
                              }
                              style={btnActionSmall('#dcfce7', '#166534')}
                            >
                              <ArrowUpRight size={13} /> + Entrada
                            </button>

                            <button
                              onClick={() =>
                                setModalMovimientoKardex({
                                  abierto: true,
                                  repuesto: it,
                                  tipo: 'SALIDA',
                                  cantidad: 1,
                                  otIdDestino: ordenesTrabajo[0]?.id || '',
                                  referenciaOT: '',
                                  observacion: '',
                                  descontarCompraDeTesoreria: false,
                                  origenTipoCuenta: 'CAJA_USD',
                                  cuentaId: 'caja-principal-usd',
                                  tieneFacturaFiscal: false,
                                  numeroFacturaFiscal: '',
                                  numeroControlSENIAT: ''
                                })
                              }
                              style={btnActionSmall('#fee2e2', '#991b1b')}
                            >
                              <ArrowDownRight size={13} /> - Salida a OT
                            </button>

                            <button
                              onClick={() => abrirModalEditarRepuesto(it)}
                              style={btnActionSmall('#e0f2fe', '#0369a1')}
                            >
                              <Edit3 size={13} />
                            </button>

                            <button
                              onClick={() => eliminarRepuestoKardex(it)}
                              style={btnActionSmall('#fee2e2', '#991b1b')}
                              title="Eliminar del almacén"
                            >
                              <Trash2 size={13} />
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
      )}

      {/* ========================================================================
          PESTAÑA 3: CAPITAL HUMANO Y TABULADOR DE HORAS-HOMBRE (HH)
         ======================================================================== */}
      {pestanaActiva === 'CAPITAL_HUMANO' && (
        <div
          className="no-print"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            border: '1px solid #cbd5e1',
            overflow: 'hidden'
          }}
        >
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                  <th style={thStyle}>Especialista / Cédula</th>
                  <th style={thStyle}>Nacimiento / Sexo / Dirección</th>
                  <th style={thStyle}>Cargo y Especialidad</th>
                  <th style={thStyle}>Costo HH Interno</th>
                  <th style={thStyle}>Tarifa Venta B2B</th>
                  <th style={thStyle}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {personalFiltrado.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
                      No hay especialistas registrados en el tabulador.
                    </td>
                  </tr>
                ) : (
                  personalFiltrado.map((per) => (
                    <tr key={per.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: '900', color: '#0f172a' }}>{per.nombre}</div>
                        <div style={{ fontSize: '11px', color: '#0369a1', fontWeight: '700' }}>
                          CI: {per.cedula} • 📞 {per.telefono}
                        </div>
                      </td>
                      <td style={tdStyle}>
                        <div style={{ fontSize: '11.5px' }}>
                          📅 {per.fechaNacimiento || 'N/A'} ({per.sexo || 'M'})
                        </div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          📍 {per.direccion || 'Caracas'}
                        </div>
                      </td>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: '800' }}>{per.cargo}</div>
                        <div style={{ fontSize: '11px', color: '#0f766e', fontWeight: '700' }}>
                          {per.especialidad}
                        </div>
                      </td>
                      <td style={{ ...tdStyle, fontWeight: '800', color: '#ea580c' }}>
                        ${Number(per.costoHoraUSD || 15).toFixed(2)} / Hora
                      </td>
                      <td style={{ ...tdStyle, fontWeight: '900', color: '#059669' }}>
                        ${Number(per.tarifaVentaHoraUSD || 35).toFixed(2)} / Hora
                      </td>
                      <td style={tdStyle}>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            onClick={() => {
                              setModoEdicionPersonal(true);
                              setFormPersonal(per);
                              setModalPersonalAbierto(true);
                            }}
                            style={btnActionSmall('#e0f2fe', '#0369a1')}
                          >
                            <Edit3 size={13} /> Editar
                          </button>
                          <button
                            onClick={() => eliminarEspecialistaRRHH(per)}
                            style={btnActionSmall('#fee2e2', '#991b1b')}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: CREAR / EDITAR PROVEEDOR */}
      {modalProveedorAbierto && (
        <div style={modalOverlayStyle} className="no-print">
          <div
            style={{
              ...modalCardStyle,
              maxWidth: '780px',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                color: '#ffffff',
                padding: '16px 22px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <span style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '800' }}>
                  REGISTRO FISCAL Y BANCARIO DE PROVEEDORES • IGC INTEGRA, C.A.
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  {modoEdicionProveedor
                    ? `Editar Proveedor ${formProveedor.codigo}`
                    : `Registrar Nuevo Proveedor (${formProveedor.codigo})`}
                </h3>
              </div>
              <button onClick={() => setModalProveedorAbierto(false)} style={btnCloseModalStyle}>
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={guardarProveedor}
              style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}
            >
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: '12px',
                  marginBottom: '16px'
                }}
              >
                <div>
                  <label style={labelFormStyle}>Código de Proveedor *</label>
                  <input
                    type="text"
                    required
                    value={formProveedor.codigo}
                    onChange={(e) =>
                      setFormProveedor({ ...formProveedor, codigo: e.target.value })
                    }
                    style={{ ...inputFormStyle, fontWeight: '900', color: '#0369a1' }}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>RIF Fiscal del Proveedor *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: J-31245678-9"
                    value={formProveedor.rif}
                    onChange={(e) => setFormProveedor({ ...formProveedor, rif: e.target.value })}
                    style={{ ...inputFormStyle, fontWeight: '800' }}
                  />
                </div>

                <div style={{ gridColumn: 'span 2' }}>
                  <label style={labelFormStyle}>Razón Social / Nombre de la Empresa *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: SUMINISTROS FRÍO CLÍNICO, C.A."
                    value={formProveedor.razonSocial}
                    onChange={(e) =>
                      setFormProveedor({ ...formProveedor, razonSocial: e.target.value })
                    }
                    style={{ ...inputFormStyle, fontWeight: '800' }}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Persona de Contacto (At´n:) *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Ing. Marcos Rivas"
                    value={formProveedor.atencionContacto}
                    onChange={(e) =>
                      setFormProveedor({
                        ...formProveedor,
                        atencionContacto: e.target.value
                      })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Teléfonos / WhatsApp *</label>
                  <input
                    type="text"
                    required
                    placeholder="0212-0000000 / 0414-0000000"
                    value={formProveedor.telefono}
                    onChange={(e) =>
                      setFormProveedor({ ...formProveedor, telefono: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Correo Electrónico (E-mail)</label>
                  <input
                    type="email"
                    placeholder="ventas@proveedor.com"
                    value={formProveedor.email}
                    onChange={(e) =>
                      setFormProveedor({ ...formProveedor, email: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Condición de Pago</label>
                  <input
                    type="text"
                    placeholder="Contado / Crédito 15 Días"
                    value={formProveedor.condicionPago}
                    onChange={(e) =>
                      setFormProveedor({ ...formProveedor, condicionPago: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelFormStyle}>Especialidad / Rubro Técnico *</label>
                  <DynamicCatalogSelect
                    catalogKey="rubrosProveedores"
                    value={formProveedor.especialidad}
                    onChange={(val) => ((e) =>
                      setFormProveedor({ ...formProveedor, especialidad: e.target.value }))({ target: { value: val } })}
                    options={listaRubrosProveedor}
                    onCatalogUpdated={(cat) => cat?.listas && setCatalogos(cat.listas)}
                    placeholder="Nuevo rubro o especialidad..."
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelFormStyle}>Dirección Fiscal Completa *</label>
                  <input
                    type="text"
                    required
                    placeholder="Av. / Calle / Edificio / Galpón / Municipio / Ciudad..."
                    value={formProveedor.direccionFiscal}
                    onChange={(e) =>
                      setFormProveedor({ ...formProveedor, direccionFiscal: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelFormStyle}>
                    Datos Bancarios (Cuentas en Bs., Pago Móvil, Zelle o Binance USDT)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Banco Mercantil Cta: 0105-... | Pago Móvil: J-... | Binance USDT..."
                    value={formProveedor.datosBancarios}
                    onChange={(e) =>
                      setFormProveedor({ ...formProveedor, datosBancarios: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setModalProveedorAbierto(false)}
                  style={btnSecondaryStyle}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '10px 22px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '900',
                    cursor: 'pointer'
                  }}
                >
                  Guardar Proveedor en Directorio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: CREAR / EDITAR REPUESTO, MATERIAL O HERRAMIENTA EN ALMACÉN KARDEX */}
      {modalRepuestoAbierto && (
        <div style={modalOverlayStyle} className="no-print">
          <div style={{ ...modalCardStyle, maxWidth: '660px', maxHeight: '92vh', overflowY: 'auto' }}>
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
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800' }}>
                Ficha de Repuesto, Material o Herramienta en Almacén Kardex
              </h3>
              <button onClick={() => setModalRepuestoAbierto(false)} style={btnCloseModalStyle}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={guardarRepuestoKardex} style={{ padding: '20px' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '12px',
                  marginBottom: '16px'
                }}
              >
                <div>
                  <label style={labelFormStyle}>Tipo de Recurso en Almacén *</label>
                  <select
                    value={formRepuesto.tipoRecurso}
                    onChange={(e) =>
                      setFormRepuesto({ ...formRepuesto, tipoRecurso: e.target.value })
                    }
                    style={{ ...inputFormStyle, fontWeight: '800', backgroundColor: '#f0f9ff' }}
                  >
                    {TIPOS_RECURSO_ALMACEN.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.etiqueta}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Código Kardex *</label>
                  <input
                    type="text"
                    required
                    value={formRepuesto.codigo}
                    onChange={(e) =>
                      setFormRepuesto({ ...formRepuesto, codigo: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelFormStyle}>Nombre Técnico del Repuesto / Material / Herramienta *</label>
                  <input
                    type="text"
                    required
                    value={formRepuesto.nombre}
                    onChange={(e) =>
                      setFormRepuesto({ ...formRepuesto, nombre: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Categoría</label>
                  <DynamicCatalogSelect
                    catalogKey="categoriasKardex"
                    value={formRepuesto.categoria}
                    onChange={(val) => ((e) =>
                      setFormRepuesto({ ...formRepuesto, categoria: e.target.value }))({ target: { value: val } })}
                    options={listaCategoriasKardex}
                    onCatalogUpdated={(cat) => cat?.listas && setCatalogos(cat.listas)}
                    placeholder="Nueva categoría de inventario..."
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Proveedor Asociado (Opcional)</label>
                  <select
                    value={formRepuesto.proveedorId}
                    onChange={(e) =>
                      setFormRepuesto({ ...formRepuesto, proveedorId: e.target.value })
                    }
                    style={inputFormStyle}
                  >
                    <option value="">-- Proveedor General --</option>
                    {proveedores.map((p) => (
                      <option key={p.id} value={p.id}>
                        🏢 {p.codigo} — {p.razonSocial}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Stock Inicial / Actual *</label>
                  <input
                    type="number"
                    value={formRepuesto.stockActual}
                    onChange={(e) =>
                      setFormRepuesto({ ...formRepuesto, stockActual: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Stock Mínimo (Alerta Reorden)</label>
                  <input
                    type="number"
                    value={formRepuesto.stockMinimo}
                    onChange={(e) =>
                      setFormRepuesto({ ...formRepuesto, stockMinimo: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Ubicación Física en Almacén</label>
                  <input
                    type="text"
                    value={formRepuesto.ubicacionAlmacen}
                    onChange={(e) =>
                      setFormRepuesto({ ...formRepuesto, ubicacionAlmacen: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Costo Unitario (USD) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formRepuesto.costoUnitarioUSD}
                    onChange={(e) =>
                      setFormRepuesto({ ...formRepuesto, costoUnitarioUSD: e.target.value })
                    }
                    style={{ ...inputFormStyle, fontWeight: '900', color: '#059669' }}
                  />
                </div>

                {!modoEdicionRepuesto && (
                  <div
                    style={{
                      gridColumn: '1 / -1',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: '10px',
                      padding: '12px',
                      marginTop: '4px'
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
                        checked={formRepuesto.descontarCompraDeTesoreria}
                        onChange={(e) =>
                          setFormRepuesto({
                            ...formRepuesto,
                            descontarCompraDeTesoreria: e.target.checked
                          })
                        }
                      />
                      💳 ¿Descontar el pago de esta compra de una Cuenta / Custodia de Tesorería?
                    </label>

                    {formRepuesto.descontarCompraDeTesoreria && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '10px' }}>
                        <div>
                          <label style={labelFormStyle}>¿De dónde salió el dinero?</label>
                          <select
                            value={formRepuesto.origenTipoCuenta}
                            onChange={(e) => {
                              const cat = e.target.value;
                              let idDef = 'caja-principal-usd';
                              if (cat === 'ACCIONISTA') idDef = tesoreria?.accionistas?.[0]?.id || '';
                              if (cat === 'PLATAFORMA_USD') idDef = tesoreria?.plataformasUSD?.[0]?.id || '';
                              if (cat === 'BANCO_BS') idDef = tesoreria?.bancosNacionalesBs?.[0]?.id || '';
                              setFormRepuesto({
                                ...formRepuesto,
                                origenTipoCuenta: cat,
                                cuentaId: idDef
                              });
                            }}
                            style={inputFormStyle}
                          >
                            <option value="CAJA_USD">Caja Principal Efectivo USD</option>
                            <option value="BANCO_BS">Banco Nacional en Bolívares</option>
                            <option value="ACCIONISTA">En Custodia de Socio</option>
                            <option value="PLATAFORMA_USD">Plataforma Digital USD</option>
                          </select>
                        </div>

                        <div>
                          <label style={labelFormStyle}>N° Factura de Compra (Opcional)</label>
                          <input
                            type="text"
                            placeholder="Ej: FAC-00912 (Dejar vacío si no hay)"
                            value={formRepuesto.numeroFacturaFiscal}
                            onChange={(e) =>
                              setFormRepuesto({
                                ...formRepuesto,
                                numeroFacturaFiscal: e.target.value,
                                tieneFacturaFiscal: Boolean(e.target.value.trim())
                              })
                            }
                            style={inputFormStyle}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setModalRepuestoAbierto(false)}
                  style={btnSecondaryStyle}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '10px 18px',
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '900',
                    cursor: 'pointer'
                  }}
                >
                  Guardar en Kardex
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: REGISTRAR ENTRADA (COMPRA) O SALIDA (CONSUMO EN OT) DE ALMACÉN KARDEX */}
      {modalMovimientoKardex.abierto && modalMovimientoKardex.repuesto && (
        <div style={modalOverlayStyle} className="no-print">
          <div style={{ ...modalCardStyle, maxWidth: '520px' }}>
            <div
              style={{
                backgroundColor:
                  modalMovimientoKardex.tipo === 'ENTRADA' ? '#059669' : '#dc2626',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <div style={{ fontSize: '10.5px', fontWeight: '800', opacity: 0.9 }}>
                  {modalMovimientoKardex.tipo === 'ENTRADA'
                    ? 'INGRESO DE STOCK A ALMACÉN KARDEX'
                    : 'CONSUMO DE REPUESTO / MATERIAL EN ORDEN DE TRABAJO'}
                </div>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '15px', fontWeight: '800' }}>
                  Registrar {modalMovimientoKardex.tipo} —{' '}
                  {modalMovimientoKardex.repuesto.codigo} ($
                  {Number(modalMovimientoKardex.repuesto.costoUnitarioUSD || 0).toFixed(2)} c/u)
                </h3>
              </div>
              <button
                onClick={() =>
                  setModalMovimientoKardex({ ...modalMovimientoKardex, abierto: false })
                }
                style={btnCloseModalStyle}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={registrarMovimientoEntradaSalida} style={{ padding: '20px' }}>
              <div style={{ marginBottom: '12px' }}>
                <label style={labelFormStyle}>
                  Cantidad ({modalMovimientoKardex.repuesto.unidad}) *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={modalMovimientoKardex.cantidad}
                  onChange={(e) =>
                    setModalMovimientoKardex({
                      ...modalMovimientoKardex,
                      cantidad: e.target.value
                    })
                  }
                  style={{ ...inputFormStyle, fontWeight: '900' }}
                />
              </div>

              {modalMovimientoKardex.tipo === 'SALIDA' ? (
                <div style={{ marginBottom: '14px' }}>
                  <label style={labelFormStyle}>
                    Vincular a Orden de Trabajo (Suma el costo automáticamente a la OT)
                  </label>
                  <select
                    value={modalMovimientoKardex.otIdDestino}
                    onChange={(e) =>
                      setModalMovimientoKardex({
                        ...modalMovimientoKardex,
                        otIdDestino: e.target.value
                      })
                    }
                    style={{ ...inputFormStyle, fontWeight: '800', backgroundColor: '#eff6ff' }}
                  >
                    <option value="">-- Salida General de Almacén (Sin OT) --</option>
                    {ordenesTrabajo.map((ot) => (
                      <option key={ot.id} value={ot.id}>
                        🔧 {ot.folio} — {ot.equipoNombre} ({ot.titulo})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '12px',
                    marginBottom: '14px'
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
                      checked={modalMovimientoKardex.descontarCompraDeTesoreria}
                      onChange={(e) =>
                        setModalMovimientoKardex({
                          ...modalMovimientoKardex,
                          descontarCompraDeTesoreria: e.target.checked
                        })
                      }
                    />
                    💳 Descontar esta compra de Tesorería y registrar en Gastos
                  </label>

                  {modalMovimientoKardex.descontarCompraDeTesoreria && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '10px' }}>
                      <div>
                        <label style={labelFormStyle}>Cuenta Pagadora</label>
                        <select
                          value={modalMovimientoKardex.origenTipoCuenta}
                          onChange={(e) => {
                            const cat = e.target.value;
                            let idDef = 'caja-principal-usd';
                            if (cat === 'ACCIONISTA') idDef = tesoreria?.accionistas?.[0]?.id || '';
                            if (cat === 'PLATAFORMA_USD') idDef = tesoreria?.plataformasUSD?.[0]?.id || '';
                            if (cat === 'BANCO_BS') idDef = tesoreria?.bancosNacionalesBs?.[0]?.id || '';
                            setModalMovimientoKardex({
                              ...modalMovimientoKardex,
                              origenTipoCuenta: cat,
                              cuentaId: idDef
                            });
                          }}
                          style={inputFormStyle}
                        >
                          <option value="CAJA_USD">Caja Principal USD</option>
                          <option value="BANCO_BS">Banco en Bolívares</option>
                          <option value="ACCIONISTA">Custodia de Socio</option>
                          <option value="PLATAFORMA_USD">Plataforma Digital</option>
                        </select>
                      </div>
                      <div>
                        <label style={labelFormStyle}>N° Factura Compra (Opcional)</label>
                        <input
                          type="text"
                          placeholder="FAC-00120"
                          value={modalMovimientoKardex.numeroFacturaFiscal}
                          onChange={(e) =>
                            setModalMovimientoKardex({
                              ...modalMovimientoKardex,
                              numeroFacturaFiscal: e.target.value,
                              tieneFacturaFiscal: Boolean(e.target.value.trim())
                            })
                          }
                          style={inputFormStyle}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div style={{ marginBottom: '14px' }}>
                <label style={labelFormStyle}>Observación / Destino</label>
                <input
                  type="text"
                  placeholder="Nota técnica del movimiento..."
                  value={modalMovimientoKardex.observacion}
                  onChange={(e) =>
                    setModalMovimientoKardex({
                      ...modalMovimientoKardex,
                      observacion: e.target.value
                    })
                  }
                  style={inputFormStyle}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() =>
                    setModalMovimientoKardex({ ...modalMovimientoKardex, abierto: false })
                  }
                  style={btnSecondaryStyle}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '10px 18px',
                    backgroundColor:
                      modalMovimientoKardex.tipo === 'ENTRADA' ? '#059669' : '#dc2626',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '900',
                    cursor: 'pointer'
                  }}
                >
                  Confirmar {modalMovimientoKardex.tipo}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: CREAR / EDITAR ESPECIALISTA EN CAPITAL HUMANO */}
      {modalPersonalAbierto && (
        <div style={modalOverlayStyle} className="no-print">
          <div style={{ ...modalCardStyle, maxWidth: '640px' }}>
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
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800' }}>
                Ficha de Especialista y Tabulador Horas-Hombre (HH)
              </h3>
              <button onClick={() => setModalPersonalAbierto(false)} style={btnCloseModalStyle}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={guardarEspecialistaRRHH} style={{ padding: '20px' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '12px',
                  marginBottom: '16px'
                }}
              >
                <div>
                  <label style={labelFormStyle}>Nombre y Apellido *</label>
                  <input
                    type="text"
                    required
                    value={formPersonal.nombre}
                    onChange={(e) =>
                      setFormPersonal({ ...formPersonal, nombre: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>
                <div>
                  <label style={labelFormStyle}>Cédula de Identidad *</label>
                  <input
                    type="text"
                    required
                    value={formPersonal.cedula}
                    onChange={(e) =>
                      setFormPersonal({ ...formPersonal, cedula: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>
                <div>
                  <label style={labelFormStyle}>Cargo Técnico *</label>
                  <input
                    type="text"
                    required
                    value={formPersonal.cargo}
                    onChange={(e) =>
                      setFormPersonal({ ...formPersonal, cargo: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>
                <div>
                  <label style={labelFormStyle}>Teléfono / WhatsApp</label>
                  <input
                    type="text"
                    value={formPersonal.telefono}
                    onChange={(e) =>
                      setFormPersonal({ ...formPersonal, telefono: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>
                <div>
                  <label style={labelFormStyle}>Costo HH Interno (USD)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={formPersonal.costoHoraUSD}
                    onChange={(e) =>
                      setFormPersonal({ ...formPersonal, costoHoraUSD: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>
                <div>
                  <label style={labelFormStyle}>Tarifa Venta HH B2B (USD)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={formPersonal.tarifaVentaHoraUSD}
                    onChange={(e) =>
                      setFormPersonal({
                        ...formPersonal,
                        tarifaVentaHoraUSD: e.target.value
                      })
                    }
                    style={inputFormStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setModalPersonalAbierto(false)}
                  style={btnSecondaryStyle}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '10px 18px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '900',
                    cursor: 'pointer'
                  }}
                >
                  Guardar Especialista
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const thOfficialPrint = {
  padding: '7px 8px',
  border: '1px solid #8ea9db',
  fontSize: '11.5px',
  fontWeight: '800',
  textAlign: 'left',
  color: '#000000'
};

const tdOfficialLabel = {
  padding: '7px 10px',
  border: '1.5px solid #000000',
  fontWeight: '800',
  fontSize: '11.5px',
  backgroundColor: '#f8fafc',
  wordWrap: 'break-word'
};

const tdOfficialValue = {
  padding: '7px 10px',
  border: '1.5px solid #000000',
  fontSize: '11.5px',
  wordWrap: 'break-word',
  overflowWrap: 'break-word'
};

const btnTabStyle = (activo) => ({
  padding: '8px 12px',
  borderRadius: '8px',
  border: 'none',
  backgroundColor: activo ? '#38bdf8' : 'transparent',
  color: activo ? '#0f172a' : '#ffffff',
  fontSize: '12px',
  fontWeight: '900',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '5px'
});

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

const btnActionSmall = (bg, color) => ({
  padding: '6px 10px',
  backgroundColor: bg,
  color: color,
  border: 'none',
  borderRadius: '6px',
  fontSize: '11px',
  fontWeight: '800',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px'
});

const btnCloseModalStyle = {
  background: 'rgba(255,255,255,0.15)',
  border: 'none',
  color: '#ffffff',
  padding: '6px',
  borderRadius: '6px',
  cursor: 'pointer'
};

const btnSecondaryStyle = {
  padding: '9px 16px',
  backgroundColor: '#f1f5f9',
  color: '#334155',
  border: '1px solid #cbd5e1',
  borderRadius: '8px',
  fontWeight: '700',
  fontSize: '12px',
  cursor: 'pointer'
};

const labelFormStyle = {
  display: 'block',
  fontSize: '10.5px',
  fontWeight: '800',
  color: '#334155',
  marginBottom: '4px',
  textTransform: 'uppercase'
};

const inputFormStyle = {
  width: '100%',
  padding: '8px 10px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '12.5px',
  boxSizing: 'border-box'
};

const modalOverlayStyle = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(15, 23, 42, 0.75)',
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