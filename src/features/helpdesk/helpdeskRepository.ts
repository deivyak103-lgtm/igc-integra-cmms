import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc
} from 'firebase/firestore';
import { db } from '../../config/firebase';
import {
  generateEntityId,
  hoyCaracasISO
} from '../../domain/finance/treasuryMath.js';
import { getEquipment, getZones } from '../../services/assetsService';
import { getWorkOrders } from '../../services/maintenanceService';
import { registrarAuditoriaBorrado } from '../../shared/lib/auditLogger';
import {
  canUserConvertTicketToOt,
  canUserDeleteTicket,
  canUserManageHelpdesk,
  DEFAULT_HELPDESK_SPECIALISTS,
  generateNextTicketCode,
  generateNextWorkOrderFolio,
  normalizeHelpdeskDirectoryStaff,
  normalizeTicketPriority,
  normalizeTicketStatus,
  TICKET_PRIORITY_META,
  TICKET_STATUS_META,
  type EnrichedTicketRecord,
  type HelpdeskDirectoryStaffMember,
  type TicketPriorityKey,
  type TicketStatusKey
} from './helpdeskViewModel';

const TICKETS_CACHE_KEY = 'igc_helpdesk_tickets_v1';
const DELETED_TICKETS_CACHE_KEY = 'igc_deleted_tickets_ids';
const WORKORDERS_CACHE_KEY = 'igc_workorders_cache';
const DELETED_WORKORDERS_CACHE_KEY = 'igc_deleted_workorders_ids';

export interface HelpdeskWorkspaceBundle {
  tickets: Array<Record<string, unknown>>;
  zones: Array<Record<string, unknown>>;
  equipment: Array<Record<string, unknown>>;
  workOrders: Array<Record<string, unknown>>;
  directoryStaff: HelpdeskDirectoryStaffMember[];
}

export interface SaveTicketInput {
  id?: string;
  codigoTicket?: string;
  sedeId: string;
  sedeNombre?: string;
  sedeCodigo?: string;
  areaNombre?: string;
  ubicacionFisica?: string;
  equipoId?: string;
  equipoCodigo?: string;
  equipoNombre?: string;
  priorityKey: TicketPriorityKey;
  statusKey?: TicketStatusKey;
  titulo: string;
  descripcion?: string;
  solicitanteNombre: string;
  solicitanteCargo?: string;
  solicitanteTelefono?: string;
  solicitanteEmail?: string;
  tecnicoAsignadoUid?: string;
  tecnicoAsignado?: string;
  respuestaTecnica?: string;
  fotoEvidenciaUrl?: string;
}

export interface PublicQrTicketInput {
  sedeId?: string;
  sedeNombre?: string;
  equipoId?: string;
  equipoCodigo?: string;
  equipoNombre?: string;
  ubicacionFisica?: string;
  priorityKey: TicketPriorityKey;
  titulo: string;
  descripcion?: string;
  solicitanteNombre: string;
  solicitanteCargo?: string;
  solicitanteTelefono?: string;
  solicitanteEmail?: string;
  fotoEvidenciaUrl?: string;
}

export interface EscalateTicketOptions {
  tecnicoAsignadoUid?: string;
  tecnicoAsignado?: string;
  instruccionDespacho?: string;
}

export interface EscalateTicketResult {
  workOrder: Record<string, unknown>;
  updatedTicket: Record<string, unknown>;
}

function readLocalIdSet(storageKey: string): Set<string> {
  if (typeof window === 'undefined') return new Set<string>();
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return new Set<string>();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set<string>();
    return new Set(parsed.map((v) => String(v || '').trim()).filter(Boolean));
  } catch {
    return new Set<string>();
  }
}

function formatCaracasHHMM(date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Caracas',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(date);
    const hh = parts.find((p) => p.type === 'hour')?.value ?? '08';
    const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
    return `${hh}:${mm}`;
  } catch {
    return '08:00';
  }
}

