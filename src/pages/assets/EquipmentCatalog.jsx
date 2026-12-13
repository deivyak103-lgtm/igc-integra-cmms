import React, { useState, useEffect } from 'react';
import { db } from '../../config/firebase';
import {
  collection,
  getDocs,
  setDoc,
  deleteDoc,
  doc
} from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import * as XLSX from 'xlsx';

import CorporateLogo from '../../components/CorporateLogo';
import DynamicCatalogSelect from '../../components/DynamicCatalogSelect';
import { getMasterCatalogs, DEFAULT_CATALOGS } from '../../services/catalogsService';
import LabelPrintCenter from './LabelPrintCenter';
import {
  getEquipment,
  createEquipment,
  updateEquipment,
  deleteEquipment,
  addEquipmentReading,
  getZones
} from '../../services/assetsService';
import { getPreventivePlans } from '../../services/maintenanceService';

import {
  Cpu,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Plus,
  Search,
  Edit3,
  Trash2,
  Printer,
  FileText,
  QrCode,
  Zap,
  Wrench,
  Gauge,
  RefreshCw,
  X,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  ExternalLink,
  PanelRightClose,
  PanelRightOpen,
  Layers
} from 'lucide-react';

const DELETED_EQUIPMENT_KEY = 'igc_deleted_equipment_ids';

