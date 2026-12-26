/**
 * View Model puro de Mesa de Ayuda QR y Control de SLA (MOD_10_HELPDESK).
 * Regla de arquitectura: Cero dependencias de React o Firebase.
 */

import {
  extractAreasFromZone,
  isRootZoneNode,
  normalizeSedeReference,
  type CmmsBadgeVariant
} from '../../domain/cmms/cmmsCore';
import { normalizeTimestampSortKey } from '../../domain/finance/treasuryMath.js';
import type { ExcelSheetDefinition } from '../../shared/lib/exportExcel';

export type TicketStatusKey =
  | 'ABIERTO'
  | 'EN_ATENCION'
  | 'ESCALADO_OT'
  | 'RESUELTO'
  | 'CERRADO';

export type TicketPriorityKey = 'CRITICA' | 'ALTA' | 'MEDIA' | 'BAJA';

export type TicketSlaStatus =
  | 'EN_TIEMPO'
  | 'POR_VENCER'
  | 'VENCIDO'
  | 'CUMPLIDO';

export interface TicketStatusMeta {
  key: TicketStatusKey;
  label: string;
  shortLabel: string;
  firestoreValue: string;
  badgeVariant: CmmsBadgeVariant;
  isClosed: boolean;
}

export interface TicketPriorityMeta {
  key: TicketPriorityKey;
  label: string;
  shortLabel: string;
  description: string;
  legacyUrgencyId: string;
  targetHours: number;
  otPriorityValue: string;
  badgeVariant: CmmsBadgeVariant;
  rank: number;
}

export interface TicketSlaMeta {
  key: TicketSlaStatus;
  label: string;
  shortLabel: string;
  badgeVariant: CmmsBadgeVariant;
}

export interface EvaluatedTicketSla {
  targetHours: number;
  elapsedHours: number;
  remainingHours: number;
  elapsedMinutes: number;
  remainingMinutes: number;
  slaStatus: TicketSlaStatus;
  isBreached: boolean;
  isDueSoon: boolean;
  timeSummaryText: string;
}

export interface HelpdeskDirectoryStaffMember {
  uid: string;
  nombre: string;
  cargo: string;
  especialidad: string;
  rol: string;
  sedeAsignada: string;
  displayLabel: string;
}

export interface EnrichedTicketRecord {
  id: string;
  codigoTicket: string;
  titulo: string;
  descripcion: string;
  statusKey: TicketStatusKey;
  statusLabel: string;
  rawStatusText: string;
  isClosed: boolean;
  priorityKey: TicketPriorityKey;
  priorityLabel: string;
  priorityRank: number;
  sedeId: string | null;
  sedeNombre: string;
  sedeCodigo: string;
  isUnassignedSede: boolean;
  areaNombre: string;
  ubicacionFisica: string;
  equipoId: string;
  equipoCodigo: string;
  equipoNombre: string;
  solicitanteNombre: string;
  solicitanteCargo: string;
  solicitanteTelefono: string;
  solicitanteEmail: string;
  tecnicoAsignadoUid: string;
  tecnicoAsignado: string;
  respuestaTecnica: string;
  fotoEvidenciaUrl: string;
  otId: string;
  otFolio: string;
  otStatusLabel: string;
  isOtCompleted: boolean;
  isEscalatedToOt: boolean;
  sla: EvaluatedTicketSla;
  fechaCreacionISO: string;
  horaCreacion: string;
  fechaCierreISO: string;
  createdAt: string;
  updatedAt: string;
  sortTimestampKey: string;
  sourceCollection: 'helpdeskTickets' | 'tickets_qr_entrantes';
  rawDoc: Record<string, unknown>;
}

export interface HelpdeskFilterCriteria {
  activeSedeId?: string | null;
  search?: string;
  status?: 'ALL' | TicketStatusKey;
  priority?: 'ALL' | TicketPriorityKey;
  onlySlaBreached?: boolean;
}

export interface HelpdeskKpiSummary {
  totalTickets: number;
  openTicketsCount: number;
  slaBreachedCount: number;
  escalatedToOtCount: number;
  slaCompliancePct: number;
}

export interface HelpdeskSedeOption {
  id: string;
  codigo: string;
  nombre: string;
  areas: Array<{ id: string; codigo: string; nombre: string }>;
}

const DEFAULT_PUBLIC_APP_ORIGIN = 'https://app.igcintegra.com';

const CEO_EMAILS = new Set([
  'deivy.melendez@igcintegra.com',
  'admin@igcintegra.com'
]);

const MANAGEMENT_ROLES = new Set([
  'CEO',
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE'
]);

const INTERNAL_STAFF_ROLES = new Set([
  'CEO',
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE',
  'ESPECIALISTA',
  'TECNICO_CAMPO',
  'ADMINISTRACION_FINANZAS',
  'CONTADORA_SENIAT'
]);

const BLOCKED_USER_STATES = new Set([
  'SUSPENDIDO',
  'INACTIVO',
  'RECHAZADO',
  'PENDIENTE'
]);

const COMPLETED_OT_STATES = new Set([
  'TERMINADA',
  'TERMINADO',
  'COMPLETADA',
  'COMPLETADO',
  'CERRADA',
  'CERRADO',
  'FINALIZADA',
  'FINALIZADO',
  'RESUELTA',
  'RESUELTO'
]);

export const CANONICAL_TICKET_STATUSES: readonly TicketStatusKey[] = [
  'ABIERTO',
  'EN_ATENCION',
  'ESCALADO_OT',
  'RESUELTO',
  'CERRADO'
] as const;