function syncTicketLocalCache(
  upsertedTicket: Record<string, unknown> | null,
  deletedTicketId?: string
): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(TICKETS_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const safeList: Array<Record<string, unknown>> = Array.isArray(parsed)
      ? parsed
      : [];

    if (deletedTicketId) {
      const nextList = safeList.filter(
        (item) => String(item?.id || '') !== deletedTicketId
      );
      window.localStorage.setItem(TICKETS_CACHE_KEY, JSON.stringify(nextList));
      const deletedSet = readLocalIdSet(DELETED_TICKETS_CACHE_KEY);
      deletedSet.add(deletedTicketId);
      window.localStorage.setItem(
        DELETED_TICKETS_CACHE_KEY,
        JSON.stringify(Array.from(deletedSet))
      );
      return;
    }

    if (upsertedTicket && upsertedTicket.id) {
      const cleanId = String(upsertedTicket.id);
      const nextList = [
        upsertedTicket,
        ...safeList.filter((item) => String(item?.id || '') !== cleanId)
      ];
      window.localStorage.setItem(TICKETS_CACHE_KEY, JSON.stringify(nextList));
      const deletedSet = readLocalIdSet(DELETED_TICKETS_CACHE_KEY);
      if (deletedSet.has(cleanId)) {
        deletedSet.delete(cleanId);
        window.localStorage.setItem(
          DELETED_TICKETS_CACHE_KEY,
          JSON.stringify(Array.from(deletedSet))
        );
      }
    }
  } catch {
    // Ignorar errores de cuota en localStorage
  }
}

function appendWorkOrderToLocalCache(
  workOrder: Record<string, unknown>
): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(WORKORDERS_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const safeList: Array<Record<string, unknown>> = Array.isArray(parsed)
      ? parsed
      : [];
    const cleanId = String(workOrder.id || '');
    const nextList = [
      workOrder,
      ...safeList.filter((item) => String(item?.id || '') !== cleanId)
    ];
    window.localStorage.setItem(WORKORDERS_CACHE_KEY, JSON.stringify(nextList));
  } catch {
    // Ignorar errores de cuota en localStorage
  }
}

async function fetchDirectoryStaffSafe(): Promise<
  HelpdeskDirectoryStaffMember[]
> {
  try {
    const snap = await getDocs(collection(db, 'igc_directorio_interno'));
    const rows: Array<Record<string, unknown>> = [];
    snap.forEach((docSnap) => {
      rows.push({ uid: docSnap.id, ...docSnap.data() });
    });
    const normalized = normalizeHelpdeskDirectoryStaff(rows);
    if (normalized.length > 0) return normalized;
  } catch {
    // Fallback sin bloquear carga
  }

  return DEFAULT_HELPDESK_SPECIALISTS.map((label, idx) => {
    const [nombrePart, cargoPart] = label.split(' — ');
    return {
      uid: `staff-fallback-${idx + 1}`,
      nombre: (nombrePart || label).trim(),
      cargo: (cargoPart || 'Especialista Técnico').trim(),
      especialidad: (cargoPart || '').trim(),
      rol: 'ESPECIALISTA',
      sedeAsignada: 'TODAS',
      displayLabel: label
    };
  });
}

async function fetchWorkOrdersTolerant(): Promise<
  Array<Record<string, unknown>>
> {
  const deletedIds = readLocalIdSet(DELETED_WORKORDERS_CACHE_KEY);
  const byId = new Map<string, Record<string, unknown>>();

  try {
    const snap = await getDocs(collection(db, 'workOrders'));
    snap.forEach((docSnap) => {
      if (!deletedIds.has(docSnap.id)) {
        byId.set(docSnap.id, {
          ...docSnap.data(),
          id: docSnap.id,
          _firestoreId: docSnap.id
        });
      }
    });
  } catch {
    const fallback = await getWorkOrders().catch(() => []);
    if (Array.isArray(fallback)) {
      for (const item of fallback) {
        const cleanId = String(item?.id || '').trim();
        if (cleanId && !deletedIds.has(cleanId) && !byId.has(cleanId)) {
          byId.set(cleanId, item);
        }
      }
    }
  }

  return Array.from(byId.values());
}

