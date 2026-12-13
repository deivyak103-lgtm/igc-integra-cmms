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
import { getEquipment, getZones } from '../../services/assetsService';
import { generarSiguienteFolioOT } from './WorkOrders';

import {
  QrCode,
  CheckCircle2,
  Wrench,
  Plus,
  Search,
  Camera,
  Printer,
  FileSpreadsheet,
  ShieldCheck,
  Trash2,
  X,
  Smartphone,
  CheckSquare
} from 'lucide-react';

const STORAGE_KEY_TICKETS = 'igc_helpdesk_tickets_v1';
const STORAGE_KEY_DELETED_TICKETS = 'igc_deleted_tickets_ids';

// Niveles de Urgencia con Tiempo Máximo de Respuesta (SLA en Horas) bajo Norma NFPA 99
const NIVELES_SLA_URGENCIA = [
  {
    id: 'CRITICA_NFPA99',
    etiqueta: '🔴 Crítica NFPA 99 Cat. 1 (Paro en Quirófano / UCI / Soporte Vital)',
    slaHorasMax: 2,
    prioridadOT: 'Crítica NFPA 99',
    colorHex: '#dc2626',
    bgHex: '#fee2e2'
  },
  {
    id: 'ALTA_OPERATIVA',
    etiqueta: '🟠 Alta (Falla en Equipo Principal / Climatización / Gases)',
    slaHorasMax: 4,
    prioridadOT: 'Alta',
    colorHex: '#ea580c',
    bgHex: '#ffedd5'
  },
  {
    id: 'MEDIA_PROGRAMADA',
    etiqueta: '🔵 Media (Desviación de Parámetros / Ruido / Fuga Menor)',
    slaHorasMax: 12,
    prioridadOT: 'Media',
    colorHex: '#0284c7',
    bgHex: '#e0f2fe'
  },
  {
    id: 'BAJA_SOLICITUD',
    etiqueta: '🟢 Baja (Inspección General / Obra Civil / Adecuación)',
    slaHorasMax: 24,
    prioridadOT: 'Baja',
    colorHex: '#059669',
    bgHex: '#dcfce7'
  }
];

const PLANTEL_ESPECIALISTAS = [
  'Ing. Deivy Meléndez — Presidente / Especialista NFPA 99',
  'Ing. Jesús Díaz — Director Ingeniería Mecánica y HVAC',
  'Jesús Ramos — Coordinador Técnico de Mantenimiento',
  'Especialista de Guardia en Electromedicina',
  'Especialista de Guardia en Gases Medicinales y Vacío'
];

const formatearFechaDDMMYYYY = (fechaISO) => {
  if (!fechaISO) return '14/11/2026';
  const partes = String(fechaISO).slice(0, 10).split('-');
  if (partes.length === 3) return `${partes[2]}/${partes[1]}/${partes[0]}`;
  return fechaISO;
};

