import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import CorporateLogo from '../../components/CorporateLogo';
import { getEquipment, getZones } from '../../services/assetsService';
import { generatePreventiveChecklist } from '../../services/aiService';
import {
  getSpecialties,
  addSpecialty,
  deleteSpecialty,
  getPreventivePlans,
  createPreventivePlan,
  updatePreventivePlan,
  deletePreventivePlan,
  clearAllPreventivePlansToZero,
  linkPlanToTargets,
  executePreventivePlanCycle,
  UNIDADES_FRECUENCIA,
  calcularSiguienteFechaPreventiva
} from '../../services/maintenanceService';

import {
  ShieldAlert,
  Plus,
  Search,
  Sparkles,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Wrench,
  Link2,
  Printer,
  FileSpreadsheet,
  Edit3,
  Trash2,
  X,
  CheckSquare,
  Square,
  Cpu,
  Building2,
  Settings,
  Play,
  FileText,
  RefreshCw
} from 'lucide-react';

const PLANTEL_TECNICO_PREVENTIVO = [
  'Ing. Deivy Meléndez — Presidente / Especialista NFPA 99',
  'Ing. Jesús Díaz — Director Ingeniería Mecánica y HVAC',
  'Jesús Ramos — Coordinador Técnico de Mantenimiento',
  'Especialista en Electromedicina y Soporte de Vida',
  'Especialista en Gases Medicinales y Vacío Clínico',
  'Cuadrilla de Infraestructura y Obras Civiles'
];