async function fetchTicketsTolerant(): Promise<Array<Record<string, unknown>>> {
  const deletedIds = readLocalIdSet(DELETED_TICKETS_CACHE_KEY);
  const byId = new Map<string, Record<string, unknown>>();

  const [helpdeskSnap, qrIncomingSnap] = await Promise.all([
    getDocs(collection(db, 'helpdeskTickets')).catch(() => null),
    getDocs(collection(db, 'tickets_qr_entrantes')).catch(() => null)
  ]);

  if (helpdeskSnap) {
    helpdeskSnap.forEach((docSnap) => {
      if (!deletedIds.has(docSnap.id)) {
        byId.set(docSnap.id, {
          ...docSnap.data(),
          id: docSnap.id,
          _firestoreId: docSnap.id,
          _sourceCollection: 'helpdeskTickets'
        });
      }
    });
  }

  if (qrIncomingSnap) {
    qrIncomingSnap.forEach((docSnap) => {
      if (!deletedIds.has(docSnap.id) && !byId.has(docSnap.id)) {
        byId.set(docSnap.id, {
          ...docSnap.data(),
          id: docSnap.id,
          _firestoreId: docSnap.id,
          _sourceCollection: 'tickets_qr_entrantes'
        });
      }
    });
  }

  if (byId.size === 0 && typeof window !== 'undefined') {
    try {
      const localRaw = window.localStorage.getItem(TICKETS_CACHE_KEY);
      const localList = localRaw ? JSON.parse(localRaw) : [];
      if (Array.isArray(localList)) {
        for (const loc of localList) {
          const cleanId = String(loc?.id || '').trim();
          if (cleanId && !deletedIds.has(cleanId) && !byId.has(cleanId)) {
            byId.set(cleanId, {
              ...loc,
              _sourceCollection:
                loc?._sourceCollection === 'tickets_qr_entrantes'
                  ? 'tickets_qr_entrantes'
                  : 'helpdeskTickets'
            });
          }
        }
      }
    } catch {
      // Ignorar fallback local corrupto
    }
  }

  const finalTickets = Array.from(byId.values());
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        TICKETS_CACHE_KEY,
        JSON.stringify(finalTickets)
      );
    } catch {
      // Ignorar cuota de almacenamiento
    }
  }

  return finalTickets;
}

/**
 * Carga paralela tolerante de Mesa de Ayuda QR sin tocar nunca perfiles privados con PII.
 */
export async function fetchHelpdeskWorkspaceBundle(
  sedesFallback: Array<Record<string, unknown>> = []
): Promise<HelpdeskWorkspaceBundle> {
  const [tickets, zonesRes, equipmentRes, workOrders, directoryStaff] =
    await Promise.all([
      fetchTicketsTolerant(),
      getZones().catch(() => []),
      getEquipment().catch(() => []),
      fetchWorkOrdersTolerant(),
      fetchDirectoryStaffSafe()
    ]);

  const zones =
    Array.isArray(zonesRes) && zonesRes.length > 0
      ? (zonesRes as Array<Record<string, unknown>>)
      : sedesFallback;

  const equipment = Array.isArray(equipmentRes)
    ? (equipmentRes as Array<Record<string, unknown>>)
    : [];

  return {
    tickets,
    zones,
    equipment,
    workOrders,
    directoryStaff
  };
}

function stripInternalMetaKeys(
  raw: Record<string, unknown>
): Record<string, unknown> {
  const copy = { ...raw };
  delete copy._firestoreId;
  delete copy._sourceCollection;
  return copy;
}

/**
 * Crea o actualiza un ticket interno en `helpdeskTickets` (o actualiza `tickets_qr_entrantes`
 * respetando sus campos inmutables si provino del buzón público QR).
 */