export const TICKET_STATUS_META: Record<TicketStatusKey, TicketStatusMeta> = {
  ABIERTO: {
    key: 'ABIERTO',
    label: 'Abierto',
    shortLabel: 'Abierto',
    firestoreValue: 'ABIERTO',
    badgeVariant: 'danger',
    isClosed: false
  },
  EN_ATENCION: {
    key: 'EN_ATENCION',
    label: 'En Atención',
    shortLabel: 'En atención',
    firestoreValue: 'EN_ATENCION',
    badgeVariant: 'warning',
    isClosed: false
  },
  ESCALADO_OT: {
    key: 'ESCALADO_OT',
    label: 'Escalado a OT',
    shortLabel: 'Escalado OT',
    firestoreValue: 'EN_ATENCION_OT',
    badgeVariant: 'indigo',
    isClosed: false
  },
  RESUELTO: {
    key: 'RESUELTO',
    label: 'Resuelto',
    shortLabel: 'Resuelto',
    firestoreValue: 'RESUELTO',
    badgeVariant: 'success',
    isClosed: true
  },
  CERRADO: {
    key: 'CERRADO',
    label: 'Cerrado',
    shortLabel: 'Cerrado',
    firestoreValue: 'CERRADO',
    badgeVariant: 'neutral',
    isClosed: true
  }
};

export const CANONICAL_TICKET_PRIORITIES: readonly TicketPriorityKey[] = [
  'CRITICA',
  'ALTA',
  'MEDIA',
  'BAJA'
] as const;

export const TICKET_PRIORITY_META: Record<
  TicketPriorityKey,
  TicketPriorityMeta
> = {
  CRITICA: {
    key: 'CRITICA',
    label: 'Crítica · NFPA 99 Cat. 1',
    shortLabel: 'Crítica',
    description: 'Paro en Quirófano, UCI o soporte vital (SLA 2 h)',
    legacyUrgencyId: 'CRITICA_NFPA99',
    targetHours: 2,
    otPriorityValue: 'Crítica NFPA 99',
    badgeVariant: 'danger',
    rank: 1
  },
  ALTA: {
    key: 'ALTA',
    label: 'Alta · Operativa',
    shortLabel: 'Alta',
    description: 'Falla en equipo principal, HVAC crítico o gases (SLA 4 h)',
    legacyUrgencyId: 'ALTA_OPERATIVA',
    targetHours: 4,
    otPriorityValue: 'Alta',
    badgeVariant: 'warning',
    rank: 2
  },
  MEDIA: {
    key: 'MEDIA',
    label: 'Media · Programada',
    shortLabel: 'Media',
    description: 'Desviación de parámetros, ruido o fuga menor (SLA 12 h)',
    legacyUrgencyId: 'MEDIA_PROGRAMADA',
    targetHours: 12,
    otPriorityValue: 'Media',
    badgeVariant: 'sky',
    rank: 3
  },
  BAJA: {
    key: 'BAJA',
    label: 'Baja · Solicitud',
    shortLabel: 'Baja',
    description: 'Inspección general, obra civil o adecuación (SLA 24 h)',
    legacyUrgencyId: 'BAJA_SOLICITUD',
    targetHours: 24,
    otPriorityValue: 'Baja',
    badgeVariant: 'neutral',
    rank: 4
  }
};

export const TICKET_SLA_META: Record<TicketSlaStatus, TicketSlaMeta> = {
  EN_TIEMPO: {
    key: 'EN_TIEMPO',
    label: 'En tiempo',
    shortLabel: 'En tiempo',
    badgeVariant: 'success'
  },
  POR_VENCER: {
    key: 'POR_VENCER',
    label: 'Por vencer',
    shortLabel: 'Por vencer',
    badgeVariant: 'warning'
  },
  VENCIDO: {
    key: 'VENCIDO',
    label: 'SLA vencido',
    shortLabel: 'SLA vencido',
    badgeVariant: 'danger'
  },
  CUMPLIDO: {
    key: 'CUMPLIDO',
    label: 'SLA cumplido',
    shortLabel: 'SLA cumplido',
    badgeVariant: 'sky'
  }
};

export const DEFAULT_HELPDESK_SPECIALISTS: readonly string[] = [
  'Ing. Deivy Meléndez — Presidente / Especialista NFPA 99',
  'Ing. Jesús Díaz — Director Ingeniería Mecánica y HVAC',
  'Jesús Ramos — Coordinador Técnico de Mantenimiento',
  'Especialista de Guardia en Electromedicina',
  'Especialista de Guardia en Gases Medicinales y Vacío'
] as const;

function toSafeText(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value.trim() || fallback;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}

function roundToTwo(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100) / 100;
}

