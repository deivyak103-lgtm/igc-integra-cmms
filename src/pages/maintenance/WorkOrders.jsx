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
import { getEquipment, getZones } from '../../services/assetsService';
import { generateTechnicalDiagnosis } from '../../services/aiService';
import { updateBudget } from '../../services/financeService';

import {
  Plus,
  Search,
  Sparkles,
  Kanban,
  Calendar as CalendarIcon,
  Table as TableIcon,
  Printer,
  Mail,
  CheckCircle2,
  Trash2,
  Edit3,
  Eye,
  ArrowRight,
  ArrowLeft,
  X,
  FileSpreadsheet,
  CheckSquare,
  Square,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

const STORAGE_KEYS_OTS = {
  CACHE: 'igc_workorders_cache',
  DELETED_IDS: 'igc_deleted_workorders_ids'
};

// Las 4 Columnas Exactas del Tablero Kanban
const COLUMNAS_KANBAN = [
  {
    id: 'Por Hacer',
    titulo: '1. Por Hacer',
    subtitulo: 'OTs asignadas listas para iniciar',
    colorCabecera: '#0284c7',
    colorFondo: '#f0f9ff',
    colorBorde: '#bae6fd'
  },
  {
    id: 'En espera de material',
    titulo: '2. En espera de material',
    subtitulo: 'Detenidas por repuestos o insumos',
    colorCabecera: '#d97706',
    colorFondo: '#fffbeb',
    colorBorde: '#fde68a'
  },
  {
    id: 'En revisión',
    titulo: '3. En revisión',
    subtitulo: 'En pruebas de campo o supervisión',
    colorCabecera: '#7c3aed',
    colorFondo: '#f5f3ff',
    colorBorde: '#ddd6fe'
  },
  {
    id: 'Terminada',
    titulo: '4. Terminada',
    subtitulo: 'Ejecutadas y listas para Acta / Factura',
    colorCabecera: '#059669',
    colorFondo: '#ecfdf5',
    colorBorde: '#a7f3d0'
  }
];

const TIPOS_MANTENIMIENTO = [
  'Correctivo Emergencia',
  'Preventivo Programado',
  'Calibración / Certificación NFPA 99',
  'Proyecto / Presupuesto APU',
  'Obra Civil / Infraestructura Clínica'
];

const NIVELES_PRIORIDAD = [
  'Crítica NFPA 99',
  'Alta',
  'Media',
  'Baja'
];

const PLANTEL_TECNICO_DEFAULT = [
  'Ing. Deivy Meléndez — Presidente / Especialista NFPA 99',
  'Ing. Jesús Díaz — Director Ingeniería Mecánica y HVAC',
  'Jesús Ramos — Coordinador Técnico de Mantenimiento',
  'Especialista en Electromedicina y Soporte de Vida',
  'Especialista en Gases Medicinales y Vacío Clínico',
  'Cuadrilla de Infraestructura y Obras Civiles'
];

// ============================================================================
// GENERADOR DE CORRELATIVO SECUENCIAL INICIANDO EN OT-00100
// ============================================================================
export const generarSiguienteFolioOT = (listaOrdenes = []) => {
  const numerosExistentes = (Array.isArray(listaOrdenes) ? listaOrdenes : [])
    .map((o) => {
      const match = String(o?.folio || '').match(/^OT-(\d+)$/);
      return match ? parseInt(match[1], 10) : 0;
    })
    .filter((n) => !isNaN(n) && n >= 100 && n < 10000);

  const proximoNumero =
    numerosExistentes.length > 0 ? Math.max(...numerosExistentes) + 1 : 100;

  return `OT-${String(proximoNumero).padStart(5, '0')}`;
};

const obtenerIdsEliminadosOT = () => {
  try {
    const arr = JSON.parse(localStorage.getItem(STORAGE_KEYS_OTS.DELETED_IDS) || '[]');
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
};

const agregarIdsEliminadosOT = (ids = []) => {
  try {
    const setActual = obtenerIdsEliminadosOT();
    ids.forEach((id) => {
      if (id) setActual.add(String(id));
    });
    localStorage.setItem(
      STORAGE_KEYS_OTS.DELETED_IDS,
      JSON.stringify(Array.from(setActual))
    );
  } catch {
    // Ignorar
  }
};

export default function WorkOrders({
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Todas las Sedes Consolidado',
  usuarioActivo,
  esCEO = true,
  registrarAuditoriaBorrado
}) {
  // Vista activa del Centro de Gestión: 'KANBAN' | 'CALENDARIO' | 'TABLA'
  const [vistaActiva, setVistaActiva] = useState('KANBAN');

  const [ordenes, setOrdenes] = useState([]);
  const [equipos, setEquipos] = useState([]);
  const [zonas, setZonas] = useState([]);
  const [plantelTecnico, setPlantelTecnico] = useState(PLANTEL_TECNICO_DEFAULT);
  const [cargando, setCargando] = useState(true);
  const [notificacion, setNotificacion] = useState('');

  // Filtros del Centro de Gestión de OTs
  const [busquedaOT, setBusquedaOT] = useState('');
  const [filtroTipoMtto, setFiltroTipoMtto] = useState('TODOS');
  const [filtroPrioridad, setFiltroPrioridad] = useState('TODAS');
  const [filtroFechaDesde, setFiltroFechaDesde] = useState('');
  const [filtroFechaHasta, setFiltroFechaHasta] = useState('');

  // Control de mes/año para la Vista Calendario
  const [mesCalendario, setMesCalendario] = useState(() => {
    const hoy = new Date();
    return { anio: hoy.getFullYear(), mes: hoy.getMonth() };
  });

  // Modal Separado de Creación / Edición de OT
  const [modalFormularioAbierto, setModalFormularioAbierto] = useState(false);
  const [modoEdicionOT, setModoEdicionOT] = useState(false);
  const [busquedaEquipoForm, setBusquedaEquipoForm] = useState('');
  const [mostrarEquiposTodasSedes, setMostrarEquiposTodasSedes] = useState(false);
  const [generandoIA, setGenerandoIA] = useState(false);
  const [nuevaTareaTexto, setNuevaTareaTexto] = useState('');

  const [formOT, setFormOT] = useState({
    id: '',
    folio: 'OT-00100',
    titulo: '',
    equipoId: '',
    equipoCodigo: '',
    equipoNombre: '',
    ubicacion: '',
    sedeId: '',
    sedeNombre: '',
    tipo: TIPOS_MANTENIMIENTO[0],
    prioridad: NIVELES_PRIORIDAD[0],
    estado: 'Por Hacer',
    tecnicoAsignado: PLANTEL_TECNICO_DEFAULT[0],
    fechaProgramada: new Date().toISOString().slice(0, 10),
    diagnosticoIA: '',
    actividades: [],
    fotosEvidencia: []
  });

  // Modal de Inspección, Ejecución de Checklist (% Avance) y Acta PDF
  const [otSeleccionadaDetalle, setOtSeleccionadaDetalle] = useState(null);
  const [modoImpresionPDF, setModoImpresionPDF] = useState('ACTA_INDIVIDUAL');

  useEffect(() => {
    cargarCentroOperaciones();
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

  const normalizarEstadoKanban = (estadoRaw) => {
    const est = String(estadoRaw || '').trim();
    if (COLUMNAS_KANBAN.some((c) => c.id === est)) return est;
    const lower = est.toLowerCase();
    if (lower.includes('material') || lower.includes('espera') || lower.includes('paraliza')) {
      return 'En espera de material';
    }
    if (lower.includes('revisi') || lower.includes('proceso') || lower.includes('ejecuci')) {
      return 'En revisión';
    }
    if (
      lower.includes('terminad') ||
      lower.includes('cerrad') ||
      lower.includes('ejecutad') ||
      lower.includes('completad')
    ) {
      return 'Terminada';
    }
    return 'Por Hacer';
  };

  const calcularAvanceDesdeActividades = (actividades = [], estadoKanban = 'Por Hacer') => {
    if (estadoKanban === 'Terminada') return 100;
    if (!Array.isArray(actividades) || actividades.length === 0) {
      if (estadoKanban === 'En revisión') return 75;
      if (estadoKanban === 'En espera de material') return 35;
      return 0;
    }
    const completadas = actividades.filter((a) => a.completada).length;
    return Math.round((completadas / actividades.length) * 100);
  };

  // ============================================================================
  // CARGA DE ÓRDENES DE TRABAJO CON ID REAL DE FIREBASE Y DEDUPLICACIÓN POR FOLIO
  // ============================================================================
  const cargarCentroOperaciones = async () => {
    setCargando(true);
    try {
      const [listaEquipos, listaZonas] = await Promise.all([getEquipment(), getZones()]);
      setEquipos(Array.isArray(listaEquipos) ? listaEquipos : []);
      setZonas(Array.isArray(listaZonas) ? listaZonas : []);

      const usuariosReg = JSON.parse(localStorage.getItem('igc_usuarios_registrados') || '[]');
      const tecnicosCombinados = [...PLANTEL_TECNICO_DEFAULT];
      if (Array.isArray(usuariosReg)) {
        usuariosReg.forEach((u) => {
          if (u?.nombre) {
            const etq = `${u.nombre} — ${u.especialidad || u.cargo || 'Especialista'}`;
            if (!tecnicosCombinados.some((t) => t.toLowerCase().includes(u.nombre.toLowerCase()))) {
              tecnicosCombinados.push(etq);
            }
          }
        });
      }
      setPlantelTecnico(tecnicosCombinados);

      const idsBorrados = obtenerIdsEliminadosOT();
      const mapaPorId = new Map();

      try {
        const [snapWO, snapOTEsp] = await Promise.all([
          getDocs(collection(db, 'workOrders')).catch(() => null),
          getDocs(collection(db, 'ordenes_trabajo')).catch(() => null)
        ]);

        if (snapWO) {
          snapWO.forEach((d) => {
            const data = d.data() || {};
            if (
              !idsBorrados.has(d.id) &&
              !(data.id && idsBorrados.has(data.id)) &&
              !(data.folio && idsBorrados.has(`FOLIO_${data.folio}`))
            ) {
              // CRÍTICO: id: d.id va DESPUÉS de ...data para que jamás sea sobrescrito por id: ""
              mapaPorId.set(d.id, { ...data, id: d.id, _firestoreId: d.id });
            }
          });
        }

        if (snapOTEsp) {
          snapOTEsp.forEach((d) => {
            const data = d.data() || {};
            if (
              !idsBorrados.has(d.id) &&
              !(data.id && idsBorrados.has(data.id)) &&
              !(data.folio && idsBorrados.has(`FOLIO_${data.folio}`)) &&
              !mapaPorId.has(d.id)
            ) {
              mapaPorId.set(d.id, { ...data, id: d.id, _firestoreId: d.id });
            }
          });
        }
      } catch {
        // Fallback local
      }

      const otsCache = JSON.parse(localStorage.getItem(STORAGE_KEYS_OTS.CACHE) || '[]');
      if (Array.isArray(otsCache)) {
        otsCache.forEach((loc) => {
          if (!loc) return;
          const idReal = loc.id || loc._firestoreId;
          if (
            idReal &&
            !idsBorrados.has(idReal) &&
            !(loc.folio && idsBorrados.has(`FOLIO_${loc.folio}`)) &&
            !mapaPorId.has(idReal)
          ) {
            mapaPorId.set(idReal, { ...loc, id: idReal });
          }
        });
      }

      // Deduplicar por Folio (si existían dos copias de OT-00104, conservar solo la más reciente y borrar el duplicado en nube)
      const mapaPorFolio = new Map();
      for (const item of mapaPorId.values()) {
        const claveFolio = item.folio ? String(item.folio).trim().toUpperCase() : item.id;
        if (!mapaPorFolio.has(claveFolio)) {
          mapaPorFolio.set(claveFolio, item);
        } else {
          const existente = mapaPorFolio.get(claveFolio);
          const fechaNueva = String(item.updatedAt || item.createdAt || '');
          const fechaExistente = String(existente.updatedAt || existente.createdAt || '');
          if (fechaNueva > fechaExistente) {
            // Eliminar silenciosamente el duplicado viejo de Firebase
            if (existente.id && existente.id !== item.id) {
              deleteDoc(doc(db, 'workOrders', existente.id)).catch(() => {});
            }
            mapaPorFolio.set(claveFolio, item);
          } else {
            if (item.id && item.id !== existente.id) {
              deleteDoc(doc(db, 'workOrders', item.id)).catch(() => {});
            }
          }
        }
      }

      const listaCruda = Array.from(mapaPorFolio.values());

      const baseFinal = listaCruda.map((o, idx) => {
        const estadoNorm = normalizarEstadoKanban(o.estado || o.status);
        const acts = Array.isArray(o.actividades) ? o.actividades : [];
        const fotos = Array.isArray(o.fotosEvidencia) ? o.fotosEvidencia : [];
        return {
          ...o,
          id: o.id || `ot-${Date.now()}-${idx}`,
          folio: o.folio || `OT-${String(100 + idx).padStart(5, '0')}`,
          titulo: o.titulo || o.title || 'Intervención Técnica',
          equipoNombre: o.equipoNombre || o.equipmentName || 'Activo Clínico',
          tecnicoAsignado:
            o.tecnicoAsignado || o.assignedTo || o.responsable || PLANTEL_TECNICO_DEFAULT[0],
          fechaProgramada:
            o.fechaProgramada ||
            (o.createdAt ? o.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10)),
          estado: estadoNorm,
          actividades: acts,
          fotosEvidencia: fotos,
          avancePct: calcularAvanceDesdeActividades(acts, estadoNorm)
        };
      });

      setOrdenes(baseFinal);
      localStorage.setItem(STORAGE_KEYS_OTS.CACHE, JSON.stringify(baseFinal));
    } catch (error) {
      console.error('Error cargando órdenes de trabajo:', error);
    } finally {
      setCargando(false);
    }
  };

  // Sincronización automática con Módulo 6/7 (Presupuestos / Facturación SENIAT)
  const sincronizarEstadoOTConPresupuesto = async (otActualizada) => {
    try {
      const estadoTraducido =
        otActualizada.estado === 'Terminada'
          ? 'Ejecutado (Con Acta)'
          : otActualizada.estado === 'En espera de material'
          ? 'Paralizado'
          : 'En Ejecución';

      if (otActualizada.presupuestoOrigenId) {
        await updateBudget(otActualizada.presupuestoOrigenId, {
          estadoOT: estadoTraducido
        });
      } else {
        const presupuestos = JSON.parse(localStorage.getItem('igc_budgets_cache_v3') || '[]');
        const coincidente = (Array.isArray(presupuestos) ? presupuestos : []).find(
          (b) =>
            b.workOrderId === otActualizada.id ||
            (otActualizada.presupuestoCodigo &&
              (b.codigo === otActualizada.presupuestoCodigo ||
                b.code === otActualizada.presupuestoCodigo))
        );
        if (coincidente) {
          await updateBudget(coincidente.id, { estadoOT: estadoTraducido });
        }
      }
    } catch (e) {
      console.warn('Sincronización opcional con presupuesto:', e);
    }
  };

  // ============================================================================
  // FILTRADO DE ÓRDENES DE TRABAJO POR SEDE, BUSCADOR, TIPO Y FECHAS
  // ============================================================================
  const ordenesFiltradas = (ordenes || []).filter((ot) => {
    if (sedeActivaId && sedeActivaId !== 'TODAS') {
      const idSedeOT = ot.sedeId || ot.zoneId || '';
      if (idSedeOT && idSedeOT !== sedeActivaId) return false;
    }

    if (filtroTipoMtto !== 'TODOS' && ot.tipo !== filtroTipoMtto) {
      return false;
    }

    if (filtroPrioridad !== 'TODAS' && ot.prioridad !== filtroPrioridad) {
      return false;
    }

    if (filtroFechaDesde && ot.fechaProgramada < filtroFechaDesde) {
      return false;
    }
    if (filtroFechaHasta && ot.fechaProgramada > filtroFechaHasta) {
      return false;
    }

    if (busquedaOT.trim() !== '') {
      const texto = `${ot.folio || ''} ${ot.titulo || ''} ${ot.equipoNombre || ''} ${
        ot.equipoCodigo || ''
      } ${ot.tecnicoAsignado || ''} ${ot.ubicacion || ''}`.toLowerCase();
      return texto.includes(busquedaOT.toLowerCase());
    }

    return true;
  });

  // ============================================================================
  // 1. BUSCADOR INSTANTÁNEO DE EQUIPOS ANCLADO A LA SEDE ACTIVA
  // ============================================================================
  const equiposDisponiblesFormulario = (equipos || []).filter((eq) => {
    const perteneceASede =
      mostrarEquiposTodasSedes ||
      !sedeActivaId ||
      sedeActivaId === 'TODAS' ||
      (eq.sedeId || eq.zoneId) === sedeActivaId;

    if (!perteneceASede) return false;

    if (busquedaEquipoForm.trim() === '') return true;
    const texto = `${eq.codigo || ''} ${eq.nombre || ''} ${eq.marca || ''} ${eq.modelo || ''} ${
      eq.ubicacion || ''
    } ${eq.clasificacion1 || ''}`.toLowerCase();
    return texto.includes(busquedaEquipoForm.toLowerCase());
  });

  const seleccionarEquipoEnFormulario = (eq) => {
    const sedeObj = (zonas || []).find((z) => z.id === (eq.sedeId || eq.zoneId));
    setFormOT((prev) => ({
      ...prev,
      equipoId: eq.id,
      equipoCodigo: eq.codigo || eq.code || '',
      equipoNombre: eq.nombre || eq.name || '',
      ubicacion: eq.ubicacion || eq.location || '',
      sedeId: eq.sedeId || eq.zoneId || (sedeActivaId === 'TODAS' ? '' : sedeActivaId),
      sedeNombre: sedeObj?.nombre || sedeActivaNombre,
      prioridad: String(eq.criticidad || '').includes('Cat 1')
        ? 'Crítica NFPA 99'
        : prev.prioridad
    }));
  };

  // ============================================================================
  // 2. GENERADOR DE DIAGNÓSTICO IA CONTEXTUALIZADO + CHECKLIST AUTOMÁTICO
  // ============================================================================
  const ejecutarGeneradorDiagnosticoIA = async () => {
    if (!formOT.equipoNombre && !formOT.titulo) {
      alert(
        'Por favor selecciona primero el Equipo/Activo e ingresa la Falla o Solicitud reportada para que la IA analice el contexto.'
      );
      return;
    }

    setGenerandoIA(true);
    try {
      const eqObj = (equipos || []).find((x) => x.id === formOT.equipoId);
      const especTexto = eqObj?.especificaciones
        ? `${eqObj.especificaciones.potencia || ''} | ${eqObj.especificaciones.voltaje || ''} | ${
            eqObj.especificaciones.presionTrabajo || ''
          }`
        : '';

      const respuestaIA = await generateTechnicalDiagnosis({
        equipoNombre: formOT.equipoNombre || 'Sistema Hospitalario',
        equipoClasificacion: eqObj
          ? `${eqObj.clasificacion1 || ''} - ${eqObj.clasificacion2 || ''}`
          : 'Ingeniería Clínica NFPA 99',
        equipoMarcaModelo: eqObj ? `${eqObj.marca || ''} ${eqObj.modelo || ''}` : '',
        equipoEspecificaciones: especTexto,
        fallaReportada: formOT.titulo,
        tipoMantenimiento: formOT.tipo
      });

      setFormOT((prev) => ({
        ...prev,
        diagnosticoIA: respuestaIA.textoCompleto,
        actividades:
          respuestaIA.actividadesChecklist && respuestaIA.actividadesChecklist.length > 0
            ? respuestaIA.actividadesChecklist
            : prev.actividades
      }));

      mostrarAlerta(
        'Diagnóstico de Causa Raíz y Checklist de Actividades generados bajo norma NFPA 99 / COVENIN.'
      );
    } catch (error) {
      console.error('Error generando diagnóstico IA:', error);
    } finally {
      setGenerandoIA(false);
    }
  };

  // ============================================================================
  // GESTIÓN DE EVIDENCIA FOTOGRÁFICA: SUBIR Y ELIMINAR IMAGEN EQUIVOCADA
  // ============================================================================
  const manejarSubidaFotoEvidencia = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 720;
        const scale = img.width > maxW ? maxW / img.width : 1;
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrlComprimida = canvas.toDataURL('image/jpeg', 0.72);

        setFormOT((prev) => ({
          ...prev,
          fotosEvidencia: [
            ...(prev.fotosEvidencia || []),
            {
              id: 'foto-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
              fecha: new Date().toLocaleString('es-VE'),
              url: dataUrlComprimida
            }
          ]
        }));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Eliminar una fotografía subida por error dentro del formulario de Creación/Edición
  const eliminarFotoEnFormulario = async (fotoId, idxFoto) => {
    if (!window.confirm('¿Deseas eliminar esta fotografía de la Orden de Trabajo?')) return;

    setFormOT((prev) => ({
      ...prev,
      fotosEvidencia: (prev.fotosEvidencia || []).filter((f, i) =>
        fotoId ? f.id !== fotoId : i !== idxFoto
      )
    }));

    await ejecutarLogAuditoria({
      modulo: 'Módulo 4 - Órdenes de Trabajo',
      tipoRegistro: 'Fotografía de Evidencia Eliminada',
      codigo: formOT.folio || 'OT',
      nombre: `Imagen #${idxFoto + 1} retirada de ${formOT.folio}`,
      detalle: `Se eliminó una imagen adjunta en la orden "${formOT.titulo || 'Sin título'}"`
    });

    mostrarAlerta('🗑️ Fotografía eliminada de la Orden de Trabajo.');
  };

  // Eliminar una fotografía directamente desde el Modal de Detalle de una OT
  const eliminarFotoEnModalDetalle = async (ot, fotoId, idxFoto) => {
    if (!window.confirm('¿Deseas eliminar esta fotografía del expediente de la OT?')) return;

    const nuevasFotos = (ot.fotosEvidencia || []).filter((f, i) =>
      fotoId ? f.id !== fotoId : i !== idxFoto
    );

    const otActualizada = {
      ...ot,
      fotosEvidencia: nuevasFotos,
      updatedAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, 'workOrders', ot.id), otActualizada, { merge: true });
    } catch {
      // Sincronizado en local
    }

    const nuevaLista = ordenes.map((x) => (x.id === ot.id ? otActualizada : x));
    setOrdenes(nuevaLista);
    localStorage.setItem(STORAGE_KEYS_OTS.CACHE, JSON.stringify(nuevaLista));
    setOtSeleccionadaDetalle(otActualizada);

    await ejecutarLogAuditoria({
      modulo: 'Módulo 4 - Órdenes de Trabajo',
      tipoRegistro: 'Fotografía de Evidencia Eliminada',
      codigo: ot.folio,
      nombre: `Fotografía #${idxFoto + 1} de ${ot.folio}`,
      detalle: `Eliminada evidencia fotográfica del activo ${ot.equipoNombre}`
    });

    mostrarAlerta(`🗑️ Fotografía eliminada de ${ot.folio} y registrada en Auditoría.`);
  };

  // Abrir Modal para Nueva OT (Folio iniciando desde OT-00100)
  const abrirModalCrearOT = () => {
    setModoEdicionOT(false);
    setBusquedaEquipoForm('');
    const eqInicial = equiposDisponiblesFormulario[0] || equipos[0] || null;
    const siguienteFolio = generarSiguienteFolioOT(ordenes);

    setFormOT({
      id: `ot-${Date.now()}`,
      folio: siguienteFolio,
      titulo: '',
      equipoId: eqInicial?.id || '',
      equipoCodigo: eqInicial?.codigo || '',
      equipoNombre: eqInicial?.nombre || '',
      ubicacion: eqInicial?.ubicacion || '',
      sedeId:
        eqInicial?.sedeId ||
        (sedeActivaId === 'TODAS' ? '' : sedeActivaId),
      sedeNombre: sedeActivaNombre,
      tipo: TIPOS_MANTENIMIENTO[0],
      prioridad: NIVELES_PRIORIDAD[0],
      estado: 'Por Hacer',
      tecnicoAsignado: plantelTecnico[0],
      fechaProgramada: new Date().toISOString().slice(0, 10),
      diagnosticoIA: '',
      actividades: [],
      fotosEvidencia: []
    });
    setModalFormularioAbierto(true);
  };

  // Abrir Modal para Editar OT Existente (Conservando siempre su ID real)
  const abrirModalEditarOT = (ot) => {
    setModoEdicionOT(true);
    setBusquedaEquipoForm('');
    const existentePorFolio = ordenes.find((x) => x.folio === ot.folio);
    const idSeguro = ot.id || ot._firestoreId || existentePorFolio?.id || `ot-${Date.now()}`;

    setFormOT({
      id: idSeguro,
      folio: ot.folio || 'OT-00100',
      titulo: ot.titulo || '',
      equipoId: ot.equipoId || '',
      equipoCodigo: ot.equipoCodigo || '',
      equipoNombre: ot.equipoNombre || '',
      ubicacion: ot.ubicacion || '',
      sedeId: ot.sedeId || '',
      sedeNombre: ot.sedeNombre || sedeActivaNombre,
      tipo: ot.tipo || TIPOS_MANTENIMIENTO[0],
      prioridad: ot.prioridad || NIVELES_PRIORIDAD[0],
      estado: normalizarEstadoKanban(ot.estado),
      tecnicoAsignado: ot.tecnicoAsignado || plantelTecnico[0],
      fechaProgramada: ot.fechaProgramada || new Date().toISOString().slice(0, 10),
      diagnosticoIA: ot.diagnosticoIA || ot.descripcion || '',
      actividades: Array.isArray(ot.actividades) ? ot.actividades : [],
      fotosEvidencia: Array.isArray(ot.fotosEvidencia) ? ot.fotosEvidencia : []
    });
    setModalFormularioAbierto(true);
  };

  const agregarTareaManualForm = () => {
    if (!nuevaTareaTexto.trim()) return;
    setFormOT((prev) => ({
      ...prev,
      actividades: [
        ...(prev.actividades || []),
        {
          id: 'act-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
          descripcion: nuevaTareaTexto.trim(),
          completada: false
        }
      ]
    }));
    setNuevaTareaTexto('');
  };

  const guardarOrdenTrabajo = async (e) => {
    e.preventDefault();
    if (!formOT.titulo.trim() || !formOT.equipoNombre.trim()) {
      alert('Selecciona el equipo a intervenir e ingresa el título o falla reportada.');
      return;
    }

    const estadoLimpio = normalizarEstadoKanban(formOT.estado);
    const avanceCalculado = calcularAvanceDesdeActividades(formOT.actividades, estadoLimpio);

    // Si es edición, buscar por ID o por Folio para nunca duplicar la orden
    const ordenPrevia = modoEdicionOT
      ? ordenes.find((o) => o.id === formOT.id || o.folio === formOT.folio)
      : null;

    const idFinal = ordenPrevia?.id || formOT.id || `ot-${Date.now()}`;
    const folioFinal = formOT.folio || generarSiguienteFolioOT(ordenes);

    // Asegurar que si este folio estuvo borrado antes, se libere al crearlo nuevo
    try {
      const setDel = obtenerIdsEliminadosOT();
      setDel.delete(idFinal);
      setDel.delete(`FOLIO_${folioFinal}`);
      localStorage.setItem(STORAGE_KEYS_OTS.DELETED_IDS, JSON.stringify(Array.from(setDel)));
    } catch {
      // Ignorar
    }

    const payload = {
      ...formOT,
      id: idFinal,
      _firestoreId: idFinal,
      folio: folioFinal,
      titulo: formOT.titulo.trim(),
      title: formOT.titulo.trim(),
      estado: estadoLimpio,
      status: estadoLimpio,
      avancePct: avanceCalculado,
      actividades: Array.isArray(formOT.actividades) ? formOT.actividades : [],
      fotosEvidencia: Array.isArray(formOT.fotosEvidencia) ? formOT.fotosEvidencia : [],
      updatedAt: new Date().toISOString(),
      createdAt: ordenPrevia?.createdAt || formOT.createdAt || new Date().toISOString()
    };

    try {
      // Sobrescritura directa del documento en Firestore (sin dejar actividades viejas)
      await setDoc(doc(db, 'workOrders', idFinal), payload).catch(() => {});

      // Reemplazar por ID o por Folio para impedir duplicados
      const sinDuplicados = ordenes.filter(
        (o) => o.id !== idFinal && o.folio !== folioFinal
      );
      const listaActualizada = [payload, ...sinDuplicados];

      setOrdenes(listaActualizada);
      localStorage.setItem(STORAGE_KEYS_OTS.CACHE, JSON.stringify(listaActualizada));

      if (
        otSeleccionadaDetalle?.id === idFinal ||
        otSeleccionadaDetalle?.folio === folioFinal
      ) {
        setOtSeleccionadaDetalle(payload);
      }

      await sincronizarEstadoOTConPresupuesto(payload);
      setModalFormularioAbierto(false);
      mostrarAlerta(
        modoEdicionOT
          ? `Orden de Trabajo ${payload.folio} actualizada correctamente (${avanceCalculado}% avance).`
          : `Orden de Trabajo ${payload.folio} creada en el tablero Kanban.`
      );
    } catch (error) {
      console.error('Error guardando OT:', error);
    }
  };

  // ============================================================================
  // 3. MOVIMIENTO EN EL TABLERO KANBAN, CHECKLIST Y BORRADO DEFINITIVO CON AUDITORÍA
  // ============================================================================
  const cambiarEstadoKanbanOT = async (ot, nuevoEstado) => {
    const nuevoAvance =
      nuevoEstado === 'Terminada'
        ? 100
        : calcularAvanceDesdeActividades(ot.actividades, nuevoEstado);

    const actualizada = {
      ...ot,
      estado: nuevoEstado,
      status: nuevoEstado,
      avancePct: nuevoAvance,
      fechaCierre: nuevoEstado === 'Terminada' ? new Date().toISOString().slice(0, 10) : null,
      updatedAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, 'workOrders', ot.id), actualizada);
    } catch {
      // Fallback local
    }

    const nuevaLista = ordenes.map((x) =>
      x.id === ot.id || x.folio === ot.folio ? actualizada : x
    );
    setOrdenes(nuevaLista);
    localStorage.setItem(STORAGE_KEYS_OTS.CACHE, JSON.stringify(nuevaLista));

    if (otSeleccionadaDetalle?.id === ot.id || otSeleccionadaDetalle?.folio === ot.folio) {
      setOtSeleccionadaDetalle(actualizada);
    }

    await sincronizarEstadoOTConPresupuesto(actualizada);
    mostrarAlerta(`${ot.folio} movida a "${nuevoEstado}" (${nuevoAvance}% avance).`);
  };

  const toggleActividadChecklist = async (ot, actividadId, idxFallback) => {
    const nuevasActividades = (ot.actividades || []).map((a, idx) => {
      const coincide = actividadId ? a.id === actividadId : idx === idxFallback;
      return coincide ? { ...a, completada: !a.completada } : a;
    });
    const todasCompletas =
      nuevasActividades.length > 0 && nuevasActividades.every((a) => a.completada);
    const nuevoEstado = todasCompletas ? 'Terminada' : ot.estado;
    const nuevoAvance = calcularAvanceDesdeActividades(nuevasActividades, nuevoEstado);

    const actualizada = {
      ...ot,
      actividades: nuevasActividades,
      estado: nuevoEstado,
      status: nuevoEstado,
      avancePct: nuevoAvance,
      updatedAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, 'workOrders', ot.id), actualizada);
    } catch {
      // Local
    }

    const nuevaLista = ordenes.map((x) =>
      x.id === ot.id || x.folio === ot.folio ? actualizada : x
    );
    setOrdenes(nuevaLista);
    localStorage.setItem(STORAGE_KEYS_OTS.CACHE, JSON.stringify(nuevaLista));
    setOtSeleccionadaDetalle(actualizada);
    await sincronizarEstadoOTConPresupuesto(actualizada);
  };

  // Eliminar una tarea/check directamente desde el modal de Tareas sin duplicar la OT
  const eliminarActividadChecklistDirecto = async (ot, actividadId, idxFallback) => {
    const nuevasActividades = (ot.actividades || []).filter((a, idx) =>
      actividadId ? a.id !== actividadId : idx !== idxFallback
    );
    const nuevoAvance = calcularAvanceDesdeActividades(nuevasActividades, ot.estado);

    const actualizada = {
      ...ot,
      actividades: nuevasActividades,
      avancePct: nuevoAvance,
      updatedAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, 'workOrders', ot.id), actualizada);
    } catch {
      // Local
    }

    const nuevaLista = ordenes.map((x) =>
      x.id === ot.id || x.folio === ot.folio ? actualizada : x
    );
    setOrdenes(nuevaLista);
    localStorage.setItem(STORAGE_KEYS_OTS.CACHE, JSON.stringify(nuevaLista));
    setOtSeleccionadaDetalle(actualizada);
  };

  // ELIMINACIÓN DEFINITIVA DE UNA ORDEN DE TRABAJO (BARRE NUBE POR ID Y POR FOLIO)
  const eliminarOT = async (ot) => {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar definitivamente la Orden de Trabajo ${ot.folio} (${ot.titulo})?`
      )
    ) {
      return;
    }

    agregarIdsEliminadosOT([
      ot.id,
      ot._firestoreId,
      ot.folio ? `FOLIO_${ot.folio}` : null
    ]);

    const filtradas = ordenes.filter(
      (x) => x.id !== ot.id && x.folio !== ot.folio
    );
    setOrdenes(filtradas);
    localStorage.setItem(STORAGE_KEYS_OTS.CACHE, JSON.stringify(filtradas));

    if (
      otSeleccionadaDetalle?.id === ot.id ||
      otSeleccionadaDetalle?.folio === ot.folio
    ) {
      setOtSeleccionadaDetalle(null);
    }

    try {
      // 1. Borrar por ID directo
      if (ot.id) {
        await Promise.all([
          deleteDoc(doc(db, 'workOrders', ot.id)).catch(() => {}),
          deleteDoc(doc(db, 'ordenes_trabajo', ot.id)).catch(() => {})
        ]);
      }

      // 2. Barrer Firebase y borrar cualquier documento cuyo folio o id interno sea igual a esta OT (ej. OT-00104)
      const [snapWO, snapOTEsp] = await Promise.all([
        getDocs(collection(db, 'workOrders')).catch(() => null),
        getDocs(collection(db, 'ordenes_trabajo')).catch(() => null)
      ]);

      const promesasBorrado = [];
      if (snapWO) {
        snapWO.forEach((d) => {
          const data = d.data() || {};
          if (
            d.id === ot.id ||
            data.id === ot.id ||
            (ot.folio && data.folio === ot.folio)
          ) {
            agregarIdsEliminadosOT([d.id]);
            promesasBorrado.push(deleteDoc(doc(db, 'workOrders', d.id)).catch(() => {}));
          }
        });
      }
      if (snapOTEsp) {
        snapOTEsp.forEach((d) => {
          const data = d.data() || {};
          if (
            d.id === ot.id ||
            data.id === ot.id ||
            (ot.folio && data.folio === ot.folio)
          ) {
            agregarIdsEliminadosOT([d.id]);
            promesasBorrado.push(deleteDoc(doc(db, 'ordenes_trabajo', d.id)).catch(() => {}));
          }
        });
      }
      await Promise.all(promesasBorrado);
    } catch {
      // Eliminado en local y bloqueado en lista negra
    }

    await ejecutarLogAuditoria({
      modulo: 'Módulo 4 - Órdenes de Trabajo',
      tipoRegistro: 'Orden de Trabajo Eliminada',
      codigo: ot.folio,
      nombre: ot.titulo,
      detalle: `Equipo: ${ot.equipoCodigo || ''} ${ot.equipoNombre} | Estado al borrar: ${ot.estado}`
    });

    mostrarAlerta(`🗑️ Orden ${ot.folio} eliminada definitivamente de Firebase y registrada en Auditoría.`);
  };

  // Vaciar todas las OTs a 0 absoluto (Para reiniciar el contador en OT-00100)
  const vaciarTodasLasOTsACero = async () => {
    if (
      !window.confirm(
        '⚠️ ¿Deseas eliminar TODAS las Órdenes de Trabajo para dejar el tablero en 0 y reiniciar el correlativo en OT-00100?'
      )
    ) {
      return;
    }

    const idsActuales = ordenes.map((o) => o.id);
    const foliosActuales = ordenes.map((o) => (o.folio ? `FOLIO_${o.folio}` : null));
    agregarIdsEliminadosOT([
      ...idsActuales,
      ...foliosActuales,
      'ot-cmc-101',
      'ot-cmc-102',
      'ot-cmc-103'
    ]);

    setOrdenes([]);
    setOtSeleccionadaDetalle(null);
    localStorage.setItem(STORAGE_KEYS_OTS.CACHE, JSON.stringify([]));

    try {
      const [snapWO, snapOTEsp] = await Promise.all([
        getDocs(collection(db, 'workOrders')).catch(() => null),
        getDocs(collection(db, 'ordenes_trabajo')).catch(() => null)
      ]);

      const promesas = [];
      if (snapWO) {
        snapWO.forEach((d) => {
          agregarIdsEliminadosOT([d.id]);
          promesas.push(deleteDoc(doc(db, 'workOrders', d.id)).catch(() => {}));
        });
      }
      if (snapOTEsp) {
        snapOTEsp.forEach((d) => {
          agregarIdsEliminadosOT([d.id]);
          promesas.push(deleteDoc(doc(db, 'ordenes_trabajo', d.id)).catch(() => {}));
        });
      }
      await Promise.all(promesas);
    } catch {
      // Ignorar
    }

    await ejecutarLogAuditoria({
      modulo: 'Módulo 4 - Órdenes de Trabajo',
      tipoRegistro: 'Reinicio de Tablero OTs a Cero',
      codigo: 'RESET-OTS-100',
      nombre: 'Todas las Órdenes de Trabajo',
      detalle: `Se eliminaron todas las OTs. Próximo correlativo reiniciado a OT-00100.`
    });

    mostrarAlerta('✅ Tablero de OTs en 0 absoluto. La próxima orden iniciará en OT-00100.');
  };

  // Envío por Zoho Mail
  const enviarActaPorCorreoZoho = (ot) => {
    const asunto = encodeURIComponent(
      `[IGC INTEGRA, C.A.] Reporte Técnico y Acta de OT ${ot.folio} — ${ot.equipoNombre}`
    );
    const cuerpo = encodeURIComponent(
      `Estimado Cliente (${ot.sedeNombre || sedeActivaNombre}),\n\n` +
        `Remitimos el resumen de ejecución de la Orden de Trabajo:\n` +
        `• Folio: ${ot.folio}\n` +
        `• Activo Intervenido: ${ot.equipoCodigo || ''} - ${ot.equipoNombre}\n` +
        `• Actividad: ${ot.titulo}\n` +
        `• Tipo: ${ot.tipo} | Prioridad: ${ot.prioridad}\n` +
        `• Especialista Asignado: ${ot.tecnicoAsignado}\n` +
        `• Estado Actual: ${ot.estado} (${ot.avancePct || 0}% de avance)\n\n` +
        `DIAGNÓSTICO Y PROTOCOLO TÉCNICO:\n${ot.diagnosticoIA || 'Ejecutado bajo norma NFPA 99.'}\n\n` +
        `Atentamente,\n` +
        `Ing. Deivy Meléndez — Presidente / CEO\n` +
        `IGC INTEGRA, C.A. | RIF: J-507899632\n` +
        `Correo Oficial: deivy.melendez@igcintegra.com`
    );
    window.open(`mailto:?cc=deivy.melendez@igcintegra.com&subject=${asunto}&body=${cuerpo}`);
  };

  const imprimirActaIndividualPDF = (ot) => {
    setOtSeleccionadaDetalle(ot);
    setModoImpresionPDF('ACTA_INDIVIDUAL');
    setTimeout(() => window.print(), 200);
  };

  const imprimirSabanaOTsPDF = () => {
    setModoImpresionPDF('SABANA_GENERAL');
    setTimeout(() => window.print(), 200);
  };

  const exportarOTsExcel = () => {
    const filas = ordenesFiltradas.map((o) => ({
      Folio: o.folio,
      Fecha_Programada: o.fechaProgramada,
      Sede: o.sedeNombre || sedeActivaNombre,
      Codigo_Equipo: o.equipoCodigo,
      Equipo: o.equipoNombre,
      Ubicacion: o.ubicacion,
      Titulo_OT: o.titulo,
      Tipo_Mantenimiento: o.tipo,
      Prioridad: o.prioridad,
      Tecnico_Asignado: o.tecnicoAsignado,
      Estado_Kanban: o.estado,
      Avance_Porcentaje: `${o.avancePct || 0}%`
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(filas);
    XLSX.utils.book_append_sheet(wb, ws, 'Ordenes_Trabajo_IGC');
    XLSX.writeFile(
      wb,
      `ORDENES_DE_TRABAJO_IGC_INTEGRA_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const construirDiasCalendario = () => {
    const { anio, mes } = mesCalendario;
    const primerDiaSemana = new Date(anio, mes, 1).getDay();
    const totalDiasMes = new Date(anio, mes + 1, 0).getDate();
    const celdas = [];

    for (let i = 0; i < primerDiaSemana; i++) {
      celdas.push(null);
    }
    for (let d = 1; d <= totalDiasMes; d++) {
      const fechaISO = `${anio}-${String(mes + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const otsDelDia = ordenesFiltradas.filter((o) => o.fechaProgramada === fechaISO);
      celdas.push({ dia: d, fechaISO, ots: otsDelDia });
    }
    return celdas;
  };

  const NOMBRES_MESES = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre'
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* CSS DE IMPRESIÓN PDF LIMPIA AL 100% DE ANCHO */}
      <style>{`
        @media print {
          @page {
            size: portrait;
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

      {/* ========================================================================
          SECCIÓN EXCLUSIVA DE IMPRESIÓN PDF: ACTA DE CONFORMIDAD TÉCNICA O SÁBANA
         ======================================================================== */}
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
                {modoImpresionPDF === 'ACTA_INDIVIDUAL'
                  ? `ACTA OFICIAL DE INTERVENCIÓN Y CONFORMIDAD TÉCNICA — ${
                      otSeleccionadaDetalle?.folio || ''
                    }`
                  : 'REPORTE GENERAL DE ÓRDENES DE TRABAJO Y OPERACIONES (NORMA NFPA 99)'}
              </div>
              <div style={{ fontSize: '11px', color: '#334155' }}>
                Presidente / CEO: Ing. Deivy Meléndez • Correo Corporativo: deivy.melendez@igcintegra.com
              </div>
            </div>
          </div>

          <div style={{ textAlign: 'right', fontSize: '11px', color: '#334155' }}>
            <div>
              <strong>Sede:</strong> {otSeleccionadaDetalle?.sedeNombre || sedeActivaNombre}
            </div>
            <div>
              <strong>Fecha Impresión:</strong> {new Date().toISOString().slice(0, 10)}
            </div>
            {modoImpresionPDF === 'ACTA_INDIVIDUAL' && otSeleccionadaDetalle && (
              <div>
                <strong>Estado OT:</strong> {otSeleccionadaDetalle.estado} ({otSeleccionadaDetalle.avancePct}% Avance)
              </div>
            )}
          </div>
        </div>

        {modoImpresionPDF === 'ACTA_INDIVIDUAL' && otSeleccionadaDetalle ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px' }}>
              <tbody>
                <tr>
                  <td style={cellLabelPrint}>Folio Orden de Trabajo</td>
                  <td style={{ ...cellValuePrint, fontWeight: '900', color: '#0369a1' }}>
                    {otSeleccionadaDetalle.folio}
                  </td>
                  <td style={cellLabelPrint}>Fecha Programada</td>
                  <td style={cellValuePrint}>{otSeleccionadaDetalle.fechaProgramada}</td>
                </tr>
                <tr>
                  <td style={cellLabelPrint}>Activo Intervenido</td>
                  <td style={{ ...cellValuePrint, fontWeight: '800' }}>
                    {otSeleccionadaDetalle.equipoCodigo} — {otSeleccionadaDetalle.equipoNombre}
                  </td>
                  <td style={cellLabelPrint}>Ubicación Física</td>
                  <td style={cellValuePrint}>{otSeleccionadaDetalle.ubicacion || 'Sede Principal'}</td>
                </tr>
                <tr>
                  <td style={cellLabelPrint}>Tipo de Mantenimiento</td>
                  <td style={cellValuePrint}>{otSeleccionadaDetalle.tipo}</td>
                  <td style={cellLabelPrint}>Nivel de Prioridad</td>
                  <td style={{ ...cellValuePrint, fontWeight: '800', color: '#991b1b' }}>
                    {otSeleccionadaDetalle.prioridad}
                  </td>
                </tr>
                <tr>
                  <td style={cellLabelPrint}>Especialista Asignado</td>
                  <td style={{ ...cellValuePrint, fontWeight: '700' }} colSpan={3}>
                    {otSeleccionadaDetalle.tecnicoAsignado}
                  </td>
                </tr>
                <tr>
                  <td style={cellLabelPrint}>Solicitud / Falla Reportada</td>
                  <td style={{ ...cellValuePrint, fontWeight: '800' }} colSpan={3}>
                    {otSeleccionadaDetalle.titulo}
                  </td>
                </tr>
              </tbody>
            </table>

            <div
              style={{
                border: '1px solid #94a3b8',
                borderRadius: '8px',
                padding: '12px 14px',
                backgroundColor: '#f8fafc'
              }}
            >
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: '900',
                  color: '#0f172a',
                  textTransform: 'uppercase',
                  marginBottom: '6px'
                }}
              >
                Diagnóstico de Ingeniería y Protocolo de Intervención (NFPA 99 / COVENIN):
              </div>
              <pre
                style={{
                  margin: 0,
                  whiteSpace: 'pre-wrap',
                  fontFamily: 'system-ui, sans-serif',
                  fontSize: '11.5px',
                  color: '#1e293b',
                  lineHeight: '1.45'
                }}
              >
                {otSeleccionadaDetalle.diagnosticoIA ||
                  'Intervención técnica ejecutada siguiendo parámetros del fabricante y norma NFPA 99.'}
              </pre>
            </div>

            <div
              style={{
                border: '1px solid #94a3b8',
                borderRadius: '8px',
                padding: '12px 14px'
              }}
            >
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: '900',
                  color: '#0f172a',
                  textTransform: 'uppercase',
                  marginBottom: '8px'
                }}
              >
                Lista de Verificación de Actividades Ejecutadas (Avance: {otSeleccionadaDetalle.avancePct}%):
              </div>
              {(otSeleccionadaDetalle.actividades || []).length === 0 ? (
                <div style={{ fontSize: '11.5px', color: '#475569' }}>
                  ✓ Todas las maniobras generales del protocolo fueron completadas satisfactoriamente.
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                  <tbody>
                    {(otSeleccionadaDetalle.actividades || []).map((act, idx) => (
                      <tr key={act.id || idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={{ padding: '5px 8px', width: '30px', fontWeight: '900' }}>
                          {act.completada ? '☑' : '☐'}
                        </td>
                        <td style={{ padding: '5px 8px' }}>{act.descripcion}</td>
                        <td
                          style={{
                            padding: '5px 8px',
                            width: '110px',
                            fontWeight: '800',
                            color: act.completada ? '#059669' : '#d97706'
                          }}
                        >
                          {act.completada ? 'COMPLETADA' : 'PENDIENTE'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '40px',
                marginTop: '32px',
                paddingTop: '14px'
              }}
            >
              <div style={{ textAlign: 'center', borderTop: '1.5px solid #0f172a', paddingTop: '8px' }}>
                <div style={{ fontWeight: '800', fontSize: '12px', color: '#0f172a' }}>
                  Por IGC INTEGRA, C.A. (RIF: J-507899632)
                </div>
                <div style={{ fontSize: '11px', color: '#334155' }}>
                  {otSeleccionadaDetalle.tecnicoAsignado}
                </div>
                <div style={{ fontSize: '10.5px', color: '#0284c7' }}>
                  Dirección: Ing. Deivy Meléndez (deivy.melendez@igcintegra.com)
                </div>
              </div>

              <div style={{ textAlign: 'center', borderTop: '1.5px solid #0f172a', paddingTop: '8px' }}>
                <div style={{ fontWeight: '800', fontSize: '12px', color: '#0f172a' }}>
                  Recibido Conforme por el Cliente / Sede
                </div>
                <div style={{ fontSize: '11px', color: '#334155' }}>
                  {otSeleccionadaDetalle.sedeNombre || sedeActivaNombre}
                </div>
                <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                  Nombre, Firma, Fecha y Sello del Servicio Clínico
                </div>
              </div>
            </div>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
            <thead>
              <tr style={{ backgroundColor: '#0f172a', color: '#ffffff', textAlign: 'left' }}>
                <th style={thPrintStyle}>Folio</th>
                <th style={thPrintStyle}>Fecha</th>
                <th style={thPrintStyle}>Activo / Equipo</th>
                <th style={thPrintStyle}>Actividad / Falla</th>
                <th style={thPrintStyle}>Especialista Asignado</th>
                <th style={thPrintStyle}>Estado Kanban</th>
                <th style={thPrintStyle}>Avance</th>
              </tr>
            </thead>
            <tbody>
              {ordenesFiltradas.map((o) => (
                <tr key={o.id} style={{ borderBottom: '1px solid #cbd5e1' }}>
                  <td style={{ ...tdPrintStyle, fontWeight: '900' }}>{o.folio}</td>
                  <td style={tdPrintStyle}>{o.fechaProgramada}</td>
                  <td style={tdPrintStyle}>{o.equipoNombre}</td>
                  <td style={tdPrintStyle}>{o.titulo}</td>
                  <td style={tdPrintStyle}>{o.tecnicoAsignado}</td>
                  <td style={{ ...tdPrintStyle, fontWeight: '800' }}>{o.estado}</td>
                  <td style={tdPrintStyle}>{o.avancePct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ========================================================================
          CABECERA EJECUTIVA DEL MÓDULO 4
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
              MÓDULO 4 • CENTRO DE OPERACIONES Y ÓRDENES DE TRABAJO (CORRELATIVO DESDE OT-00100)
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>
            Gestión de OTs en 3 Vistas (Kanban, Calendario y Tabla) + Diagnóstico IA NFPA 99
          </h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: '#cbd5e1' }}>
            Numeración automática desde OT-00100 • Borrado definitivo de órdenes y fotos con registro en Bitácora de Auditoría
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={abrirModalCrearOT}
            style={{
              padding: '11px 16px',
              backgroundColor: '#10b981',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '12.5px',
              fontWeight: '900',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)'
            }}
          >
            <Plus size={17} /> + Nueva Orden ({generarSiguienteFolioOT(ordenes)})
          </button>

          <div
            style={{
              display: 'flex',
              backgroundColor: 'rgba(255,255,255,0.12)',
              padding: '4px',
              borderRadius: '10px',
              gap: '4px'
            }}
          >
            {[
              { id: 'KANBAN', label: '1. Kanban', icon: Kanban },
              { id: 'CALENDARIO', label: '2. Calendario', icon: CalendarIcon },
              { id: 'TABLA', label: '3. Tabla', icon: TableIcon }
            ].map((v) => {
              const Icono = v.icon;
              const activo = vistaActiva === v.id;
              return (
                <button
                  key={v.id}
                  onClick={() => setVistaActiva(v.id)}
                  style={{
                    padding: '7px 12px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: activo ? '#38bdf8' : 'transparent',
                    color: activo ? '#0f172a' : '#ffffff',
                    fontSize: '12px',
                    fontWeight: '800',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px'
                  }}
                >
                  <Icono size={14} /> {v.label}
                </button>
              );
            })}
          </div>

          <button
            onClick={imprimirSabanaOTsPDF}
            style={{
              padding: '10px 12px',
              backgroundColor: '#ffffff',
              color: '#0f172a',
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
            <Printer size={15} color="#0284c7" /> PDF Sábana
          </button>

          <button
            onClick={exportarOTsExcel}
            style={{
              padding: '10px 12px',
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

          {esCEO && ordenes.length > 0 && (
            <button
              onClick={vaciarTodasLasOTsACero}
              style={{
                padding: '10px 12px',
                backgroundColor: '#dc2626',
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
              title="Vaciar todas las OTs a 0 y reiniciar contador en OT-00100"
            >
              <Trash2 size={14} /> Vaciar a 0
            </button>
          )}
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

      {/* ========================================================================
          BARRA DE FILTROS DEL TABLERO
         ======================================================================== */}
      <div
        className="no-print"
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #cbd5e1',
          padding: '12px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '10px'
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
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
            placeholder="Filtrar OTs por Folio, Título, Equipo o Técnico..."
            value={busquedaOT}
            onChange={(e) => setBusquedaOT(e.target.value)}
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
          value={filtroTipoMtto}
          onChange={(e) => setFiltroTipoMtto(e.target.value)}
          style={selectFilterStyle}
        >
          <option value="TODOS">Todos los Tipos de Mantenimiento</option>
          {TIPOS_MANTENIMIENTO.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <select
          value={filtroPrioridad}
          onChange={(e) => setFiltroPrioridad(e.target.value)}
          style={selectFilterStyle}
        >
          <option value="TODAS">Todas las Prioridades</option>
          {NIVELES_PRIORIDAD.map((p) => (
            <option key={p} value={p}>
              Prioridad: {p}
            </option>
          ))}
        </select>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', fontWeight: '700' }}>
          <span>Desde:</span>
          <input
            type="date"
            value={filtroFechaDesde}
            onChange={(e) => setFiltroFechaDesde(e.target.value)}
            style={selectFilterStyle}
          />
          <span>Hasta:</span>
          <input
            type="date"
            value={filtroFechaHasta}
            onChange={(e) => setFiltroFechaHasta(e.target.value)}
            style={selectFilterStyle}
          />
          {(filtroFechaDesde || filtroFechaHasta || filtroTipoMtto !== 'TODOS' || filtroPrioridad !== 'TODAS') && (
            <button
              onClick={() => {
                setFiltroFechaDesde('');
                setFiltroFechaHasta('');
                setFiltroTipoMtto('TODOS');
                setFiltroPrioridad('TODAS');
              }}
              style={{
                padding: '6px 10px',
                backgroundColor: '#fee2e2',
                color: '#991b1b',
                border: 'none',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: '800',
                cursor: 'pointer'
              }}
            >
              Limpiar
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================
          VISTA 1: TABLERO KANBAN INTERACTIVO DE 4 COLUMNAS
         ======================================================================== */}
      {vistaActiva === 'KANBAN' && (
        <div
          className="no-print"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(275px, 1fr))',
            gap: '14px',
            alignItems: 'start'
          }}
        >
          {COLUMNAS_KANBAN.map((col, colIndex) => {
            const otsColumna = ordenesFiltradas.filter((o) => o.estado === col.id);

            return (
              <div
                key={col.id}
                style={{
                  backgroundColor: col.colorFondo,
                  border: `1.5px solid ${col.colorBorde}`,
                  borderRadius: '14px',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  minHeight: '520px'
                }}
              >
                <div
                  style={{
                    backgroundColor: col.colorCabecera,
                    color: '#ffffff',
                    padding: '12px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '13.5px', fontWeight: '900' }}>{col.titulo}</div>
                    <div style={{ fontSize: '10.5px', opacity: 0.9 }}>{col.subtitulo}</div>
                  </div>
                  <span
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.22)',
                      padding: '3px 9px',
                      borderRadius: '999px',
                      fontSize: '12px',
                      fontWeight: '900'
                    }}
                  >
                    {otsColumna.length}
                  </span>
                </div>

                <div
                  style={{
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    flex: 1
                  }}
                >
                  {otsColumna.length === 0 ? (
                    <div
                      style={{
                        padding: '30px 14px',
                        textAlign: 'center',
                        color: '#64748b',
                        fontSize: '12px',
                        border: '1px dashed #cbd5e1',
                        borderRadius: '10px'
                      }}
                    >
                      Sin órdenes en "{col.id}"
                    </div>
                  ) : (
                    otsColumna.map((ot) => {
                      const esCritica = String(ot.prioridad || '').includes('Crítica');
                      const colAnterior =
                        colIndex > 0 ? COLUMNAS_KANBAN[colIndex - 1].id : null;
                      const colSiguiente =
                        colIndex < COLUMNAS_KANBAN.length - 1
                          ? COLUMNAS_KANBAN[colIndex + 1].id
                          : null;

                      return (
                        <div
                          key={ot.id}
                          style={{
                            backgroundColor: '#ffffff',
                            borderRadius: '12px',
                            border: '1px solid #cbd5e1',
                            borderLeft: `5px solid ${
                              esCritica ? '#dc2626' : col.colorCabecera
                            }`,
                            padding: '12px 14px',
                            boxShadow: '0 3px 6px rgba(0,0,0,0.05)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px'
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center'
                            }}
                          >
                            <span
                              style={{
                                fontFamily: 'monospace',
                                fontSize: '12.5px',
                                fontWeight: '900',
                                color: '#0369a1',
                                backgroundColor: '#e0f2fe',
                                padding: '2px 7px',
                                borderRadius: '5px'
                              }}
                            >
                              {ot.folio}
                            </span>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span
                                style={{
                                  fontSize: '10px',
                                  fontWeight: '800',
                                  padding: '2px 7px',
                                  borderRadius: '999px',
                                  backgroundColor: esCritica ? '#fee2e2' : '#f1f5f9',
                                  color: esCritica ? '#991b1b' : '#334155'
                                }}
                              >
                                {ot.prioridad}
                              </span>

                              <button
                                type="button"
                                onClick={() => eliminarOT(ot)}
                                title={`Eliminar ${ot.folio}`}
                                style={{
                                  background: '#fee2e2',
                                  border: 'none',
                                  color: '#991b1b',
                                  borderRadius: '5px',
                                  padding: '3px 5px',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center'
                                }}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>

                          <div
                            onClick={() => setOtSeleccionadaDetalle(ot)}
                            style={{
                              fontWeight: '800',
                              fontSize: '13px',
                              color: '#0f172a',
                              lineHeight: '1.3',
                              cursor: 'pointer'
                            }}
                          >
                            {ot.titulo}
                          </div>

                          <div style={{ fontSize: '11px', color: '#475569', display: 'grid', gap: '3px' }}>
                            <div>
                              <strong>🔧 Activo:</strong> {ot.equipoCodigo ? `${ot.equipoCodigo} — ` : ''}
                              {ot.equipoNombre}
                            </div>
                            <div>
                              <strong>🏥 Sede:</strong> {ot.sedeNombre || sedeActivaNombre}
                            </div>
                            <div>
                              <strong>👷 Técnico:</strong> {ot.tecnicoAsignado}
                            </div>
                            <div>
                              <strong>📅 Fecha Prog.:</strong> {ot.fechaProgramada} •{' '}
                              <span style={{ color: '#0284c7', fontWeight: '700' }}>{ot.tipo}</span>
                            </div>
                          </div>

                          <div>
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                fontSize: '10.5px',
                                fontWeight: '800',
                                color: '#334155',
                                marginBottom: '3px'
                              }}
                            >
                              <span>Avance de Actividades</span>
                              <span>{ot.avancePct || 0}%</span>
                            </div>
                            <div
                              style={{
                                width: '100%',
                                height: '7px',
                                backgroundColor: '#e2e8f0',
                                borderRadius: '999px',
                                overflow: 'hidden'
                              }}
                            >
                              <div
                                style={{
                                  width: `${ot.avancePct || 0}%`,
                                  height: '100%',
                                  backgroundColor:
                                    (ot.avancePct || 0) === 100 ? '#10b981' : col.colorCabecera,
                                  transition: 'width 0.25s ease'
                                }}
                              />
                            </div>
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              borderTop: '1px solid #f1f5f9',
                              paddingTop: '8px',
                              marginTop: '2px',
                              gap: '4px'
                            }}
                          >
                            <div style={{ display: 'flex', gap: '4px' }}>
                              {colAnterior && (
                                <button
                                  onClick={() => cambiarEstadoKanbanOT(ot, colAnterior)}
                                  title={`Mover a: ${colAnterior}`}
                                  style={btnMoveCardStyle('#f1f5f9', '#334155')}
                                >
                                  <ArrowLeft size={12} />
                                </button>
                              )}
                              {colSiguiente && (
                                <button
                                  onClick={() => cambiarEstadoKanbanOT(ot, colSiguiente)}
                                  title={`Avanzar a: ${colSiguiente}`}
                                  style={btnMoveCardStyle('#0f172a', '#38bdf8')}
                                >
                                  Avanzar <ArrowRight size={12} />
                                </button>
                              )}
                            </div>

                            <div style={{ display: 'flex', gap: '4px' }}>
                              <button
                                onClick={() => setOtSeleccionadaDetalle(ot)}
                                title="Abrir Checklist, Evidencias y Detalles"
                                style={btnMoveCardStyle('#e0f2fe', '#0369a1')}
                              >
                                <CheckSquare size={12} /> Tareas
                              </button>
                              <button
                                onClick={() => imprimirActaIndividualPDF(ot)}
                                title="Imprimir Acta Oficial PDF"
                                style={btnMoveCardStyle('#dcfce7', '#166534')}
                              >
                                <Printer size={12} /> Acta
                              </button>
                              <button
                                onClick={() => abrirModalEditarOT(ot)}
                                title="Editar OT"
                                style={btnMoveCardStyle('#f1f5f9', '#334155')}
                              >
                                <Edit3 size={12} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================
          VISTA 2: CALENDARIO OPERATIVO DE ÓRDENES DE TRABAJO
         ======================================================================== */}
      {vistaActiva === 'CALENDARIO' && (
        <div
          className="no-print"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            border: '1px solid #cbd5e1',
            padding: '18px',
            boxShadow: '0 4px 6px rgba(0,0,0,0.04)'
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
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '900', color: '#0f172a' }}>
              Calendario Mensual de Ejecución — {NOMBRES_MESES[mesCalendario.mes]}{' '}
              {mesCalendario.anio}
            </h3>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={() =>
                  setMesCalendario((prev) =>
                    prev.mes === 0
                      ? { anio: prev.anio - 1, mes: 11 }
                      : { ...prev, mes: prev.mes - 1 }
                  )
                }
                style={btnSecondaryStyle}
              >
                <ChevronLeft size={15} /> Mes Anterior
              </button>
              <button
                onClick={() =>
                  setMesCalendario((prev) =>
                    prev.mes === 11
                      ? { anio: prev.anio + 1, mes: 0 }
                      : { ...prev, mes: prev.mes + 1 }
                  )
                }
                style={btnSecondaryStyle}
              >
                Mes Siguiente <ChevronRight size={15} />
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: '8px'
            }}
          >
            {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map((d) => (
              <div
                key={d}
                style={{
                  padding: '8px',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  textAlign: 'center',
                  fontSize: '11.5px',
                  fontWeight: '800',
                  borderRadius: '6px'
                }}
              >
                {d}
              </div>
            ))}

            {construirDiasCalendario().map((celda, idx) =>
              !celda ? (
                <div
                  key={`empty-${idx}`}
                  style={{
                    minHeight: '95px',
                    backgroundColor: '#f8fafc',
                    borderRadius: '8px'
                  }}
                />
              ) : (
                <div
                  key={celda.fechaISO}
                  style={{
                    minHeight: '95px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    padding: '6px',
                    backgroundColor: '#ffffff',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}
                >
                  <div style={{ fontSize: '11.5px', fontWeight: '800', color: '#475569' }}>
                    {celda.dia}
                  </div>
                  {celda.ots.map((ot) => (
                    <div
                      key={ot.id}
                      onClick={() => setOtSeleccionadaDetalle(ot)}
                      style={{
                        padding: '4px 6px',
                        borderRadius: '5px',
                        backgroundColor:
                          ot.estado === 'Terminada' ? '#dcfce7' : '#e0f2fe',
                        color: ot.estado === 'Terminada' ? '#166534' : '#0369a1',
                        fontSize: '10px',
                        fontWeight: '800',
                        cursor: 'pointer',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                      title={`${ot.folio}: ${ot.titulo} (${ot.equipoNombre})`}
                    >
                      {ot.folio} • {ot.equipoNombre}
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* ========================================================================
          VISTA 3: TABLA EJECUTIVA COMPLETA DE ÓRDENES DE TRABAJO
         ======================================================================== */}
      {vistaActiva === 'TABLA' && (
        <div
          className="no-print"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            border: '1px solid #cbd5e1',
            overflow: 'hidden',
            boxShadow: '0 4px 6px rgba(0,0,0,0.04)'
          }}
        >
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                  <th style={thStyle}>Folio / Fecha</th>
                  <th style={thStyle}>Activo / Sede</th>
                  <th style={thStyle}>Título / Falla Reportada</th>
                  <th style={thStyle}>Técnico Asignado</th>
                  <th style={thStyle}>Avance</th>
                  <th style={thStyle}>Columna Kanban</th>
                  <th style={thStyle}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {ordenesFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
                      No hay Órdenes de Trabajo registradas. Haz clic en "+ Nueva Orden" para crear la OT-00100.
                    </td>
                  </tr>
                ) : (
                  ordenesFiltradas.map((ot) => (
                    <tr key={ot.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: '900', color: '#0369a1', fontFamily: 'monospace' }}>
                          {ot.folio}
                        </div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          📅 {ot.fechaProgramada}
                        </div>
                      </td>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: '800', color: '#0f172a' }}>{ot.equipoNombre}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          {ot.ubicacion || ot.sedeNombre}
                        </div>
                      </td>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: '700', color: '#1e293b' }}>{ot.titulo}</div>
                        <div style={{ fontSize: '10.5px', color: '#0284c7', fontWeight: '700' }}>
                          {ot.tipo} • {ot.prioridad}
                        </div>
                      </td>
                      <td style={tdStyle}>
                        <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#334155' }}>
                          {ot.tecnicoAsignado}
                        </div>
                      </td>
                      <td style={tdStyle}>
                        <span style={{ fontWeight: '900', color: '#059669' }}>
                          {ot.avancePct || 0}%
                        </span>
                      </td>
                      <td style={tdStyle}>
                        <select
                          value={ot.estado}
                          onChange={(e) => cambiarEstadoKanbanOT(ot, e.target.value)}
                          style={{
                            padding: '5px 8px',
                            borderRadius: '6px',
                            border: '1px solid #cbd5e1',
                            fontWeight: '800',
                            fontSize: '11.5px',
                            backgroundColor: '#f8fafc'
                          }}
                        >
                          {COLUMNAS_KANBAN.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.id}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={tdStyle}>
                        <div style={{ display: 'flex', gap: '5px' }}>
                          <button
                            onClick={() => setOtSeleccionadaDetalle(ot)}
                            style={btnMoveCardStyle('#e0f2fe', '#0369a1')}
                            title="Ver Checklist y Detalles"
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            onClick={() => imprimirActaIndividualPDF(ot)}
                            style={btnMoveCardStyle('#dcfce7', '#166534')}
                            title="Imprimir Acta PDF"
                          >
                            <Printer size={13} />
                          </button>
                          <button
                            onClick={() => enviarActaPorCorreoZoho(ot)}
                            style={btnMoveCardStyle('#fef3c7', '#92400e')}
                            title="Enviar por Zoho Mail"
                          >
                            <Mail size={13} />
                          </button>
                          <button
                            onClick={() => eliminarOT(ot)}
                            style={btnMoveCardStyle('#fee2e2', '#991b1b')}
                            title="Eliminar OT"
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

      {/* ========================================================================
          MODAL 1: FORMULARIO DE CREACIÓN / EDICIÓN DE OT (CON BORRADO DE FOTOS)
         ======================================================================== */}
      {modalFormularioAbierto && (
        <div style={modalOverlayStyle} className="no-print">
          <div
            style={{
              ...modalCardStyle,
              maxWidth: '900px',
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
                  CENTRO DE OPERACIONES IGC INTEGRA • SEDE ACTIVA: {sedeActivaNombre}
                </span>
                <h2 style={{ margin: '2px 0 0 0', fontSize: '17px', fontWeight: '800' }}>
                  {modoEdicionOT
                    ? `Editar Orden de Trabajo ${formOT.folio}`
                    : `Crear Nueva Orden de Trabajo (${formOT.folio})`}
                </h2>
              </div>
              <button
                onClick={() => setModalFormularioAbierto(false)}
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
              onSubmit={guardarOrdenTrabajo}
              style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}
            >
              {/* PASO 1: BUSCADOR INSTANTÁNEO DE EQUIPOS */}
              <div
                style={{
                  backgroundColor: '#f0f9ff',
                  border: '1.5px solid #bae6fd',
                  borderRadius: '12px',
                  padding: '14px',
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
                  <label
                    style={{
                      fontSize: '11.5px',
                      fontWeight: '900',
                      color: '#0369a1',
                      textTransform: 'uppercase'
                    }}
                  >
                    1. Buscador Instantáneo de Activo (Filtrado por Sede: {sedeActivaNombre})
                  </label>
                  <label style={{ fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={mostrarEquiposTodasSedes}
                      onChange={(e) => setMostrarEquiposTodasSedes(e.target.checked)}
                    />{' '}
                    Buscar en todas las sedes
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: '10px' }}>
                  <div style={{ position: 'relative' }}>
                    <Search
                      size={14}
                      style={{
                        position: 'absolute',
                        left: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: '#64748b'
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Escribe código, nombre o marca para filtrar..."
                      value={busquedaEquipoForm}
                      onChange={(e) => setBusquedaEquipoForm(e.target.value)}
                      style={{
                        ...inputFormStyle,
                        paddingLeft: '30px',
                        backgroundColor: '#ffffff'
                      }}
                    />
                  </div>

                  <select
                    value={formOT.equipoId}
                    onChange={(e) => {
                      const eq = (equipos || []).find((x) => x.id === e.target.value);
                      if (eq) seleccionarEquipoEnFormulario(eq);
                    }}
                    style={{ ...inputFormStyle, fontWeight: '800', backgroundColor: '#ffffff' }}
                  >
                    <option value="">
                      -- Selecciona el Equipo ({equiposDisponiblesFormulario.length} encontrados) --
                    </option>
                    {equiposDisponiblesFormulario.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.codigo} — {eq.nombre} ({eq.ubicacion})
                      </option>
                    ))}
                  </select>
                </div>

                {formOT.equipoNombre && (
                  <div
                    style={{
                      marginTop: '8px',
                      fontSize: '11.5px',
                      color: '#0f172a',
                      fontWeight: '700'
                    }}
                  >
                    ✓ Activo Seleccionado:{' '}
                    <span style={{ color: '#0369a1' }}>
                      {formOT.equipoCodigo} — {formOT.equipoNombre}
                    </span>{' '}
                    | 📍 Ubicación: {formOT.ubicacion}
                  </div>
                )}
              </div>

              {/* PASO 2: FALLA REPORTADA, TÉCNICO ASIGNADO, FECHA Y ETAPA KANBAN */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: '12px',
                  marginBottom: '16px'
                }}
              >
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelFormStyle}>
                    2. Falla Específica Reportada o Actividad a Ejecutar *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Caída de vacío a 16 inHg por desgaste de sello mecánico / Alta presión en descarga..."
                    value={formOT.titulo}
                    onChange={(e) => setFormOT({ ...formOT, titulo: e.target.value })}
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Tipo de Mantenimiento *</label>
                  <select
                    value={formOT.tipo}
                    onChange={(e) => setFormOT({ ...formOT, tipo: e.target.value })}
                    style={inputFormStyle}
                  >
                    {TIPOS_MANTENIMIENTO.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Prioridad Operativa *</label>
                  <select
                    value={formOT.prioridad}
                    onChange={(e) => setFormOT({ ...formOT, prioridad: e.target.value })}
                    style={inputFormStyle}
                  >
                    {NIVELES_PRIORIDAD.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Columna Kanban Inicial *</label>
                  <select
                    value={formOT.estado}
                    onChange={(e) => setFormOT({ ...formOT, estado: e.target.value })}
                    style={inputFormStyle}
                  >
                    {COLUMNAS_KANBAN.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.titulo}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ gridColumn: 'span 2' }}>
                  <label style={labelFormStyle}>Técnico / Especialista Asignado *</label>
                  <select
                    value={formOT.tecnicoAsignado}
                    onChange={(e) => setFormOT({ ...formOT, tecnicoAsignado: e.target.value })}
                    style={inputFormStyle}
                  >
                    {plantelTecnico.map((tec, i) => (
                      <option key={i} value={tec}>
                        👷 {tec}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelFormStyle}>Fecha Programada *</label>
                  <input
                    type="date"
                    required
                    value={formOT.fechaProgramada}
                    onChange={(e) => setFormOT({ ...formOT, fechaProgramada: e.target.value })}
                    style={inputFormStyle}
                  />
                </div>
              </div>

              {/* PASO 3: DIAGNÓSTICO TÉCNICO CON IA COHERENTE */}
              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '12px',
                  padding: '14px',
                  marginBottom: '16px'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '8px',
                    flexWrap: 'wrap',
                    gap: '8px'
                  }}
                >
                  <label style={{ ...labelFormStyle, margin: 0, color: '#0f172a' }}>
                    3. Diagnóstico de Causa Raíz y Protocolo Técnico (Norma NFPA 99 / COVENIN)
                  </label>
                  <button
                    type="button"
                    disabled={generandoIA}
                    onClick={ejecutarGeneradorDiagnosticoIA}
                    style={{
                      padding: '8px 14px',
                      background: 'linear-gradient(135deg, #4f46e5 0%, #0284c7 100%)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Sparkles size={15} />
                    {generandoIA
                      ? 'Analizando Activo y Falla...'
                      : 'Generar Diagnóstico + Checklist con IA (Según Equipo y Falla)'}
                  </button>
                </div>

                <textarea
                  rows={6}
                  placeholder="Presiona el botón de IA para redactar el protocolo electromecánico/neumático real según el equipo y falla, o escríbelo aquí..."
                  value={formOT.diagnosticoIA}
                  onChange={(e) => setFormOT({ ...formOT, diagnosticoIA: e.target.value })}
                  style={{
                    ...inputFormStyle,
                    fontFamily: 'system-ui, sans-serif',
                    lineHeight: '1.45'
                  }}
                />
              </div>

              {/* PASO 4: LISTA DE TAREAS / ACTIVIDADES */}
              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '12px',
                  padding: '14px',
                  marginBottom: '16px'
                }}
              >
                <label style={labelFormStyle}>
                  4. Actividades de la Orden de Trabajo (Checklist de Avance)
                </label>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                  <input
                    type="text"
                    placeholder="Agregar paso o actividad específica..."
                    value={nuevaTareaTexto}
                    onChange={(e) => setNuevaTareaTexto(e.target.value)}
                    style={inputFormStyle}
                  />
                  <button
                    type="button"
                    onClick={agregarTareaManualForm}
                    style={{
                      padding: '8px 14px',
                      backgroundColor: '#0f172a',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      fontWeight: '800',
                      fontSize: '12px',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    + Añadir Tarea
                  </button>
                </div>

                <div style={{ display: 'grid', gap: '6px' }}>
                  {(formOT.actividades || []).map((act, idx) => (
                    <div
                      key={act.id || idx}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        backgroundColor: '#ffffff',
                        padding: '7px 10px',
                        borderRadius: '6px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px'
                      }}
                    >
                      <span>
                        <strong>{idx + 1}.</strong> {act.descripcion}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormOT((prev) => ({
                            ...prev,
                            actividades: prev.actividades.filter((_, i) => i !== idx)
                          }))
                        }
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#dc2626',
                          cursor: 'pointer'
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* PASO 5: EVIDENCIA FOTOGRÁFICA CON BOTÓN PARA ELIMINAR IMAGEN EQUIVOCADA */}
              <div style={{ marginBottom: '18px' }}>
                <label style={labelFormStyle}>
                  5. Registro Fotográfico de Campo (Opcional — Puedes eliminar cualquier imagen subida por error)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={manejarSubidaFotoEvidencia}
                  style={{ fontSize: '12px' }}
                />
                {Array.isArray(formOT.fotosEvidencia) && formOT.fotosEvidencia.length > 0 && (
                  <div style={{ display: 'flex', gap: '12px', marginTop: '10px', flexWrap: 'wrap' }}>
                    {formOT.fotosEvidencia.map((f, idxFoto) => (
                      <div
                        key={f.id || idxFoto}
                        style={{
                          position: 'relative',
                          border: '1px solid #cbd5e1',
                          borderRadius: '8px',
                          padding: '4px',
                          backgroundColor: '#f8fafc',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                      >
                        <img
                          src={f.url}
                          alt="Evidencia OT"
                          style={{
                            width: '110px',
                            height: '78px',
                            objectFit: 'cover',
                            borderRadius: '6px'
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => eliminarFotoEnFormulario(f.id, idxFoto)}
                          style={{
                            width: '100%',
                            padding: '4px 6px',
                            backgroundColor: '#dc2626',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '5px',
                            fontSize: '10.5px',
                            fontWeight: '800',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '4px'
                          }}
                        >
                          <Trash2 size={11} /> Eliminar Foto
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setModalFormularioAbierto(false)}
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
                    fontWeight: '800',
                    cursor: 'pointer'
                  }}
                >
                  {modoEdicionOT ? 'Guardar Cambios en OT' : 'Registrar OT en Tablero Kanban'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL 2: EJECUCIÓN DE ACTIVIDADES (% AVANCE), FOTOS, ACTA PDF Y ENVÍO ZOHO
         ======================================================================== */}
      {otSeleccionadaDetalle && (
        <div style={modalOverlayStyle} className="no-print">
          <div
            style={{
              ...modalCardStyle,
              maxWidth: '760px',
              maxHeight: '90vh',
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
                <span style={{ fontSize: '11px', color: '#38bdf8', fontWeight: '800' }}>
                  {otSeleccionadaDetalle.folio} • {otSeleccionadaDetalle.tipo} • AVANCE:{' '}
                  {otSeleccionadaDetalle.avancePct || 0}%
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  {otSeleccionadaDetalle.titulo}
                </h3>
              </div>
              <button
                onClick={() => setOtSeleccionadaDetalle(null)}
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

            <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
              <div style={{ marginBottom: '16px' }}>
                <div style={{ fontSize: '11px', fontWeight: '800', color: '#475569', marginBottom: '6px' }}>
                  ETAPA ACTUAL EN EL TABLERO KANBAN (CLIC PARA MOVER):
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                  {COLUMNAS_KANBAN.map((c) => {
                    const activo = otSeleccionadaDetalle.estado === c.id;
                    return (
                      <button
                        key={c.id}
                        onClick={() => cambiarEstadoKanbanOT(otSeleccionadaDetalle, c.id)}
                        style={{
                          padding: '9px 8px',
                          borderRadius: '8px',
                          border: activo ? `2px solid ${c.colorCabecera}` : '1px solid #cbd5e1',
                          backgroundColor: activo ? c.colorCabecera : '#f8fafc',
                          color: activo ? '#ffffff' : '#334155',
                          fontSize: '11.5px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        {c.id}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: '14px',
                  marginBottom: '16px'
                }}
              >
                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: '900',
                    color: '#0f172a',
                    marginBottom: '8px'
                  }}
                >
                  Checklist de Actividades Técnicas (Haz clic para marcar avance o eliminar):
                </div>

                {(otSeleccionadaDetalle.actividades || []).length === 0 ? (
                  <div style={{ fontSize: '12px', color: '#64748b' }}>
                    Esta OT no tiene sub-actividades desglosadas. Puedes editarla y presionar "Generar con IA".
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: '8px' }}>
                    {otSeleccionadaDetalle.actividades.map((act, idx) => (
                      <div
                        key={act.id || idx}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          backgroundColor: act.completada ? '#ecfdf5' : '#ffffff',
                          border: act.completada
                            ? '1px solid #10b981'
                            : '1px solid #cbd5e1',
                          fontSize: '12.5px',
                          fontWeight: act.completada ? '800' : '600',
                          color: act.completada ? '#065f46' : '#0f172a'
                        }}
                      >
                        <div
                          onClick={() =>
                            toggleActividadChecklist(otSeleccionadaDetalle, act.id, idx)
                          }
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            cursor: 'pointer',
                            flex: 1
                          }}
                        >
                          {act.completada ? (
                            <CheckSquare size={18} color="#059669" />
                          ) : (
                            <Square size={18} color="#64748b" />
                          )}
                          <span>{act.descripcion}</span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            eliminarActividadChecklistDirecto(
                              otSeleccionadaDetalle,
                              act.id,
                              idx
                            )
                          }
                          title="Eliminar esta tarea del checklist"
                          style={{
                            background: '#fee2e2',
                            border: 'none',
                            color: '#991b1b',
                            borderRadius: '6px',
                            padding: '4px 6px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center'
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Fotografías con botón de borrado directo en el Modal de Detalle */}
              {Array.isArray(otSeleccionadaDetalle.fotosEvidencia) &&
                otSeleccionadaDetalle.fotosEvidencia.length > 0 && (
                  <div
                    style={{
                      backgroundColor: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: '10px',
                      padding: '14px',
                      marginBottom: '16px'
                    }}
                  >
                    <div
                      style={{
                        fontSize: '11.5px',
                        fontWeight: '900',
                        color: '#0f172a',
                        marginBottom: '8px'
                      }}
                    >
                      EVIDENCIA FOTOGRÁFICA CARGADA ({otSeleccionadaDetalle.fotosEvidencia.length}):
                    </div>
                    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                      {otSeleccionadaDetalle.fotosEvidencia.map((f, idxFoto) => (
                        <div
                          key={f.id || idxFoto}
                          style={{
                            border: '1px solid #cbd5e1',
                            borderRadius: '8px',
                            padding: '5px',
                            backgroundColor: '#ffffff',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <img
                            src={f.url}
                            alt="Evidencia"
                            style={{
                              width: '120px',
                              height: '85px',
                              objectFit: 'cover',
                              borderRadius: '6px'
                            }}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              eliminarFotoEnModalDetalle(otSeleccionadaDetalle, f.id, idxFoto)
                            }
                            style={{
                              width: '100%',
                              padding: '4px 8px',
                              backgroundColor: '#dc2626',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '5px',
                              fontSize: '10.5px',
                              fontWeight: '800',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '4px'
                            }}
                          >
                            <Trash2 size={11} /> Eliminar Foto
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              <div
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: '14px',
                  marginBottom: '16px'
                }}
              >
                <div style={{ fontSize: '11.5px', fontWeight: '900', color: '#0369a1', marginBottom: '6px' }}>
                  PROTOCOLO Y DIAGNÓSTICO DE INGENIERÍA:
                </div>
                <pre
                  style={{
                    margin: 0,
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'system-ui, sans-serif',
                    fontSize: '12px',
                    color: '#334155',
                    lineHeight: '1.45'
                  }}
                >
                  {otSeleccionadaDetalle.diagnosticoIA || 'Sin diagnóstico registrado.'}
                </pre>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => imprimirActaIndividualPDF(otSeleccionadaDetalle)}
                    style={{
                      padding: '10px 16px',
                      backgroundColor: '#059669',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      fontWeight: '800',
                      fontSize: '12px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Printer size={15} /> Imprimir Acta Oficial PDF
                  </button>

                  <button
                    onClick={() => enviarActaPorCorreoZoho(otSeleccionadaDetalle)}
                    style={{
                      padding: '10px 16px',
                      backgroundColor: '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      fontWeight: '800',
                      fontSize: '12px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Mail size={15} /> Enviar por Zoho Mail
                  </button>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    onClick={() => {
                      const actual = otSeleccionadaDetalle;
                      setOtSeleccionadaDetalle(null);
                      abrirModalEditarOT(actual);
                    }}
                    style={btnSecondaryStyle}
                  >
                    <Edit3 size={14} /> Editar Orden
                  </button>

                  <button
                    onClick={() => eliminarOT(otSeleccionadaDetalle)}
                    style={{
                      padding: '8px 14px',
                      backgroundColor: '#fee2e2',
                      color: '#991b1b',
                      border: '1px solid #fecaca',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    <Trash2 size={14} /> Eliminar OT
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const selectFilterStyle = {
  padding: '8px 10px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '12px',
  fontWeight: '700',
  backgroundColor: '#ffffff',
  color: '#0f172a'
};

const btnMoveCardStyle = (bg, color) => ({
  padding: '5px 8px',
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

const btnSecondaryStyle = {
  padding: '8px 14px',
  backgroundColor: '#f1f5f9',
  color: '#334155',
  border: '1px solid #cbd5e1',
  borderRadius: '8px',
  fontSize: '12px',
  fontWeight: '700',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '5px'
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

const labelFormStyle = {
  display: 'block',
  fontSize: '11px',
  fontWeight: '800',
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