export async function saveTicketRecord(
  payload: SaveTicketInput,
  existingRawDoc?: Record<string, unknown> | null,
  usuarioActivo?: Record<string, unknown> | null,
  allExistingTickets: Array<Record<string, unknown>> = [],
  esCEO = false
): Promise<Record<string, unknown>> {
  if (!canUserManageHelpdesk(usuarioActivo, esCEO)) {
    throw new Error('Tu perfil actual no cuenta con permisos para modificar tickets.');
  }

  const titulo = String(payload.titulo || '').trim();
  if (titulo.length < 2) {
    throw new Error('Ingresa el asunto o falla reportada (mínimo 2 caracteres).');
  }

  const solicitanteNombre = String(payload.solicitanteNombre || '').trim();
  if (solicitanteNombre.length < 2) {
    throw new Error('Ingresa el nombre del reportante o solicitante.');
  }

  const sedeId = String(payload.sedeId || '').trim();
  if (!sedeId || sedeId.toUpperCase() === 'TODAS') {
    throw new Error('Selecciona la sede o institución del reporte.');
  }

  const isEditing = Boolean(existingRawDoc?.id || payload.id);
  const ticketId = String(
    existingRawDoc?.id || payload.id || generateEntityId('tkt')
  ).trim();
  const now = new Date();
  const nowISO = now.toISOString();
  const todayCaracas = hoyCaracasISO(now);

  const codigoTicket = (
    String(payload.codigoTicket || existingRawDoc?.codigoTicket || '').trim() ||
    generateNextTicketCode(allExistingTickets)
  ).toUpperCase();

  const priorityKey = normalizeTicketPriority(payload.priorityKey);
  const priorityMeta = TICKET_PRIORITY_META[priorityKey];

  const hasLinkedOt = Boolean(
    existingRawDoc?.folioOTVinculada || existingRawDoc?.otFolio || existingRawDoc?.otId
  );
  const statusKey = normalizeTicketStatus(
    payload.statusKey ?? existingRawDoc?.estadoTicket ?? 'ABIERTO',
    hasLinkedOt
  );
  const statusMeta = TICKET_STATUS_META[statusKey];

  const isClosed = statusMeta.isClosed;
  const sourceCollection =
    existingRawDoc?._sourceCollection === 'tickets_qr_entrantes'
      ? 'tickets_qr_entrantes'
      : 'helpdeskTickets';

  const cleanBase = existingRawDoc ? stripInternalMetaKeys(existingRawDoc) : {};
  const createdTs =
    typeof existingRawDoc?.timestampCreacion === 'number' &&
    Number.isFinite(existingRawDoc.timestampCreacion)
      ? existingRawDoc.timestampCreacion
      : Date.now();

  if (sourceCollection === 'tickets_qr_entrantes' && isEditing) {
    // Respeta inmutabilidad estricta en firestore.rules para tickets_qr_entrantes:
    // solicitanteNombre, tituloFalla y descripcionReporte no pueden mutar.
    const qrUpdatedDoc: Record<string, unknown> = {
      ...cleanBase,
      id: ticketId,
      codigoTicket,
      sedeId,
      sedeNombre: String(payload.sedeNombre || cleanBase.sedeNombre || '').slice(0, 200),
      clienteNombre: String(
        payload.sedeNombre || cleanBase.clienteNombre || ''
      ).slice(0, 200),
      equipoId: String(payload.equipoId || cleanBase.equipoId || 'area-general').slice(
        0,
        120
      ),
      equipoCodigo: String(
        payload.equipoCodigo || cleanBase.equipoCodigo || 'INFRA'
      ).slice(0, 120),
      equipoNombre: String(
        payload.equipoNombre || cleanBase.equipoNombre || 'Instalación Clínica'
      ).slice(0, 250),
      ubicacionFisica: String(
        payload.ubicacionFisica || payload.areaNombre || cleanBase.ubicacionFisica || ''
      ).slice(0, 250),
      nivelUrgenciaId: priorityMeta.legacyUrgencyId,
      slaHorasMax: priorityMeta.targetHours,
      estadoTicket: statusMeta.firestoreValue,
      tecnicoAsignado: String(
        payload.tecnicoAsignado || cleanBase.tecnicoAsignado || 'Sin asignar'
      ).slice(0, 200),
      ...(isClosed
        ? {
            fechaCierreISO: String(cleanBase.fechaCierreISO || todayCaracas).slice(
              0,
              40
            )
          }
        : {}),
      updatedAt: nowISO
    };

    await setDoc(doc(db, 'tickets_qr_entrantes', ticketId), qrUpdatedDoc);
    const localDoc = {
      ...qrUpdatedDoc,
      _sourceCollection: 'tickets_qr_entrantes'
    };
    syncTicketLocalCache(localDoc);
    return localDoc;
  }

  const elapsedMinutes = Math.max(
    1,
    Math.round((Date.now() - createdTs) / 60_000)
  );
  const previousRespMin =
    typeof existingRawDoc?.tiempoRespuestaMinutos === 'number'
      ? existingRawDoc.tiempoRespuestaMinutos
      : elapsedMinutes;

  const documentToSave: Record<string, unknown> = {
    ...cleanBase,
    id: ticketId,
    codigoTicket,
    fechaCreacionISO: isEditing
      ? String(existingRawDoc?.fechaCreacionISO || todayCaracas)
      : todayCaracas,
    horaCreacion: isEditing
      ? String(existingRawDoc?.horaCreacion || formatCaracasHHMM(now))
      : formatCaracasHHMM(now),
    timestampCreacion: createdTs,
    sedeId,
    sedeNombre: String(payload.sedeNombre || cleanBase.sedeNombre || '').trim(),
    codigoCliente: String(
      payload.sedeCodigo || cleanBase.codigoCliente || 'CLI'
    )
      .trim()
      .toUpperCase(),
    clienteNombre: String(
      payload.sedeNombre || cleanBase.clienteNombre || ''
    ).trim(),
    areaNombre: String(
      payload.areaNombre || payload.ubicacionFisica || cleanBase.areaNombre || 'Área general'
    ).trim(),
    ubicacionFisica: String(
      payload.ubicacionFisica || payload.areaNombre || cleanBase.ubicacionFisica || ''
    ).trim(),
    equipoId: String(payload.equipoId || '').trim() || 'area-general',
    equipoCodigo: String(payload.equipoCodigo || '').trim() || 'INFRA',
    equipoNombre:
      String(payload.equipoNombre || '').trim() ||
      String(payload.areaNombre || 'Área / Instalación general').trim(),
    solicitanteNombre,
    solicitanteCargo: String(payload.solicitanteCargo || '').trim(),
    solicitanteTelefono: String(payload.solicitanteTelefono || '').trim(),
    solicitanteEmail: String(payload.solicitanteEmail || '').trim(),
    prioridad: priorityKey,
    nivelUrgenciaId: priorityMeta.legacyUrgencyId,
    slaHorasMax: priorityMeta.targetHours,
    tituloFalla: titulo,
    titulo,
    descripcionReporte: String(payload.descripcion || '').trim(),
    estadoTicket: statusMeta.firestoreValue,
    tecnicoAsignadoUid: String(
      payload.tecnicoAsignadoUid ?? cleanBase.tecnicoAsignadoUid ?? ''
    ).trim(),
    tecnicoAsignado:
      String(
        payload.tecnicoAsignado ?? cleanBase.tecnicoAsignado ?? ''
      ).trim() || 'Sin asignar',
    respuestaTecnica: String(
      payload.respuestaTecnica ?? cleanBase.respuestaTecnica ?? ''
    ).trim(),
    tiempoRespuestaMinutos: isClosed ? elapsedMinutes : previousRespMin,
    cumpleSLA: (isClosed ? elapsedMinutes : previousRespMin) <= priorityMeta.targetHours * 60,
    ...(isClosed
      ? {
          fechaCierreISO: String(cleanBase.fechaCierreISO || todayCaracas),
          resolvedAt: String(cleanBase.resolvedAt || nowISO)
        }
      : {}),
    fotoEvidenciaUrl: String(
      payload.fotoEvidenciaUrl ?? cleanBase.fotoEvidenciaUrl ?? ''
    ),
    registradoPor: isEditing
      ? String(
          cleanBase.registradoPor ||
            usuarioActivo?.nombre ||
            usuarioActivo?.email ||
            'Mesa de Ayuda'
        )
      : String(usuarioActivo?.nombre || usuarioActivo?.email || 'Mesa de Ayuda'),
    createdAt: isEditing
      ? String(existingRawDoc?.createdAt || nowISO)
      : nowISO,
    updatedAt: nowISO
  };

  await setDoc(doc(db, 'helpdeskTickets', ticketId), documentToSave, {
    merge: true
  });
  const localDoc = { ...documentToSave, _sourceCollection: 'helpdeskTickets' };
  syncTicketLocalCache(localDoc);
  return localDoc;
}