function formatDurationHoursMinutes(totalMinutesAbs: number): string {
  const safeMin = Math.max(0, Math.round(totalMinutesAbs));
  const hours = Math.floor(safeMin / 60);
  const mins = safeMin % 60;
  if (hours <= 0) {
    return `${mins}m`;
  }
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

/**
 * Resuelve de forma tolerante el ID de sede activa desde props universales de `App.jsx`.
 */
export function resolveActiveSedeIdFromProps(props: {
  sedeActivaId?: string | null;
  selectedZoneId?: string | null;
  sedeActiva?: string | { id?: string | null; nombre?: string | null } | null;
}): string {
  const direct =
    props.sedeActivaId ??
    props.selectedZoneId ??
    (typeof props.sedeActiva === 'string'
      ? props.sedeActiva
      : props.sedeActiva?.id) ??
    'TODAS';
  const clean = toSafeText(direct, 'TODAS');
  return clean || 'TODAS';
}

/**
 * Normaliza etiquetas reales/legacy de estados de tickets en Firestore.
 */
export function normalizeTicketStatus(
  rawStatus?: unknown,
  hasLinkedOt = false
): TicketStatusKey {
  const clean = toSafeText(rawStatus).toUpperCase();

  if (
    clean === 'CERRADO' ||
    clean === 'CERRADA' ||
    clean === 'CONFORME' ||
    clean === 'ARCHIVADO'
  ) {
    return 'CERRADO';
  }

  if (
    clean === 'RESUELTO' ||
    clean === 'RESUELTA' ||
    clean === 'SOLUCIONADO' ||
    clean === 'TERMINADO' ||
    clean === 'TERMINADA' ||
    clean === 'COMPLETADO'
  ) {
    return 'RESUELTO';
  }

  if (
    clean === 'ESCALADO_OT' ||
    clean === 'EN_ATENCION_OT' ||
    clean === 'DESPACHADO_OT' ||
    clean === 'CON_OT' ||
    clean.includes('ATENCION_OT') ||
    clean.includes('ESCALAD')
  ) {
    return 'ESCALADO_OT';
  }

  if (
    clean === 'EN_ATENCION' ||
    clean === 'EN ATENCION' ||
    clean === 'EN ATENCIÓN' ||
    clean === 'EN_PROCESO' ||
    clean === 'EN PROCESO' ||
    clean === 'ASIGNADO'
  ) {
    return hasLinkedOt ? 'ESCALADO_OT' : 'EN_ATENCION';
  }

  if (!clean || clean === 'ABIERTO' || clean === 'NUEVO' || clean === 'PENDIENTE') {
    return hasLinkedOt ? 'ESCALADO_OT' : 'ABIERTO';
  }

  return hasLinkedOt ? 'ESCALADO_OT' : 'ABIERTO';
}

/**
 * Normaliza prioridades reales/legacy de tickets (`CRITICA_NFPA99`, `ALTA_OPERATIVA`, etc.).
 */
export function normalizeTicketPriority(
  rawPriority?: unknown
): TicketPriorityKey {
  const clean = toSafeText(rawPriority).toUpperCase();
  if (!clean) return 'ALTA';

  if (
    clean === 'CRITICA' ||
    clean === 'CRITICA_NFPA99' ||
    clean.includes('CRÍTIC') ||
    clean.includes('CRITIC') ||
    clean.includes('NFPA') ||
    clean.includes('CAT. 1') ||
    clean.includes('CAT 1') ||
    clean.includes('URGENTE')
  ) {
    return 'CRITICA';
  }

  if (
    clean === 'ALTA' ||
    clean === 'ALTA_OPERATIVA' ||
    clean.includes('ALTA')
  ) {
    return 'ALTA';
  }

  if (
    clean === 'BAJA' ||
    clean === 'BAJA_SOLICITUD' ||
    clean.includes('BAJA')
  ) {
    return 'BAJA';
  }

  if (
    clean === 'MEDIA' ||
    clean === 'MEDIA_PROGRAMADA' ||
    clean.includes('MEDIA') ||
    clean.includes('NORMAL')
  ) {
    return 'MEDIA';
  }

  return 'ALTA';
}

function parseDeterministicEpochMs(
  ticket: Record<string, unknown>,
  fallbackNowMs: number
): number {
  const rawTs = Number(ticket.timestampCreacion);
  if (Number.isFinite(rawTs) && rawTs > 946_684_800_000) {
    return rawTs;
  }

  const normalizedIso = normalizeTimestampSortKey(ticket.createdAt);
  if (normalizedIso) {
    const parsed = Date.parse(normalizedIso);
    if (Number.isFinite(parsed)) return parsed;
  }

  const fechaIso = toSafeText(ticket.fechaCreacionISO ?? ticket.fecha).slice(
    0,
    10
  );
  if (/^\d{4}-\d{2}-\d{2}$/.test(fechaIso)) {
    const horaRaw = toSafeText(ticket.horaCreacion);
    const match24 = horaRaw.match(/^(\d{1,2}):(\d{2})/);
    const hh = match24
      ? String(Math.min(23, Math.max(0, Number(match24[1])))).padStart(2, '0')
      : '08';
    const mm = match24
      ? String(Math.min(59, Math.max(0, Number(match24[2])))).padStart(2, '0')
      : '00';
    const parsed = Date.parse(`${fechaIso}T${hh}:${mm}:00-04:00`);
    if (Number.isFinite(parsed)) return parsed;
  }

  return fallbackNowMs;
}

function parseOptionalClosedEpochMs(
  ticket: Record<string, unknown>
): number | null {
  const candidates = [ticket.resolvedAt, ticket.closedAt, ticket.fechaCierreTs];
  for (const cand of candidates) {
    if (typeof cand === 'number' && Number.isFinite(cand) && cand > 0) {
      return cand;
    }
    const iso = normalizeTimestampSortKey(cand);
    if (iso && iso.length > 10) {
      const parsed = Date.parse(iso);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

/**
 * Evalúa de forma determinista el SLA del ticket sin mutar fechas ni depender del locale del navegador.
 */
export function evaluateTicketSla(
  ticket: Record<string, unknown> | null | undefined,
  nowMs: number = Date.now()
): EvaluatedTicketSla {
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const rec = ticket && typeof ticket === 'object' ? ticket : {};

  const priorityKey = normalizeTicketPriority(
    rec.prioridad ?? rec.nivelUrgenciaId ?? rec.priority
  );
  const defaultTargetHours = TICKET_PRIORITY_META[priorityKey].targetHours;
  const rawSlaMax = Number(rec.slaHorasMax ?? rec.targetHours);
  const targetHours =
    Number.isFinite(rawSlaMax) && rawSlaMax > 0
      ? rawSlaMax
      : defaultTargetHours;
  const targetMinutes = Math.round(targetHours * 60);

  const hasLinkedOt = Boolean(
    toSafeText(rec.folioOTVinculada ?? rec.otFolio ?? rec.otId)
  );
  const statusKey = normalizeTicketStatus(
    rec.estadoTicket ?? rec.estado ?? rec.status,
    hasLinkedOt
  );
  const isClosed = TICKET_STATUS_META[statusKey].isClosed;
  const createdAtMs = parseDeterministicEpochMs(rec, safeNowMs);

  if (isClosed) {
    const closedAtMs = parseOptionalClosedEpochMs(rec);
    const rawRespMin = Number(rec.tiempoRespuestaMinutos);
    let elapsedMinutes: number;

    if (closedAtMs !== null && closedAtMs >= createdAtMs) {
      elapsedMinutes = Math.round((closedAtMs - createdAtMs) / 60_000);
    } else if (Number.isFinite(rawRespMin) && rawRespMin >= 0) {
      elapsedMinutes = Math.round(rawRespMin);
    } else {
      elapsedMinutes = Math.min(
        targetMinutes,
        Math.max(5, Math.round((safeNowMs - createdAtMs) / 60_000))
      );
    }

    const explicitBreach = rec.cumpleSLA === false;
    const isBreached = explicitBreach || elapsedMinutes > targetMinutes;
    const elapsedHours = roundToTwo(elapsedMinutes / 60);
    const remainingMinutes = targetMinutes - elapsedMinutes;
    const remainingHours = roundToTwo(remainingMinutes / 60);
    const slaStatus: TicketSlaStatus = isBreached ? 'VENCIDO' : 'CUMPLIDO';

    return {
      targetHours,
      elapsedHours,
      remainingHours,
      elapsedMinutes,
      remainingMinutes,
      slaStatus,
      isBreached,
      isDueSoon: false,
      timeSummaryText: isBreached
        ? `Cerrado +${formatDurationHoursMinutes(Math.abs(remainingMinutes))} s/SLA`
        : `Cumplido en ${formatDurationHoursMinutes(elapsedMinutes)}`
    };
  }

  const elapsedMs = Math.max(0, safeNowMs - createdAtMs);
  const elapsedMinutes = Math.round(elapsedMs / 60_000);
  const remainingMinutes = targetMinutes - elapsedMinutes;
  const elapsedHours = roundToTwo(elapsedMs / 3_600_000);
  const remainingHours = roundToTwo(targetHours - elapsedHours);

  const dueSoonThresholdMinutes = Math.max(30, Math.round(targetMinutes * 0.25));

  let slaStatus: TicketSlaStatus = 'EN_TIEMPO';
  if (remainingMinutes < 0) {
    slaStatus = 'VENCIDO';
  } else if (remainingMinutes <= dueSoonThresholdMinutes) {
    slaStatus = 'POR_VENCER';
  }

  const isBreached = slaStatus === 'VENCIDO';
  const isDueSoon = slaStatus === 'POR_VENCER';

  const timeSummaryText = isBreached
    ? `Vencido hace ${formatDurationHoursMinutes(Math.abs(remainingMinutes))}`
    : isDueSoon
    ? `Vence en ${formatDurationHoursMinutes(remainingMinutes)}`
    : `Restan ${formatDurationHoursMinutes(remainingMinutes)}`;

  return {
    targetHours,
    elapsedHours,
    remainingHours,
    elapsedMinutes,
    remainingMinutes,
    slaStatus,
    isBreached,
    isDueSoon,
    timeSummaryText
  };
}

function evaluateSessionAccess(
  usuarioActivo?: Record<string, unknown> | null,
  esCEO = false
): { approved: boolean; isCeoPrivilege: boolean; role: string } {
  if (esCEO === true && !usuarioActivo) {
    return { approved: true, isCeoPrivilege: true, role: 'CEO' };
  }
  if (!usuarioActivo || typeof usuarioActivo !== 'object') {
    return { approved: false, isCeoPrivilege: false, role: '' };
  }

  const email = toSafeText(
    usuarioActivo.emailCorporativo ?? usuarioActivo.email
  ).toLowerCase();
  const estado = toSafeText(usuarioActivo.estado).toUpperCase();

  if (estado && BLOCKED_USER_STATES.has(estado)) {
    return { approved: false, isCeoPrivilege: false, role: '' };
  }

  if (esCEO === true || (email && CEO_EMAILS.has(email))) {
    return { approved: true, isCeoPrivilege: true, role: 'CEO' };
  }

  if (usuarioActivo.aprobado === false) {
    return { approved: false, isCeoPrivilege: false, role: '' };
  }

  const role = toSafeText(usuarioActivo.rol).toUpperCase();
  return {
    approved: Boolean(role && usuarioActivo.aprobado === true),
    isCeoPrivilege: role === 'CEO',
    role
  };
}

/**
 * RBAC `helpdeskTickets` / `tickets_qr_entrantes` (crear y actualizar): `isInternalStaff()`.
 * Excluye estrictamente a `AUDITOR_CLIENTE` y usuarios pendientes/suspendidos.
 */
export function canUserManageHelpdesk(
  usuarioActivo?: Record<string, unknown> | null,
  esCEO = false
): boolean {
  const session = evaluateSessionAccess(usuarioActivo, esCEO);
  if (!session.approved) return false;
  if (session.isCeoPrivilege) return true;
  if (!session.role || session.role === 'AUDITOR_CLIENTE') return false;
  return INTERNAL_STAFF_ROLES.has(session.role);
}

/**
 * RBAC escalamiento ticket -> `workOrders` (`create` en `workOrders` + `update` en ticket): `isInternalStaff()`.
 */
export function canUserConvertTicketToOt(
  usuarioActivo?: Record<string, unknown> | null,
  esCEO = false
): boolean {
  return canUserManageHelpdesk(usuarioActivo, esCEO);
}

/**
 * RBAC eliminación física de tickets (`delete` en `helpdeskTickets` / `tickets_qr_entrantes`): `isManagementRole()`.
 */
export function canUserDeleteTicket(
  usuarioActivo?: Record<string, unknown> | null,
  esCEO = false
): boolean {
  const session = evaluateSessionAccess(usuarioActivo, esCEO);
  if (!session.approved) return false;
  if (session.isCeoPrivilege) return true;
  return MANAGEMENT_ROLES.has(session.role);
}

/**
 * Genera el siguiente folio correlativo `TKT-00100`, `TKT-00101`...
 */
export function generateNextTicketCode(
  tickets: Array<Record<string, unknown>> = []
): string {
  const list = Array.isArray(tickets) ? tickets : [];
  let maxNumber = 99;

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const raw = toSafeText(item.codigoTicket ?? item.folio ?? item.codigo);
    const match = raw.match(/(\d+)/);
    if (!match) continue;
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed >= 100 && parsed < 900_000) {
      if (parsed > maxNumber) maxNumber = parsed;
    }
  }

  return `TKT-${String(maxNumber + 1).padStart(5, '0')}`;
}

/**
 * Genera el siguiente folio correlativo `OT-00100`, `OT-00101`... 100% compatible con `WorkOrders`.
 */
export function generateNextWorkOrderFolio(
  workOrders: Array<Record<string, unknown>> = []
): string {
  const list = Array.isArray(workOrders) ? workOrders : [];
  let maxNumber = 99;

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const rawFolio = toSafeText(item.folio ?? item.codigo);
    const match = rawFolio.match(/^OT-(\d+)$/i);
    if (!match) continue;
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed >= 100 && parsed < 1_000_000) {
      if (parsed > maxNumber) maxNumber = parsed;
    }
  }

  return `OT-${String(maxNumber + 1).padStart(5, '0')}`;
}