export default function PreventiveAlerts({
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Todas las Sedes Consolidado',
  usuarioActivo,
  esCEO = true,
  registrarAuditoriaBorrado
}) {
  const [planes, setPlanes] = useState([]);
  const [especialidades, setEspecialidades] = useState([]);
  const [equipos, setEquipos] = useState([]);
  const [zonas, setZonas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [notificacion, setNotificacion] = useState('');

  // Filtros Interactivos del Semáforo de Confiabilidad y Buscador
  const [filtroSemaforo, setFiltroSemaforo] = useState('TODOS'); // 'TODOS' | 'VENCIDOS' | 'PROXIMOS' | 'AL_DIA'
  const [filtroEspecialidad, setFiltroEspecialidad] = useState('TODAS');
  const [busqueda, setBusqueda] = useState('');

  // 1. Modal de Gestión de Especialidades Técnicas Editables
  const [modalEspecialidadesAbierto, setModalEspecialidadesAbierto] = useState(false);
  const [nuevaEspecialidadTexto, setNuevaEspecialidadTexto] = useState('');

  // 2. Modal de Crear / Editar Plan Preventivo Maestro (Frecuencia Abierta + Sin obligar equipo)
  const [modalPlanAbierto, setModalPlanAbierto] = useState(false);
  const [modoEdicionPlan, setModoEdicionPlan] = useState(false);
  const [generandoIA, setGenerandoIA] = useState(false);
  const [nuevaActividadPlan, setNuevaActividadPlan] = useState('');

  const [formPlan, setFormPlan] = useState({
    id: '',
    codigo: '',
    nombre: '',
    especialidad: '',
    origenCriterio: 'Norma NFPA 99 / Recomendación del Fabricante',
    frecuenciaCantidad: 1,
    frecuenciaUnidad: 'Meses',
    ultimaEjecucion: new Date().toISOString().slice(0, 10),
    proximaFecha: '',
    horometroActual: 0,
    proximoHorometro: 0,
    protocoloTexto: '',
    actividadesChecklist: [],
    equiposLigadosIds: [],
    zonasLigadasIds: []
  });

  // 3. Modal de Vinculación Múltiple (Ligar / Desligar Plan a uno o varios Equipos y Áreas)
  const [modalVinculacion, setModalVinculacion] = useState({
    abierto: false,
    plan: null,
    equiposSeleccionados: {},
    zonasSeleccionadas: {},
    busquedaInterna: '',
    mostrarTodasLasSedes: true
  });

  // 4. Modal de Disparo de Ciclo Preventivo (Generar OTs en Kanban + Reprogramar)
  const [modalDispararOT, setModalDispararOT] = useState({
    abierto: false,
    plan: null,
    tecnicoAsignado: PLANTEL_TECNICO_PREVENTIVO[0]
  });

  // 5. Control de Exportación PDF Limpia (Cronograma General vs Protocolo Individual)
  const [modoImpresionPDF, setModoImpresionPDF] = useState('CRONOGRAMA_GENERAL');
  const [planSeleccionadoPDF, setPlanSeleccionadoPDF] = useState(null);

  useEffect(() => {
    cargarDatosConfiabilidad();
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

  const cargarDatosConfiabilidad = async () => {
    setCargando(true);
    try {
      const [listaPlanes, listaEsp, listaEq, listaZn] = await Promise.all([
        getPreventivePlans(),
        getSpecialties(),
        getEquipment(),
        getZones()
      ]);

      setPlanes(Array.isArray(listaPlanes) ? listaPlanes : []);
      setEspecialidades(Array.isArray(listaEsp) ? listaEsp : []);
      setEquipos(Array.isArray(listaEq) ? listaEq : []);
      setZonas(Array.isArray(listaZn) ? listaZn : []);
    } catch (error) {
      console.error('Error cargando módulo de confiabilidad:', error);
    } finally {
      setCargando(false);
    }
  };

  // ============================================================================
  // FILTRADO DE PLANES PREVENTIVOS Y CÁLCULO DE KPIS DEL SEMÁFORO
  // ============================================================================
  const planesVisiblesSede = planes.filter((p) => {
    if (!sedeActivaId || sedeActivaId === 'TODAS') return true;
    // Un plan maestro se muestra si es global ('TODAS'), si pertenece a la sede, o si tiene algún equipo/zona de esta sede ligado
    if (!p.sedeId || p.sedeId === 'TODAS' || p.sedeId === sedeActivaId) return true;

    const tieneEquipoEnSede = (p.equiposLigadosIds || []).some((eqId) => {
      const eq = equipos.find((x) => x.id === eqId);
      return eq && (eq.sedeId || eq.zoneId) === sedeActivaId;
    });
    const tieneZonaEnSede = (p.zonasLigadasIds || []).some((znId) => {
      const zn = zonas.find((x) => x.id === znId);
      return zn && (zn.sedeId || zn.id) === sedeActivaId;
    });

    return tieneEquipoEnSede || tieneZonaEnSede;
  });

  const planesVencidos = planesVisiblesSede.filter((p) =>
    String(p.estadoAlerta || '').includes('VENCIDO')
  );
  const planesProximos = planesVisiblesSede.filter((p) =>
    String(p.estadoAlerta || '').includes('PRÓXIMO')
  );
  const planesAlDia = planesVisiblesSede.filter((p) =>
    String(p.estadoAlerta || '').includes('AL DÍA')
  );

  const planesFiltradosTabla = planesVisiblesSede.filter((p) => {
    if (
      filtroSemaforo === 'VENCIDOS' &&
      !String(p.estadoAlerta || '').includes('VENCIDO')
    ) {
      return false;
    }
    if (
      filtroSemaforo === 'PROXIMOS' &&
      !String(p.estadoAlerta || '').includes('PRÓXIMO')
    ) {
      return false;
    }
    if (
      filtroSemaforo === 'AL_DIA' &&
      !String(p.estadoAlerta || '').includes('AL DÍA')
    ) {
      return false;
    }

    if (filtroEspecialidad !== 'TODAS' && p.especialidad !== filtroEspecialidad) {
      return false;
    }

    if (busqueda.trim() !== '') {
      const texto = `${p.codigo} ${p.nombre} ${p.especialidad} ${p.frecuencia} ${
        p.origenCriterio || ''
      }`.toLowerCase();
      return texto.includes(busqueda.toLowerCase());
    }

    return true;
  });

  // ============================================================================
  // 1. GESTIÓN DE ESPECIALIDADES TÉCNICAS EDITABLES
  // ============================================================================
  const manejarAgregarEspecialidad = async (e) => {
    e.preventDefault();
    if (!nuevaEspecialidadTexto.trim()) return;
    const actualizadas = await addSpecialty(nuevaEspecialidadTexto.trim());
    setEspecialidades(actualizadas);
    setNuevaEspecialidadTexto('');
    mostrarAlerta(
      `Especialidad técnica "${nuevaEspecialidadTexto.trim()}" incorporada al catálogo.`
    );
  };

  const manejarEliminarEspecialidad = async (esp) => {
    if (!window.confirm(`¿Deseas retirar la especialidad "${esp}" del catálogo?`)) return;
    const actualizadas = await deleteSpecialty(esp);
    setEspecialidades(actualizadas);
  };

  // ============================================================================
  // 2. CREACIÓN Y EDICIÓN DE PLANES PREVENTIVOS INDEPENDIENTES (FRECUENCIA ABIERTA)
  // ============================================================================
  const abrirModalCrearPlan = () => {
    setModoEdicionPlan(false);
    const hoyISO = new Date().toISOString().slice(0, 10);
    const proxDefault = calcularSiguienteFechaPreventiva(hoyISO, 1, 'Meses');

    setFormPlan({
      id: '',
      codigo: `MP-IGC-${String(planes.length + 1).padStart(3, '0')}`,
      nombre: '',
      especialidad: especialidades[0] || 'Ingeniería Hospitalaria (Norma NFPA 99)',
      origenCriterio: 'Norma NFPA 99 / Manual del Fabricante',
      frecuenciaCantidad: 1,
      frecuenciaUnidad: 'Meses',
      ultimaEjecucion: hoyISO,
      proximaFecha: proxDefault,
      horometroActual: 0,
      proximoHorometro: 500,
      protocoloTexto: '',
      actividadesChecklist: [],
      equiposLigadosIds: [],
      zonasLigadasIds: []
    });
    setModalPlanAbierto(true);
  };

  const abrirModalEditarPlan = (plan) => {
    setModoEdicionPlan(true);
    setFormPlan({
      id: plan.id,
      codigo: plan.codigo || '',
      nombre: plan.nombre || '',
      especialidad: plan.especialidad || especialidades[0] || '',
      origenCriterio: plan.origenCriterio || 'Norma NFPA 99 / Fabricante',
      frecuenciaCantidad: Number(plan.frecuenciaCantidad) || 1,
      frecuenciaUnidad: plan.frecuenciaUnidad || 'Meses',
      ultimaEjecucion: plan.ultimaEjecucion || new Date().toISOString().slice(0, 10),
      proximaFecha: plan.proximaFecha || new Date().toISOString().slice(0, 10),
      horometroActual: Number(plan.horometroActual) || 0,
      proximoHorometro: Number(plan.proximoHorometro) || 0,
      protocoloTexto: plan.protocoloTexto || '',
      actividadesChecklist: Array.isArray(plan.actividadesChecklist)
        ? plan.actividadesChecklist.map((a) =>
            typeof a === 'string' ? a : a.descripcion || ''
          )
        : [],
      equiposLigadosIds: Array.isArray(plan.equiposLigadosIds) ? plan.equiposLigadosIds : [],
      zonasLigadasIds: Array.isArray(plan.zonasLigadasIds) ? plan.zonasLigadasIds : []
    });
    setModalPlanAbierto(true);
  };

  // Recalcular próxima fecha automáticamente cuando el usuario cambia Cantidad o Unidad
  const actualizarFrecuenciaEnFormulario = (nuevaCantidad, nuevaUnidad, baseFecha) => {
    const prox = calcularSiguienteFechaPreventiva(
      baseFecha || formPlan.ultimaEjecucion,
      nuevaCantidad,
      nuevaUnidad
    );
    setFormPlan((prev) => ({
      ...prev,
      frecuenciaCantidad: nuevaCantidad,
      frecuenciaUnidad: nuevaUnidad,
      proximaFecha: prox
    }));
  };

  // Asistente IA para generar Protocolo y Rutina Preventiva según Especialidad
  const generarProtocoloPreventivoIA = async () => {
    if (!formPlan.nombre.trim()) {
      alert('Escribe primero el Nombre del Plan Preventivo para que la IA redacte la rutina exacta.');
      return;
    }
    setGenerandoIA(true);
    try {
      const resIA = await generatePreventiveChecklist({
        nombrePlan: formPlan.nombre,
        especialidad: formPlan.especialidad,
        frecuencia: `Cada ${formPlan.frecuenciaCantidad} ${formPlan.frecuenciaUnidad}`
      });

      const listaPasos = (resIA.actividadesChecklist || []).map((item) =>
        typeof item === 'string' ? item : item.descripcion
      );

      setFormPlan((prev) => ({
        ...prev,
        protocoloTexto: resIA.protocoloIntervencion || resIA.textoCompleto || prev.protocoloTexto,
        actividadesChecklist: listaPasos.length > 0 ? listaPasos : prev.actividadesChecklist
      }));
      mostrarAlerta('Rutina preventiva y protocolo NFPA 99 generados con IA.');
    } catch (err) {
      console.error('Error generando rutina IA:', err);
    } finally {
      setGenerandoIA(false);
    }
  };

  const agregarActividadPlanManual = () => {
    if (!nuevaActividadPlan.trim()) return;
    setFormPlan((prev) => ({
      ...prev,
      actividadesChecklist: [...(prev.actividadesChecklist || []), nuevaActividadPlan.trim()]
    }));
    setNuevaActividadPlan('');
  };

  const guardarPlanMaestro = async (e) => {
    e.preventDefault();
    if (!formPlan.nombre.trim() || !formPlan.codigo.trim()) {
      alert('El Código y el Nombre del Plan Preventivo son obligatorios.');
      return;
    }

    try {
      if (modoEdicionPlan && formPlan.id) {
        await updatePreventivePlan(formPlan.id, formPlan);
        mostrarAlerta(`Plan Preventivo Maestro "${formPlan.codigo}" actualizado.`);
      } else {
        await createPreventivePlan(formPlan);
        mostrarAlerta(
          `Plan Preventivo Independiente "${formPlan.codigo}" guardado en la biblioteca maestra.`
        );
      }
      setModalPlanAbierto(false);
      await cargarDatosConfiabilidad();
    } catch (error) {
      console.error('Error guardando plan preventivo:', error);
    }
  };

  const eliminarPlan = async (plan) => {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar definitivamente el Plan Preventivo Maestro "${plan.codigo} - ${plan.nombre}"?`
      )
    ) {
      return;
    }
    await deletePreventivePlan(plan.id);
    await ejecutarLogAuditoria({
      modulo: 'Módulo 5 - Ingeniería de Confiabilidad',
      tipoRegistro: 'Plan Preventivo Maestro Eliminado',
      codigo: plan.codigo,
      nombre: plan.nombre,
      detalle: `Especialidad: ${plan.especialidad} | Frecuencia: ${plan.frecuencia}`
    });
    await cargarDatosConfiabilidad();
    mostrarAlerta(`🗑️ Plan "${plan.codigo}" eliminado definitivamente de la biblioteca.`);
  };

  const vaciarTodosLosPlanesACero = async () => {
    if (
      !window.confirm(
        '⚠️ ¿Deseas eliminar TODOS los Planes Preventivos para dejar la biblioteca en 0 absoluto?'
      )
    ) {
      return;
    }
    await clearAllPreventivePlansToZero();
    await ejecutarLogAuditoria({
      modulo: 'Módulo 5 - Ingeniería de Confiabilidad',
      tipoRegistro: 'Vaciado Total de Planes Preventivos a Cero',
      codigo: 'RESET-PLANES',
      nombre: 'Todos los Planes Preventivos',
      detalle: `Se eliminaron ${planes.length} planes preventivos.`
    });
    setPlanes([]);
    mostrarAlerta('✅ Biblioteca de Planes Preventivos en 0 absoluto.');
  };

  // ============================================================================
  // 3. VINCULACIÓN MÚLTIPLE: LIGAR / DESLIGAR PLAN A MÚLTIPLES EQUIPOS Y ÁREAS
  // ============================================================================
  const abrirModalVinculacionMultiple = (plan) => {
    const mapaEq = {};
    (plan.equiposLigadosIds || []).forEach((id) => {
      mapaEq[id] = true;
    });

    const mapaZn = {};
    (plan.zonasLigadasIds || []).forEach((id) => {
      mapaZn[id] = true;
    });

    setModalVinculacion({
      abierto: true,
      plan,
      equiposSeleccionados: mapaEq,
      zonasSeleccionadas: mapaZn,
      busquedaInterna: '',
      mostrarTodasLasSedes: true
    });
  };

  const toggleSeleccionEquipoVinculo = (eqId) => {
    setModalVinculacion((prev) => ({
      ...prev,
      equiposSeleccionados: {
        ...prev.equiposSeleccionados,
        [eqId]: !prev.equiposSeleccionados[eqId]
      }
    }));
  };

  const toggleSeleccionZonaVinculo = (znId) => {
    setModalVinculacion((prev) => ({
      ...prev,
      zonasSeleccionadas: {
        ...prev.zonasSeleccionadas,
        [znId]: !prev.zonasSeleccionadas[znId]
      }
    }));
  };

  const guardarVinculacionMultiple = async () => {
    const { plan, equiposSeleccionados, zonasSeleccionadas } = modalVinculacion;
    if (!plan) return;

    const eqIds = Object.keys(equiposSeleccionados).filter((k) => equiposSeleccionados[k]);
    const znIds = Object.keys(zonasSeleccionadas).filter((k) => zonasSeleccionadas[k]);

    await linkPlanToTargets(plan.id, {
      equiposIds: eqIds,
      zonasIds: znIds
    });

    setModalVinculacion({
      abierto: false,
      plan: null,
      equiposSeleccionados: {},
      zonasSeleccionadas: {},
      busquedaInterna: '',
      mostrarTodasLasSedes: true
    });

    await cargarDatosConfiabilidad();
    mostrarAlerta(
      `Plan ${plan.codigo} sincronizado con ${eqIds.length} equipo(s) y ${znIds.length} área(s) física(s).`
    );
  };

  // ============================================================================
  // 4. DISPARAR CICLO PREVENTIVO (CREA OTs EN KANBAN + REPROGRAMA CICLO)
  // ============================================================================
  const confirmarDisparoPreventivo = async (e) => {
    e.preventDefault();
    const { plan, tecnicoAsignado } = modalDispararOT;
    if (!plan) return;

    const resultado = await executePreventivePlanCycle({
      plan,
      tecnicoAsignado,
      sedeActivaId,
      sedeActivaNombre
    });

    setModalDispararOT({
      abierto: false,
      plan: null,
      tecnicoAsignado: PLANTEL_TECNICO_PREVENTIVO[0]
    });

    await cargarDatosConfiabilidad();
    const foliosGenerados = resultado.otsGeneradas.map((o) => o.folio).join(', ');
    mostrarAlerta(
      `¡${resultado.otsGeneradas.length} Orden(es) Preventiva(s) (${foliosGenerados}) enviada(s) al Tablero Kanban! Próximo ciclo reprogramado para: ${resultado.planReprogramado.proximaFecha}.`
    );
  };

  // ============================================================================
  // 5. EXPORTACIÓN PDF Y EXCEL
  // ============================================================================
  const imprimirCronogramaGeneralPDF = () => {
    setModoImpresionPDF('CRONOGRAMA_GENERAL');
    setTimeout(() => window.print(), 200);
  };

  const imprimirProtocoloIndividualPDF = (plan) => {
    setPlanSeleccionadoPDF(plan);
    setModoImpresionPDF('PROTOCOLO_INDIVIDUAL');
    setTimeout(() => window.print(), 200);
  };

  const exportarPlanesExcel = () => {
    const filas = planesFiltradosTabla.map((p) => ({
      Codigo_Plan: p.codigo,
      Nombre_Plan_Maestro: p.nombre,
      Especialidad_Tecnica: p.especialidad,
      Frecuencia_Configurada: p.frecuencia,
      Criterio_Origen: p.origenCriterio,
      Ultima_Ejecucion: p.ultimaEjecucion,
      Proxima_Fecha: p.proximaFecha,
      Estado_Semaforo: p.estadoAlerta,
      Equipos_Ligados: (p.equiposLigadosIds || []).length,
      Areas_Fisicas_Ligadas: (p.zonasLigadasIds || []).length
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(filas);
    XLSX.utils.book_append_sheet(wb, ws, 'Planes_Preventivos_NFPA99');
    XLSX.writeFile(
      wb,
      `PLANES_PREVENTIVOS_IGC_INTEGRA_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* CSS DE IMPRESIÓN PDF LIMPIA AL 100% DE ANCHO */}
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

      {/* ========================================================================
          SECCIÓN EXCLUSIVA DE IMPRESIÓN PDF (CRONOGRAMA MAESTRO vs PROTOCOLO INDIVIDUAL)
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
                {modoImpresionPDF === 'CRONOGRAMA_GENERAL'
                  ? 'PROGRAMA MAESTRO DE INGENIERÍA DE CONFIABILIDAD Y MANTENIMIENTO PREVENTIVO (NFPA 99)'
                  : `PROTOCOLO MAESTRO DE MANTENIMIENTO PREVENTIVO — ${
                      planSeleccionadoPDF?.codigo || ''
                    }`}
              </div>
              <div style={{ fontSize: '11px', color: '#334155' }}>
                Presidente / CEO: Ing. Deivy Meléndez • Correo Corporativo: deivy.melendez@igcintegra.com
              </div>
            </div>
          </div>

          <div style={{ textAlign: 'right', fontSize: '11px', color: '#334155' }}>
            <div>
              <strong>Sede:</strong> {sedeActivaNombre}
            </div>
            <div>
              <strong>Fecha Emisión:</strong> {new Date().toISOString().slice(0, 10)}
            </div>
            <div>
              <strong>Total Planes Auditados:</strong> {planesFiltradosTabla.length}
            </div>
          </div>
        </div>

        {modoImpresionPDF === 'CRONOGRAMA_GENERAL' ? (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
            <thead>
              <tr style={{ backgroundColor: '#0f172a', color: '#ffffff', textAlign: 'left' }}>
                <th style={thPrintStyle}>Código</th>
                <th style={thPrintStyle}>Plan Preventivo Maestro</th>
                <th style={thPrintStyle}>Especialidad Técnica</th>
                <th style={thPrintStyle}>Frecuencia Configurada</th>
                <th style={thPrintStyle}>Equipos / Áreas Ligadas</th>
                <th style={thPrintStyle}>Próxima Fecha</th>
                <th style={thPrintStyle}>Semáforo Confiabilidad</th>
              </tr>
            </thead>
            <tbody>
              {planesFiltradosTabla.map((p, idx) => (
                <tr
                  key={p.id}
                  style={{
                    borderBottom: '1px solid #cbd5e1',
                    backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc'
                  }}
                >
                  <td style={{ ...tdPrintStyle, fontWeight: '900', color: '#0369a1' }}>
                    {p.codigo}
                  </td>
                  <td style={{ ...tdPrintStyle, fontWeight: '800' }}>{p.nombre}</td>
                  <td style={tdPrintStyle}>{p.especialidad}</td>
                  <td style={{ ...tdPrintStyle, fontWeight: '700' }}>{p.frecuencia}</td>
                  <td style={tdPrintStyle}>
                    {(p.equiposLigadosIds || []).length} Equipos |{' '}
                    {(p.zonasLigadasIds || []).length} Áreas
                  </td>
                  <td style={{ ...tdPrintStyle, fontWeight: '800' }}>{p.proximaFecha}</td>
                  <td style={{ ...tdPrintStyle, fontWeight: '800', color: p.colorHex }}>
                    {p.estadoAlerta}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          planSeleccionadoPDF && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px' }}>
                <tbody>
                  <tr>
                    <td style={cellLabelPrint}>Código del Plan</td>
                    <td style={{ ...cellValuePrint, fontWeight: '900', color: '#0369a1' }}>
                      {planSeleccionadoPDF.codigo}
                    </td>
                    <td style={cellLabelPrint}>Frecuencia Abierta</td>
                    <td style={{ ...cellValuePrint, fontWeight: '800' }}>
                      {planSeleccionadoPDF.frecuencia}
                    </td>
                  </tr>
                  <tr>
                    <td style={cellLabelPrint}>Nombre del Protocolo</td>
                    <td style={{ ...cellValuePrint, fontWeight: '800' }} colSpan={3}>
                      {planSeleccionadoPDF.nombre}
                    </td>
                  </tr>
                  <tr>
                    <td style={cellLabelPrint}>Especialidad Técnica</td>
                    <td style={cellValuePrint}>{planSeleccionadoPDF.especialidad}</td>
                    <td style={cellLabelPrint}>Criterio / Norma</td>
                    <td style={cellValuePrint}>{planSeleccionadoPDF.origenCriterio}</td>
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
                <div style={{ fontSize: '11px', fontWeight: '900', marginBottom: '6px' }}>
                  RUTINA Y CHECKLIST DE VERIFICACIÓN PREVENTIVA:
                </div>
                {(planSeleccionadoPDF.actividadesChecklist || []).map((act, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '6px 0',
                      borderBottom: '1px dashed #cbd5e1',
                      fontSize: '11.5px'
                    }}
                  >
                    ☐ <strong>Paso {i + 1}:</strong>{' '}
                    {typeof act === 'string' ? act : act.descripcion}
                  </div>
                ))}
              </div>
            </div>
          )
        )}
      </div>

      {/* ========================================================================
          CABECERA EJECUTIVA DEL MÓDULO 5 (INGENIERÍA DE CONFIABILIDAD)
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
              MÓDULO 5 • INGENIERÍA DE CONFIABILIDAD Y PLANES PREVENTIVOS MAESTROS
            </span>
            <span style={{ fontSize: '12px', color: '#93c5fd', fontWeight: '600' }}>
              deivy.melendez@igcintegra.com
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>
            Biblioteca de Planes Independientes, Frecuencia Abierta y Vinculación Múltiple
          </h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: '#cbd5e1' }}>
            Crea planes generales sin atarlos de antemano, personaliza especialidades y lígalos a múltiples equipos o áreas
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={abrirModalCrearPlan}
            style={{
              padding: '10px 16px',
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
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
            }}
          >
            <Plus size={16} /> + Crear Plan Preventivo Maestro
          </button>

          <button
            onClick={() => setModalEspecialidadesAbierto(true)}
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
            <Settings size={15} /> Especialidades Editables ({especialidades.length})
          </button>

          <button
            onClick={imprimirCronogramaGeneralPDF}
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
            <Printer size={15} color="#0284c7" /> PDF Cronograma
          </button>

          <button
            onClick={exportarPlanesExcel}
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
            <FileSpreadsheet size={15} /> Excel
          </button>

          {esCEO && planes.length > 0 && (
            <button
              onClick={vaciarTodosLosPlanesACero}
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
              title="Eliminar todos los planes preventivos para dejar la biblioteca en 0"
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
          SEMÁFORO INTERACTIVO DE CONFIABILIDAD (FILTRADO AL CLIC)
         ======================================================================== */}
      <div
        className="no-print"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(225px, 1fr))',
          gap: '14px'
        }}
      >
        {[
          {
            id: 'TODOS',
            titulo: 'Biblioteca Total de Planes',
            cantidad: planesVisiblesSede.length,
            sub: 'Planes maestros configurados',
            color: '#0284c7',
            bg: '#e0f2fe',
            icono: ShieldAlert
          },
          {
            id: 'VENCIDOS',
            titulo: '🔴 Vencidos / Acción Urgente',
            cantidad: planesVencidos.length,
            sub: 'Requieren disparar OT hoy',
            color: '#dc2626',
            bg: '#fee2e2',
            icono: AlertTriangle
          },
          {
            id: 'PROXIMOS',
            titulo: '🟠 Próximos a Vencer (≤ 7 días)',
            cantidad: planesProximos.length,
            sub: 'Alerta preventiva cercana',
            color: '#d97706',
            bg: '#fef3c7',
            icono: Clock
          },
          {
            id: 'AL_DIA',
            titulo: '🟢 Al Día / En Rango NFPA 99',
            cantidad: planesAlDia.length,
            sub: 'Confiabilidad dentro de norma',
            color: '#059669',
            bg: '#dcfce7',
            icono: CheckCircle2
          }
        ].map((k) => {
          const Icono = k.icono;
          const activo = filtroSemaforo === k.id;
          return (
            <div
              key={k.id}
              onClick={() => setFiltroSemaforo(k.id)}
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

      {/* ========================================================================
          TABLA DE LA BIBLIOTECA DE PLANES PREVENTIVOS MAESTROS Y VINCULACIÓN MÚLTIPLE
         ======================================================================== */}
      <div
        className="no-print"
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          border: '1px solid #cbd5e1',
          overflow: 'hidden',
          boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)'
        }}
      >
        {/* Barra de Búsqueda y Filtro por Especialidad */}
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
          <div style={{ position: 'relative', flex: '1 1 260px' }}>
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
              placeholder="Buscar plan preventivo por código, nombre, especialidad o frecuencia..."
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
            value={filtroEspecialidad}
            onChange={(e) => setFiltroEspecialidad(e.target.value)}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '12px',
              fontWeight: '700',
              backgroundColor: '#ffffff'
            }}
          >
            <option value="TODAS">Todas las Especialidades Técnicas</option>
            {especialidades.map((esp, i) => (
              <option key={i} value={esp}>
                {esp}
              </option>
            ))}
          </select>

          <button
            onClick={cargarDatosConfiabilidad}
            style={{
              padding: '8px 10px',
              backgroundColor: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              cursor: 'pointer'
            }}
            title="Sincronizar biblioteca"
          >
            <RefreshCw size={15} />
          </button>
        </div>

        {/* Tabla Principal de Planes Maestros */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                <th style={thStyle}>Código / Plan Preventivo Maestro</th>
                <th style={thStyle}>Especialidad Editable</th>
                <th style={thStyle}>Frecuencia Abierta</th>
                <th style={thStyle}>Equipos y Áreas Ligadas</th>
                <th style={thStyle}>Semáforo / Próxima Fecha</th>
                <th style={thStyle}>Acciones de Confiabilidad</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr>
                  <td colSpan={6} style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                    Cargando Biblioteca de Planes Preventivos Maestros...
                  </td>
                </tr>
              ) : planesFiltradosTabla.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                    No hay planes preventivos que coincidan con el filtro actual (Biblioteca en 0).
                  </td>
                </tr>
              ) : (
                planesFiltradosTabla.map((plan) => {
                  const eqLigadosObjetos = equipos.filter((e) =>
                    (plan.equiposLigadosIds || []).includes(e.id)
                  );
                  const znLigadasObjetos = zonas.filter((z) =>
                    (plan.zonasLigadasIds || []).includes(z.id)
                  );

                  return (
                    <tr key={plan.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      {/* Columna 1: Código y Nombre */}
                      <td style={tdStyle}>
                        <div
                          style={{
                            fontFamily: 'monospace',
                            fontWeight: '900',
                            color: '#0369a1',
                            fontSize: '12.5px'
                          }}
                        >
                          {plan.codigo}
                        </div>
                        <div
                          style={{
                            fontWeight: '800',
                            color: '#0f172a',
                            fontSize: '13px',
                            marginTop: '2px'
                          }}
                        >
                          {plan.nombre}
                        </div>
                        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                          📋 {(plan.actividadesChecklist || []).length} tareas en rutina •{' '}
                          {plan.origenCriterio || 'Norma NFPA 99'}
                        </div>
                      </td>

                      {/* Columna 2: Especialidad */}
                      <td style={tdStyle}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '4px 8px',
                            backgroundColor: '#f1f5f9',
                            border: '1px solid #cbd5e1',
                            borderRadius: '6px',
                            fontWeight: '700',
                            fontSize: '11px',
                            color: '#1e293b'
                          }}
                        >
                          {plan.especialidad}
                        </span>
                      </td>

                      {/* Columna 3: Frecuencia Abierta */}
                      <td style={tdStyle}>
                        <div style={{ fontWeight: '900', color: '#0f766e', fontSize: '12.5px' }}>
                          ⏱️ Cada {plan.frecuenciaCantidad} {plan.frecuenciaUnidad}
                        </div>
                        {String(plan.frecuenciaUnidad || '')
                          .toLowerCase()
                          .includes('hora') && (
                          <div style={{ fontSize: '10.5px', color: '#475569', marginTop: '2px' }}>
                            Actual: {plan.horometroActual || 0} h ➔ Meta:{' '}
                            <strong>{plan.proximoHorometro || 500} h</strong>
                          </div>
                        )}
                      </td>

                      {/* Columna 4: Equipos y Áreas Ligadas (Vinculación Múltiple) */}
                      <td style={tdStyle}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <span
                              style={{
                                padding: '2px 7px',
                                borderRadius: '999px',
                                backgroundColor: '#e0f2fe',
                                color: '#0369a1',
                                fontWeight: '800',
                                fontSize: '10.5px'
                              }}
                            >
                              🔧 {eqLigadosObjetos.length} Equipo(s)
                            </span>
                            <span
                              style={{
                                padding: '2px 7px',
                                borderRadius: '999px',
                                backgroundColor: '#dcfce7',
                                color: '#166534',
                                fontWeight: '800',
                                fontSize: '10.5px'
                              }}
                            >
                              🏥 {znLigadasObjetos.length} Área(s)
                            </span>
                          </div>

                          {eqLigadosObjetos.length === 0 && znLigadasObjetos.length === 0 ? (
                            <span style={{ fontSize: '10.5px', color: '#94a3b8' }}>
                              Plan independiente libre (clic en Ligar)
                            </span>
                          ) : (
                            <div
                              style={{
                                fontSize: '10.5px',
                                color: '#475569',
                                maxWidth: '240px',
                                lineHeight: '1.25'
                              }}
                            >
                              {[
                                ...eqLigadosObjetos.map((e) => e.codigo),
                                ...znLigadasObjetos.map((z) => z.codigo)
                              ]
                                .slice(0, 4)
                                .join(', ')}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Columna 5: Semáforo de Confiabilidad */}
                      <td style={tdStyle}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 8px',
                            borderRadius: '999px',
                            fontSize: '10.5px',
                            fontWeight: '900',
                            backgroundColor: plan.bgHex || '#dcfce7',
                            color: plan.colorHex || '#059669'
                          }}
                        >
                          {plan.estadoAlerta}
                        </span>
                        <div style={{ fontSize: '11px', fontWeight: '800', color: '#0f172a', marginTop: '3px' }}>
                          📅 Próx.: {plan.proximaFecha}
                        </div>
                        <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                          {plan.detalleTiempo}
                        </div>
                      </td>

                      {/* Columna 6: Botones de Vinculación Múltiple y Disparo de OT */}
                      <td style={tdStyle}>
                        <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                          <button
                            onClick={() => abrirModalVinculacionMultiple(plan)}
                            style={{
                              padding: '6px 10px',
                              backgroundColor: '#0f172a',
                              color: '#38bdf8',
                              border: 'none',
                              borderRadius: '6px',
                              fontSize: '11px',
                              fontWeight: '800',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                            title="Ligar o desligar este plan a uno o varios equipos y áreas físicas"
                          >
                            <Link2 size={13} /> Ligar / Desligar
                          </button>

                          <button
                            onClick={() =>
                              setModalDispararOT({
                                abierto: true,
                                plan,
                                tecnicoAsignado: PLANTEL_TECNICO_PREVENTIVO[0]
                              })
                            }
                            style={{
                              padding: '6px 10px',
                              backgroundColor: '#059669',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '6px',
                              fontSize: '11px',
                              fontWeight: '800',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                            title="Generar OTs Preventivas hacia el Kanban y reprogramar próximo ciclo"
                          >
                            <Play size={12} /> Disparar OT
                          </button>

                          <button
                            onClick={() => imprimirProtocoloIndividualPDF(plan)}
                            style={btnIconSmall('#f59e0b', '#0f172a')}
                            title="Imprimir Protocolo PDF Individual"
                          >
                            <FileText size={13} />
                          </button>

                          <button
                            onClick={() => abrirModalEditarPlan(plan)}
                            style={btnIconSmall('#e0f2fe', '#0369a1')}
                            title="Editar Plan Preventivo"
                          >
                            <Edit3 size={13} />
                          </button>

                          <button
                            onClick={() => eliminarPlan(plan)}
                            style={btnIconSmall('#fee2e2', '#991b1b')}
                            title="Eliminar Plan"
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

      {/* ========================================================================
          MODAL 1: GESTIÓN DE ESPECIALIDADES TÉCNICAS EDITABLES
         ======================================================================== */}
      {modalEspecialidadesAbierto && (
        <div style={modalOverlayStyle} className="no-print">
          <div style={{ ...modalCardStyle, maxWidth: '520px' }}>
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
                  CATÁLOGO DINÁMICO DE INGENIERÍA
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  Especialidades Técnicas Editables
                </h3>
              </div>
              <button
                onClick={() => setModalEspecialidadesAbierto(false)}
                style={btnCloseModalStyle}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '20px' }}>
              <form
                onSubmit={manejarAgregarEspecialidad}
                style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}
              >
                <input
                  type="text"
                  required
                  placeholder="Ej: Imagenología y Rayos X / Telemetría..."
                  value={nuevaEspecialidadTexto}
                  onChange={(e) => setNuevaEspecialidadTexto(e.target.value)}
                  style={inputFormStyle}
                />
                <button
                  type="submit"
                  style={{
                    padding: '9px 16px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '800',
                    fontSize: '12px',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  + Añadir
                </button>
              </form>

              <div
                style={{
                  maxHeight: '300px',
                  overflowY: 'auto',
                  display: 'grid',
                  gap: '6px'
                }}
              >
                {especialidades.map((esp, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 12px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12.5px',
                      fontWeight: '700',
                      color: '#0f172a'
                    }}
                  >
                    <span>{esp}</span>
                    <button
                      type="button"
                      onClick={() => manejarEliminarEspecialidad(esp)}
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
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL 2: CREAR / EDITAR PLAN PREVENTIVO INDEPENDIENTE (FRECUENCIA ABIERTA)
         ======================================================================== */}
      {modalPlanAbierto && (
        <div style={modalOverlayStyle} className="no-print">
          <div
            style={{
              ...modalCardStyle,
              maxWidth: '840px',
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
                  BIBLIOTECA DE PLANES PREVENTIVOS INDEPENDIENTES (SIN OBLIGAR EQUIPO PREVIO)
                </span>
                <h2 style={{ margin: '2px 0 0 0', fontSize: '17px', fontWeight: '800' }}>
                  {modoEdicionPlan
                    ? `Editar Plan Preventivo Maestro ${formPlan.codigo}`
                    : 'Crear Nuevo Plan Preventivo Maestro'}
                </h2>
              </div>
              <button onClick={() => setModalPlanAbierto(false)} style={btnCloseModalStyle}>
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={guardarPlanMaestro}
              style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}
            >
              {/* Bloque 1: Identificación y Especialidad Editable */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '12px',
                  marginBottom: '16px'
                }}
              >
                <div>
                  <label style={labelFormStyle}>Código del Plan Maestro *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: MP-NFPA99-005"
                    value={formPlan.codigo}
                    onChange={(e) => setFormPlan({ ...formPlan, codigo: e.target.value })}
                    style={inputFormStyle}
                  />
                </div>

                <div style={{ gridColumn: 'span 2' }}>
                  <label style={labelFormStyle}>
                    Nombre del Plan Preventivo Independiente *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Rutina de Certificación de Tomas Murales de Oxígeno y Vacío Clínico"
                    value={formPlan.nombre}
                    onChange={(e) => setFormPlan({ ...formPlan, nombre: e.target.value })}
                    style={inputFormStyle}
                  />
                </div>

                <div>
                  <label style={labelFormStyle}>Especialidad Técnica *</label>
                  <select
                    value={formPlan.especialidad}
                    onChange={(e) =>
                      setFormPlan({ ...formPlan, especialidad: e.target.value })
                    }
                    style={inputFormStyle}
                  >
                    {especialidades.map((esp, i) => (
                      <option key={i} value={esp}>
                        {esp}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ gridColumn: 'span 2' }}>
                  <label style={labelFormStyle}>
                    Criterio Técnico / Recomendación del Fabricante o Norma
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Manual del Fabricante Trane / Norma NFPA 99 Cap. 5"
                    value={formPlan.origenCriterio}
                    onChange={(e) =>
                      setFormPlan({ ...formPlan, origenCriterio: e.target.value })
                    }
                    style={inputFormStyle}
                  />
                </div>
              </div>

              {/* Bloque 2: Frecuencia Abierta según Técnico o Fabricante (Cantidad + Unidad Libre) */}
              <div
                style={{
                  backgroundColor: '#f0fdf4',
                  border: '1.5px solid #86efac',
                  borderRadius: '12px',
                  padding: '14px',
                  marginBottom: '16px'
                }}
              >
                <div
                  style={{
                    fontSize: '11.5px',
                    fontWeight: '900',
                    color: '#065f46',
                    textTransform: 'uppercase',
                    marginBottom: '10px'
                  }}
                >
                  Configuración de Frecuencia Abierta (Según Técnico o Fabricante)
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                    gap: '12px'
                  }}
                >
                  <div>
                    <label style={labelFormStyle}>Cantidad (Cada...) *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={formPlan.frecuenciaCantidad}
                      onChange={(e) =>
                        actualizarFrecuenciaEnFormulario(
                          e.target.value,
                          formPlan.frecuenciaUnidad,
                          formPlan.ultimaEjecucion
                        )
                      }
                      style={{ ...inputFormStyle, fontWeight: '900', backgroundColor: '#ffffff' }}
                    />
                  </div>

                  <div>
                    <label style={labelFormStyle}>Unidad de Frecuencia Libre *</label>
                    <select
                      value={formPlan.frecuenciaUnidad}
                      onChange={(e) =>
                        actualizarFrecuenciaEnFormulario(
                          formPlan.frecuenciaCantidad,
                          e.target.value,
                          formPlan.ultimaEjecucion
                        )
                      }
                      style={{ ...inputFormStyle, fontWeight: '800', backgroundColor: '#ffffff' }}
                    >
                      {UNIDADES_FRECUENCIA.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={labelFormStyle}>Fecha Base / Último Mtto.</label>
                    <input
                      type="date"
                      value={formPlan.ultimaEjecucion}
                      onChange={(e) =>
                        actualizarFrecuenciaEnFormulario(
                          formPlan.frecuenciaCantidad,
                          formPlan.frecuenciaUnidad,
                          e.target.value
                        )
                      }
                      style={{ ...inputFormStyle, backgroundColor: '#ffffff' }}
                    />
                  </div>

                  <div>
                    <label style={labelFormStyle}>Próxima Fecha Calculada *</label>
                    <input
                      type="date"
                      required
                      value={formPlan.proximaFecha}
                      onChange={(e) =>
                        setFormPlan({ ...formPlan, proximaFecha: e.target.value })
                      }
                      style={{
                        ...inputFormStyle,
                        fontWeight: '800',
                        color: '#0369a1',
                        backgroundColor: '#ffffff'
                      }}
                    />
                  </div>
                </div>

                {String(formPlan.frecuenciaUnidad || '')
                  .toLowerCase()
                  .includes('hora') && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '12px',
                      marginTop: '12px'
                    }}
                  >
                    <div>
                      <label style={labelFormStyle}>Horómetro Actual Registrado (Horas)</label>
                      <input
                        type="number"
                        value={formPlan.horometroActual}
                        onChange={(e) =>
                          setFormPlan({
                            ...formPlan,
                            horometroActual: Number(e.target.value),
                            proximoHorometro:
                              Number(e.target.value) + Number(formPlan.frecuenciaCantidad || 500)
                          })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff' }}
                      />
                    </div>
                    <div>
                      <label style={labelFormStyle}>Próximo Horómetro Meta (Horas)</label>
                      <input
                        type="number"
                        value={formPlan.proximoHorometro}
                        onChange={(e) =>
                          setFormPlan({
                            ...formPlan,
                            proximoHorometro: Number(e.target.value)
                          })
                        }
                        style={{ ...inputFormStyle, backgroundColor: '#ffffff', fontWeight: '800' }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Bloque 3: Generador IA de Rutina y Checklist */}
              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '12px',
                  padding: '14px',
                  marginBottom: '18px'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '10px',
                    flexWrap: 'wrap',
                    gap: '8px'
                  }}
                >
                  <label style={{ ...labelFormStyle, margin: 0 }}>
                    Protocolo Técnico y Pasos de la Rutina Preventiva
                  </label>
                  <button
                    type="button"
                    disabled={generandoIA}
                    onClick={generarProtocoloPreventivoIA}
                    style={{
                      padding: '7px 14px',
                      background: 'linear-gradient(135deg, #4f46e5 0%, #0284c7 100%)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      fontSize: '11.5px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Sparkles size={14} />
                    {generandoIA
                      ? 'Generando Rutina NFPA 99...'
                      : 'Autocompletar Rutina y Checklist con IA'}
                  </button>
                </div>

                <textarea
                  rows={3}
                  placeholder="Resumen normativo y recomendaciones de seguridad del plan..."
                  value={formPlan.protocoloTexto}
                  onChange={(e) =>
                    setFormPlan({ ...formPlan, protocoloTexto: e.target.value })
                  }
                  style={{ ...inputFormStyle, marginBottom: '12px' }}
                />

                <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                  <input
                    type="text"
                    placeholder="Escribir paso de inspección o medición..."
                    value={nuevaActividadPlan}
                    onChange={(e) => setNuevaActividadPlan(e.target.value)}
                    style={inputFormStyle}
                  />
                  <button
                    type="button"
                    onClick={agregarActividadPlanManual}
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
                    + Añadir Paso
                  </button>
                </div>

                <div style={{ display: 'grid', gap: '6px' }}>
                  {(formPlan.actividadesChecklist || []).map((paso, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '7px 10px',
                        backgroundColor: '#ffffff',
                        borderRadius: '6px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px'
                      }}
                    >
                      <span>
                        <strong>Paso {idx + 1}:</strong> {paso}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormPlan((prev) => ({
                            ...prev,
                            actividadesChecklist: prev.actividadesChecklist.filter(
                              (_, i) => i !== idx
                            )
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

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setModalPlanAbierto(false)}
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
                  {modoEdicionPlan
                    ? 'Guardar Cambios del Plan'
                    : 'Guardar en Biblioteca de Planes Maestros'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL 3: VINCULACIÓN MÚLTIPLE (LIGAR / DESLIGAR A EQUIPOS Y ÁREAS FÍSICAS)
         ======================================================================== */}
      {modalVinculacion.abierto && modalVinculacion.plan && (
        <div style={modalOverlayStyle} className="no-print">
          <div
            style={{
              ...modalCardStyle,
              maxWidth: '920px',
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
                <span style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '800' }}>
                  VINCULACIÓN MÚLTIPLE BIDIRECCIONAL • ESTILO MP SOFTWARE
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  Ligar / Desligar Plan "{modalVinculacion.plan.codigo} —{' '}
                  {modalVinculacion.plan.nombre}"
                </h3>
              </div>
              <button
                onClick={() =>
                  setModalVinculacion({ ...modalVinculacion, abierto: false, plan: null })
                }
                style={btnCloseModalStyle}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '18px 22px', overflowY: 'auto', flex: 1 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  marginBottom: '14px'
                }}
              >
                <input
                  type="text"
                  placeholder="Buscar equipos o áreas por código, nombre o sede..."
                  value={modalVinculacion.busquedaInterna}
                  onChange={(e) =>
                    setModalVinculacion({
                      ...modalVinculacion,
                      busquedaInterna: e.target.value
                    })
                  }
                  style={{ ...inputFormStyle, flex: 1 }}
                />

                <label style={{ fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={modalVinculacion.mostrarTodasLasSedes}
                    onChange={(e) =>
                      setModalVinculacion({
                        ...modalVinculacion,
                        mostrarTodasLasSedes: e.target.checked
                      })
                    }
                  />{' '}
                  Mostrar activos y áreas de todas las sedes
                </label>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '16px'
                }}
              >
                {/* Columna A: Equipos del Parque Tecnológico */}
                <div
                  style={{
                    border: '1px solid #cbd5e1',
                    borderRadius: '12px',
                    padding: '12px',
                    backgroundColor: '#f8fafc'
                  }}
                >
                  <div
                    style={{
                      fontSize: '12.5px',
                      fontWeight: '900',
                      color: '#0369a1',
                      marginBottom: '10px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Cpu size={16} /> 1. Ligar / Desligar a Equipos Tecnológicos
                  </div>

                  <div
                    style={{
                      maxHeight: '340px',
                      overflowY: 'auto',
                      display: 'grid',
                      gap: '6px'
                    }}
                  >
                    {equipos
                      .filter((eq) => {
                        if (
                          !modalVinculacion.mostrarTodasLasSedes &&
                          sedeActivaId !== 'TODAS' &&
                          (eq.sedeId || eq.zoneId) !== sedeActivaId
                        ) {
                          return false;
                        }
                        if (!modalVinculacion.busquedaInterna.trim()) return true;
                        return `${eq.codigo} ${eq.nombre} ${eq.ubicacion || ''}`
                          .toLowerCase()
                          .includes(modalVinculacion.busquedaInterna.toLowerCase());
                      })
                      .map((eq) => {
                        const marcado = !!modalVinculacion.equiposSeleccionados[eq.id];
                        return (
                          <div
                            key={eq.id}
                            onClick={() => toggleSeleccionEquipoVinculo(eq.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '8px 10px',
                              borderRadius: '8px',
                              backgroundColor: marcado ? '#e0f2fe' : '#ffffff',
                              border: marcado ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                              cursor: 'pointer',
                              fontSize: '12px'
                            }}
                          >
                            {marcado ? (
                              <CheckSquare size={17} color="#0284c7" />
                            ) : (
                              <Square size={17} color="#94a3b8" />
                            )}
                            <div>
                              <div style={{ fontWeight: '800', color: '#0f172a' }}>
                                {eq.codigo} — {eq.nombre}
                              </div>
                              <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                                📍 {eq.ubicacion}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* Columna B: Áreas y Localizaciones Físicas */}
                <div
                  style={{
                    border: '1px solid #cbd5e1',
                    borderRadius: '12px',
                    padding: '12px',
                    backgroundColor: '#f8fafc'
                  }}
                >
                  <div
                    style={{
                      fontSize: '12.5px',
                      fontWeight: '900',
                      color: '#059669',
                      marginBottom: '10px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Building2 size={16} /> 2. Ligar / Desligar a Áreas / Localizaciones
                  </div>

                  <div
                    style={{
                      maxHeight: '340px',
                      overflowY: 'auto',
                      display: 'grid',
                      gap: '6px'
                    }}
                  >
                    {zonas
                      .filter((zn) => {
                        if (
                          !modalVinculacion.mostrarTodasLasSedes &&
                          sedeActivaId !== 'TODAS' &&
                          (zn.sedeId || zn.id) !== sedeActivaId
                        ) {
                          return false;
                        }
                        if (!modalVinculacion.busquedaInterna.trim()) return true;
                        return `${zn.codigo} ${zn.nombre} ${zn.centroCostos || ''}`
                          .toLowerCase()
                          .includes(modalVinculacion.busquedaInterna.toLowerCase());
                      })
                      .map((zn) => {
                        const marcado = !!modalVinculacion.zonasSeleccionadas[zn.id];
                        return (
                          <div
                            key={zn.id}
                            onClick={() => toggleSeleccionZonaVinculo(zn.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '8px 10px',
                              borderRadius: '8px',
                              backgroundColor: marcado ? '#dcfce7' : '#ffffff',
                              border: marcado ? '1.5px solid #059669' : '1px solid #e2e8f0',
                              cursor: 'pointer',
                              fontSize: '12px'
                            }}
                          >
                            {marcado ? (
                              <CheckSquare size={17} color="#059669" />
                            ) : (
                              <Square size={17} color="#94a3b8" />
                            )}
                            <div>
                              <div style={{ fontWeight: '800', color: '#0f172a' }}>
                                {zn.codigo} — {zn.nombre}
                              </div>
                              <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                                C. Costos: {zn.centroCostos || 'CC-GEN'}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '10px',
                  marginTop: '18px'
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    setModalVinculacion({ ...modalVinculacion, abierto: false, plan: null })
                  }
                  style={btnSecondaryStyle}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={guardarVinculacionMultiple}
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
                  Guardar Vinculación Múltiple en Equipos y Áreas
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL 4: DISPARAR OT PREVENTIVA HACIA EL KANBAN Y REPROGRAMAR CICLO
         ======================================================================== */}
      {modalDispararOT.abierto && modalDispararOT.plan && (
        <div style={modalOverlayStyle} className="no-print">
          <div style={{ ...modalCardStyle, maxWidth: '500px' }}>
            <div
              style={{
                backgroundColor: '#059669',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <span style={{ fontSize: '10.5px', fontWeight: '800', opacity: 0.9 }}>
                  EJECUCIÓN Y REPROGRAMACIÓN CÍCLICA AUTOMÁTICA
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  Disparar OT Preventiva — {modalDispararOT.plan.codigo}
                </h3>
              </div>
              <button
                onClick={() => setModalDispararOT({ ...modalDispararOT, abierto: false })}
                style={btnCloseModalStyle}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={confirmarDisparoPreventivo} style={{ padding: '20px' }}>
              <p style={{ marginTop: 0, fontSize: '12.5px', color: '#334155', lineHeight: '1.45' }}>
                Se generarán automáticamente las <strong>Órdenes de Trabajo Preventivas</strong> (con numeración secuencial desde <strong>OT-00100</strong>) en la columna <strong>"1. Por Hacer"</strong> del Tablero Kanban para todos los equipos/áreas ligados a este plan, y la próxima fecha se adelantará en{' '}
                <strong>
                  {modalDispararOT.plan.frecuenciaCantidad}{' '}
                  {modalDispararOT.plan.frecuenciaUnidad}
                </strong>
                .
              </p>

              <div style={{ marginBottom: '16px' }}>
                <label style={labelFormStyle}>Especialista / Técnico Responsable *</label>
                <select
                  value={modalDispararOT.tecnicoAsignado}
                  onChange={(e) =>
                    setModalDispararOT({
                      ...modalDispararOT,
                      tecnicoAsignado: e.target.value
                    })
                  }
                  style={inputFormStyle}
                >
                  {PLANTEL_TECNICO_PREVENTIVO.map((t, i) => (
                    <option key={i} value={t}>
                      👷 {t}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setModalDispararOT({ ...modalDispararOT, abierto: false })}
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
                  Confirmar Disparo de OT y Reprogramar Ciclo
                </button>
              </div>
            </form>
          </div>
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

const btnIconSmall = (bg, color) => ({
  padding: '6px 8px',
  backgroundColor: bg,
  color: color,
  border: 'none',
  borderRadius: '6px',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center'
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