/**
 * Crea un ticket QR desde vista pública anónima cumpliendo la lista blanca exacta
 * de 32 campos de `isValidIncomingQrTicket()` en `firestore.rules`, sin leer colecciones privadas.
 */
export async function submitPublicQrTicketRecord(
  input: PublicQrTicketInput
): Promise<Record<string, unknown>> {
  const solicitanteNombre = String(input.solicitanteNombre || '').trim();
  if (solicitanteNombre.length < 2) {
    throw new Error('Ingresa tu nombre y apellido para registrar el reporte.');
  }
  const tituloFalla = String(input.titulo || '').trim();
  if (tituloFalla.length < 2) {
    throw new Error('Describe brevemente la falla o síntoma observado.');
  }

  const now = new Date();
  const nowISO = now.toISOString();
  const todayCaracas = hoyCaracasISO(now);
  const ticketId = generateEntityId('tkt');
  const suffix = ticketId.replace(/[^0-9]/g, '').slice(-5).padStart(5, '1');
  const codigoTicket = `TKT-QR${suffix}`;

  const priorityKey = normalizeTicketPriority(input.priorityKey);
  const priorityMeta = TICKET_PRIORITY_META[priorityKey];

  const incomingTicket: Record<string, unknown> = {
    id: ticketId,
    codigoTicket,
    fechaCreacionISO: todayCaracas,
    horaCreacion: formatCaracasHHMM(now),
    timestampCreacion: Date.now(),
    sedeId: String(input.sedeId || 'SEDE-QR').slice(0, 120),
    sedeNombre: String(input.sedeNombre || 'Reporte QR en Sede').slice(0, 200),
    clienteNombre: String(input.sedeNombre || 'Reporte QR en Sede').slice(0, 200),
    equipoId: String(input.equipoId || 'area-general').slice(0, 120),
    equipoCodigo: String(input.equipoCodigo || 'QR-CAMPO').slice(0, 120),
    equipoNombre: String(
      input.equipoNombre || input.ubicacionFisica || 'Activo / Área Escaneada'
    ).slice(0, 250),
    ubicacionFisica: String(
      input.ubicacionFisica || input.sedeNombre || 'Área reportada por QR'
    ).slice(0, 250),
    solicitanteNombre: solicitanteNombre.slice(0, 150),
    solicitanteCargo: String(input.solicitanteCargo || 'Personal en Sede').slice(
      0,
      150
    ),
    solicitanteTelefono: String(input.solicitanteTelefono || '').slice(0, 60),
    solicitanteEmail: String(input.solicitanteEmail || '').slice(0, 180),
    nivelUrgenciaId: priorityMeta.legacyUrgencyId,
    slaHorasMax: priorityMeta.targetHours,
    tituloFalla: tituloFalla.slice(0, 300),
    descripcionReporte: String(input.descripcion || '').slice(0, 3000),
    estadoTicket: 'ABIERTO',
    folioOTVinculada: '',
    tecnicoAsignado: 'Pendiente Despacho IGC INTEGRA',
    tiempoRespuestaMinutos: 0,
    cumpleSLA: true,
    fotoEvidenciaUrl: String(input.fotoEvidenciaUrl || '').slice(0, 600000),
    createdAt: nowISO,
    updatedAt: nowISO
  };

  await setDoc(doc(db, 'tickets_qr_entrantes', ticketId), incomingTicket);
  return incomingTicket;
}