export const generarSiguienteFolioOT = generateNextWorkOrderFolio;

/**
 * Normaliza miembros del directorio interno (`igc_directorio_interno`) sin PII.
 */
export function normalizeHelpdeskDirectoryStaff(
  rows: Array<Record<string, unknown>> = []
): HelpdeskDirectoryStaffMember[] {
  const list = Array.isArray(rows) ? rows : [];
  const seen = new Set<string>();
  const result: HelpdeskDirectoryStaffMember[] = [];

  for (const row of list) {
    if (!row || typeof row !== 'object') continue;
    if (row.aprobado === false) continue;
    const estado = toSafeText(row.estado).toUpperCase();
    if (estado && BLOCKED_USER_STATES.has(estado)) continue;
    const rol = toSafeText(row.rol).toUpperCase();
    if (rol === 'AUDITOR_CLIENTE') continue;

    const uid = toSafeText(row.uid ?? row.id);
    const nombre = toSafeText(row.nombre);
    if (!nombre) continue;
    const dedupKey = uid || nombre.toLowerCase();
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const cargo = toSafeText(row.cargo, 'Especialista Técnico');
    const especialidad = toSafeText(row.especialidad);
    const displayLabel = `${nombre} — ${especialidad || cargo}`;

    result.push({
      uid,
      nombre,
      cargo,
      especialidad,
      rol: rol || 'ESPECIALISTA',
      sedeAsignada: toSafeText(row.sedeAsignada, 'TODAS'),
      displayLabel
    });
  }

  return result;
}