const obtenerIdsTicketsEliminados = () => {
  try {
    const arr = JSON.parse(localStorage.getItem(STORAGE_KEY_DELETED_TICKETS) || '[]');
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
};

const agregarIdsTicketsEliminados = (ids = []) => {
  try {
    const setActual = obtenerIdsTicketsEliminados();
    ids.forEach((id) => {
      if (id) setActual.add(id);
    });
    localStorage.setItem(
      STORAGE_KEY_DELETED_TICKETS,
      JSON.stringify(Array.from(setActual))
    );
  } catch {
    // Ignorar
  }
};

const generarSiguienteCodigoTicket = (listaTickets = []) => {
  const nums = (Array.isArray(listaTickets) ? listaTickets : [])
    .map((t) => {
      const m = String(t?.codigoTicket || '').match(/(\d+)/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter((n) => !isNaN(n) && n >= 100 && n < 90000);

  const sig = nums.length > 0 ? Math.max(...nums) + 1 : 100;
  return `TKT-${String(sig).padStart(5, '0')}`;
};

export default function HelpdeskPortal({
  sedeActivaId = 'TODAS',
  sedeActivaNombre = 'Todas las Sedes Consolidado',
  usuarioActivo,
  esCEO = true,
  registrarAuditoriaBorrado
}) {
  const [modoVista, setModoVista] = useState('PANEL_CONTROL_IGC');

  const [tickets, setTickets] = useState([]);
  const [equipos, setEquipos] = useState([]);
  const [sedes, setSedes] = useState([]);
  const [plantelTecnico, setPlantelTecnico] = useState(PLANTEL_ESPECIALISTAS);
  const [cargando, setCargando] = useState(true);
  const [notificacion, setNotificacion] = useState('');

  // Filtros del Centro de Control SLA
  const [filtroEstadoKpi, setFiltroEstadoKpi] = useState('TODOS');
  const [busquedaTicket, setBusquedaTicket] = useState('');

  // Modal para Despachar Ticket y Convertir en 1 Clic a Orden de Trabajo (Kanban Módulo 4)
  const [modalDespachoOT, setModalDespachoOT] = useState({
    abierto: false,
    ticket: null,
    tecnicoAsignado: PLANTEL_ESPECIALISTAS[0],
    observacionIngenieria: ''
  });

  // Modal de Poster QR de Mesa de Ayuda
  const [modalPosterQR, setModalPosterQR] = useState(false);

  // Estado del Formulario Público / Escaneo QR del Cliente (Vista 2)
  const [busquedaEquipoCliente, setBusquedaEquipoCliente] = useState('');
  const [codigoSeguimientoCliente, setCodigoSeguimientoCliente] = useState('');
  const [ticketConsultadoCliente, setTicketConsultadoCliente] = useState(null);

  const [formReporteQR, setFormReporteQR] = useState({
    sedeId: '',
    equipoId: 'area-general',
    ubicacionManual: '',
    solicitanteNombre: '',
    solicitanteCargo: 'Jefe de Servicio Clínico / Enfermería',
    solicitanteTelefono: '',
    nivelUrgenciaId: 'ALTA_OPERATIVA',
    tituloFalla: '',
    descripcionReporte: '',
    fotoEvidenciaUrl: ''
  });

  useEffect(() => {
    cargarMesaDeAyuda();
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
  // CARGA DE TICKETS SLA SIN RESURRECCIÓN AUTOMÁTICA DE SEMILLAS BORRADAS
  // ============================================================================
  const cargarMesaDeAyuda = async () => {
    setCargando(true);
    try {
      const [listaEq, listaZonas] = await Promise.all([getEquipment(), getZones()]);
      setEquipos(Array.isArray(listaEq) ? listaEq : []);

      const sedesRaiz = (Array.isArray(listaZonas) ? listaZonas : []).filter(
        (z) => !z.parentId || z.parentId === 'ROOT' || z.tipo === 'SEDE'
      );
      setSedes(sedesRaiz);

      const usuariosReg = JSON.parse(localStorage.getItem('igc_usuarios_registrados') || '[]');
      const tecnicos = [...PLANTEL_ESPECIALISTAS];
      if (Array.isArray(usuariosReg)) {
        usuariosReg.forEach((u) => {
          if (u?.nombre) {
            const etq = `${u.nombre} — ${u.especialidad || u.cargo || 'Especialista'}`;
            if (!tecnicos.some((t) => t.toLowerCase().includes(u.nombre.toLowerCase()))) {
              tecnicos.push(etq);
            }
          }
        });
      }
      setPlantelTecnico(tecnicos);

      const idsEliminados = obtenerIdsTicketsEliminados();
      const mapaTkt = new Map();

      try {
        const [snapHelpdesk, snapSla] = await Promise.all([
          getDocs(collection(db, 'helpdeskTickets')).catch(() => null),
          getDocs(collection(db, 'ticketsSla')).catch(() => null)
        ]);

        if (snapHelpdesk) {
          snapHelpdesk.forEach((d) => {
            if (!idsEliminados.has(d.id)) {
              mapaTkt.set(d.id, { id: d.id, ...d.data() });
            }
          });
        }

        if (snapSla) {
          snapSla.forEach((d) => {
            if (!idsEliminados.has(d.id) && !mapaTkt.has(d.id)) {
              mapaTkt.set(d.id, { id: d.id, ...d.data() });
            }
          });
        }
      } catch {
        // Fallback local
      }

      const locales = JSON.parse(localStorage.getItem(STORAGE_KEY_TICKETS) || '[]');
      if (Array.isArray(locales)) {
        locales.forEach((loc) => {
          if (loc && loc.id && !idsEliminados.has(loc.id) && !mapaTkt.has(loc.id)) {
            mapaTkt.set(loc.id, loc);
          }
        });
      }

      const baseFinal = Array.from(mapaTkt.values());

      // Sincronizar automáticamente si la OT asociada ya fue Terminada
      const otsActuales = JSON.parse(localStorage.getItem('igc_workorders_cache') || '[]');
      const ticketsSincronizados = baseFinal.map((t) => {
        if (t.folioOTVinculada && Array.isArray(otsActuales)) {
          const otMatch = otsActuales.find((o) => o.folio === t.folioOTVinculada);
          if (otMatch && otMatch.estado === 'Terminada') {
            return { ...t, estadoTicket: 'RESUELTO' };
          }
        }
        return t;
      });

      setTickets(ticketsSincronizados);
      localStorage.setItem(STORAGE_KEY_TICKETS, JSON.stringify(ticketsSincronizados));

      if (sedeActivaId && sedeActivaId !== 'TODAS') {
        setFormReporteQR((prev) => ({ ...prev, sedeId: sedeActivaId }));
      } else if (sedesRaiz.length > 0) {
        setFormReporteQR((prev) => ({ ...prev, sedeId: sedesRaiz[0].id }));
      }
    } catch (error) {
      console.error('Error cargando Mesa de Ayuda QR:', error);
    } finally {
      setCargando(false);
    }
  };

  const evaluarEstadoSLATicket = (ticket) => {
    const urgenciaObj =
      NIVELES_SLA_URGENCIA.find((u) => u.id === ticket.nivelUrgenciaId) ||
      NIVELES_SLA_URGENCIA[1];
    const limiteMinutos = (Number(ticket.slaHorasMax || urgenciaObj.slaHorasMax) || 4) * 60;

    const minutosTranscurridos =
      ticket.estadoTicket === 'RESUELTO' || ticket.estadoTicket === 'EN_ATENCION_OT'
        ? Number(ticket.tiempoRespuestaMinutos || 25)
        : Math.max(
            5,
            Math.round((Date.now() - (ticket.timestampCreacion || Date.now())) / 60000)
          );

    const dentroDeSLA = minutosTranscurridos <= limiteMinutos;
    return {
      urgenciaObj,
      limiteMinutos,
      minutosTranscurridos,
      dentroDeSLA,
      etiquetaSLA: dentroDeSLA
        ? `✅ EN RANGO SLA (${minutosTranscurridos} min / Máx ${urgenciaObj.slaHorasMax}h)`
        : `⚠️ SLA EXCEDIDO (${minutosTranscurridos} min / Máx ${urgenciaObj.slaHorasMax}h)`
    };
  };

  // Filtrado de Tickets por Sede Activa, KPI y Búsqueda
  const ticketsSede = (tickets || []).filter((t) => {
    if (!sedeActivaId || sedeActivaId === 'TODAS') return true;
    return !t.sedeId || t.sedeId === sedeActivaId;
  });

  const ticketsAbiertos = ticketsSede.filter((t) => t.estadoTicket === 'ABIERTO');
  const ticketsEnAtencion = ticketsSede.filter((t) => t.estadoTicket === 'EN_ATENCION_OT');
  const ticketsResueltos = ticketsSede.filter((t) => t.estadoTicket === 'RESUELTO');

  const totalCumplenSLA = ticketsSede.filter(
    (t) => evaluarEstadoSLATicket(t).dentroDeSLA
  ).length;
  const porcentajeCumplimientoSLA =
    ticketsSede.length > 0
      ? Math.round((totalCumplenSLA / ticketsSede.length) * 100)
      : 100;

  const ticketsFiltradosTabla = ticketsSede.filter((t) => {
    if (filtroEstadoKpi === 'ABIERTOS' && t.estadoTicket !== 'ABIERTO') return false;
    if (filtroEstadoKpi === 'EN_ATENCION' && t.estadoTicket !== 'EN_ATENCION_OT')
      return false;
    if (filtroEstadoKpi === 'RESUELTOS' && t.estadoTicket !== 'RESUELTO') return false;

    if (busquedaTicket.trim() !== '') {
      const txt = `${t.codigoTicket || ''} ${t.tituloFalla || ''} ${t.equipoNombre || ''} ${
        t.solicitanteNombre || ''
      } ${t.clienteNombre || ''} ${t.folioOTVinculada || ''}`.toLowerCase();
      return txt.includes(busquedaTicket.toLowerCase());
    }
    return true;
  });

  // ============================================================================
  // 1. CREAR REPORTE DESDE EL PORTAL QR DEL CLIENTE
  // ============================================================================
  const manejarFotoReporteQR = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 640;
        const scale = img.width > maxW ? maxW / img.width : 1;
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        setFormReporteQR((prev) => ({ ...prev, fotoEvidenciaUrl: dataUrl }));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const enviarTicketDesdePortalQR = async (e) => {
    e.preventDefault();
    if (!formReporteQR.solicitanteNombre.trim() || !formReporteQR.tituloFalla.trim()) {
      alert('Por favor ingresa tu Nombre y la falla o requerimiento observado.');
      return;
    }

    const sedeObj =
      (sedes || []).find((s) => s.id === formReporteQR.sedeId) ||
      sedes[0] || {
        id: 'sede-general',
        codigo: 'CLI',
        nombre: sedeActivaNombre || 'Sede Clínica',
        rifCliente: 'J-00000000-0',
        direccionFiscal: 'Caracas'
      };

    const eqObj = (equipos || []).find((eq) => eq.id === formReporteQR.equipoId);
    const urgenciaObj =
      NIVELES_SLA_URGENCIA.find((u) => u.id === formReporteQR.nivelUrgenciaId) ||
      NIVELES_SLA_URGENCIA[1];

    const codigoGenerado = generarSiguienteCodigoTicket(tickets);
    const docId = `tkt-${Date.now()}`;

    const nuevoTicket = {
      id: docId,
      codigoTicket: codigoGenerado,
      fechaCreacionISO: new Date().toISOString().slice(0, 10),
      horaCreacion: new Date().toLocaleTimeString('es-VE', {
        hour: '2-digit',
        minute: '2-digit'
      }),
      timestampCreacion: Date.now(),
      sedeId: sedeObj.id,
      codigoCliente: sedeObj.codigo || 'CLI',
      clienteNombre: sedeObj.nombre,
      clienteRif: sedeObj.rifCliente || 'J-00000000-0',
      direccionFiscal: sedeObj.direccionFiscal || 'Caracas',
      equipoId: eqObj?.id || 'area-general',
      equipoCodigo: eqObj?.codigo || 'ÁREA-CLÍNICA',
      equipoNombre: eqObj?.nombre || formReporteQR.ubicacionManual || 'Instalación Clínica',
      ubicacionFisica:
        formReporteQR.ubicacionManual.trim() ||
        eqObj?.ubicacion ||
        sedeObj.nombre,
      solicitanteNombre: formReporteQR.solicitanteNombre.trim(),
      solicitanteCargo: formReporteQR.solicitanteCargo.trim(),
      solicitanteTelefono: formReporteQR.solicitanteTelefono.trim(),
      nivelUrgenciaId: urgenciaObj.id,
      slaHorasMax: urgenciaObj.slaHorasMax,
      tituloFalla: formReporteQR.tituloFalla.trim(),
      descripcionReporte: formReporteQR.descripcionReporte.trim(),
      estadoTicket: 'ABIERTO',
      folioOTVinculada: '',
      tecnicoAsignado: 'Pendiente Despacho IGC INTEGRA',
      tiempoRespuestaMinutos: 5,
      cumpleSLA: true,
      fotoEvidenciaUrl: formReporteQR.fotoEvidenciaUrl || ''
    };

    try {
      await setDoc(doc(db, 'helpdeskTickets', docId), nuevoTicket, { merge: true });
    } catch {
      // Guardado local sincronizado
    }

    const actualizados = [nuevoTicket, ...tickets];
    setTickets(actualizados);
    localStorage.setItem(STORAGE_KEY_TICKETS, JSON.stringify(actualizados));

    setTicketConsultadoCliente(nuevoTicket);
    setCodigoSeguimientoCliente(codigoGenerado);

    setFormReporteQR((prev) => ({
      ...prev,
      tituloFalla: '',
      descripcionReporte: '',
      fotoEvidenciaUrl: ''
    }));

    mostrarAlerta(
      `✅ Ticket ${codigoGenerado} recibido en el Centro de Control de IGC INTEGRA, C.A. (Tiempo máximo de respuesta SLA: ${urgenciaObj.slaHorasMax} horas).`
    );
  };

  // ============================================================================
  // 2. CONVERTIR TICKET EN 1 CLIC A ORDEN DE TRABAJO (INICIANDO EN OT-00100)
  // ============================================================================
  const confirmarConversionTicketAOT = async (e) => {
    e.preventDefault();
    const { ticket, tecnicoAsignado, observacionIngenieria } = modalDespachoOT;
    if (!ticket) return;

    const otsGuardadas = JSON.parse(localStorage.getItem('igc_workorders_cache') || '[]');
    const folioOT = generarSiguienteFolioOT(otsGuardadas);
    const infoSLA = evaluarEstadoSLATicket(ticket);
    const otId = `ot-${Date.now()}`;

    const nuevaOT = {
      id: otId,
      folio: folioOT,
      ticketOrigenId: ticket.id,
      ticketCodigo: ticket.codigoTicket,
      titulo: `[Helpdesk ${ticket.codigoTicket}] ${ticket.tituloFalla}`,
      title: `[Helpdesk ${ticket.codigoTicket}] ${ticket.tituloFalla}`,
      equipoId: ticket.equipoId,
      equipoCodigo: ticket.equipoCodigo,
      equipoNombre: ticket.equipoNombre,
      equipmentName: ticket.equipoNombre,
      ubicacion: ticket.ubicacionFisica,
      sedeId: ticket.sedeId,
      sedeNombre: ticket.clienteNombre,
      tipo: 'Correctivo Emergencia',
      prioridad: infoSLA.urgenciaObj.prioridadOT,
      priority: infoSLA.urgenciaObj.prioridadOT,
      estado: 'Por Hacer',
      status: 'Por Hacer',
      tecnicoAsignado,
      fechaProgramada: new Date().toISOString().slice(0, 10),
      avancePct: 15,
      diagnosticoIA:
        `■ REPORTE MESA DE AYUDA QR (${ticket.codigoTicket}):\n` +
        `• Solicitante en Sede: ${ticket.solicitanteNombre} (${ticket.solicitanteCargo}) — Tel: ${ticket.solicitanteTelefono}\n` +
        `• Nivel SLA: ${infoSLA.urgenciaObj.etiqueta}\n` +
        `• Detalle Reportado: ${ticket.descripcionReporte || ticket.tituloFalla}\n` +
        (observacionIngenieria ? `\n■ INSTRUCCIÓN DE DESPACHO IGC INTEGRA:\n${observacionIngenieria}` : ''),
      actividades: [
        {
          id: `act-sla-1-${Date.now()}`,
          descripcion: `Acudir a ${ticket.ubicacionFisica} y contactar a ${ticket.solicitanteNombre}`,
          completada: true
        },
        {
          id: `act-sla-2-${Date.now()}`,
          descripcion: `Diagnosticar y corregir en ${ticket.equipoNombre}: ${ticket.tituloFalla}`,
          completada: false
        },
        {
          id: `act-sla-3-${Date.now()}`,
          descripcion: 'Verificar parámetros bajo norma NFPA 99 y recabar firma digital en App Móvil',
          completada: false
        }
      ],
      fotosEvidencia: ticket.fotoEvidenciaUrl
        ? [{ id: 'f-tkt-' + Date.now(), fecha: ticket.fechaCreacionISO, url: ticket.fotoEvidenciaUrl }]
        : [],
      costoTotalUSD: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, 'workOrders', otId), nuevaOT, { merge: true });
    } catch {
      // Sincronizado localmente
    }

    const listaOtsActualizada = [
      nuevaOT,
      ...(Array.isArray(otsGuardadas) ? otsGuardadas : [])
    ];
    localStorage.setItem('igc_workorders_cache', JSON.stringify(listaOtsActualizada));

    const ticketActualizado = {
      ...ticket,
      estadoTicket: 'EN_ATENCION_OT',
      folioOTVinculada: folioOT,
      tecnicoAsignado,
      tiempoRespuestaMinutos: infoSLA.minutosTranscurridos,
      cumpleSLA: infoSLA.dentroDeSLA
    };

    try {
      await setDoc(doc(db, 'helpdeskTickets', ticket.id), ticketActualizado, {
        merge: true
      });
    } catch {
      // Fallback local
    }

    const nuevaListaTickets = tickets.map((x) =>
      x.id === ticket.id ? ticketActualizado : x
    );
    setTickets(nuevaListaTickets);
    localStorage.setItem(STORAGE_KEY_TICKETS, JSON.stringify(nuevaListaTickets));

    setModalDespachoOT({
      abierto: false,
      ticket: null,
      tecnicoAsignado: plantelTecnico[0],
      observacionIngenieria: ''
    });

    mostrarAlerta(
      `🚀 Ticket ${ticket.codigoTicket} convertido en la Orden de Trabajo ${folioOT} y enviado al Tablero Kanban.`
    );
  };

  const marcarTicketResueltoDirecto = async (ticket) => {
    const actualizado = {
      ...ticket,
      estadoTicket: 'RESUELTO',
      fechaCierreISO: new Date().toISOString().slice(0, 10)
    };
    try {
      await setDoc(doc(db, 'helpdeskTickets', ticket.id), actualizado, { merge: true });
    } catch {
      // Local
    }
    const nuevaLista = tickets.map((x) => (x.id === ticket.id ? actualizado : x));
    setTickets(nuevaLista);
    localStorage.setItem(STORAGE_KEY_TICKETS, JSON.stringify(nuevaLista));
    mostrarAlerta(`Ticket ${ticket.codigoTicket} cerrado como RESUELTO.`);
  };

  // ============================================================================
  // ELIMINACIÓN DEFINITIVA DE TICKETS SLA (SIN RESURRECCIÓN + AUDITORÍA)
  // ============================================================================
  const eliminarTicket = async (ticket) => {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar definitivamente la llamada de emergencia ${ticket.codigoTicket} (${ticket.tituloFalla})?`
      )
    ) {
      return;
    }

    agregarIdsTicketsEliminados([ticket.id]);

    const filtrados = tickets.filter((x) => x.id !== ticket.id);
    setTickets(filtrados);
    localStorage.setItem(STORAGE_KEY_TICKETS, JSON.stringify(filtrados));

    try {
      await Promise.all([
        deleteDoc(doc(db, 'helpdeskTickets', ticket.id)).catch(() => {}),
        deleteDoc(doc(db, 'ticketsSla', ticket.id)).catch(() => {})
      ]);
    } catch {
      // Eliminado en local y bloqueado en lista negra
    }

    await ejecutarLogAuditoria({
      modulo: 'Módulo 10 - Mesa de Ayuda QR y SLA',
      tipoRegistro: 'Ticket de Emergencia Eliminado',
      codigo: ticket.codigoTicket,
      nombre: ticket.tituloFalla,
      detalle: `Sede: ${ticket.clienteNombre || 'Clínica'} | Solicitante: ${ticket.solicitanteNombre}`
    });

    mostrarAlerta(
      `🗑️ Ticket ${ticket.codigoTicket} eliminado definitivamente y registrado en la Bitácora de Auditoría.`
    );
  };

  const vaciarTodosLosTicketsACero = async () => {
    if (
      !window.confirm(
        '⚠️ ¿Deseas eliminar TODOS los tickets de emergencia para dejar el Centro de Control SLA en 0 absoluto?'
      )
    ) {
      return;
    }

    const idsActuales = tickets.map((t) => t.id);
    agregarIdsTicketsEliminados([
      ...idsActuales,
      'tkt-hcc-001',
      'tkt-cmc-002'
    ]);

    setTickets([]);
    setTicketConsultadoCliente(null);
    localStorage.setItem(STORAGE_KEY_TICKETS, JSON.stringify([]));

    for (const idBorrar of idsActuales) {
      try {
        await Promise.all([
          deleteDoc(doc(db, 'helpdeskTickets', idBorrar)).catch(() => {}),
          deleteDoc(doc(db, 'ticketsSla', idBorrar)).catch(() => {})
        ]);
      } catch {
        // Ignorar
      }
    }

    await ejecutarLogAuditoria({
      modulo: 'Módulo 10 - Mesa de Ayuda QR y SLA',
      tipoRegistro: 'Vaciado Total de Tickets SLA a Cero',
      codigo: 'RESET-SLA',
      nombre: 'Todos los Tickets de Mesa de Ayuda',
      detalle: `Se eliminaron ${idsActuales.length} llamadas de emergencia dejando el módulo en 0.`
    });

    mostrarAlerta('✅ Centro de Control SLA en 0 absoluto.');
  };

  const exportarAuditoriaSLAExcel = () => {
    const filas = ticketsFiltradosTabla.map((t) => {
      const info = evaluarEstadoSLATicket(t);
      return {
        Ticket_Nro: t.codigoTicket,
        Fecha: t.fechaCreacionISO,
        Hora: t.horaCreacion,
        Cliente_Sede: t.clienteNombre,
        Equipo_Activo: `${t.equipoCodigo} - ${t.equipoNombre}`,
        Ubicacion: t.ubicacionFisica,
        Solicitante_Clinica: `${t.solicitanteNombre} (${t.solicitanteCargo})`,
        Telefono: t.solicitanteTelefono,
        Falla_Reportada: t.tituloFalla,
        Meta_SLA_Horas: `${t.slaHorasMax} Horas`,
        Tiempo_Respuesta_Minutos: `${info.minutosTranscurridos} min`,
        Cumplimiento_SLA: info.dentroDeSLA ? 'CUMPLIDO' : 'EXCEDIDO',
        OT_Vinculada: t.folioOTVinculada || 'Directo',
        Especialista_Asignado: t.tecnicoAsignado,
        Estado: t.estadoTicket
      };
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(filas);
    XLSX.utils.book_append_sheet(wb, ws, 'Auditoria_SLA_Helpdesk');
    XLSX.writeFile(
      wb,
      `AUDITORIA_HELPDESK_SLA_IGC_INTEGRA_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const sedeObjetoReporte =
    (sedes || []).find((s) => s.id === sedeActivaId) ||
    sedes[0] || {
      codigo: 'IGC',
      nombre: sedeActivaNombre || 'CONSOLIDADO GENERAL DE SEDES',
      rifCliente: 'J-507899632',
      direccionFiscal: 'Caracas, Distrito Capital',
      telefonoCliente: '0212-0000000',
      atencionContacto: 'Dirección Médica / Ingeniería'
    };

  const firmaCEOImagen = localStorage.getItem('igc_firma_ceo_base64') || '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* CSS DE IMPRESIÓN PDF LIMPIA */}
      <style>{`
        @media print {
          @page {
            size: portrait;
            margin: 10mm 12mm;
          }
          .no-print {
            display: none !important;
          }
          .only-print-sla {
            display: block !important;
            width: 100% !important;
            background: #ffffff !important;
            font-family: Calibri, 'Segoe UI', Arial, sans-serif !important;
            color: #000000 !important;
          }
        }
        .only-print-sla {
          display: none;
        }
      `}</style>

      {/* ========================================================================
          PLANTILLA OFICIAL PDF: CERTIFICADO DE AUDITORÍA DE TIEMPOS DE RESPUESTA (SLA)
         ======================================================================== */}
      <div className="only-print-sla">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px'
          }}
        >
          <div>
            <CorporateLogo height={64} />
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
              color: '#000000'
            }}
          >
            AUDITORÍA HELPDESK & SLA (NFPA 99)
          </div>

          <div
            style={{
              border: '1.5px solid #5b9bd5',
              borderRadius: '14px',
              padding: '8px 14px',
              minWidth: '210px',
              fontSize: '12px',
              lineHeight: '1.45'
            }}
          >
            <div style={{ fontWeight: '800', textDecoration: 'underline' }}>
              Fecha: {formatearFechaDDMMYYYY(new Date().toISOString().slice(0, 10))}
            </div>
            <div style={{ fontWeight: '800' }}>
              At´n: {sedeObjetoReporte.atencionContacto || 'Dirección Médica / Ingeniería'}
            </div>
            <div style={{ fontWeight: '800', color: '#065f46' }}>
              Efectividad SLA: {porcentajeCumplimientoSLA}% Cumplido
            </div>
          </div>
        </div>

        <div
          style={{
            border: '1.5px solid #5b9bd5',
            borderRadius: '18px',
            padding: '12px 18px',
            width: '100%',
            boxSizing: 'border-box',
            marginBottom: '14px',
            fontSize: '12px',
            lineHeight: '1.42'
          }}
        >
          <div style={{ fontWeight: '800' }}>Institución Hospitalaria Auditada:</div>
          <div style={{ fontWeight: '900', fontSize: '13.5px', textTransform: 'uppercase' }}>
            {sedeActivaId === 'TODAS'
              ? 'CONSOLIDADO GENERAL DE SEDES HOSPITALARIAS'
              : sedeObjetoReporte.nombre}
          </div>
          <div>Rif: {sedeObjetoReporte.rifCliente || 'J-00000000-0'}</div>
          <div>{sedeObjetoReporte.direccionFiscal}</div>
        </div>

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
              <th style={{ ...thPrintStyle, width: '12%' }}>Ticket / OT</th>
              <th style={{ ...thPrintStyle, width: '24%' }}>Equipo / Ubicación</th>
              <th style={{ ...thPrintStyle, width: '28%' }}>Requerimiento / Solicitante</th>
              <th style={{ ...thPrintStyle, width: '18%' }}>Tiempo Respuesta SLA</th>
              <th style={{ ...thPrintStyle, width: '18%' }}>Especialista / Estado</th>
            </tr>
          </thead>
          <tbody>
            {ticketsFiltradosTabla.map((t) => {
              const info = evaluarEstadoSLATicket(t);
              return (
                <tr key={t.id}>
                  <td style={{ ...tdPrintStyle, fontWeight: '800', textAlign: 'center' }}>
                    <div>{t.codigoTicket}</div>
                    <div style={{ fontSize: '10px', color: '#0369a1' }}>
                      {t.folioOTVinculada || 'En Cola'}
                    </div>
                  </td>
                  <td style={tdPrintStyle}>
                    <div style={{ fontWeight: '800' }}>{t.equipoNombre}</div>
                    <div style={{ fontSize: '10px' }}>{t.ubicacionFisica}</div>
                  </td>
                  <td style={tdPrintStyle}>
                    <div style={{ fontWeight: '700' }}>{t.tituloFalla}</div>
                    <div style={{ fontSize: '10px' }}>
                      Solicitó: {t.solicitanteNombre} ({t.solicitanteCargo})
                    </div>
                  </td>
                  <td style={{ ...tdPrintStyle, textAlign: 'center', fontWeight: '800' }}>
                    <div>{info.minutosTranscurridos} min</div>
                    <div style={{ fontSize: '9.5px', color: info.dentroDeSLA ? '#065f46' : '#dc2626' }}>
                      {info.dentroDeSLA ? '✓ CUMPLIDO' : 'EXCEDIDO'} (Máx {t.slaHorasMax}h)
                    </div>
                  </td>
                  <td style={tdPrintStyle}>
                    <div style={{ fontWeight: '800' }}>{t.estadoTicket}</div>
                    <div style={{ fontSize: '9.5px' }}>{t.tecnicoAsignado}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div style={{ marginTop: '30px', display: 'flex', justifyContent: 'center' }}>
          <div style={{ textAlign: 'center', width: '280px' }}>
            {firmaCEOImagen ? (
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
            ) : (
              <svg
                width="180"
                height="48"
                viewBox="0 0 220 60"
                style={{ margin: '0 auto -6px auto', display: 'block' }}
              >
                <path
                  d="M18,45 C35,12 52,52 68,20 C78,5 85,48 102,26 C118,8 128,42 148,18 C165,4 175,38 205,22"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M32,49 L195,38"
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            )}
            <div
              style={{
                borderTop: '1.5px solid #000000',
                paddingTop: '5px',
                fontWeight: '900',
                fontSize: '12px'
              }}
            >
              Ing. Deivy Meléndez
            </div>
            <div style={{ fontSize: '11px', fontWeight: '700' }}>
              Presidente / CEO — IGC INTEGRA, C.A.
            </div>
            <div style={{ fontSize: '10.5px', color: '#334155' }}>
              Rif: J-507899632 • deivy.melendez@igcintegra.com
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================
          CABECERA PRINCIPAL DEL MÓDULO 10 EN PANTALLA
         ======================================================================== */}
      <div
        className="no-print"
        style={{
          background:
            modoVista === 'PANEL_CONTROL_IGC'
              ? 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)'
              : 'linear-gradient(135deg, #065f46 0%, #0284c7 100%)',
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
                backgroundColor: '#38bdf8',
                color: '#0f172a',
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '11px',
                fontWeight: '900'
              }}
            >
              MÓDULO 10 • MESA DE AYUDA QR, PORTAL CLIENTE & AUDITORÍA SLA (NFPA 99)
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>
            {modoVista === 'PANEL_CONTROL_IGC'
              ? 'Centro de Recepción de Tickets QR, Control de Tiempos SLA y Despacho a OT'
              : 'Portal de Autogestión Hospitalaria — Reporte Rápido por Escaneo QR'}
          </h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              backgroundColor: 'rgba(255,255,255,0.14)',
              padding: '4px',
              borderRadius: '10px',
              gap: '4px'
            }}
          >
            <button
              onClick={() => setModoVista('PANEL_CONTROL_IGC')}
              style={btnSwitchModo(modoVista === 'PANEL_CONTROL_IGC')}
            >
              <ShieldCheck size={14} /> 1. Centro Control SLA (IGC)
            </button>

            <button
              onClick={() => setModoVista('PORTAL_QR_CLIENTE')}
              style={btnSwitchModo(modoVista === 'PORTAL_QR_CLIENTE')}
            >
              <Smartphone size={14} /> 2. Vista Portal Cliente (Escaneo QR)
            </button>
          </div>

          <button
            onClick={() => setModalPosterQR(true)}
            style={{
              padding: '10px 14px',
              backgroundColor: '#f59e0b',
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
            <QrCode size={15} /> QR Mesa de Ayuda
          </button>

          <button
            onClick={() => window.print()}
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
            <Printer size={15} color="#0284c7" /> PDF Auditoría SLA
          </button>

          <button
            onClick={exportarAuditoriaSLAExcel}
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

          {esCEO && tickets.length > 0 && (
            <button
              onClick={vaciarTodosLosTicketsACero}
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
              title="Vaciar todas las llamadas de emergencia a 0"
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
          VISTA 1: CENTRO DE CONTROL HELPDESK & AUDITORÍA SLA
         ======================================================================== */}
      {modoVista === 'PANEL_CONTROL_IGC' && (
        <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '14px'
            }}
          >
            {[
              {
                id: 'TODOS',
                titulo: 'Total Tickets Recibidos',
                valor: ticketsSede.length,
                sub: `Efectividad SLA Global: ${porcentajeCumplimientoSLA}%`,
                color: '#0284c7',
                bg: '#e0f2fe'
              },
              {
                id: 'ABIERTOS',
                titulo: '🔴 Nuevos / Por Despachar',
                valor: ticketsAbiertos.length,
                sub: 'Requieren asignar técnico / OT',
                color: '#dc2626',
                bg: '#fee2e2'
              },
              {
                id: 'EN_ATENCION',
                titulo: '🟠 En Atención (Con OT en Kanban)',
                valor: ticketsEnAtencion.length,
                sub: 'Especialista interviniendo activo',
                color: '#ea580c',
                bg: '#ffedd5'
              },
              {
                id: 'RESUELTOS',
                titulo: '🟢 Resueltos / Conformes',
                valor: ticketsResueltos.length,
                sub: 'Cerrados dentro de protocolo NFPA 99',
                color: '#059669',
                bg: '#dcfce7'
              }
            ].map((k) => {
              const activo = filtroEstadoKpi === k.id;
              return (
                <div
                  key={k.id}
                  onClick={() => setFiltroEstadoKpi(k.id)}
                  style={{
                    backgroundColor: activo ? k.bg : '#ffffff',
                    borderRadius: '12px',
                    padding: '14px 18px',
                    borderLeft: `5px solid ${k.color}`,
                    borderTop: activo ? `2px solid ${k.color}` : '1px solid #cbd5e1',
                    borderRight: activo ? `2px solid ${k.color}` : '1px solid #cbd5e1',
                    borderBottom: activo ? `2px solid ${k.color}` : '1px solid #cbd5e1',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ fontSize: '11.5px', fontWeight: '800', color: '#334155' }}>
                    {k.titulo}
                  </div>
                  <div style={{ fontSize: '25px', fontWeight: '900', color: '#0f172a', margin: '3px 0' }}>
                    {k.valor}
                  </div>
                  <div style={{ fontSize: '11px', color: '#475569', fontWeight: '700' }}>
                    {k.sub}
                  </div>
                </div>
              );
            })}
          </div>

          <div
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
                placeholder="Buscar ticket por código TKT-00100, médico/enfermera solicitante, equipo o folio OT..."
                value={busquedaTicket}
                onChange={(e) => setBusquedaTicket(e.target.value)}
                style={{ ...inputStyle, paddingLeft: '34px' }}
              />
            </div>

            <button
              onClick={() => setModoVista('PORTAL_QR_CLIENTE')}
              style={{
                padding: '9px 14px',
                backgroundColor: '#0284c7',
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
              <Plus size={15} /> + Simular Nuevo Ticket QR de Clínica
            </button>
          </div>

          {/* Listado de Tickets */}
          <div style={{ display: 'grid', gap: '12px' }}>
            {ticketsFiltradosTabla.length === 0 ? (
              <div
                style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '14px',
                  border: '1px solid #cbd5e1',
                  padding: '36px 20px',
                  textAlign: 'center',
                  color: '#64748b',
                  fontSize: '13px'
                }}
              >
                No hay llamadas de emergencia ni tickets activos en este momento (Centro de Control SLA en 0).
              </div>
            ) : (
              ticketsFiltradosTabla.map((t) => {
                const infoSLA = evaluarEstadoSLATicket(t);

                return (
                  <div
                    key={t.id}
                    style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '14px',
                      border: '1px solid #cbd5e1',
                      borderLeft: `6px solid ${infoSLA.urgenciaObj.colorHex}`,
                      padding: '16px 20px',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '16px',
                      boxShadow: '0 3px 6px rgba(0,0,0,0.04)'
                    }}
                  >
                    <div style={{ flex: '1 1 520px' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          flexWrap: 'wrap',
                          marginBottom: '6px'
                        }}
                      >
                        <span
                          style={{
                            fontFamily: 'monospace',
                            fontWeight: '900',
                            fontSize: '13.5px',
                            backgroundColor: '#0f172a',
                            color: '#38bdf8',
                            padding: '3px 9px',
                            borderRadius: '6px'
                          }}
                        >
                          {t.codigoTicket}
                        </span>

                        <span
                          style={{
                            backgroundColor: infoSLA.urgenciaObj.bgHex,
                            color: infoSLA.urgenciaObj.colorHex,
                            padding: '3px 9px',
                            borderRadius: '999px',
                            fontSize: '11px',
                            fontWeight: '900'
                          }}
                        >
                          {infoSLA.urgenciaObj.etiqueta}
                        </span>

                        <span
                          style={{
                            backgroundColor: infoSLA.dentroDeSLA ? '#dcfce7' : '#fee2e2',
                            color: infoSLA.dentroDeSLA ? '#166534' : '#991b1b',
                            padding: '3px 9px',
                            borderRadius: '6px',
                            fontSize: '11px',
                            fontWeight: '800'
                          }}
                        >
                          {infoSLA.etiquetaSLA}
                        </span>

                        {t.folioOTVinculada && (
                          <span
                            style={{
                              backgroundColor: '#e0f2fe',
                              color: '#0369a1',
                              padding: '3px 9px',
                              borderRadius: '6px',
                              fontSize: '11px',
                              fontWeight: '900'
                            }}
                          >
                            🔗 Vinculado a {t.folioOTVinculada}
                          </span>
                        )}
                      </div>

                      <div style={{ fontSize: '15px', fontWeight: '900', color: '#0f172a' }}>
                        {t.tituloFalla}
                      </div>

                      {t.descripcionReporte && (
                        <div style={{ fontSize: '12px', color: '#334155', marginTop: '3px' }}>
                          {t.descripcionReporte}
                        </div>
                      )}

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                          gap: '6px',
                          marginTop: '10px',
                          fontSize: '11.5px',
                          color: '#475569',
                          backgroundColor: '#f8fafc',
                          padding: '8px 12px',
                          borderRadius: '8px',
                          border: '1px solid #e2e8f0'
                        }}
                      >
                        <div>
                          <strong>🏥 Sede / Cliente:</strong> {t.clienteNombre}
                        </div>
                        <div>
                          <strong>🔧 Activo / Área:</strong> {t.equipoCodigo} — {t.equipoNombre}
                        </div>
                        <div>
                          <strong>👤 Solicitante Clínica:</strong> {t.solicitanteNombre} (
                          {t.solicitanteCargo})
                        </div>
                        <div>
                          <strong>📞 Contacto / Hora:</strong> {t.solicitanteTelefono} •{' '}
                          {t.fechaCreacionISO} ({t.horaCreacion})
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '190px' }}>
                      {t.estadoTicket === 'ABIERTO' && (
                        <button
                          onClick={() =>
                            setModalDespachoOT({
                              abierto: true,
                              ticket: t,
                              tecnicoAsignado: plantelTecnico[0],
                              observacionIngenieria: ''
                            })
                          }
                          style={{
                            padding: '10px 14px',
                            backgroundColor: '#0284c7',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '8px',
                            fontWeight: '900',
                            fontSize: '12px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                            boxShadow: '0 4px 10px rgba(2, 132, 199, 0.3)'
                          }}
                        >
                          <Wrench size={14} /> Convertir a OT (Kanban)
                        </button>
                      )}

                      {t.estadoTicket !== 'RESUELTO' && (
                        <button
                          onClick={() => marcarTicketResueltoDirecto(t)}
                          style={{
                            padding: '8px 12px',
                            backgroundColor: '#dcfce7',
                            color: '#166534',
                            border: '1px solid #86efac',
                            borderRadius: '8px',
                            fontWeight: '800',
                            fontSize: '11.5px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '5px'
                          }}
                        >
                          <CheckSquare size={14} /> Marcar Resuelto
                        </button>
                      )}

                      <button
                        onClick={() => eliminarTicket(t)}
                        style={{
                          padding: '6px 10px',
                          backgroundColor: '#fef2f2',
                          color: '#dc2626',
                          border: '1px solid #fecaca',
                          borderRadius: '6px',
                          fontWeight: '700',
                          fontSize: '11px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '4px'
                        }}
                      >
                        <Trash2 size={12} /> Eliminar
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ========================================================================
          VISTA 2: PORTAL DE AUTOGESTIÓN DEL CLIENTE / ESCANEO QR
         ======================================================================== */}
      {modoVista === 'PORTAL_QR_CLIENTE' && (
        <div
          className="no-print"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
            gap: '20px',
            alignItems: 'start'
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              border: '3px solid #0284c7',
              overflow: 'hidden',
              boxShadow: '0 15px 35px rgba(15, 23, 42, 0.12)'
            }}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                color: '#ffffff',
                padding: '18px 22px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px'
              }}
            >
              <CorporateLogo height={42} />
              <div>
                <div style={{ fontSize: '11px', color: '#38bdf8', fontWeight: '900' }}>
                  PORTAL DE ASISTENCIA INMEDIATA 24/7 • IGC INTEGRA, C.A.
                </div>
                <h2 style={{ margin: '2px 0 0 0', fontSize: '17px', fontWeight: '800' }}>
                  Reportar Falla o Solicitud Técnica (Escaneo QR)
                </h2>
              </div>
            </div>

            <form onSubmit={enviarTicketDesdePortalQR} style={{ padding: '20px' }}>
              <div style={{ marginBottom: '12px' }}>
                <label style={labelStyle}>1. Institución / Sede Hospitalaria *</label>
                <select
                  value={formReporteQR.sedeId}
                  onChange={(e) =>
                    setFormReporteQR({ ...formReporteQR, sedeId: e.target.value })
                  }
                  style={{ ...inputStyle, fontWeight: '800', backgroundColor: '#f0f9ff' }}
                >
                  {sedes.length === 0 ? (
                    <option value="">Sede Principal</option>
                  ) : (
                    sedes.map((s) => (
                      <option key={s.id} value={s.id}>
                        🏥 {s.nombre} ({s.codigo})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div style={{ marginBottom: '12px' }}>
                <label style={labelStyle}>
                  2. Equipo Escaneado con Código QR (O escribe el área abajo)
                </label>
                <input
                  type="text"
                  placeholder="Filtrar activo por código QR o nombre..."
                  value={busquedaEquipoCliente}
                  onChange={(e) => setBusquedaEquipoCliente(e.target.value)}
                  style={{ ...inputStyle, marginBottom: '6px' }}
                />
                <select
                  value={formReporteQR.equipoId}
                  onChange={(e) =>
                    setFormReporteQR({ ...formReporteQR, equipoId: e.target.value })
                  }
                  style={{ ...inputStyle, fontWeight: '700' }}
                >
                  <option value="area-general">-- Área General / Infraestructura Clínica --</option>
                  {(equipos || [])
                    .filter((eq) =>
                      `${eq.codigo || ''} ${eq.nombre || ''} ${eq.ubicacion || ''}`
                        .toLowerCase()
                        .includes(busquedaEquipoCliente.toLowerCase())
                    )
                    .map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.codigo} — {eq.nombre} ({eq.ubicacion})
                      </option>
                    ))}
                </select>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '10px',
                  marginBottom: '12px'
                }}
              >
                <div>
                  <label style={labelStyle}>Tu Nombre y Apellido *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Lic. Ana Pérez / Dr. Gómez"
                    value={formReporteQR.solicitanteNombre}
                    onChange={(e) =>
                      setFormReporteQR({
                        ...formReporteQR,
                        solicitanteNombre: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Teléfono / Extensión *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: 0414-0000000 / Ext 204"
                    value={formReporteQR.solicitanteTelefono}
                    onChange={(e) =>
                      setFormReporteQR({
                        ...formReporteQR,
                        solicitanteTelefono: e.target.value
                      })
                    }
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '12px' }}>
                <label style={labelStyle}>Nivel de Urgencia Clínica (SLA Norma NFPA 99) *</label>
                <select
                  value={formReporteQR.nivelUrgenciaId}
                  onChange={(e) =>
                    setFormReporteQR({
                      ...formReporteQR,
                      nivelUrgenciaId: e.target.value
                    })
                  }
                  style={{ ...inputStyle, fontWeight: '800' }}
                >
                  {NIVELES_SLA_URGENCIA.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.etiqueta} (Respuesta máx: {n.slaHorasMax}h)
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: '12px' }}>
                <label style={labelStyle}>Síntoma o Falla Observada *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Alarma de vacío en Quirófano 2 / Equipo no enciende..."
                  value={formReporteQR.tituloFalla}
                  onChange={(e) =>
                    setFormReporteQR({ ...formReporteQR, tituloFalla: e.target.value })
                  }
                  style={inputStyle}
                />
              </div>

              <div style={{ marginBottom: '12px' }}>
                <label style={labelStyle}>Detalles Adicionales (Opcional)</label>
                <textarea
                  rows={2}
                  placeholder="Indica piso, consultorio o detalle adicional para el ingeniero de guardia..."
                  value={formReporteQR.descripcionReporte}
                  onChange={(e) =>
                    setFormReporteQR({
                      ...formReporteQR,
                      descripcionReporte: e.target.value
                    })
                  }
                  style={inputStyle}
                />
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '10px',
                    backgroundColor: '#f1f5f9',
                    border: '1.5px dashed #0284c7',
                    borderRadius: '10px',
                    color: '#0369a1',
                    fontWeight: '800',
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                >
                  <Camera size={16} /> Adjuntar Fotografía de la Falla / Alarma
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={manejarFotoReporteQR}
                    style={{ display: 'none' }}
                  />
                </label>

                {formReporteQR.fotoEvidenciaUrl && (
                  <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <img
                      src={formReporteQR.fotoEvidenciaUrl}
                      alt="Previsualización"
                      style={{ width: '90px', height: '65px', objectFit: 'cover', borderRadius: '6px' }}
                    />
                    <button
                      type="button"
                      onClick={() => setFormReporteQR((prev) => ({ ...prev, fotoEvidenciaUrl: '' }))}
                      style={{
                        padding: '5px 10px',
                        backgroundColor: '#dc2626',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '6px',
                        fontSize: '11px',
                        fontWeight: '800',
                        cursor: 'pointer'
                      }}
                    >
                      Quitar Foto
                    </button>
                  </div>
                )}
              </div>

              <button
                type="submit"
                style={{
                  width: '100%',
                  padding: '13px',
                  backgroundColor: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '12px',
                  fontSize: '14px',
                  fontWeight: '900',
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(5, 150, 105, 0.35)'
                }}
              >
                Enviar Reporte a Ingeniería IGC INTEGRA
              </button>
            </form>
          </div>

          {/* TARJETA DERECHA: RASTREADOR DE ESTATUS DE TICKET */}
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              border: '1px solid #cbd5e1',
              padding: '22px'
            }}
          >
            <h3 style={{ margin: '0 0 8px 0', fontSize: '16px', fontWeight: '900', color: '#0f172a' }}>
              🔍 Consultar Estatus de mi Ticket en Tiempo Real
            </h3>
            <p style={{ margin: '0 0 14px 0', fontSize: '12px', color: '#64748b' }}>
              El personal del hospital puede verificar aquí si su reporte ya tiene Orden de Trabajo y qué especialista de IGC INTEGRA va en camino:
            </p>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              <input
                type="text"
                placeholder="Ej: TKT-00100"
                value={codigoSeguimientoCliente}
                onChange={(e) => setCodigoSeguimientoCliente(e.target.value)}
                style={inputStyle}
              />
              <button
                type="button"
                onClick={() => {
                  const enc = tickets.find(
                    (t) =>
                      t.codigoTicket.toLowerCase() ===
                      codigoSeguimientoCliente.trim().toLowerCase()
                  );
                  if (enc) {
                    setTicketConsultadoCliente(enc);
                  } else {
                    alert('No se encontró ningún ticket con ese código.');
                  }
                }}
                style={{
                  padding: '9px 16px',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: '800',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                Consultar
              </button>
            </div>

            {ticketConsultadoCliente && (
              <div
                style={{
                  backgroundColor: '#f0f9ff',
                  border: '1.5px solid #0284c7',
                  borderRadius: '12px',
                  padding: '16px',
                  fontSize: '12.5px'
                }}
              >
                <div style={{ fontWeight: '900', fontSize: '15px', color: '#0369a1' }}>
                  {ticketConsultadoCliente.codigoTicket} — Estado:{' '}
                  {ticketConsultadoCliente.estadoTicket}
                </div>
                <div style={{ fontWeight: '800', color: '#0f172a', marginTop: '6px' }}>
                  {ticketConsultadoCliente.tituloFalla}
                </div>
                <div style={{ marginTop: '6px', color: '#334155' }}>
                  <div>
                    <strong>Activo:</strong> {ticketConsultadoCliente.equipoNombre}
                  </div>
                  <div>
                    <strong>Especialista Asignado:</strong>{' '}
                    {ticketConsultadoCliente.tecnicoAsignado}
                  </div>
                  {ticketConsultadoCliente.folioOTVinculada && (
                    <div style={{ color: '#059669', fontWeight: '900', marginTop: '4px' }}>
                      ✓ Orden de Trabajo en Ejecución: {ticketConsultadoCliente.folioOTVinculada}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL 1: CONVERTIR TICKET EN ORDEN DE TRABAJO (KANBAN MÓDULO 4)
         ======================================================================== */}
      {modalDespachoOT.abierto && modalDespachoOT.ticket && (
        <div style={modalOverlayStyle} className="no-print">
          <div style={{ ...modalCardStyle, maxWidth: '520px' }}>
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
              <div>
                <span style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '800' }}>
                  DESPACHO INMEDIATO A TABLERO KANBAN Y APP MÓVIL
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  Convertir {modalDespachoOT.ticket.codigoTicket} en Orden de Trabajo
                </h3>
              </div>
              <button
                onClick={() => setModalDespachoOT({ ...modalDespachoOT, abierto: false })}
                style={btnCloseModalStyle}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={confirmarConversionTicketAOT} style={{ padding: '20px' }}>
              <div style={{ marginBottom: '12px' }}>
                <label style={labelStyle}>Especialista Responsable a Despachar *</label>
                <select
                  value={modalDespachoOT.tecnicoAsignado}
                  onChange={(e) =>
                    setModalDespachoOT({
                      ...modalDespachoOT,
                      tecnicoAsignado: e.target.value
                    })
                  }
                  style={inputStyle}
                >
                  {plantelTecnico.map((t, i) => (
                    <option key={i} value={t}>
                      👷 {t}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={labelStyle}>Instrucción Técnica de Despacho (Opcional)</label>
                <textarea
                  rows={3}
                  placeholder="Ej: Llevar manómetro patrón y kit de sellos de 1.5 pulg..."
                  value={modalDespachoOT.observacionIngenieria}
                  onChange={(e) =>
                    setModalDespachoOT({
                      ...modalDespachoOT,
                      observacionIngenieria: e.target.value
                    })
                  }
                  style={inputStyle}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setModalDespachoOT({ ...modalDespachoOT, abierto: false })}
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
                  Crear OT en Kanban y Notificar Técnico
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL 2: PÓSTER QR DE MESA DE AYUDA
         ======================================================================== */}
      {modalPosterQR && (
        <div style={modalOverlayStyle} className="no-print">
          <div style={{ ...modalCardStyle, maxWidth: '460px', textAlign: 'center', padding: '24px' }}>
            <CorporateLogo height={48} />
            <h3 style={{ margin: '10px 0 4px 0', fontSize: '17px', fontWeight: '900' }}>
              MESA DE AYUDA QR 24/7 — IGC INTEGRA, C.A.
            </h3>
            <p style={{ margin: '0 0 14px 0', fontSize: '12px', color: '#475569' }}>
              Sede: <strong>{sedeObjetoReporte.nombre}</strong>
            </p>

            <div
              style={{
                display: 'inline-block',
                padding: '14px',
                border: '3px solid #0f172a',
                borderRadius: '16px',
                backgroundColor: '#ffffff',
                marginBottom: '14px'
              }}
            >
              <QRCodeSVG
                value={window.location.origin}
                size={185}
                level="M"
              />
            </div>

            <div style={{ fontSize: '11.5px', color: '#334155', marginBottom: '16px' }}>
              Escanea este código QR desde cualquier teléfono móvil para reportar fallas electromédicas, HVAC, gases medicinales NFPA 99 o infraestructura.
            </div>

            <button
              onClick={() => setModalPosterQR(false)}
              style={{
                width: '100%',
                padding: '10px',
                backgroundColor: '#0f172a',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontWeight: '800',
                cursor: 'pointer'
              }}
            >
              Cerrar Vista QR
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const btnSwitchModo = (activo) => ({
  padding: '8px 12px',
  borderRadius: '8px',
  border: 'none',
  backgroundColor: activo ? '#ffffff' : 'transparent',
  color: activo ? '#0f172a' : '#ffffff',
  fontSize: '12px',
  fontWeight: '900',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '6px'
});

const thPrintStyle = {
  padding: '7px 8px',
  border: '1px solid #8ea9db',
  fontSize: '11px',
  fontWeight: '800',
  textAlign: 'left'
};

const tdPrintStyle = {
  padding: '7px 8px',
  border: '1.5px solid #000000',
  fontSize: '11px',
  wordWrap: 'break-word'
};

const labelStyle = {
  display: 'block',
  fontSize: '10.5px',
  fontWeight: '800',
  color: '#334155',
  marginBottom: '4px',
  textTransform: 'uppercase'
};

const inputStyle = {
  width: '100%',
  padding: '8px 10px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '12.5px',
  boxSizing: 'border-box'
};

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