/**
 * Escala un ticket en 1 clic a una Orden de Trabajo real en `workOrders` con estado `'Por Hacer'`
 * y folio secuencial `OT-00100+`, bloqueando doble escalamiento si ya tiene OT vinculada.
 */
export async function escalateTicketToWorkOrder(
  ticket: EnrichedTicketRecord,
  allWorkOrders: Array<Record<string, unknown>>,
  usuarioActivo?: Record<string, unknown> | null,
  options: EscalateTicketOptions = {},
  esCEO = false
): Promise<EscalateTicketResult> {
  if (!canUserConvertTicketToOt(usuarioActivo, esCEO)) {
    throw new Error('Tu perfil actual no está autorizado para generar órdenes de trabajo.');
  }

  if (ticket.otId || ticket.otFolio) {
    throw new Error(
      `El ticket ${ticket.codigoTicket} ya fue escalado a la orden ${ticket.otFolio || ticket.otId}.`
    );
  }

  const now = new Date();
  const nowISO = now.toISOString();
  const todayCaracas = hoyCaracasISO(now);
  const folioOT = generateNextWorkOrderFolio(allWorkOrders);
  const otId = generateEntityId('ot');
  const priorityMeta = TICKET_PRIORITY_META[ticket.priorityKey];

  const assigneeName =
    String(options.tecnicoAsignado || ticket.tecnicoAsignado || '').trim() ||
    'Sin asignar';
  const assigneeUid = String(
    options.tecnicoAsignadoUid || ticket.tecnicoAsignadoUid || ''
  ).trim();
  const instruccionDespacho = String(options.instruccionDespacho || '').trim();

  const diagnosticoBase = [
    `Reporte Mesa de Ayuda QR (${ticket.codigoTicket})`,
    `Solicitante: ${ticket.solicitanteNombre}${
      ticket.solicitanteCargo ? ` (${ticket.solicitanteCargo})` : ''
    }${ticket.solicitanteTelefono ? ` · Tel: ${ticket.solicitanteTelefono}` : ''}`,
    `Prioridad SLA: ${priorityMeta.label} (Meta ${ticket.sla.targetHours} h)`,
    `Detalle reportado: ${ticket.descripcion || ticket.titulo}`,
    ...(instruccionDespacho
      ? [`Instrucción de despacho: ${instruccionDespacho}`]
      : [])
  ].join('\n');

  const newWorkOrder: Record<string, unknown> = {
    id: otId,
    folio: folioOT,
    ticketOrigenId: ticket.id,
    ticketCodigo: ticket.codigoTicket,
    titulo: `[Helpdesk ${ticket.codigoTicket}] ${ticket.titulo}`,
    title: `[Helpdesk ${ticket.codigoTicket}] ${ticket.titulo}`,
    descripcion: ticket.descripcion || ticket.titulo,
    equipoId: ticket.equipoId || '',
    equipoCodigo: ticket.equipoCodigo || 'INFRA',
    equipoNombre: ticket.equipoNombre,
    equipmentName: ticket.equipoNombre,
    ubicacion: ticket.ubicacionFisica,
    areaNombre: ticket.areaNombre,
    sedeId: ticket.sedeId || '',
    zoneId: ticket.sedeId || '',
    sedeNombre: ticket.sedeNombre,
    tipo: 'Correctivo Emergencia',
    prioridad: priorityMeta.otPriorityValue,
    priority: priorityMeta.otPriorityValue,
    estado: 'Por Hacer',
    status: 'Por Hacer',
    tecnicoAsignadoUid: assigneeUid,
    tecnicoAsignado: assigneeName,
    assignedTo: assigneeName,
    responsable: assigneeName,
    creadoPor: String(
      usuarioActivo?.nombre || usuarioActivo?.email || 'Mesa de Ayuda QR'
    ).trim(),
    fechaCreacion: todayCaracas,
    fechaProgramada: todayCaracas,
    avancePct: 0,
    diagnostico: diagnosticoBase,
    diagnosticoIA: diagnosticoBase,
    actividades: [
      {
        id: generateEntityId('act'),
        descripcion: `Acudir a ${ticket.ubicacionFisica} y contactar a ${ticket.solicitanteNombre}`,
        completada: false
      },
      {
        id: generateEntityId('act'),
        descripcion: `Diagnosticar y corregir en ${ticket.equipoNombre}: ${ticket.titulo}`,
        completada: false
      },
      {
        id: generateEntityId('act'),
        descripcion:
          'Verificar parámetros operativos bajo norma NFPA 99 y registrar conformidad',
        completada: false
      }
    ],
    recursosCampo: [],
    fotosEvidencia: ticket.fotoEvidenciaUrl
      ? [
          {
            id: generateEntityId('foto'),
            fecha: ticket.fechaCreacionISO || todayCaracas,
            url: ticket.fotoEvidenciaUrl
          }
        ]
      : [],
    costoTotalUSD: 0,
    createdAt: nowISO,
    updatedAt: nowISO
  };

  await setDoc(doc(db, 'workOrders', otId), newWorkOrder);
  appendWorkOrderToLocalCache(newWorkOrder);

  const cleanBase = stripInternalMetaKeys(ticket.rawDoc);
  const responseMinutes = Math.max(1, ticket.sla.elapsedMinutes);

  if (ticket.sourceCollection === 'tickets_qr_entrantes') {
    const qrUpdatedTicket: Record<string, unknown> = {
      ...cleanBase,
      id: ticket.id,
      estadoTicket: 'EN_ATENCION_OT',
      folioOTVinculada: folioOT,
      tecnicoAsignado: assigneeName.slice(0, 200),
      tiempoRespuestaMinutos: responseMinutes,
      cumpleSLA: !ticket.sla.isBreached,
      updatedAt: nowISO
    };

    await setDoc(doc(db, 'tickets_qr_entrantes', ticket.id), qrUpdatedTicket);
    const localQrTicket = {
      ...qrUpdatedTicket,
      _sourceCollection: 'tickets_qr_entrantes'
    };
    syncTicketLocalCache(localQrTicket);
    return {
      workOrder: newWorkOrder,
      updatedTicket: localQrTicket
    };
  }

  const updatedTicket: Record<string, unknown> = {
    ...cleanBase,
    id: ticket.id,
    estadoTicket: 'EN_ATENCION_OT',
    otId,
    otFolio: folioOT,
    folioOTVinculada: folioOT,
    tecnicoAsignadoUid: assigneeUid,
    tecnicoAsignado: assigneeName,
    tiempoRespuestaMinutos: responseMinutes,
    cumpleSLA: !ticket.sla.isBreached,
    ...(instruccionDespacho
      ? {
          respuestaTecnica: ticket.respuestaTecnica
            ? `${ticket.respuestaTecnica}\nDespacho OT ${folioOT}: ${instruccionDespacho}`
            : `Despacho OT ${folioOT}: ${instruccionDespacho}`
        }
      : {}),
    updatedAt: nowISO
  };

  await setDoc(doc(db, 'helpdeskTickets', ticket.id), updatedTicket, {
    merge: true
  });
  const localTicket = { ...updatedTicket, _sourceCollection: 'helpdeskTickets' };
  syncTicketLocalCache(localTicket);

  return {
    workOrder: newWorkOrder,
    updatedTicket: localTicket
  };
}