/**
 * Extrae las opciones limpias de sedes raíz y sus áreas desde `zones`.
 */
export function buildHelpdeskSedeOptions(
  zones: Array<Record<string, unknown>> = []
): HelpdeskSedeOption[] {
  const list = Array.isArray(zones) ? zones : [];
  const roots = list.filter((z) => isRootZoneNode(z));

  return roots
    .map((root) => {
      const id = toSafeText(root.id ?? root._firestoreId);
      const codigo = toSafeText(root.codigo ?? root.code, 'SEDE').toUpperCase();
      const nombre = toSafeText(root.nombre ?? root.name, id);
      const areas = extractAreasFromZone(root, list).map((a) => ({
        id: a.id,
        codigo: a.codigo,
        nombre: a.nombre
      }));
      return { id, codigo, nombre, areas };
    })
    .filter((s) => Boolean(s.id))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

/**
 * Enriquece los tickets en `O(n)` cruzando `zones`, `equipment`, `workOrders` y estado SLA.
 */
export function enrichTicketsWithContext(
  tickets: Array<Record<string, unknown>> = [],
  zones: Array<Record<string, unknown>> = [],
  equipment: Array<Record<string, unknown>> = [],
  workOrders: Array<Record<string, unknown>> = [],
  nowMs: number = Date.now()
): EnrichedTicketRecord[] {
  const safeTickets = Array.isArray(tickets) ? tickets : [];
  const safeZones = Array.isArray(zones) ? zones : [];
  const safeEquipment = Array.isArray(equipment) ? equipment : [];
  const safeWorkOrders = Array.isArray(workOrders) ? workOrders : [];

  const zonesById = new Map<string, Record<string, unknown>>();
  for (const z of safeZones) {
    if (!z || typeof z !== 'object') continue;
    const zid = toSafeText(z.id ?? z._firestoreId);
    if (zid) zonesById.set(zid, z);
  }

  const eqById = new Map<string, Record<string, unknown>>();
  const eqByCode = new Map<string, Record<string, unknown>>();
  for (const eq of safeEquipment) {
    if (!eq || typeof eq !== 'object') continue;
    const eid = toSafeText(eq.id ?? eq._firestoreId);
    const ecode = toSafeText(eq.codigo ?? eq.code).toUpperCase();
    if (eid) eqById.set(eid, eq);
    if (ecode) eqByCode.set(ecode, eq);
  }

  const woById = new Map<string, Record<string, unknown>>();
  const woByFolio = new Map<string, Record<string, unknown>>();
  const woByTicketId = new Map<string, Record<string, unknown>>();
  for (const wo of safeWorkOrders) {
    if (!wo || typeof wo !== 'object') continue;
    const wid = toSafeText(wo.id ?? wo._firestoreId);
    const folio = toSafeText(wo.folio ?? wo.codigo).toUpperCase();
    const ticketIdRef = toSafeText(wo.ticketOrigenId ?? wo.ticketId);
    if (wid) woById.set(wid, wo);
    if (folio) woByFolio.set(folio, wo);
    if (ticketIdRef && !woByTicketId.has(ticketIdRef)) {
      woByTicketId.set(ticketIdRef, wo);
    }
  }

  const enriched = safeTickets
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
    .map((t, index): EnrichedTicketRecord => {
      const id =
        toSafeText(t.id ?? t._firestoreId) ||
        `tkt-legacy-${String(index + 1).padStart(4, '0')}`;
      const codigoTicket =
        toSafeText(t.codigoTicket ?? t.folio ?? t.codigo) ||
        `TKT-${String(100 + index).padStart(5, '0')}`;

      const rawEqId = toSafeText(t.equipoId);
      const rawEqCode = toSafeText(t.equipoCodigo).toUpperCase();
      const matchedEq =
        (rawEqId && rawEqId !== 'area-general' ? eqById.get(rawEqId) : undefined) ??
        (rawEqCode && rawEqCode !== 'ÁREA-CLÍNICA' && rawEqCode !== 'AREA-CLINICA'
          ? eqByCode.get(rawEqCode)
          : undefined) ??
        null;

      const sedeRefFromTicket = normalizeSedeReference(
        {
          ...t,
          sedeNombre: t.sedeNombre ?? t.clienteNombre
        },
        zonesById
      );
      const finalSedeRef =
        sedeRefFromTicket.isLegacyOrUnassigned && matchedEq
          ? normalizeSedeReference(matchedEq, zonesById)
          : sedeRefFromTicket;

      const matchedRootZone = finalSedeRef.sedeId
        ? zonesById.get(finalSedeRef.sedeId)
        : undefined;
      const sedeCodigo = toSafeText(
        matchedRootZone?.codigo ?? t.codigoCliente,
        'CLI'
      ).toUpperCase();

      const rawOtId = toSafeText(t.otId);
      const rawOtFolio = toSafeText(t.folioOTVinculada ?? t.otFolio);
      const matchedOt =
        (rawOtId ? woById.get(rawOtId) : undefined) ??
        (rawOtFolio ? woByFolio.get(rawOtFolio.toUpperCase()) : undefined) ??
        woByTicketId.get(id) ??
        null;

      const otId = rawOtId || (matchedOt ? toSafeText(matchedOt.id) : '');
      const otFolio =
        rawOtFolio || (matchedOt ? toSafeText(matchedOt.folio) : '');
      const otStatusLabel = matchedOt
        ? toSafeText(matchedOt.estado ?? matchedOt.status, 'Por Hacer')
        : otFolio
        ? 'Por Hacer'
        : '';
      const isOtCompleted = Boolean(
        otStatusLabel && COMPLETED_OT_STATES.has(otStatusLabel.toUpperCase())
      );
      const hasLinkedOt = Boolean(otId || otFolio);

      const rawStatusText = toSafeText(
        t.estadoTicket ?? t.estado ?? t.status,
        'ABIERTO'
      );
      let statusKey = normalizeTicketStatus(rawStatusText, hasLinkedOt);
      if (statusKey === 'ESCALADO_OT' && isOtCompleted) {
        statusKey = 'RESUELTO';
      }

      const statusMeta = TICKET_STATUS_META[statusKey];
      const priorityKey = normalizeTicketPriority(
        t.prioridad ?? t.nivelUrgenciaId ?? t.priority
      );
      const priorityMeta = TICKET_PRIORITY_META[priorityKey];

      const sla = evaluateTicketSla(
        {
          ...t,
          estadoTicket: statusMeta.firestoreValue,
          prioridad: priorityKey,
          folioOTVinculada: otFolio
        },
        nowMs
      );

      const equipoId =
        matchedEq
          ? toSafeText(matchedEq.id)
          : rawEqId && rawEqId !== 'area-general'
          ? rawEqId
          : '';
      const equipoCodigo = matchedEq
        ? toSafeText(matchedEq.codigo ?? matchedEq.code)
        : toSafeText(t.equipoCodigo, 'INFRA');
      const equipoNombre = matchedEq
        ? toSafeText(matchedEq.nombre ?? matchedEq.name)
        : toSafeText(t.equipoNombre ?? t.ubicacionFisica, 'Área / Instalación general');

      const ubicacionFisica =
        toSafeText(t.ubicacionFisica ?? t.areaNombre) ||
        (matchedEq ? toSafeText(matchedEq.ubicacion ?? matchedEq.areaNombre) : '') ||
        finalSedeRef.sedeNombre;

      const areaNombre =
        toSafeText(t.areaNombre) ||
        ubicacionFisica ||
        'Área general';

      const createdIso = normalizeTimestampSortKey(t.createdAt);
      const fechaCreacionISO =
        toSafeText(t.fechaCreacionISO).slice(0, 10) ||
        (createdIso ? createdIso.slice(0, 10) : '');
      const horaCreacion = toSafeText(t.horaCreacion);
      const sortEpoch = parseDeterministicEpochMs(t, 0);
      const sortTimestampKey = `${String(sortEpoch).padStart(15, '0')}_${codigoTicket}`;

      const sourceCollection =
        t._sourceCollection === 'tickets_qr_entrantes'
          ? 'tickets_qr_entrantes'
          : 'helpdeskTickets';

      return {
        id,
        codigoTicket,
        titulo: toSafeText(
          t.tituloFalla ?? t.titulo ?? t.asunto,
          'Solicitud de soporte técnico'
        ),
        descripcion: toSafeText(t.descripcionReporte ?? t.descripcion),
        statusKey,
        statusLabel: statusMeta.shortLabel,
        rawStatusText,
        isClosed: statusMeta.isClosed,
        priorityKey,
        priorityLabel: priorityMeta.shortLabel,
        priorityRank: priorityMeta.rank,
        sedeId: finalSedeRef.sedeId,
        sedeNombre: finalSedeRef.sedeNombre,
        sedeCodigo,
        isUnassignedSede: finalSedeRef.isLegacyOrUnassigned,
        areaNombre,
        ubicacionFisica,
        equipoId,
        equipoCodigo,
        equipoNombre,
        solicitanteNombre: toSafeText(t.solicitanteNombre, 'Solicitante en sede'),
        solicitanteCargo: toSafeText(t.solicitanteCargo),
        solicitanteTelefono: toSafeText(t.solicitanteTelefono),
        solicitanteEmail: toSafeText(t.solicitanteEmail),
        tecnicoAsignadoUid: toSafeText(t.tecnicoAsignadoUid),
        tecnicoAsignado: toSafeText(t.tecnicoAsignado, 'Sin asignar'),
        respuestaTecnica: toSafeText(t.respuestaTecnica ?? t.notasResolucion),
        fotoEvidenciaUrl: toSafeText(t.fotoEvidenciaUrl),
        otId,
        otFolio,
        otStatusLabel,
        isOtCompleted,
        isEscalatedToOt: hasLinkedOt || statusKey === 'ESCALADO_OT',
        sla,
        fechaCreacionISO,
        horaCreacion,
        fechaCierreISO: toSafeText(t.fechaCierreISO).slice(0, 10),
        createdAt: createdIso,
        updatedAt: normalizeTimestampSortKey(t.updatedAt) || createdIso,
        sortTimestampKey,
        sourceCollection,
        rawDoc: t
      };
    });

  return enriched.sort((a, b) =>
    b.sortTimestampKey.localeCompare(a.sortTimestampKey)
  );
}

/**
 * Filtra tickets por `activeSedeId`, texto libre, estado, prioridad y flag `onlySlaBreached`.
 */
export function filterTickets(
  items: EnrichedTicketRecord[],
  filters: HelpdeskFilterCriteria = {}
): EnrichedTicketRecord[] {
  const list = Array.isArray(items) ? items : [];
  const activeSedeId = toSafeText(filters.activeSedeId);
  const filterByGlobalSede =
    Boolean(activeSedeId) &&
    activeSedeId.toUpperCase() !== 'TODAS' &&
    activeSedeId.toUpperCase() !== 'GLOBAL';

  const statusFilter = filters.status ?? 'ALL';
  const priorityFilter = filters.priority ?? 'ALL';
  const onlySlaBreached = Boolean(filters.onlySlaBreached);
  const query = toSafeText(filters.search).toLowerCase();

  return list.filter((item) => {
    if (filterByGlobalSede && item.sedeId !== activeSedeId) return false;
    if (statusFilter !== 'ALL' && item.statusKey !== statusFilter) return false;
    if (priorityFilter !== 'ALL' && item.priorityKey !== priorityFilter) {
      return false;
    }
    if (onlySlaBreached && !item.sla.isBreached) return false;

    if (query) {
      const haystack = [
        item.codigoTicket,
        item.titulo,
        item.descripcion,
        item.solicitanteNombre,
        item.solicitanteCargo,
        item.equipoCodigo,
        item.equipoNombre,
        item.sedeNombre,
        item.areaNombre,
        item.ubicacionFisica,
        item.otFolio,
        item.tecnicoAsignado
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

/**
 * Calcula los 4 KPIs ejecutivos de Mesa de Ayuda QR y SLA.
 */
export function computeHelpdeskKpis(
  items: EnrichedTicketRecord[]
): HelpdeskKpiSummary {
  const list = Array.isArray(items) ? items : [];
  const totalTickets = list.length;

  let openTicketsCount = 0;
  let slaBreachedCount = 0;
  let escalatedToOtCount = 0;
  let compliantCount = 0;

  for (const item of list) {
    if (!item.isClosed) openTicketsCount += 1;
    if (item.sla.isBreached) {
      slaBreachedCount += 1;
    } else {
      compliantCount += 1;
    }
    if (item.isEscalatedToOt) escalatedToOtCount += 1;
  }

  const slaCompliancePct =
    totalTickets > 0
      ? Math.round((compliantCount / totalTickets) * 1000) / 10
      : 100;

  return {
    totalTickets,
    openTicketsCount,
    slaBreachedCount,
    escalatedToOtCount,
    slaCompliancePct
  };
}

function resolveProductiveQrOrigin(originUrl?: string | null): string {
  const candidate = toSafeText(originUrl);
  if (candidate && !/localhost|127\.0\.0\.1/i.test(candidate)) {
    return candidate.replace(/\/+$/, '');
  }

  if (
    typeof globalThis !== 'undefined' &&
    'location' in globalThis &&
    globalThis.location?.origin &&
    !/localhost|127\.0\.0\.1/i.test(globalThis.location.origin)
  ) {
    return globalThis.location.origin.replace(/\/+$/, '');
  }

  return DEFAULT_PUBLIC_APP_ORIGIN;
}

/**
 * Construye el enlace productivo de soporte QR por sede o activo sin hardcodear nunca `localhost`.
 */
export function buildHelpdeskQrUrl(options?: {
  sedeId?: string | null;
  equipoId?: string | null;
  equipoCodigo?: string | null;
  originUrl?: string | null;
}): string {
  const base = resolveProductiveQrOrigin(options?.originUrl);
  const params = new URLSearchParams();
  params.set('module', 'MOD_10_HELPDESK');

  const sedeId = toSafeText(options?.sedeId);
  if (sedeId && sedeId.toUpperCase() !== 'TODAS') {
    params.set('sede', sedeId);
  }

  const eqCodigo = toSafeText(options?.equipoCodigo);
  if (eqCodigo) {
    params.set('qr', eqCodigo);
  }

  const eqId = toSafeText(options?.equipoId);
  if (eqId) {
    params.set('equipoId', eqId);
  }

  return `${base}/?${params.toString()}`;
}

/**
 * Genera la definición de hoja `Mesa de Ayuda y SLA` para `exportSheetsToExcel` (`exceljs`).
 */
export function buildHelpdeskExportSheets(
  items: EnrichedTicketRecord[]
): ExcelSheetDefinition[] {
  const list = Array.isArray(items) ? items : [];

  const rows: Array<Record<string, unknown>> = list.map((t) => ({
    codigoTicket: t.codigoTicket,
    fechaHora: t.horaCreacion
      ? `${t.fechaCreacionISO} ${t.horaCreacion}`
      : t.fechaCreacionISO || '—',
    sedeNombre: t.sedeNombre,
    areaNombre: t.areaNombre,
    equipo: `${t.equipoCodigo} — ${t.equipoNombre}`,
    titulo: t.titulo,
    solicitante: t.solicitanteCargo
      ? `${t.solicitanteNombre} (${t.solicitanteCargo})`
      : t.solicitanteNombre,
    telefono: t.solicitanteTelefono || '—',
    prioridad: TICKET_PRIORITY_META[t.priorityKey].label,
    metaSlaHoras: t.sla.targetHours,
    horasTranscurridas: t.sla.elapsedHours,
    estadoSla: TICKET_SLA_META[t.sla.slaStatus].label,
    estadoTicket: TICKET_STATUS_META[t.statusKey].label,
    otFolio: t.otFolio || 'Sin OT',
    tecnicoAsignado: t.tecnicoAsignado || 'Sin asignar',
    respuestaTecnica: t.respuestaTecnica || ''
  }));

  return [
    {
      name: 'Mesa de Ayuda y SLA',
      columns: [
        { header: 'Folio Ticket', key: 'codigoTicket', width: 15 },
        { header: 'Fecha / Hora', key: 'fechaHora', width: 18 },
        { header: 'Cliente / Sede', key: 'sedeNombre', width: 28 },
        { header: 'Área / Ubicación', key: 'areaNombre', width: 24 },
        { header: 'Equipo / Activo', key: 'equipo', width: 32 },
        { header: 'Asunto / Falla Reportada', key: 'titulo', width: 36 },
        { header: 'Solicitante', key: 'solicitante', width: 28 },
        { header: 'Contacto', key: 'telefono', width: 16 },
        { header: 'Prioridad NFPA 99', key: 'prioridad', width: 24 },
        {
          header: 'Meta SLA (h)',
          key: 'metaSlaHoras',
          width: 14,
          numFmt: '#,##0.0'
        },
        {
          header: 'Transcurrido (h)',
          key: 'horasTranscurridas',
          width: 16,
          numFmt: '#,##0.00'
        },
        { header: 'Estado SLA', key: 'estadoSla', width: 16 },
        { header: 'Estado Ticket', key: 'estadoTicket', width: 16 },
        { header: 'OT Vinculada', key: 'otFolio', width: 15 },
        { header: 'Responsable Técnico', key: 'tecnicoAsignado', width: 28 },
        { header: 'Resolución / Notas', key: 'respuestaTecnica', width: 36 }
      ],
      rows
    }
  ];
}