const obtenerSetEquiposBorrados = () => {
  try {
    const arr = JSON.parse(localStorage.getItem(DELETED_EQUIPMENT_KEY) || '[]');
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
};

const agregarEquiposABorrados = (ids = []) => {
  try {
    const actual = obtenerSetEquiposBorrados();
    ids.forEach((id) => {
      if (id) actual.add(id);
    });
    localStorage.setItem(DELETED_EQUIPMENT_KEY, JSON.stringify(Array.from(actual)));
  } catch {
    // Ignorar error de storage
  }
};

// ============================================================================
// GENERADOR OFICIAL DE DEEP LINK QR PARA CONECTAR ETIQUETAS FÍSICAS CON LA APP
// ============================================================================
export const construirUrlQrActivo = (eq) => {
  if (!eq) return 'https://app.igcintegra.com/?modo=movil';
  const codigo = encodeURIComponent(eq.codigo || eq.code || '');
  const id = encodeURIComponent(eq.id || '');
  const sede = encodeURIComponent(eq.sedeId || eq.zoneId || 'TODAS');
  const origenBase =
    typeof window !== 'undefined' &&
    window.location.origin &&
    !window.location.origin.includes('localhost')
      ? window.location.origin
      : 'https://app.igcintegra.com';

  return `${origenBase}/?modo=movil&qr=${codigo}&equipoId=${id}&sede=${sede}`;
};

const CLASIFICACIONES_1 = [
  'Climatización y Agua Helada (HVAC)',
  'Gases Medicinales y Vacío Clínico (NFPA 99)',
  'Electromedicina y Soporte de Vida',
  'Potencia Eléctrica y Plantas de Emergencia',
  'Sistemas Hidroneumáticos y Bombeo',
  'Infraestructura Civil y Puertas Automáticas',
  'Esterilización y Vapor Clínico'
];

const CLASIFICACIONES_2 = [
  'Enfriadores de Líquido (Chillers)',
  'Unidades Manejadoras de Aire Quirúrgicas (UMA)',
  'Plantas Centrales de Vacío Quirúrgico',
  'Compresores de Aire Medicinal Libre de Aceite',
  'Manifolds Automáticos y Alarmas Maestras NFPA 99',
  'Monitores Multiparámetros / Máquinas de Anestesia',
  'Grupos Electrógenos / Transferencias ATS / UPS',
  'Tableros de Aislamiento Quirúrgico'
];

const ESTADOS_EQUIPO = [
  'En Servicio',
  'En Falla',
  'En Mantenimiento',
  'Fuera de Servicio'
];

const NIVELES_CRITICIDAD = [
  'Crítico NFPA 99 Cat 1',
  'Prioritario',
  'Estándar Cat 2',
  'Apoyo General Cat 3/4'
];

const PLANTEL_TECNICO_BASE = [
  'Ing. Deivy Meléndez — Presidente / Especialista NFPA 99',
  'Ing. Jesús Díaz — Director Ingeniería Mecánica y HVAC',
  'Jesús Ramos — Coordinador Técnico de Mantenimiento',
  'Técnico Especialista en Electromedicina y Soporte de Vida',
  'Técnico Especialista en Gases Medicinales y Vacío Clínico',
  'Técnico Especialista en Refrigeración y Agua Helada (Chillers)',
  'Cuadrilla de Infraestructura y Obras Civiles Clínicas'
];

export default function EquipmentCatalog({
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Todas las Sedes Consolidado',
  usuarioActivo,
  esCEO = true,
  registrarAuditoriaBorrado
}) {
  const [pestanaModulo, setPestanaModulo] = useState('CATALOGO_360'); // 'CATALOGO_360' | 'CENTRO_QR'

  const [equipos, setEquipos] = useState([]);
  const [catalogos, setCatalogos] = useState(DEFAULT_CATALOGS);
  const listaClasif1 = catalogos.clasificacion1Equipos || CLASIFICACIONES_1;
  const listaClasif2 = catalogos.clasificacion2Equipos || CLASIFICACIONES_2;
  const listaEstadosEq = catalogos.estadosEquipo || ESTADOS_EQUIPO;
  const listaCriticidadesEq = catalogos.criticidadesEquipo || NIVELES_CRITICIDAD;
  const listaUnidadesLectura = catalogos.unidadesLectura || ['Horas', 'PSI', 'inHg', '°C', 'Pa', 'Amp'];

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
  const [zonas, setZonas] = useState([]);
  const [ordenesTrabajo, setOrdenesTrabajo] = useState([]);
  const [planesPreventivos, setPlanesPreventivos] = useState([]);
  const [listaTecnicos, setListaTecnicos] = useState(PLANTEL_TECNICO_BASE);
  const [cargando, setCargando] = useState(true);
  const [notificacion, setNotificacion] = useState('');

  const [filtroKpiActivo, setFiltroKpiActivo] = useState('TODOS');
  const [busqueda, setBusqueda] = useState('');
  const [filtroClasificacion1, setFiltroClasificacion1] = useState('TODAS');

  const [equipoSeleccionado, setEquipoSeleccionado] = useState(null);
  const [panelLateralVisible, setPanelLateralVisible] = useState(true);
  const [bloquesAbiertos, setBloquesAbiertos] = useState({
    b1_generales: true,
    b2_geografica: true,
    b3_relacionados: false,
    b4_lecturas: true,
    b5_especificaciones: true,
    b6_costos_repuestos: false,
    b7_garantias: false,
    b8_notas_manuales: false,
    b9_historial_ots: true
  });

  const [modoImpresionPDF, setModoImpresionPDF] = useState('SABANA_EQUIPOS');

  const [modalEquipoAbierto, setModalEquipoAbierto] = useState(false);
  const [modoEdicion, setModoEdicion] = useState(false);
  const [formEquipo, setFormEquipo] = useState({
    id: '',
    codigo: '',
    nombre: '',
    marca: '',
    modelo: '',
    serie: '',
    clasificacion1: CLASIFICACIONES_1[0],
    clasificacion2: CLASIFICACIONES_2[0],
    ubicacionId: '',
    ubicacion: '',
    sedeId: '',
    estado: 'En Servicio',
    criticidad: NIVELES_CRITICIDAD[0],
    proveedor: '',
    planLigado: 'Sin plan ligado',
    proximaOT: new Date().toISOString().slice(0, 10),
    plantaReferencia: '',
    equipoPadreId: '',
    potencia: '',
    voltaje: '',
    presionTrabajo: '',
    refrigerante: '',
    caudal: '',
    costoAcumuladoUSD: 0,
    garantiaEstado: 'Vigente',
    garantiaVencimiento: '2027-06-30',
    notasTecnicas: '',
    manualUrl: ''
  });

  // Submenú Modal de Acciones Rápidas en 1 Clic (estilo MP)
  const [modalAccionRapida, setModalAccionRapida] = useState({
    abierto: false,
    tipoAccion: 'MENU',
    equipo: null
  });

  const [formLecturaRapida, setFormLecturaRapida] = useState({
    parametro: 'Horómetro de Operación',
    valor: '',
    unidad: 'Horas'
  });

  // Formulario Rápido de OT: incluye Técnico Asignado, Prioridad y Fecha Programada (SIN Costo Estimado)
  const [formOTRapida, setFormOTRapida] = useState({
    titulo: '',
    tipo: 'Correctivo Emergencia',
    prioridad: 'Crítica NFPA 99',
    tecnicoAsignado: PLANTEL_TECNICO_BASE[0],
    fechaProgramada: new Date().toISOString().slice(0, 10)
  });

  const [formRepuestoRapido, setFormRepuestoRapido] = useState({
    nombreRepuesto: '',
    cantidad: 1,
    costoUnitarioUSD: ''
  });

  useEffect(() => {
    cargarParqueTecnologico();
  }, [sedeActivaId]);

  const mostrarAlerta = (texto) => {
    setNotificacion(texto);
    setTimeout(() => setNotificacion(''), 4000);
  };

  const ejecutarLogAuditoria = async (datos) => {
    if (typeof registrarAuditoriaBorrado === 'function') {
      await registrarAuditoriaBorrado({ ...datos, usuario: usuarioActivo });
    } else if (typeof window !== 'undefined' && typeof window.registrarAuditoriaIGC === 'function') {
      await window.registrarAuditoriaIGC({ ...datos, usuario: usuarioActivo });
    }
  };

  const cargarParqueTecnologico = async () => {
    setCargando(true);
    try {
      const [listaEquiposCruda, listaZonas, planesReales] = await Promise.all([
        getEquipment(),
        getZones(),
        getPreventivePlans()
      ]);

      // Filtrar equipos contra la lista negra de borrados para evitar resurrección
      const setEqBorrados = obtenerSetEquiposBorrados();
      const listaEquipos = (Array.isArray(listaEquiposCruda) ? listaEquiposCruda : []).filter(
        (e) => e && e.id && !setEqBorrados.has(e.id)
      );

      setEquipos(listaEquipos);
      localStorage.setItem('igc_equipment_cache', JSON.stringify(listaEquipos));
      setZonas(Array.isArray(listaZonas) ? listaZonas : []);
      setPlanesPreventivos(Array.isArray(planesReales) ? planesReales : []);

      // Cargar Especialistas Registrados para el selector de Técnico Asignado en OTs
      const usuariosLocales = JSON.parse(
        localStorage.getItem('igc_usuarios_registrados') || '[]'
      );
      const nombresEspecialistas = [...PLANTEL_TECNICO_BASE];
      if (Array.isArray(usuariosLocales)) {
        usuariosLocales.forEach((u) => {
          if (u.nombre) {
            const etiqueta = `${u.nombre} — ${u.especialidad || u.cargo || 'Especialista'}`;
            if (
              !nombresEspecialistas.some((n) =>
                n.toLowerCase().includes(u.nombre.toLowerCase())
              )
            ) {
              nombresEspecialistas.push(etiqueta);
            }
          }
        });
      }
      setListaTecnicos(nombresEspecialistas);

      // Cargar OTs respetando la lista negra de OTs eliminadas
      let setOtsBorradas = new Set();
      try {
        const delOTs = JSON.parse(localStorage.getItem('igc_deleted_workorders_ids') || '[]');
        if (Array.isArray(delOTs)) setOtsBorradas = new Set(delOTs);
      } catch {
        // Ignorar
      }

      const mapaOTs = new Map();
      try {
        const snapOT = await getDocs(collection(db, 'workOrders'));
        snapOT.forEach((d) => {
          if (!setOtsBorradas.has(d.id)) {
            mapaOTs.set(d.id, { id: d.id, ...d.data() });
          }
        });
      } catch {
        // Fallback local
      }
      const otsLocales = JSON.parse(localStorage.getItem('igc_workorders_cache') || '[]');
      if (Array.isArray(otsLocales)) {
        otsLocales.forEach((o) => {
          if (o && o.id && !setOtsBorradas.has(o.id) && !mapaOTs.has(o.id)) {
            mapaOTs.set(o.id, o);
          }
        });
      }
      setOrdenesTrabajo(Array.from(mapaOTs.values()));

      // Detector automático si el usuario entró escaneando un código QR (?qr=CODIGO)
      const paramsUrl = new URLSearchParams(window.location.search);
      const qrCodigoEscaneado = paramsUrl.get('qr');
      const qrIdEscaneado = paramsUrl.get('equipoId') || paramsUrl.get('id');

      if (qrCodigoEscaneado || qrIdEscaneado) {
        const equipoPorQr = listaEquipos.find(
          (e) =>
            (qrIdEscaneado && String(e.id) === String(qrIdEscaneado)) ||
            (qrCodigoEscaneado &&
              String(e.codigo || e.code || '').toUpperCase() ===
                String(qrCodigoEscaneado).toUpperCase())
        );
        if (equipoPorQr) {
          setEquipoSeleccionado(equipoPorQr);
          setPanelLateralVisible(true);
          mostrarAlerta(`📌 Equipo ${equipoPorQr.codigo} (${equipoPorQr.nombre}) localizado vía QR.`);
          return;
        }
      }

      const filtradosSede = listaEquipos.filter((e) => {
        if (!sedeActivaId || sedeActivaId === 'TODAS') return true;
        return (e.sedeId || e.zoneId) === sedeActivaId;
      });

      if (filtradosSede.length > 0 && !equipoSeleccionado) {
        setEquipoSeleccionado(filtradosSede[0]);
      } else if (equipoSeleccionado) {
        const actualizado = listaEquipos.find((x) => x.id === equipoSeleccionado.id);
        setEquipoSeleccionado(actualizado || filtradosSede[0] || null);
      }
    } catch (error) {
      console.error('Error cargando Parque Tecnológico:', error);
    } finally {
      setCargando(false);
    }
  };

  const equiposSede = equipos.filter((e) => {
    if (!sedeActivaId || sedeActivaId === 'TODAS') return true;
    return (e.sedeId || e.zoneId) === sedeActivaId;
  });

  const listaEnServicio = equiposSede.filter((e) =>
    ['En Servicio', 'Operativo'].includes(e.estado || e.status)
  );
  const listaAfectados = equiposSede.filter((e) =>
    ['En Falla', 'En Mantenimiento', 'Fuera de Servicio', 'Afectado'].includes(
      e.estado || e.status
    )
  );
  const listaPrioritarios = equiposSede.filter(
    (e) =>
      String(e.criticidad || '').includes('Cat 1') ||
      String(e.criticidad || '').includes('Crítico') ||
      String(e.criticidad || '').includes('Prioritario')
  );

  const equiposFiltradosTabla = equiposSede.filter((e) => {
    if (filtroKpiActivo === 'EN_SERVICIO' && !['En Servicio', 'Operativo'].includes(e.estado)) {
      return false;
    }
    if (
      filtroKpiActivo === 'AFECTADOS' &&
      !['En Falla', 'En Mantenimiento', 'Fuera de Servicio'].includes(e.estado)
    ) {
      return false;
    }
    if (
      filtroKpiActivo === 'PRIORITARIOS' &&
      !String(e.criticidad || '').includes('Cat 1') &&
      !String(e.criticidad || '').includes('Crítico') &&
      !String(e.criticidad || '').includes('Prioritario')
    ) {
      return false;
    }

    if (
      filtroClasificacion1 !== 'TODAS' &&
      (e.clasificacion1 || '') !== filtroClasificacion1
    ) {
      return false;
    }

    if (busqueda.trim() !== '') {
      const texto = `${e.codigo} ${e.nombre} ${e.marca || ''} ${e.modelo || ''} ${
        e.ubicacion || ''
      } ${e.clasificacion1 || ''} ${e.clasificacion2 || ''}`.toLowerCase();
      return texto.includes(busqueda.toLowerCase());
    }

    return true;
  });

  const toggleBloqueMP = (clave) => {
    setBloquesAbiertos((prev) => ({
      ...prev,
      [clave]: !prev[clave]
    }));
  };

  const abrirModalNuevoEquipo = () => {
    setModoEdicion(false);
    const primeraZona = zonas[0];
    const sedeRaizDefault =
      sedeActivaId !== 'TODAS'
        ? sedeActivaId
        : primeraZona?.sedeId || primeraZona?.id || '';

    setFormEquipo({
      id: '',
      codigo: `EQ-${String(equipos.length + 1).padStart(3, '0')}`,
      nombre: '',
      marca: '',
      modelo: '',
      serie: '',
      clasificacion1: CLASIFICACIONES_1[0],
      clasificacion2: CLASIFICACIONES_2[0],
      ubicacionId: primeraZona?.id || '',
      ubicacion: primeraZona?.nombre || 'Sede Principal',
      sedeId: sedeRaizDefault,
      estado: 'En Servicio',
      criticidad: NIVELES_CRITICIDAD[0],
      proveedor: '',
      planLigado: 'Sin plan ligado',
      proximaOT: new Date().toISOString().slice(0, 10),
      plantaReferencia: 'Planta Baja / Sala Técnica',
      equipoPadreId: '',
      potencia: '',
      voltaje: '220V / 3F / 60Hz',
      presionTrabajo: '',
      refrigerante: '',
      caudal: '',
      costoAcumuladoUSD: 0,
      garantiaEstado: 'Vigente',
      garantiaVencimiento: '2027-12-31',
      notasTecnicas: '',
      manualUrl: 'https://drive.google.com/'
    });
    setModalEquipoAbierto(true);
  };

  const abrirModalEditarEquipo = (eq) => {
    setModoEdicion(true);
    setFormEquipo({
      id: eq.id,
      codigo: eq.codigo || eq.code || '',
      nombre: eq.nombre || eq.name || '',
      marca: eq.marca || eq.brand || '',
      modelo: eq.modelo || eq.model || '',
      serie: eq.serie || eq.serialNumber || '',
      clasificacion1: eq.clasificacion1 || CLASIFICACIONES_1[0],
      clasificacion2: eq.clasificacion2 || CLASIFICACIONES_2[0],
      ubicacionId: eq.ubicacionId || '',
      ubicacion: eq.ubicacion || eq.location || '',
      sedeId: eq.sedeId || eq.zoneId || '',
      estado: eq.estado || eq.status || 'En Servicio',
      criticidad: eq.criticidad || eq.criticality || NIVELES_CRITICIDAD[0],
      proveedor: eq.proveedor || '',
      planLigado: eq.planLigado || 'Sin plan ligado',
      proximaOT: eq.proximaOT || new Date().toISOString().slice(0, 10),
      plantaReferencia: eq.plantaReferencia || '',
      equipoPadreId: eq.equipoPadreId || '',
      potencia: eq.especificaciones?.potencia || '',
      voltaje: eq.especificaciones?.voltaje || '',
      presionTrabajo: eq.especificaciones?.presionTrabajo || '',
      refrigerante: eq.especificaciones?.refrigerante || '',
      caudal: eq.especificaciones?.caudal || '',
      costoAcumuladoUSD: Number(eq.costoAcumuladoUSD || 0),
      garantiaEstado: eq.garantiaEstado || 'Vigente',
      garantiaVencimiento: eq.garantiaVencimiento || '2027-06-30',
      notasTecnicas: eq.notasTecnicas || '',
      manualUrl: eq.manualUrl || ''
    });
    setModalEquipoAbierto(true);
  };

  const guardarEquipo = async (e) => {
    e.preventDefault();
    if (!formEquipo.nombre.trim() || !formEquipo.codigo.trim()) {
      alert('El Código y el Nombre del Activo son obligatorios.');
      return;
    }

    const zonaObj = zonas.find((z) => z.id === formEquipo.ubicacionId);
    const payload = {
      codigo: formEquipo.codigo.trim().toUpperCase(),
      nombre: formEquipo.nombre.trim(),
      marca: formEquipo.marca.trim(),
      modelo: formEquipo.modelo.trim(),
      serie: formEquipo.serie.trim(),
      clasificacion1: formEquipo.clasificacion1,
      clasificacion2: formEquipo.clasificacion2,
      ubicacionId: formEquipo.ubicacionId,
      ubicacion: zonaObj ? zonaObj.nombre : formEquipo.ubicacion,
      sedeId: zonaObj?.sedeId || zonaObj?.id || formEquipo.sedeId || '',
      estado: formEquipo.estado,
      criticidad: formEquipo.criticidad,
      proveedor: formEquipo.proveedor.trim(),
      planLigado: formEquipo.planLigado.trim(),
      proximaOT: formEquipo.proximaOT,
      plantaReferencia: formEquipo.plantaReferencia.trim(),
      equipoPadreId: formEquipo.equipoPadreId || null,
      especificaciones: {
        potencia: formEquipo.potencia.trim(),
        voltaje: formEquipo.voltaje.trim(),
        presionTrabajo: formEquipo.presionTrabajo.trim(),
        refrigerante: formEquipo.refrigerante.trim(),
        caudal: formEquipo.caudal.trim()
      },
      costoAcumuladoUSD: Number(formEquipo.costoAcumuladoUSD) || 0,
      garantiaEstado: formEquipo.garantiaEstado,
      garantiaVencimiento: formEquipo.garantiaVencimiento,
      notasTecnicas: formEquipo.notasTecnicas.trim(),
      manualUrl: formEquipo.manualUrl.trim(),
      especificacionesExtra: Array.isArray(formEquipo.especificacionesExtra) ? formEquipo.especificacionesExtra.filter((x) => String(x.clave || "").trim() || String(x.valor || "").trim()).map((x) => ({ clave: String(x.clave || "").trim(), valor: String(x.valor || "").trim() })) : []
    };

    try {
      if (modoEdicion && formEquipo.id) {
        const actualizado = await updateEquipment(formEquipo.id, payload);
        setEquipoSeleccionado(actualizado);
        mostrarAlerta(`Activo "${payload.nombre}" actualizado en el Parque Tecnológico.`);
      } else {
        const creado = await createEquipment({
          ...payload,
          lecturas: [],
          repuestosAsociados: []
        });
        setEquipoSeleccionado(creado);
        mostrarAlerta(`Nuevo activo "${payload.nombre}" incorporado con éxito.`);
      }
      setModalEquipoAbierto(false);
      await cargarParqueTecnologico();
    } catch (error) {
      console.error('Error guardando equipo:', error);
    }
  };

  const eliminarActivo = async (eq) => {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar definitivamente del catálogo el activo "${eq.codigo} — ${eq.nombre}"?`
      )
    ) {
      return;
    }

    agregarEquiposABorrados([eq.id]);
    await deleteEquipment(eq.id);
    try {
      await deleteDoc(doc(db, 'equipment', eq.id)).catch(() => {});
    } catch {
      // Ignorar
    }

    await ejecutarLogAuditoria({
      modulo: 'Módulo 3 - Parque Tecnológico 360°',
      tipoRegistro: 'Equipo / Activo Eliminado',
      codigo: eq.codigo || eq.id,
      nombre: eq.nombre,
      detalle: `Marca: ${eq.marca || 'N/A'} | Ubicación: ${eq.ubicacion || 'N/A'}`
    });

    if (equipoSeleccionado?.id === eq.id) {
      setEquipoSeleccionado(null);
    }
    await cargarParqueTecnologico();
    mostrarAlerta(`🗑️ Activo "${eq.nombre}" eliminado definitivamente.`);
  };

  const vaciarParqueTecnologicoACero = async () => {
    if (
      !window.confirm(
        '⚠️ ¿Deseas eliminar TODOS los equipos del Parque Tecnológico para dejar el inventario en 0 absoluto?'
      )
    ) {
      return;
    }

    const ids = equipos.map((e) => e.id);
    agregarEquiposABorrados([
      ...ids,
      'eq-cmc-001',
      'eq-cmc-002',
      'eq-cmc-003',
      'eq-cmc-004'
    ]);
    localStorage.setItem('igc_equipment_cache', JSON.stringify([]));
    setEquipos([]);
    setEquipoSeleccionado(null);

    for (const idB of ids) {
      try {
        await deleteDoc(doc(db, 'equipment', idB)).catch(() => {});
      } catch {
        // Ignorar
      }
    }

    await ejecutarLogAuditoria({
      modulo: 'Módulo 3 - Parque Tecnológico 360°',
      tipoRegistro: 'Vaciado Total de Equipos a Cero',
      codigo: 'RESET-EQUIPOS',
      nombre: 'Todos los Equipos del Parque Tecnológico',
      detalle: `Se eliminaron ${ids.length} activos tecnológicos.`
    });

    mostrarAlerta('✅ Parque Tecnológico vaciado a 0 absoluto.');
  };

  const abrirSubmenuAcciones = (eq, tipoInicial = 'MENU') => {
    setEquipoSeleccionado(eq);
    setModalAccionRapida({
      abierto: true,
      tipoAccion: tipoInicial,
      equipo: eq
    });
  };

  // Acción Rápida 1: Crear OT Completa con Correlativo Secuencial OT-00100
  const ejecutarCrearOTRapida = async (e) => {
    e.preventDefault();
    const eq = modalAccionRapida.equipo;
    if (!eq || !formOTRapida.titulo.trim()) return;

    const otsGuardadas = JSON.parse(localStorage.getItem('igc_workorders_cache') || '[]');
    const otsSeguras = Array.isArray(otsGuardadas) ? otsGuardadas : [];

    // Calcular próximo folio correlativo limpio (OT-00100, OT-00101...)
    const numsExistentes = otsSeguras
      .map((o) => {
        const m = String(o?.folio || '').match(/^OT-(\d+)$/);
        return m ? parseInt(m[1], 10) : 0;
      })
      .filter((n) => !isNaN(n) && n >= 100 && n < 1000);

    const siguienteNum = numsExistentes.length > 0 ? Math.max(...numsExistentes) + 1 : 100;
    const folioSecuencial = `OT-${String(siguienteNum).padStart(5, '0')}`;
    const otId = 'ot-' + Date.now();

    const nuevaOT = {
      id: otId,
      folio: folioSecuencial,
      titulo: formOTRapida.titulo.trim(),
      title: formOTRapida.titulo.trim(),
      equipoId: eq.id,
      equipoCodigo: eq.codigo,
      equipoNombre: eq.nombre,
      equipmentName: eq.nombre,
      ubicacion: eq.ubicacion,
      sedeId: eq.sedeId || '',
      zoneId: eq.sedeId || '',
      tipo: formOTRapida.tipo,
      prioridad: formOTRapida.prioridad,
      priority: formOTRapida.prioridad,
      tecnicoAsignado: formOTRapida.tecnicoAsignado,
      assignedTo: formOTRapida.tecnicoAsignado,
      responsable: formOTRapida.tecnicoAsignado,
      fechaProgramada: formOTRapida.fechaProgramada,
      estado: 'Por Hacer',
      status: 'Por Hacer',
      avancePct: 0,
      costoTotalUSD: 0,
      createdAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, 'workOrders', otId), nuevaOT, { merge: true });
    } catch {
      // Fallback local
    }

    otsSeguras.unshift(nuevaOT);
    localStorage.setItem('igc_workorders_cache', JSON.stringify(otsSeguras));

    setFormOTRapida({
      titulo: '',
      tipo: 'Correctivo Emergencia',
      prioridad: 'Crítica NFPA 99',
      tecnicoAsignado: listaTecnicos[0] || PLANTEL_TECNICO_BASE[0],
      fechaProgramada: new Date().toISOString().slice(0, 10)
    });
    setModalAccionRapida({ abierto: false, tipoAccion: 'MENU', equipo: null });
    await cargarParqueTecnologico();
    mostrarAlerta(
      `Orden de Trabajo ${nuevaOT.folio} asignada a "${nuevaOT.tecnicoAsignado}" para ${eq.nombre}.`
    );
  };

  const ejecutarRegistrarLectura = async (e) => {
    e.preventDefault();
    const eq = modalAccionRapida.equipo;
    if (!eq || formLecturaRapida.valor === '') return;

    await addEquipmentReading(eq.id, {
      fecha: new Date().toISOString().slice(0, 10),
      parametro: formLecturaRapida.parametro,
      valor: Number(formLecturaRapida.valor),
      unidad: formLecturaRapida.unidad
    });

    setFormLecturaRapida({ parametro: 'Horómetro de Operación', valor: '', unidad: 'Horas' });
    setModalAccionRapida({ abierto: false, tipoAccion: 'MENU', equipo: null });
    await cargarParqueTecnologico();
    mostrarAlerta(`Nueva lectura registrada en el historial de ${eq.nombre}.`);
  };

  const ejecutarCambioEstadoRapido = async (nuevoEstado) => {
    const eq = modalAccionRapida.equipo;
    if (!eq) return;
    await updateEquipment(eq.id, { estado: nuevoEstado, status: nuevoEstado });
    setModalAccionRapida({ abierto: false, tipoAccion: 'MENU', equipo: null });
    await cargarParqueTecnologico();
    mostrarAlerta(`Estado de ${eq.nombre} actualizado a "${nuevoEstado}".`);
  };

  const ejecutarLigarPlanRapido = async (nombrePlan) => {
    const eq = modalAccionRapida.equipo;
    if (!eq) return;
    await updateEquipment(eq.id, { planLigado: nombrePlan });
    setModalAccionRapida({ abierto: false, tipoAccion: 'MENU', equipo: null });
    await cargarParqueTecnologico();
    mostrarAlerta(
      nombrePlan === 'Sin plan ligado'
        ? `Plan preventivo desligado de ${eq.nombre}.`
        : `Plan "${nombrePlan}" ligado a ${eq.nombre}.`
    );
  };

  const ejecutarAsociarRepuesto = async (e) => {
    e.preventDefault();
    const eq = modalAccionRapida.equipo;
    if (!eq || !formRepuestoRapido.nombreRepuesto.trim()) return;

    const subtotal =
      (Number(formRepuestoRapido.cantidad) || 1) *
      (Number(formRepuestoRapido.costoUnitarioUSD) || 0);

    const repuestosPrevios = Array.isArray(eq.repuestosAsociados) ? eq.repuestosAsociados : [];
    const nuevoRepuesto = {
      fecha: new Date().toISOString().slice(0, 10),
      nombre: formRepuestoRapido.nombreRepuesto.trim(),
      cantidad: Number(formRepuestoRapido.cantidad) || 1,
      costoTotalUSD: subtotal
    };

    const nuevoCostoAcumulado = Number(eq.costoAcumuladoUSD || 0) + subtotal;

    await updateEquipment(eq.id, {
      repuestosAsociados: [nuevoRepuesto, ...repuestosPrevios],
      costoAcumuladoUSD: nuevoCostoAcumulado
    });

    setFormRepuestoRapido({ nombreRepuesto: '', cantidad: 1, costoUnitarioUSD: '' });
    setModalAccionRapida({ abierto: false, tipoAccion: 'MENU', equipo: null });
    await cargarParqueTecnologico();
    mostrarAlerta(`Repuesto asociado y costo acumulado actualizado (+$${subtotal.toFixed(2)} USD).`);
  };

  const exportarExcelEquipos = () => {
    const filas = equiposFiltradosTabla.map((e) => ({
      Codigo: e.codigo,
      Nombre_Activo: e.nombre,
      Marca: e.marca,
      Modelo: e.modelo,
      Serie: e.serie,
      Clasificacion_1: e.clasificacion1,
      Clasificacion_2: e.clasificacion2,
      Ubicacion: e.ubicacion,
      Estado: e.estado,
      Criticidad_NFPA99: e.criticidad,
      Plan_Ligado: e.planLigado,
      Costo_Acumulado_USD: Number(e.costoAcumuladoUSD || 0),
      Garantia: `${e.garantiaEstado || 'N/A'} (${e.garantiaVencimiento || ''})`,
      Enlace_QR_Campo: construirUrlQrActivo(e)
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(filas);
    XLSX.utils.book_append_sheet(wb, ws, 'Parque_Tecnologico_360');
    XLSX.writeFile(
      wb,
      `PARQUE_TECNOLOGICO_IGC_INTEGRA_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const imprimirSabanaEquiposPDF = () => {
    setModoImpresionPDF('SABANA_EQUIPOS');
    setTimeout(() => window.print(), 200);
  };

  const imprimirFichaEquipoIndividualPDF = () => {
    if (!equipoSeleccionado) {
      alert('Selecciona primero un equipo de la tabla.');
      return;
    }
    setModoImpresionPDF('FICHA_EQUIPO_360');
    setTimeout(() => window.print(), 200);
  };

  if (pestanaModulo === 'CENTRO_QR') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div
          className="no-print"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: '#0f172a',
            padding: '14px 20px',
            borderRadius: '12px',
            color: '#ffffff'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <QrCode size={20} color="#38bdf8" />
            <span style={{ fontWeight: '800', fontSize: '15px' }}>
              Módulo 3.2 — Centro Independiente de Impresión de Stickers QR (11×6 cm y 22×12 cm)
            </span>
          </div>
          <button
            onClick={() => setPestanaModulo('CATALOGO_360')}
            style={{
              padding: '8px 16px',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              fontWeight: '800',
              fontSize: '12px',
              cursor: 'pointer'
            }}
          >
            ← Volver al Parque Tecnológico 360° (Estilo MP)
          </button>
        </div>

        <LabelPrintCenter
          sedeActivaId={sedeActivaId}
          sedeActivaNombre={sedeActivaNombre}
          equipoPreseleccionado={equipoSeleccionado}
        />
      </div>
    );
  }

  const lecturasEquipo = Array.isArray(equipoSeleccionado?.lecturas)
    ? equipoSeleccionado.lecturas
    : [];
  const sumaValoresLecturas = lecturasEquipo.reduce(
    (acc, l) => acc + (Number(l.valor) || 0),
    0
  );
  const promedioLecturas =
    lecturasEquipo.length > 0
      ? (sumaValoresLecturas / lecturasEquipo.length).toFixed(2)
      : '0.00';

  const equipoPadreObj = equipoSeleccionado?.equipoPadreId
    ? equipos.find((x) => x.id === equipoSeleccionado.equipoPadreId)
    : null;
  const equiposHijosLista = equipoSeleccionado
    ? equipos.filter((x) => x.equipoPadreId === equipoSeleccionado.id)
    : [];

  const historialOTsEquipo = equipoSeleccionado
    ? ordenesTrabajo.filter(
        (ot) =>
          ot.equipoId === equipoSeleccionado.id ||
          (ot.equipoNombre &&
            ot.equipoNombre.toLowerCase() === equipoSeleccionado.nombre?.toLowerCase())
      )
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <style>{`
        @media print {
          @page {
            size: landscape;
            margin: 0mm;
          }
          body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print {
            display: none !important;
          }
          .only-print {
            display: block !important;
            padding: 12mm 14mm !important;
            background: #ffffff !important;
          }
        }
        .only-print {
          display: none;
        }
      `}</style>

      {/* SECCIÓN EXCLUSIVA DE IMPRESIÓN PDF LIMPIA */}
      <div className="only-print">
        <div
          style={{
            borderBottom: '3px solid #0f172a',
            paddingBottom: '12px',
            marginBottom: '16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <CorporateLogo height={52} />
            <div>
              <h1 style={{ margin: 0, fontSize: '18px', fontWeight: '900', color: '#0f172a' }}>
                IGC INTEGRA, C.A. • RIF: J-507899632
              </h1>
              <div style={{ fontSize: '12px', fontWeight: '800', color: '#0284c7' }}>
                {modoImpresionPDF === 'SABANA_EQUIPOS'
                  ? 'INVENTARIO MAESTRO DEL PARQUE TECNOLÓGICO Y ACTIVOS CLÍNICOS (NORMA NFPA 99)'
                  : `PASAPORTE Y FICHA TÉCNICA 360° DE ACTIVO — ${equipoSeleccionado?.codigo || ''}`}
              </div>
              <div style={{ fontSize: '11px', color: '#334155' }}>
                Presidente / CEO: Ing. Deivy Meléndez • Correo Oficial: deivy.melendez@igcintegra.com
              </div>
            </div>
          </div>

          <div style={{ textAlign: 'right', fontSize: '11px', color: '#334155' }}>
            <div>
              <strong>Sede:</strong> {sedeActivaNombre}
            </div>
            <div>
              <strong>Fecha:</strong> {new Date().toISOString().slice(0, 10)}
            </div>
            <div>
              <strong>Activos Auditados:</strong> {equiposFiltradosTabla.length}
            </div>
          </div>
        </div>

        {modoImpresionPDF === 'SABANA_EQUIPOS' && (
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '11px',
              border: '1px solid #cbd5e1'
            }}
          >
            <thead>
              <tr style={{ backgroundColor: '#0f172a', color: '#ffffff', textAlign: 'left' }}>
                <th style={thPrintStyle}>Código QR</th>
                <th style={thPrintStyle}>Nombre del Equipo / Activo</th>
                <th style={thPrintStyle}>Marca / Modelo / Serie</th>
                <th style={thPrintStyle}>Clasificación 1 y 2</th>
                <th style={thPrintStyle}>Localización Física</th>
                <th style={thPrintStyle}>Criticidad NFPA 99</th>
                <th style={thPrintStyle}>Plan Preventivo</th>
                <th style={thPrintStyle}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {equiposFiltradosTabla.map((eq, i) => (
                <tr
                  key={eq.id}
                  style={{
                    borderBottom: '1px solid #cbd5e1',
                    backgroundColor: i % 2 === 0 ? '#ffffff' : '#f8fafc'
                  }}
                >
                  <td style={{ ...tdPrintStyle, fontWeight: '900', color: '#0369a1' }}>
                    {eq.codigo}
                  </td>
                  <td style={{ ...tdPrintStyle, fontWeight: '800' }}>{eq.nombre}</td>
                  <td style={tdPrintStyle}>
                    {eq.marca} • {eq.modelo} ({eq.serie || 'S/N'})
                  </td>
                  <td style={tdPrintStyle}>
                    <div>{eq.clasificacion1}</div>
                    <div style={{ fontSize: '9.5px', color: '#64748b' }}>{eq.clasificacion2}</div>
                  </td>
                  <td style={tdPrintStyle}>{eq.ubicacion}</td>
                  <td style={{ ...tdPrintStyle, fontWeight: '700' }}>{eq.criticidad}</td>
                  <td style={tdPrintStyle}>{eq.planLigado || 'Sin plan'}</td>
                  <td style={{ ...tdPrintStyle, fontWeight: '800' }}>{eq.estado}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {modoImpresionPDF === 'FICHA_EQUIPO_360' && equipoSeleccionado && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                border: '1px solid #94a3b8',
                padding: '12px 16px',
                borderRadius: '8px',
                backgroundColor: '#f8fafc'
              }}
            >
              <div>
                <div style={{ fontSize: '15px', fontWeight: '900', color: '#0f172a' }}>
                  {equipoSeleccionado.codigo} — {equipoSeleccionado.nombre}
                </div>
                <div style={{ fontSize: '12px', color: '#334155', marginTop: '4px' }}>
                  <strong>Marca / Modelo / Serie:</strong> {equipoSeleccionado.marca} |{' '}
                  {equipoSeleccionado.modelo} | S/N: {equipoSeleccionado.serie || 'N/A'}
                </div>
                <div style={{ fontSize: '12px', color: '#0369a1', fontWeight: '700', marginTop: '2px' }}>
                  <strong>Doble Clasificación MP:</strong> {equipoSeleccionado.clasificacion1} ▸{' '}
                  {equipoSeleccionado.clasificacion2}
                </div>
                <div style={{ fontSize: '10px', color: '#475569', marginTop: '4px' }}>
                  <strong>Enlace Directo QR:</strong> {construirUrlQrActivo(equipoSeleccionado)}
                </div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <QRCodeSVG
                  value={construirUrlQrActivo(equipoSeleccionado)}
                  size={80}
                  level="M"
                />
                <div style={{ fontSize: '8.5px', fontWeight: '900', color: '#0f172a', marginTop: '3px' }}>
                  ESCANEAR EN CAMPO
                </div>
              </div>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px' }}>
              <tbody>
                <tr>
                  <td style={cellLabelPrint}>Estado Operativo Actual</td>
                  <td style={{ ...cellValuePrint, fontWeight: '800' }}>
                    {equipoSeleccionado.estado}
                  </td>
                  <td style={cellLabelPrint}>Criticidad Norma NFPA 99</td>
                  <td style={{ ...cellValuePrint, fontWeight: '800', color: '#991b1b' }}>
                    {equipoSeleccionado.criticidad}
                  </td>
                </tr>
                <tr>
                  <td style={cellLabelPrint}>Localización / Ubicación</td>
                  <td style={cellValuePrint}>{equipoSeleccionado.ubicacion}</td>
                  <td style={cellLabelPrint}>Coordenadas / Planta Ref.</td>
                  <td style={cellValuePrint}>
                    {equipoSeleccionado.plantaReferencia || 'Sede Principal'}
                  </td>
                </tr>
                <tr>
                  <td style={cellLabelPrint}>Plan Preventivo Ligado</td>
                  <td style={{ ...cellValuePrint, fontWeight: '700', color: '#0f766e' }}>
                    {equipoSeleccionado.planLigado || 'Sin plan'}
                  </td>
                  <td style={cellLabelPrint}>Proveedor / Fabricante</td>
                  <td style={cellValuePrint}>{equipoSeleccionado.proveedor || 'N/A'}</td>
                </tr>
                <tr>
                  <td style={cellLabelPrint}>Potencia / Capacidad</td>
                  <td style={cellValuePrint}>
                    {equipoSeleccionado.especificaciones?.potencia || 'Estándar'}
                  </td>
                  <td style={cellLabelPrint}>Alimentación Eléctrica</td>
                  <td style={cellValuePrint}>
                    {equipoSeleccionado.especificaciones?.voltaje || '220V / 60Hz'}
                  </td>
                </tr>
                <tr>
                  <td style={cellLabelPrint}>Presión / Régimen Trabajo</td>
                  <td style={cellValuePrint}>
                    {equipoSeleccionado.especificaciones?.presionTrabajo || 'Nominal'}
                  </td>
                  <td style={cellLabelPrint}>Costo Acumulado Mtto.</td>
                  <td style={{ ...cellValuePrint, fontWeight: '800' }}>
                    ${Number(equipoSeleccionado.costoAcumuladoUSD || 0).toFixed(2)} USD
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CABECERA PRINCIPAL DEL MÓDULO 3 */}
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
              MÓDULO 3 • PARQUE TECNOLÓGICO 360° (ESTILO MP SOFTWARE)
            </span>
            <span style={{ fontSize: '12px', color: '#93c5fd', fontWeight: '600' }}>
              deivy.melendez@igcintegra.com
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>
            Gestión de Activos, Doble Clasificación, 9 Bloques MP y Stickers QR
          </h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: '#cbd5e1' }}>
            Haz clic en los KPIs superiores para filtrar los equipos o abre el Submenú de Acciones Rápidas en 1 clic
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={abrirModalNuevoEquipo}
            style={{
              padding: '10px 14px',
              backgroundColor: '#10b981',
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
            <Plus size={16} /> + Registrar Nuevo Equipo
          </button>

          <button
            onClick={() => setPestanaModulo('CENTRO_QR')}
            style={{
              padding: '10px 14px',
              backgroundColor: '#38bdf8',
              color: '#0f172a',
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
            <QrCode size={16} /> Centro de Etiquetas QR (11×6 cm / 22×12 cm)
          </button>

          <button
            onClick={imprimirSabanaEquiposPDF}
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
            <Printer size={15} color="#0284c7" /> PDF Inventario General
          </button>

          <button
            onClick={imprimirFichaEquipoIndividualPDF}
            style={{
              padding: '10px 14px',
              backgroundColor: '#f59e0b',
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
            <FileText size={15} /> PDF Ficha 360° Individual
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

      {/* 1. TARJETAS KPI INTERACTIVAS DE EQUIPOS */}
      <div
        className="no-print"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '14px'
        }}
      >
        {[
          {
            id: 'TODOS',
            titulo: 'Total Activos Censados',
            cantidad: equiposSede.length,
            sub: 'Clic para mostrar todo el parque',
            color: '#0284c7',
            bg: '#e0f2fe',
            icono: Cpu
          },
          {
            id: 'EN_SERVICIO',
            titulo: 'Equipos En Servicio',
            cantidad: listaEnServicio.length,
            sub: '100% operativos en planta',
            color: '#059669',
            bg: '#dcfce7',
            icono: CheckCircle2
          },
          {
            id: 'AFECTADOS',
            titulo: 'Equipos Afectados / En Falla',
            cantidad: listaAfectados.length,
            sub: 'En falla, mantenimiento o paro',
            color: '#dc2626',
            bg: '#fee2e2',
            icono: AlertTriangle
          },
          {
            id: 'PRIORITARIOS',
            titulo: 'Prioritarios / NFPA 99 Cat 1',
            cantidad: listaPrioritarios.length,
            sub: 'Soporte vital y cuidados críticos',
            color: '#d97706',
            bg: '#fef3c7',
            icono: ShieldAlert
          }
        ].map((k) => {
          const Icono = k.icono;
          const activo = filtroKpiActivo === k.id;
          return (
            <div
              key={k.id}
              onClick={() => setFiltroKpiActivo(k.id)}
              style={{
                backgroundColor: activo ? k.bg : '#ffffff',
                borderRadius: '12px',
                padding: '14px 18px',
                borderLeft: `5px solid ${k.color}`,
                borderTop: activo ? `2px solid ${k.color}` : '1px solid #cbd5e1',
                borderRight: activo ? `2px solid ${k.color}` : '1px solid #cbd5e1',
                borderBottom: activo ? `2px solid ${k.color}` : '1px solid #cbd5e1',
                cursor: 'pointer',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                boxShadow: '0 2px 5px rgba(0,0,0,0.04)'
              }}
            >
              <div>
                <div style={{ fontSize: '11.5px', fontWeight: '800', color: '#334155' }}>
                  {k.titulo}
                </div>
                <div style={{ fontSize: '24px', fontWeight: '900', color: '#0f172a', margin: '2px 0' }}>
                  {k.cantidad}
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>
                  {k.sub}
                </div>
              </div>
              <div
                style={{
                  backgroundColor: k.bg,
                  color: k.color,
                  padding: '10px',
                  borderRadius: '10px'
                }}
              >
                <Icono size={22} />
              </div>
            </div>
          );
        })}
      </div>

      {/* CUERPO PRINCIPAL: TABLA DE EQUIPOS + PANEL DESPLEGABLE 9 BLOQUES MP */}
      <div
        className="no-print"
        style={{
          display: 'grid',
          gridTemplateColumns: panelLateralVisible
            ? 'minmax(540px, 1.45fr) minmax(380px, 1fr)'
            : '1fr',
          gap: '18px',
          alignItems: 'start'
        }}
      >
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            border: '1px solid #cbd5e1',
            overflow: 'hidden',
            boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)'
          }}
        >
          <div
            style={{
              padding: '12px 16px',
              backgroundColor: '#f8fafc',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px'
            }}
          >
            <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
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
                placeholder="Buscar por código, equipo, marca, serie o clasificación..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 34px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '12.5px',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            <select
              value={filtroClasificacion1}
              onChange={(e) => setFiltroClasificacion1(e.target.value)}
              style={{
                padding: '8px 10px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '12px',
                fontWeight: '700',
                backgroundColor: '#ffffff'
              }}
            >
              <option value="TODAS">Todas las Clasificaciones 1</option>
              {listaClasif1.map((c, idx) => (
                <option key={idx} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <button
              onClick={exportarExcelEquipos}
              style={{
                padding: '8px 12px',
                backgroundColor: '#059669',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontSize: '11.5px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              <FileSpreadsheet size={14} /> Excel
            </button>

            <button
              onClick={() => setPanelLateralVisible(!panelLateralVisible)}
              style={{
                padding: '8px 12px',
                backgroundColor: '#0f172a',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontSize: '11.5px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              {panelLateralVisible ? (
                <>
                  <PanelRightClose size={14} /> Ocultar Panel MP
                </>
              ) : (
                <>
                  <PanelRightOpen size={14} /> Ver Panel 9 Bloques MP
                </>
              )}
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                  <th style={thStyle}>Código / Activo</th>
                  <th style={thStyle}>Doble Clasificación (1 y 2)</th>
                  <th style={thStyle}>Localización / Plan</th>
                  <th style={thStyle}>Estado / NFPA 99</th>
                  <th style={thStyle}>Acciones Rápidas (1 Clic)</th>
                </tr>
              </thead>
              <tbody>
                {cargando ? (
                  <tr>
                    <td colSpan={5} style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                      Cargando Parque Tecnológico...
                    </td>
                  </tr>
                ) : equiposFiltradosTabla.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                      No hay equipos registrados que coincidan con el filtro seleccionado (En 0).
                    </td>
                  </tr>
                ) : (
                  equiposFiltradosTabla.map((eq) => {
                    const seleccionado = equipoSeleccionado?.id === eq.id;
                    const enFalla = ['En Falla', 'Fuera de Servicio'].includes(eq.estado);

                    return (
                      <tr
                        key={eq.id}
                        onClick={() => {
                          setEquipoSeleccionado(eq);
                          setPanelLateralVisible(true);
                        }}
                        style={{
                          borderBottom: '1px solid #e2e8f0',
                          backgroundColor: seleccionado ? '#e0f2fe' : '#ffffff',
                          cursor: 'pointer'
                        }}
                      >
                        <td style={tdStyle}>
                          <div style={{ fontWeight: '900', color: '#0369a1', fontFamily: 'monospace' }}>
                            {eq.codigo}
                          </div>
                          <div style={{ fontWeight: '800', color: '#0f172a', fontSize: '12.5px' }}>
                            {eq.nombre}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>
                            {eq.marca} • Mod: {eq.modelo}
                          </div>
                        </td>

                        <td style={tdStyle}>
                          <div style={{ fontWeight: '700', color: '#1e293b', fontSize: '11.5px' }}>
                            1. {eq.clasificacion1 || 'General'}
                          </div>
                          <div style={{ fontSize: '11px', color: '#0284c7', fontWeight: '600' }}>
                            2. {eq.clasificacion2 || 'Subfamilia'}
                          </div>
                        </td>

                        <td style={tdStyle}>
                          <div style={{ fontWeight: '600', color: '#334155', fontSize: '11.5px' }}>
                            📍 {eq.ubicacion}
                          </div>
                          <div style={{ fontSize: '11px', color: '#0f766e', fontWeight: '700' }}>
                            🛡️ {eq.planLigado || 'Sin plan'}
                          </div>
                        </td>

                        <td style={tdStyle}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 8px',
                              borderRadius: '999px',
                              fontSize: '10.5px',
                              fontWeight: '800',
                              backgroundColor: enFalla ? '#fee2e2' : '#dcfce7',
                              color: enFalla ? '#991b1b' : '#166534'
                            }}
                          >
                            {eq.estado}
                          </span>
                          <div style={{ fontSize: '10.5px', color: '#475569', marginTop: '3px' }}>
                            {eq.criticidad}
                          </div>
                        </td>

                        <td style={tdStyle} onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                            <button
                              onClick={() => abrirSubmenuAcciones(eq, 'MENU')}
                              style={{
                                padding: '6px 10px',
                                backgroundColor: '#0f172a',
                                color: '#38bdf8',
                                border: 'none',
                                borderRadius: '6px',
                                fontSize: '11px',
                                fontWeight: '800',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                            >
                              <Zap size={13} /> Acciones MP
                            </button>

                            <button
                              onClick={() => abrirModalEditarEquipo(eq)}
                              style={btnIconAction('#e0f2fe', '#0369a1')}
                            >
                              <Edit3 size={13} />
                            </button>

                            <button
                              onClick={() => eliminarActivo(eq)}
                              style={btnIconAction('#fee2e2', '#991b1b')}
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

        {/* COLUMNA DERECHA: PANEL DE INFORMACIÓN DESPLEGABLE CON LOS 9 BLOQUES DE MP */}
        {panelLateralVisible && (
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              border: '1px solid #cbd5e1',
              overflow: 'hidden',
              boxShadow: '0 4px 12px rgba(0,0,0,0.06)'
            }}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                color: '#ffffff',
                padding: '16px 18px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <span style={{ fontSize: '10px', color: '#38bdf8', fontWeight: '800' }}>
                  PANEL DE INFORMACIÓN 360° • 9 BLOQUES DE CONTROL MP
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '15px', fontWeight: '800' }}>
                  {equipoSeleccionado
                    ? `${equipoSeleccionado.codigo} — ${equipoSeleccionado.nombre}`
                    : 'Selecciona un activo'}
                </h3>
              </div>

              {equipoSeleccionado && (
                <button
                  onClick={() => abrirSubmenuAcciones(equipoSeleccionado, 'MENU')}
                  style={{
                    padding: '7px 11px',
                    backgroundColor: '#38bdf8',
                    color: '#0f172a',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '11px',
                    fontWeight: '900',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Zap size={13} /> Acciones 1-Clic
                </button>
              )}
            </div>

            {equipoSeleccionado ? (
              <div style={{ maxHeight: '75vh', overflowY: 'auto', padding: '12px' }}>
                {/* TARJETA DE VINCULACIÓN QR DIRECTA CON LA APP MÓVIL */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    padding: '10px 12px',
                    marginBottom: '10px',
                    backgroundColor: '#f0f9ff',
                    border: '1.5px solid #38bdf8',
                    borderRadius: '10px'
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '11px', fontWeight: '900', color: '#0369a1' }}>
                      📲 QR VINCULADO A LA APP MÓVIL DE CAMPO
                    </div>
                    <div
                      style={{
                        fontSize: '10px',
                        color: '#475569',
                        marginTop: '2px',
                        wordBreak: 'break-all'
                      }}
                    >
                      {construirUrlQrActivo(equipoSeleccionado)}
                    </div>
                    <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(construirUrlQrActivo(equipoSeleccionado));
                          mostrarAlerta(`Enlace QR de ${equipoSeleccionado.codigo} copiado al portapapeles.`);
                        }}
                        style={{
                          padding: '4px 8px',
                          backgroundColor: '#0284c7',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '6px',
                          fontSize: '10.5px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        Copiar Enlace QR
                      </button>
                      <button
                        type="button"
                        onClick={() => setPestanaModulo('CENTRO_QR')}
                        style={{
                          padding: '4px 8px',
                          backgroundColor: '#0f172a',
                          color: '#38bdf8',
                          border: 'none',
                          borderRadius: '6px',
                          fontSize: '10.5px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        Imprimir Sticker 11×6 / 22×12 cm
                      </button>
                    </div>
                  </div>
                  <div
                    style={{
                      backgroundColor: '#ffffff',
                      padding: '6px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      flexShrink: 0
                    }}
                  >
                    <QRCodeSVG
                      value={construirUrlQrActivo(equipoSeleccionado)}
                      size={64}
                      level="M"
                    />
                  </div>
                </div>

                <BloqueDesplegableMP
                  numero="1"
                  titulo="Datos Generales y Relevancia Operativa"
                  abierto={bloquesAbiertos.b1_generales}
                  onToggle={() => toggleBloqueMP('b1_generales')}
                >
                  <div style={grid2ColStyle}>
                    <div>
                      <span style={lblMP}>Estado Actual:</span>
                      <div style={valMP}>{equipoSeleccionado.estado}</div>
                    </div>
                    <div>
                      <span style={lblMP}>Relevancia / NFPA 99:</span>
                      <div style={{ ...valMP, color: '#991b1b' }}>{equipoSeleccionado.criticidad}</div>
                    </div>
                    <div>
                      <span style={lblMP}>Clasificación 1:</span>
                      <div style={valMP}>{equipoSeleccionado.clasificacion1}</div>
                    </div>
                    <div>
                      <span style={lblMP}>Clasificación 2:</span>
                      <div style={valMP}>{equipoSeleccionado.clasificacion2}</div>
                    </div>
                    <div>
                      <span style={lblMP}>Proveedor / Fabricante:</span>
                      <div style={valMP}>{equipoSeleccionado.proveedor || 'No registrado'}</div>
                    </div>
                    <div>
                      <span style={lblMP}>Plan Preventivo Ligado:</span>
                      <div style={{ ...valMP, color: '#0f766e' }}>
                        {equipoSeleccionado.planLigado || 'Sin plan'}
                      </div>
                    </div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <span style={lblMP}>Próxima OT Programada:</span>
                      <div style={valMP}>{equipoSeleccionado.proximaOT || 'Por programar'}</div>
                    </div>
                  </div>
                </BloqueDesplegableMP>

                <BloqueDesplegableMP
                  numero="2"
                  titulo="Ubicación Geográfica y Planta"
                  abierto={bloquesAbiertos.b2_geografica}
                  onToggle={() => toggleBloqueMP('b2_geografica')}
                >
                  <div style={{ fontSize: '12px', color: '#0f172a' }}>
                    <div>
                      <strong>Localización en Árbol:</strong> {equipoSeleccionado.ubicacion}
                    </div>
                    <div style={{ marginTop: '4px', color: '#475569' }}>
                      <strong>Planta / Coordenadas / Referencia:</strong>{' '}
                      {equipoSeleccionado.plantaReferencia || 'Planta Principal'}
                    </div>
                  </div>
                </BloqueDesplegableMP>

                <BloqueDesplegableMP
                  numero="3"
                  titulo="Equipos Relacionados (Jerarquía Padre-Hijo)"
                  abierto={bloquesAbiertos.b3_relacionados}
                  onToggle={() => toggleBloqueMP('b3_relacionados')}
                >
                  <div style={{ fontSize: '12px' }}>
                    <div style={{ marginBottom: '6px' }}>
                      <strong>Equipo Padre (Alimentador):</strong>{' '}
                      {equipoPadreObj ? (
                        <span style={{ color: '#0284c7', fontWeight: '700' }}>
                          {equipoPadreObj.codigo} — {equipoPadreObj.nombre}
                        </span>
                      ) : (
                        'Ninguno (Activo Principal Independiente)'
                      )}
                    </div>
                    <div>
                      <strong>Equipos Hijos Dependientes ({equiposHijosLista.length}):</strong>
                      {equiposHijosLista.length === 0 ? (
                        <div style={{ color: '#64748b', marginTop: '2px' }}>
                          Sin sub-equipos dependientes registrados.
                        </div>
                      ) : (
                        <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
                          {equiposHijosLista.map((h) => (
                            <li key={h.id} style={{ fontWeight: '700', color: '#0f172a' }}>
                              {h.codigo} — {h.nombre}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </BloqueDesplegableMP>

                <BloqueDesplegableMP
                  numero="4"
                  titulo="Últimas Lecturas y Mediciones (Acumulado y Promedio)"
                  abierto={bloquesAbiertos.b4_lecturas}
                  onToggle={() => toggleBloqueMP('b4_lecturas')}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      backgroundColor: '#f0f9ff',
                      padding: '8px 10px',
                      borderRadius: '6px',
                      marginBottom: '8px',
                      fontSize: '11.5px',
                      fontWeight: '800',
                      color: '#0369a1'
                    }}
                  >
                    <span>Registros: {lecturasEquipo.length}</span>
                    <span>Acumulado: {sumaValoresLecturas.toLocaleString()}</span>
                    <span>Promedio: {promedioLecturas}</span>
                  </div>

                  {lecturasEquipo.length === 0 ? (
                    <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                      No hay lecturas registradas.
                    </div>
                  ) : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                          <th style={{ padding: '5px' }}>Fecha</th>
                          <th style={{ padding: '5px' }}>Parámetro</th>
                          <th style={{ padding: '5px' }}>Valor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lecturasEquipo.slice(0, 6).map((l, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                            <td style={{ padding: '5px' }}>{l.fecha}</td>
                            <td style={{ padding: '5px', fontWeight: '600' }}>{l.parametro}</td>
                            <td style={{ padding: '5px', fontWeight: '800', color: '#0284c7' }}>
                              {l.valor} {l.unidad}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}

                  <button
                    onClick={() => abrirSubmenuAcciones(equipoSeleccionado, 'LECTURA')}
                    style={{
                      marginTop: '8px',
                      width: '100%',
                      padding: '6px',
                      backgroundColor: '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '11px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    + Registrar Nueva Lectura (Horómetro / PSI / °C / Pa)
                  </button>
                </BloqueDesplegableMP>

                <BloqueDesplegableMP
                  numero="5"
                  titulo="Especificaciones Técnicas Dinámicas"
                  abierto={bloquesAbiertos.b5_especificaciones}
                  onToggle={() => toggleBloqueMP('b5_especificaciones')}
                >
                  <div style={grid2ColStyle}>
                    <div>
                      <span style={lblMP}>Potencia / Capacidad:</span>
                      <div style={valMP}>
                        {equipoSeleccionado.especificaciones?.potencia || 'No especificada'}
                      </div>
                    </div>
                    <div>
                      <span style={lblMP}>Voltaje / Fases:</span>
                      <div style={valMP}>
                        {equipoSeleccionado.especificaciones?.voltaje || '220V / 60Hz'}
                      </div>
                    </div>
                    <div>
                      <span style={lblMP}>Presión de Trabajo:</span>
                      <div style={valMP}>
                        {equipoSeleccionado.especificaciones?.presionTrabajo || 'Nominal'}
                      </div>
                    </div>
                    <div>
                      <span style={lblMP}>Refrigerante / Fluido:</span>
                      <div style={valMP}>
                        {equipoSeleccionado.especificaciones?.refrigerante || 'N/A'}
                      </div>
                    </div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <span style={lblMP}>Caudal / Flujo Nominal:</span>
                      <div style={valMP}>
                        {equipoSeleccionado.especificaciones?.caudal || 'Estándar'}
                      </div>
                    </div>
                    {Array.isArray(equipoSeleccionado.especificacionesExtra) &&
                      equipoSeleccionado.especificacionesExtra.map((sp, i) => (
                        <div key={i}>
                          <span style={lblMP}>{sp.clave || 'Parámetro'}:</span>
                          <div style={valMP}>{sp.valor || 'N/A'}</div>
                        </div>
                      ))}
                  </div>
                </BloqueDesplegableMP>

                <BloqueDesplegableMP
                  numero="6"
                  titulo="Costos Acumulados y Repuestos Asociados"
                  abierto={bloquesAbiertos.b6_costos_repuestos}
                  onToggle={() => toggleBloqueMP('b6_costos_repuestos')}
                >
                  <div
                    style={{
                      fontSize: '14px',
                      fontWeight: '900',
                      color: '#ea580c',
                      marginBottom: '6px'
                    }}
                  >
                    Costo Histórico Acumulado: $
                    {Number(equipoSeleccionado.costoAcumuladoUSD || 0).toFixed(2)} USD
                  </div>
                  {Array.isArray(equipoSeleccionado.repuestosAsociados) &&
                  equipoSeleccionado.repuestosAsociados.length > 0 ? (
                    <ul style={{ margin: '0 0 8px 16px', padding: 0, fontSize: '11.5px' }}>
                      {equipoSeleccionado.repuestosAsociados.map((r, i) => (
                        <li key={i}>
                          {r.fecha}: <strong>{r.nombre}</strong> (Cant: {r.cantidad}) — $
                          {Number(r.costoTotalUSD || 0).toFixed(2)}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div style={{ fontSize: '11.5px', color: '#64748b', marginBottom: '6px' }}>
                      Sin repuestos adicionales cargados directamente.
                    </div>
                  )}
                  <button
                    onClick={() => abrirSubmenuAcciones(equipoSeleccionado, 'REPUESTO')}
                    style={{
                      width: '100%',
                      padding: '6px',
                      backgroundColor: '#ea580c',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '11px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    + Asociar Repuesto / Imputar Costo
                  </button>
                </BloqueDesplegableMP>

                <BloqueDesplegableMP
                  numero="7"
                  titulo="Control de Garantías (Vigentes / Vencidas)"
                  abierto={bloquesAbiertos.b7_garantias}
                  onToggle={() => toggleBloqueMP('b7_garantias')}
                >
                  <div style={grid2ColStyle}>
                    <div>
                      <span style={lblMP}>Estado de Garantía:</span>
                      <div
                        style={{
                          ...valMP,
                          color:
                            equipoSeleccionado.garantiaEstado === 'Vigente'
                              ? '#059669'
                              : '#dc2626'
                        }}
                      >
                        {equipoSeleccionado.garantiaEstado || 'Vigente'}
                      </div>
                    </div>
                    <div>
                      <span style={lblMP}>Fecha de Vencimiento:</span>
                      <div style={valMP}>{equipoSeleccionado.garantiaVencimiento || 'N/A'}</div>
                    </div>
                  </div>
                </BloqueDesplegableMP>

                <BloqueDesplegableMP
                  numero="8"
                  titulo="Notas Técnicas y Manuales PDF / Google Drive"
                  abierto={bloquesAbiertos.b8_notas_manuales}
                  onToggle={() => toggleBloqueMP('b8_notas_manuales')}
                >
                  <div style={{ fontSize: '12px', color: '#334155', marginBottom: '8px' }}>
                    {equipoSeleccionado.notasTecnicas || 'Sin notas adicionales.'}
                  </div>
                  {equipoSeleccionado.manualUrl && (
                    <a
                      href={equipoSeleccionado.manualUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 10px',
                        backgroundColor: '#f1f5f9',
                        color: '#0284c7',
                        borderRadius: '6px',
                        fontSize: '11.5px',
                        fontWeight: '700',
                        textDecoration: 'none'
                      }}
                    >
                      <ExternalLink size={13} /> Abrir Manual de Servicio / Dossier en la Nube
                    </a>
                  )}
                </BloqueDesplegableMP>

                <BloqueDesplegableMP
                  numero="9"
                  titulo={`Historial de OTs del Activo (${historialOTsEquipo.length})`}
                  abierto={bloquesAbiertos.b9_historial_ots}
                  onToggle={() => toggleBloqueMP('b9_historial_ots')}
                >
                  {historialOTsEquipo.length === 0 ? (
                    <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                      No hay OTs registradas para este equipo.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {historialOTsEquipo.map((ot) => (
                        <div
                          key={ot.id}
                          style={{
                            padding: '7px 9px',
                            backgroundColor: '#ffffff',
                            border: '1px solid #cbd5e1',
                            borderRadius: '6px',
                            fontSize: '11px'
                          }}
                        >
                          <div style={{ fontWeight: '800', color: '#0f172a' }}>
                            {ot.folio || ot.id} — {ot.titulo}
                          </div>
                          <div style={{ color: '#0369a1', fontWeight: '700', marginTop: '2px' }}>
                            👷 Técnico: {ot.tecnicoAsignado || ot.responsable || 'Plantel Técnico'}
                          </div>
                          <div style={{ color: '#64748b', marginTop: '2px' }}>
                            Fecha: {ot.fechaProgramada || '2026'} | Estado:{' '}
                            <strong>{ot.estado}</strong> | Prioridad: {ot.prioridad || 'Alta'}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </BloqueDesplegableMP>
              </div>
            ) : (
              <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                Haz clic en cualquier equipo para desplegar sus 9 bloques de control MP.
              </div>
            )}
          </div>
        )}
      </div>

      {/* ========================================================================
          MODAL SUBMENÚ DE ACCIONES RÁPIDAS EN 1 CLIC (CON CREACIÓN DE OT SECUENCIAL)
         ======================================================================== */}
      {modalAccionRapida.abierto && modalAccionRapida.equipo && (
        <div style={modalOverlayStyle} className="no-print">
          <div style={{ ...modalCardStyle, maxWidth: '560px' }}>
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <span style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '800' }}>
                  SUBMENÚ DE ACCIONES RÁPIDAS EN 1 CLIC (ESTILO MP)
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '15.5px', fontWeight: '800' }}>
                  {modalAccionRapida.equipo.codigo} — {modalAccionRapida.equipo.nombre}
                </h3>
              </div>
              <button
                onClick={() =>
                  setModalAccionRapida({ abierto: false, tipoAccion: 'MENU', equipo: null })
                }
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  border: 'none',
                  color: '#ffffff',
                  padding: '6px',
                  borderRadius: '6px',
                  cursor: 'pointer'
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '20px' }}>
              {modalAccionRapida.tipoAccion === 'MENU' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <button
                    onClick={() =>
                      setModalAccionRapida({ ...modalAccionRapida, tipoAccion: 'CREAR_OT' })
                    }
                    style={btnQuickMenuStyle('#0284c7')}
                  >
                    <Wrench size={16} /> 1. Crear Orden de Trabajo (OT)
                  </button>

                  <button
                    onClick={() =>
                      setModalAccionRapida({ ...modalAccionRapida, tipoAccion: 'LIGAR_PLAN' })
                    }
                    style={btnQuickMenuStyle('#0f766e')}
                  >
                    <Layers size={16} /> 2. Ligar / Desligar Plan Preventivo
                  </button>

                  <button
                    onClick={() =>
                      setModalAccionRapida({ ...modalAccionRapida, tipoAccion: 'LECTURA' })
                    }
                    style={btnQuickMenuStyle('#4f46e5')}
                  >
                    <Gauge size={16} /> 3. Registrar Lectura / Horómetro
                  </button>

                  <button
                    onClick={() =>
                      setModalAccionRapida({ ...modalAccionRapida, tipoAccion: 'ESTADO' })
                    }
                    style={btnQuickMenuStyle('#d97706')}
                  >
                    <RefreshCw size={16} /> 4. Cambiar Estado Operativo
                  </button>

                  <button
                    onClick={() =>
                      setModalAccionRapida({ ...modalAccionRapida, tipoAccion: 'REPUESTO' })
                    }
                    style={btnQuickMenuStyle('#ea580c')}
                  >
                    <Plus size={16} /> 5. Asociar Repuesto / Costo
                  </button>

                  <button
                    onClick={() => {
                      setModalAccionRapida({ abierto: false, tipoAccion: 'MENU', equipo: null });
                      abrirModalEditarEquipo(modalAccionRapida.equipo);
                    }}
                    style={btnQuickMenuStyle('#059669')}
                  >
                    <ShieldAlert size={16} /> 6. Actualizar Garantía / Ficha
                  </button>

                  <button
                    onClick={() => {
                      setModalAccionRapida({ abierto: false, tipoAccion: 'MENU', equipo: null });
                      imprimirFichaEquipoIndividualPDF();
                    }}
                    style={{ ...btnQuickMenuStyle('#0f172a'), gridColumn: '1 / -1' }}
                  >
                    <Printer size={16} /> 7. Imprimir Pasaporte y Ficha Técnica 360° en PDF
                  </button>
                </div>
              )}

              {/* VISTA RÁPIDA: CREAR OT CON TÉCNICO ASIGNADO, PRIORIDAD Y FECHA */}
              {modalAccionRapida.tipoAccion === 'CREAR_OT' && (
                <form onSubmit={ejecutarCrearOTRapida}>
                  <div style={{ marginBottom: '12px' }}>
                    <label style={labelFormStyle}>Falla Reportada o Actividad a Ejecutar *</label>
                    <input
                      type="text"
                      required
                      placeholder="Ej: Caída de presión en succión / Mantenimiento preventivo..."
                      value={formOTRapida.titulo}
                      onChange={(e) =>
                        setFormOTRapida({ ...formOTRapida, titulo: e.target.value })
                      }
                      style={inputFormStyle}
                    />
                  </div>

                  <div style={{ marginBottom: '12px' }}>
                    <label style={labelFormStyle}>Técnico / Especialista Asignado *</label>
                    <select
                      required
                      value={formOTRapida.tecnicoAsignado}
                      onChange={(e) =>
                        setFormOTRapida({ ...formOTRapida, tecnicoAsignado: e.target.value })
                      }
                      style={inputFormStyle}
                    >
                      {listaTecnicos.map((tec, idx) => (
                        <option key={idx} value={tec}>
                          👷 {tec}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr 1fr',
                      gap: '10px',
                      marginBottom: '16px'
                    }}
                  >
                    <div>
                      <label style={labelFormStyle}>Tipo de OT *</label>
                      <select
                        value={formOTRapida.tipo}
                        onChange={(e) =>
                          setFormOTRapida({ ...formOTRapida, tipo: e.target.value })
                        }
                        style={inputFormStyle}
                      >
                        <option value="Correctivo Emergencia">Correctivo Emergencia</option>
                        <option value="Preventivo Programado">Preventivo Programado</option>
                        <option value="Calibración / Certificación NFPA 99">
                          Certificación NFPA 99
                        </option>
                      </select>
                    </div>

                    <div>
                      <label style={labelFormStyle}>Prioridad Operativa *</label>
                      <select
                        value={formOTRapida.prioridad}
                        onChange={(e) =>
                          setFormOTRapida({ ...formOTRapida, prioridad: e.target.value })
                        }
                        style={inputFormStyle}
                      >
                        <option value="Crítica NFPA 99">🔴 Crítica NFPA 99</option>
                        <option value="Alta">🟠 Alta Prioridad</option>
                        <option value="Media">🔵 Media / Programada</option>
                        <option value="Baja">🟢 Baja / Rutinaria</option>
                      </select>
                    </div>

                    <div>
                      <label style={labelFormStyle}>Fecha Programada *</label>
                      <input
                        type="date"
                        required
                        value={formOTRapida.fechaProgramada}
                        onChange={(e) =>
                          setFormOTRapida({
                            ...formOTRapida,
                            fechaProgramada: e.target.value
                          })
                        }
                        style={inputFormStyle}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() =>
                        setModalAccionRapida({ ...modalAccionRapida, tipoAccion: 'MENU' })
                      }
                      style={btnBackStyle}
                    >
                      ← Volver
                    </button>
                    <button type="submit" style={btnConfirmStyle('#0284c7')}>
                      Generar OT y Asignar Técnico
                    </button>
                  </div>
                </form>
              )}

              {modalAccionRapida.tipoAccion === 'LIGAR_PLAN' && (
                <div>
                  <p style={{ marginTop: 0, fontSize: '12.5px', color: '#334155' }}>
                    Selecciona el Plan Preventivo Maestro que deseas ligar a este activo:
                  </p>
                  <div style={{ display: 'grid', gap: '8px', marginBottom: '14px' }}>
                    {planesPreventivos.length === 0 ? (
                      <div style={{ fontSize: '12px', color: '#64748b', padding: '10px', backgroundColor: '#f8fafc', borderRadius: '8px' }}>
                        No hay planes preventivos creados en el Módulo 5.
                      </div>
                    ) : (
                      planesPreventivos.map((pl) => (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => ejecutarLigarPlanRapido(`${pl.codigo} - ${pl.nombre}`)}
                          style={{
                            padding: '10px 12px',
                            backgroundColor: '#f0fdf4',
                            border: '1px solid #86efac',
                            borderRadius: '8px',
                            textAlign: 'left',
                            fontWeight: '700',
                            fontSize: '12px',
                            color: '#065f46',
                            cursor: 'pointer'
                          }}
                        >
                          ✓ Ligar: {pl.codigo} — {pl.nombre}
                        </button>
                      ))
                    )}
                    <button
                      type="button"
                      onClick={() => ejecutarLigarPlanRapido('Sin plan ligado')}
                      style={{
                        padding: '10px 12px',
                        backgroundColor: '#fef2f2',
                        border: '1px solid #fca5a5',
                        borderRadius: '8px',
                        fontWeight: '700',
                        fontSize: '12px',
                        color: '#991b1b',
                        cursor: 'pointer'
                      }}
                    >
                      ✕ Desligar Plan Preventivo Actual
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setModalAccionRapida({ ...modalAccionRapida, tipoAccion: 'MENU' })
                    }
                    style={btnBackStyle}
                  >
                    ← Volver
                  </button>
                </div>
              )}

              {modalAccionRapida.tipoAccion === 'LECTURA' && (
                <form onSubmit={ejecutarRegistrarLectura}>
                  <div style={{ marginBottom: '12px' }}>
                    <label style={labelFormStyle}>Parámetro Medido *</label>
                    <input
                      type="text"
                      required
                      value={formLecturaRapida.parametro}
                      onChange={(e) =>
                        setFormLecturaRapida({
                          ...formLecturaRapida,
                          parametro: e.target.value
                        })
                      }
                      style={inputFormStyle}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
                    <div>
                      <label style={labelFormStyle}>Valor Numérico *</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        placeholder="Ej: 14850"
                        value={formLecturaRapida.valor}
                        onChange={(e) =>
                          setFormLecturaRapida({
                            ...formLecturaRapida,
                            valor: e.target.value
                          })
                        }
                        style={inputFormStyle}
                      />
                    </div>
                    <div>
                      <label style={labelFormStyle}>Unidad de Medida *</label>
                      <DynamicCatalogSelect
                        catalogKey="unidadesLectura"
                        value={formLecturaRapida.unidad}
                        onChange={(val) => setFormLecturaRapida({ ...formLecturaRapida, unidad: val })}
                        options={listaUnidadesLectura}
                        onCatalogUpdated={(cat) => cat?.listas && setCatalogos(cat.listas)}
                        placeholder="Ej: Bar, kW, CFM, BTU/h..."
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() =>
                        setModalAccionRapida({ ...modalAccionRapida, tipoAccion: 'MENU' })
                      }
                      style={btnBackStyle}
                    >
                      ← Volver
                    </button>
                    <button type="submit" style={btnConfirmStyle('#4f46e5')}>
                      Guardar Medición
                    </button>
                  </div>
                </form>
              )}

              {modalAccionRapida.tipoAccion === 'ESTADO' && (
                <div>
                  <p style={{ marginTop: 0, fontSize: '12.5px', color: '#334155' }}>
                    Selecciona el nuevo estado operativo del equipo:
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
                    {listaEstadosEq.map((est) => (
                      <button
                        key={est}
                        type="button"
                        onClick={() => ejecutarCambioEstadoRapido(est)}
                        style={{
                          padding: '12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#f8fafc',
                          fontWeight: '800',
                          fontSize: '12.5px',
                          cursor: 'pointer'
                        }}
                      >
                        {est}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setModalAccionRapida({ ...modalAccionRapida, tipoAccion: 'MENU' })
                    }
                    style={btnBackStyle}
                  >
                    ← Volver
                  </button>
                </div>
              )}

              {modalAccionRapida.tipoAccion === 'REPUESTO' && (
                <form onSubmit={ejecutarAsociarRepuesto}>
                  <div style={{ marginBottom: '12px' }}>
                    <label style={labelFormStyle}>Descripción del Repuesto o Material *</label>
                    <input
                      type="text"
                      required
                      placeholder="Ej: Sello mecánico 1.5 pulg / Filtro HEPA H14"
                      value={formRepuestoRapido.nombreRepuesto}
                      onChange={(e) =>
                        setFormRepuestoRapido({
                          ...formRepuestoRapido,
                          nombreRepuesto: e.target.value
                        })
                      }
                      style={inputFormStyle}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
                    <div>
                      <label style={labelFormStyle}>Cantidad *</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={formRepuestoRapido.cantidad}
                        onChange={(e) =>
                          setFormRepuestoRapido({
                            ...formRepuestoRapido,
                            cantidad: e.target.value
                          })
                        }
                        style={inputFormStyle}
                      />
                    </div>
                    <div>
                      <label style={labelFormStyle}>Costo Unitario (USD) *</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        placeholder="0.00"
                        value={formRepuestoRapido.costoUnitarioUSD}
                        onChange={(e) =>
                          setFormRepuestoRapido({
                            ...formRepuestoRapido,
                            costoUnitarioUSD: e.target.value
                          })
                        }
                        style={inputFormStyle}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() =>
                        setModalAccionRapida({ ...modalAccionRapida, tipoAccion: 'MENU' })
                      }
                      style={btnBackStyle}
                    >
                      ← Volver
                    </button>
                    <button type="submit" style={btnConfirmStyle('#ea580c')}>
                      Imputar Repuesto al Activo
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR EQUIPO COMPLETO */}
      {modalEquipoAbierto && (
        <div style={modalOverlayStyle} className="no-print">
          <div
            style={{
              ...modalCardStyle,
              maxWidth: '880px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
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
              <h2 style={{ margin: 0, fontSize: '17px', fontWeight: '800' }}>
                {modoEdicion
                  ? `Editar Ficha 360° del Activo: ${formEquipo.nombre}`
                  : 'Registrar Nuevo Activo en el Parque Tecnológico 360°'}
              </h2>
              <button
                onClick={() => setModalEquipoAbierto(false)}
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  border: 'none',
                  color: '#ffffff',
                  padding: '6px',
                  borderRadius: '6px',
                  cursor: 'pointer'
                }}
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={guardarEquipo}
              style={{ padding: '22px 24px', overflowY: 'auto', flex: 1 }}
            >
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '12px',
                  marginBottom: '18px'
                }}
              >
                <div>
                  <label style={labelFormStyle}>Código QR / Tag Técnico *</label>
                  <input
                    type="text"
                    required
                    value={formEquipo.codigo}
                    onChange={(e) => setFormEquipo({ ...formEquipo, codigo: e.target.value })}
                    style={inputFormStyle}
                  />
                </div>

                <div style={{ gridColumn: 'span 2' }}>
                  <label style={labelFormStyle}>Nombre del Equipo / Activo *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Chiller Trane 120 TR / Máquina de Anestesia Dräger"
                    value={formEquipo.nombre}
                    onChange={(e) => setFormEquipo({ ...formEquipo, nombre: e.target.value })}
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Marca / Fabricante</label>
                  <input
                    type="text"
                    value={formEquipo.marca}
                    onChange={(e) => setFormEquipo({ ...formEquipo, marca: e.target.value })}
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Modelo</label>
                  <input
                    type="text"
                    value={formEquipo.modelo}
                    onChange={(e) => setFormEquipo({ ...formEquipo, modelo: e.target.value })}
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Número de Serie (S/N)</label>
                  <input
                    type="text"
                    value={formEquipo.serie}
                    onChange={(e) => setFormEquipo({ ...formEquipo, serie: e.target.value })}
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Clasificación 1 (Familia Principal) *</label>
                  <DynamicCatalogSelect
                    catalogKey="clasificacion1Equipos"
                    value={formEquipo.clasificacion1}
                    onChange={(val) => setFormEquipo({ ...formEquipo, clasificacion1: val })}
                    options={listaClasif1}
                    onCatalogUpdated={(cat) => cat?.listas && setCatalogos(cat.listas)}
                    placeholder="Nueva familia (ej: Energía Solar)..."
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Clasificación 2 (Subfamilia MP) *</label>
                  <DynamicCatalogSelect
                    catalogKey="clasificacion2Equipos"
                    value={formEquipo.clasificacion2}
                    onChange={(val) => setFormEquipo({ ...formEquipo, clasificacion2: val })}
                    options={listaClasif2}
                    onCatalogUpdated={(cat) => cat?.listas && setCatalogos(cat.listas)}
                    placeholder="Nueva subfamilia (ej: Secador Frigorífico)..."
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Localización Física en el Árbol</label>
                  <select
                    value={formEquipo.ubicacionId}
                    onChange={(e) =>
                      setFormEquipo({ ...formEquipo, ubicacionId: e.target.value })
                    }
                    style={inputFormStyle}
                  >
                    <option value="">Seleccionar área...</option>
                    {zonas.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.codigo} — {z.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Estado Operativo</label>
                  <DynamicCatalogSelect
                    catalogKey="estadosEquipo"
                    value={formEquipo.estado}
                    onChange={(val) => setFormEquipo({ ...formEquipo, estado: val })}
                    options={listaEstadosEq}
                    onCatalogUpdated={(cat) => cat?.listas && setCatalogos(cat.listas)}
                    placeholder="Nuevo estado operativo..."
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Criticidad Norma NFPA 99</label>
                  <DynamicCatalogSelect
                    catalogKey="criticidadesEquipo"
                    value={formEquipo.criticidad}
                    onChange={(val) => setFormEquipo({ ...formEquipo, criticidad: val })}
                    options={listaCriticidadesEq}
                    onCatalogUpdated={(cat) => cat?.listas && setCatalogos(cat.listas)}
                    placeholder="Nueva criticidad..."
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Equipo Padre Relacionado (Opcional)</label>
                  <select
                    value={formEquipo.equipoPadreId}
                    onChange={(e) =>
                      setFormEquipo({ ...formEquipo, equipoPadreId: e.target.value })
                    }
                    style={inputFormStyle}
                  >
                    <option value="">Ninguno (Equipo Independiente)</option>
                    {equipos
                      .filter((x) => x.id !== formEquipo.id)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.codigo} — {x.nombre}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Potencia / Capacidad</label>
                  <input
                    type="text"
                    placeholder="Ej: 15 HP / 120 TR"
                    value={formEquipo.potencia}
                    onChange={(e) => setFormEquipo({ ...formEquipo, potencia: e.target.value })}
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Alimentación Eléctrica</label>
                  <input
                    type="text"
                    placeholder="Ej: 220V / 3F / 60Hz"
                    value={formEquipo.voltaje}
                    onChange={(e) => setFormEquipo({ ...formEquipo, voltaje: e.target.value })}
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Presión / Régimen de Trabajo</label>
                  <input
                    type="text"
                    placeholder="Ej: 55 PSI / 21 inHg"
                    value={formEquipo.presionTrabajo}
                    onChange={(e) =>
                      setFormEquipo({ ...formEquipo, presionTrabajo: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Estado de Garantía</label>
                  <select
                    value={formEquipo.garantiaEstado}
                    onChange={(e) =>
                      setFormEquipo({ ...formEquipo, garantiaEstado: e.target.value })
                    }
                    style={inputFormStyle}
                  >
                    <option value="Vigente">Vigente</option>
                    <option value="Vencida">Vencida</option>
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Vencimiento Garantía</label>
                  <input
                    type="date"
                    value={formEquipo.garantiaVencimiento}
                    onChange={(e) =>
                      setFormEquipo({ ...formEquipo, garantiaVencimiento: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Enlace a Manual PDF / Google Drive</label>
                  <input
                    type="text"
                    value={formEquipo.manualUrl}
                    onChange={(e) =>
                      setFormEquipo({ ...formEquipo, manualUrl: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>
              </div>

              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: '12px',
                  marginBottom: '16px'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '8px'
                  }}
                >
                  <span style={{ fontSize: '11.5px', fontWeight: '800', color: '#0f172a', textTransform: 'uppercase' }}>
                    Parámetros Técnicos Adicionales (Personalizables)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setFormEquipo({
                        ...formEquipo,
                        especificacionesExtra: [
                          ...(formEquipo.especificacionesExtra || []),
                          { clave: '', valor: '' }
                        ]
                      })
                    }
                    style={{
                      padding: '5px 10px',
                      backgroundColor: '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '11px',
                      fontWeight: '800',
                      cursor: 'pointer'
                    }}
                  >
                    + Agregar Parámetro
                  </button>
                </div>
                {(formEquipo.especificacionesExtra || []).length === 0 ? (
                  <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                    Puedes agregar parámetros propios de este equipo (ej: Punto de Rocío, Flujo CFM, Corriente FLA, Tipo de Aceite).
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {(formEquipo.especificacionesExtra || []).map((item, idx) => (
                      <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '8px' }}>
                        <input
                          type="text"
                          placeholder="Nombre del parámetro (ej: Punto de Rocío)"
                          value={item.clave || ''}
                          onChange={(e) => {
                            const copia = [...(formEquipo.especificacionesExtra || [])];
                            copia[idx] = { ...copia[idx], clave: e.target.value };
                            setFormEquipo({ ...formEquipo, especificacionesExtra: copia });
                          }}
                          style={inputFormStyle}
                        />
                        <input
                          type="text"
                          placeholder="Valor (ej: +3 °C / 45 CFM)"
                          value={item.valor || ''}
                          onChange={(e) => {
                            const copia = [...(formEquipo.especificacionesExtra || [])];
                            copia[idx] = { ...copia[idx], valor: e.target.value };
                            setFormEquipo({ ...formEquipo, especificacionesExtra: copia });
                          }}
                          style={inputFormStyle}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const filt = (formEquipo.especificacionesExtra || []).filter((_, i) => i !== idx);
                            setFormEquipo({ ...formEquipo, especificacionesExtra: filt });
                          }}
                          style={btnIconAction('#fee2e2', '#991b1b')}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setModalEquipoAbierto(false)}
                  style={btnBackStyle}
                >
                  Cancelar
                </button>
                <button type="submit" style={btnConfirmStyle('#0284c7')}>
                  {modoEdicion ? 'Guardar Cambios del Activo' : 'Registrar Activo 360°'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function BloqueDesplegableMP({ numero, titulo, abierto, onToggle, children }) {
  return (
    <div
      style={{
        border: '1px solid #cbd5e1',
        borderRadius: '10px',
        marginBottom: '8px',
        overflow: 'hidden',
        backgroundColor: '#f8fafc'
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        style={{
          width: '100%',
          padding: '10px 12px',
          backgroundColor: abierto ? '#e2e8f0' : '#ffffff',
          border: 'none',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          cursor: 'pointer',
          textAlign: 'left'
        }}
      >
        <span style={{ fontSize: '12px', fontWeight: '800', color: '#0f172a' }}>
          <span
            style={{
              display: 'inline-block',
              width: '20px',
              height: '20px',
              backgroundColor: '#0f172a',
              color: '#38bdf8',
              borderRadius: '5px',
              textAlign: 'center',
              lineHeight: '20px',
              marginRight: '8px',
              fontSize: '11px'
            }}
          >
            {numero}
          </span>
          {titulo}
        </span>
        {abierto ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
      </button>
      {abierto && (
        <div style={{ padding: '12px', borderTop: '1px solid #cbd5e1', backgroundColor: '#ffffff' }}>
          {children}
        </div>
      )}
    </div>
  );
}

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

const thPrintStyle = {
  padding: '7px 9px',
  border: '1px solid #334155',
  fontSize: '10px',
  fontWeight: '800',
  textTransform: 'uppercase'
};

const tdPrintStyle = {
  padding: '6px 9px',
  border: '1px solid #cbd5e1'
};

const cellLabelPrint = {
  padding: '8px 12px',
  backgroundColor: '#f1f5f9',
  border: '1px solid #94a3b8',
  fontWeight: '800',
  fontSize: '11px',
  width: '22%'
};

const cellValuePrint = {
  padding: '8px 12px',
  border: '1px solid #94a3b8',
  fontSize: '12px',
  width: '28%'
};

const grid2ColStyle = {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: '8px'
};

const lblMP = {
  display: 'block',
  fontSize: '10px',
  fontWeight: '800',
  color: '#64748b',
  textTransform: 'uppercase'
};

const valMP = {
  fontSize: '12px',
  fontWeight: '800',
  color: '#0f172a'
};

const btnIconAction = (bg, color) => ({
  padding: '6px 8px',
  backgroundColor: bg,
  color: color,
  border: 'none',
  borderRadius: '6px',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center'
});

const btnQuickMenuStyle = (color) => ({
  padding: '12px 14px',
  backgroundColor: '#f8fafc',
  border: `1.5px solid ${color}`,
  borderRadius: '10px',
  color: '#0f172a',
  fontWeight: '800',
  fontSize: '12px',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  textAlign: 'left'
});

const labelFormStyle = {
  display: 'block',
  fontSize: '11px',
  fontWeight: '700',
  color: '#334155',
  marginBottom: '4px',
  textTransform: 'uppercase'
};

const inputFormStyle = {
  width: '100%',
  padding: '8px 11px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '12.5px',
  boxSizing: 'border-box'
};

const btnBackStyle = {
  padding: '10px 16px',
  backgroundColor: '#f1f5f9',
  color: '#334155',
  border: '1px solid #cbd5e1',
  borderRadius: '8px',
  fontWeight: '700',
  cursor: 'pointer'
};

const btnConfirmStyle = (bg) => ({
  flex: 1,
  padding: '10px 18px',
  backgroundColor: bg,
  color: '#ffffff',
  border: 'none',
  borderRadius: '8px',
  fontWeight: '800',
  cursor: 'pointer'
});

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