/**
 * Elimina un ticket según RBAC (`isManagementRole()`) y registra bitácora forense inmutable.
 */
export async function deleteTicketRecord(
  ticket: EnrichedTicketRecord,
  usuarioActivo?: Record<string, unknown> | null,
  motivo = 'Depuración autorizada por coordinación',
  esCEO = false
): Promise<void> {
  if (!ticket?.id) {
    throw new Error('Identificador de ticket inválido.');
  }
  if (!canUserDeleteTicket(usuarioActivo, esCEO)) {
    throw new Error(
      'Solo Presidencia, Dirección de Operaciones o Coordinación de Sede pueden eliminar tickets.'
    );
  }

  const targetCollection =
    ticket.sourceCollection === 'tickets_qr_entrantes'
      ? 'tickets_qr_entrantes'
      : 'helpdeskTickets';

  await deleteDoc(doc(db, targetCollection, ticket.id));
  syncTicketLocalCache(null, ticket.id);

  const auditFn = registrarAuditoriaBorrado as unknown as (
    payload: Record<string, unknown>
  ) => Promise<unknown>;

  await auditFn({
    modulo: 'MOD_10_HELPDESK · Mesa de Ayuda QR y SLA',
    tipoRegistro: 'Ticket de Soporte SLA',
    codigo: ticket.codigoTicket,
    nombre: ticket.titulo,
    detalle: `Sede: ${ticket.sedeNombre} · Solicitante: ${ticket.solicitanteNombre} · Motivo: ${String(
      motivo || 'Depuración autorizada'
    ).trim()}`,
    usuario: usuarioActivo || null
  });
}
