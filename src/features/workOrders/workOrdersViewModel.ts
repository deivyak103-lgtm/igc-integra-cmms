/**
 * View Model puro de Órdenes de Trabajo — Kanban, Tabla y Kardex (MOD_4_OTS).
 * Regla de arquitectura: Cero dependencias de React o Firebase.
 */

import {
  extractAreasFromZone,
  isRootZoneNode,
  normalizeSedeReference,
  type CmmsBadgeVariant
} from '../../domain/cmms/cmmsCore';
import {
  fromMinorUnits,
  hoyCaracasISO,
  toMinorUnits
} from '../../domain/finance/treasuryMath.js';
import type { ExcelSheetDefinition } from '../../shared/lib/exportExcel';

export type WorkOrderStatusKey =
  | 'POR_HACER'
  | 'EN_PROCESO'
  | 'ESPERA_REPUESTO'
  | 'TERMINADA'
  | 'CANCELADA';

export type KanbanColumnKey =
  | 'POR_HACER'
  | 'EN_PROCESO'
  | 'ESPERA_REPUESTO'
  | 'TERMINADA';

export interface WorkOrderStatusMeta {
  key: WorkOrderStatusKey;
  label: string;
  shortLabel: string;
  firestoreValue: string;
  badgeVariant: CmmsBadgeVariant;
  isOpen: boolean;
  accentBorderClass: string;
}

export const WORK_ORDER_STATUS_META: Record<
  WorkOrderStatusKey,
  WorkOrderStatusMeta
> = {
  POR_HACER: {
    key: 'POR_HACER',
    label: 'Abierta / Por Hacer',
    shortLabel: 'Por hacer',
    firestoreValue: 'Por Hacer',
    badgeVariant: 'sky',
    isOpen: true,
    accentBorderClass: 'border-t-sky-500'
  },
  EN_PROCESO: {
    key: 'EN_PROCESO',
    label: 'En Ejecución / Revisión',
    shortLabel: 'En ejecución',
    firestoreValue: 'En revisión',
    badgeVariant: 'indigo',
    isOpen: true,
    accentBorderClass: 'border-t-indigo-600'
  },
  ESPERA_REPUESTO: {
    key: 'ESPERA_REPUESTO',
    label: 'Espera de Repuesto',
    shortLabel: 'Espera repuesto',
    firestoreValue: 'En espera de material',
    badgeVariant: 'warning',
    isOpen: true,
    accentBorderClass: 'border-t-amber-500'
  },
  TERMINADA: {
    key: 'TERMINADA',
    label: 'Terminada / Cerrada',
    shortLabel: 'Terminada',
    firestoreValue: 'Terminada',
    badgeVariant: 'success',
    isOpen: false,
    accentBorderClass: 'border-t-emerald-600'
  },
  CANCELADA: {
    key: 'CANCELADA',
    label: 'Cancelada',
    shortLabel: 'Cancelada',
    firestoreValue: 'Cancelada',
    badgeVariant: 'neutral',
    isOpen: false,
    accentBorderClass: 'border-t-slate-400'
  }
};

export const KANBAN_COLUMNS: readonly KanbanColumnKey[] = [
  'POR_HACER',
  'EN_PROCESO',
  'ESPERA_REPUESTO',
  'TERMINADA'
] as const;

export const CANONICAL_WORK_ORDER_STATUSES: readonly WorkOrderStatusKey[] = [
  'POR_HACER',
  'EN_PROCESO',
  'ESPERA_REPUESTO',
  'TERMINADA',
  'CANCELADA'
] as const;

export type WorkOrderPriorityKey = 'CRITICA' | 'ALTA' | 'MEDIA' | 'BAJA';

export interface WorkOrderPriorityMeta {
  key: WorkOrderPriorityKey;
  label: string;
  shortLabel: string;
  firestoreValue: string;
  badgeVariant: CmmsBadgeVariant;
  rank: number;
}

export const CANONICAL_WORK_ORDER_PRIORITIES: readonly WorkOrderPriorityKey[] =
  ['CRITICA', 'ALTA', 'MEDIA', 'BAJA'] as const;

export const WORK_ORDER_PRIORITY_META: Record<
  WorkOrderPriorityKey,
  WorkOrderPriorityMeta
> = {
  CRITICA: {
    key: 'CRITICA',
    label: 'Crítica · NFPA 99',
    shortLabel: 'Crítica',
    firestoreValue: 'Crítica NFPA 99',
    badgeVariant: 'danger',
    rank: 1
  },
  ALTA: {
    key: 'ALTA',
    label: 'Alta Prioridad',
    shortLabel: 'Alta',
    firestoreValue: 'Alta',
    badgeVariant: 'warning',
    rank: 2
  },
  MEDIA: {
    key: 'MEDIA',
    label: 'Media / Programada',
    shortLabel: 'Media',
    firestoreValue: 'Media',
    badgeVariant: 'sky',
    rank: 3
  },
  BAJA: {
    key: 'BAJA',
    label: 'Baja / Rutinaria',
    shortLabel: 'Baja',
    firestoreValue: 'Baja',
    badgeVariant: 'neutral',
    rank: 4
  }
};

export type WorkOrderTypeKey =
  | 'EMERGENCIA'
  | 'CORRECTIVO'
  | 'PREVENTIVO'
  | 'INSPECCION'
  | 'INSTALACION';

export interface WorkOrderTypeMeta {
  key: WorkOrderTypeKey;
  label: string;
  shortLabel: string;
  firestoreValue: string;
  badgeVariant: CmmsBadgeVariant;
}

export const CANONICAL_WORK_ORDER_TYPES: readonly WorkOrderTypeKey[] = [
  'EMERGENCIA',
  'CORRECTIVO',
  'PREVENTIVO',
  'INSPECCION',
  'INSTALACION'
] as const;

export const WORK_ORDER_TYPE_META: Record<WorkOrderTypeKey, WorkOrderTypeMeta> =
  {
    EMERGENCIA: {
      key: 'EMERGENCIA',
      label: 'Correctivo de Emergencia',
      shortLabel: 'Emergencia',
      firestoreValue: 'Correctivo Emergencia',
      badgeVariant: 'danger'
    },
    CORRECTIVO: {
      key: 'CORRECTIVO',
      label: 'Correctivo Programado',
      shortLabel: 'Correctivo',
      firestoreValue: 'Correctivo Programado',
      badgeVariant: 'warning'
    },
    PREVENTIVO: {
      key: 'PREVENTIVO',
      label: 'Preventivo Programado',
      shortLabel: 'Preventivo',
      firestoreValue: 'Preventivo Programado',
      badgeVariant: 'indigo'
    },
    INSPECCION: {
      key: 'INSPECCION',
      label: 'Inspección / Certificación NFPA 99',
      shortLabel: 'Inspección',
      firestoreValue: 'Calibración / Certificación NFPA 99',
      badgeVariant: 'sky'
    },
    INSTALACION: {
      key: 'INSTALACION',
      label: 'Instalación / Proyecto APU',
      shortLabel: 'Instalación',
      firestoreValue: 'Proyecto / Presupuesto APU',
      badgeVariant: 'neutral'
    }
  };

export interface WorkOrderTransitionOption {
  targetStatus: WorkOrderStatusKey;
  actionLabel: string;
  isPrimary: boolean;
}

export interface DirectoryStaffMember {
  uid: string;
  nombre: string;
  cargo: string;
  especialidad: string;
  rol: string;
  sedeAsignada: string;
  displayLabel: string;
}

export interface WorkOrderChecklistItem {
  id: string;
  descripcion: string;
  completada: boolean;
}

export interface WorkOrderConsumedPart {
  id: string;
  kardexItemId: string;
  codigoKardex: string;
  nombre: string;
  unidad: string;
  cantidad: number;
  costoUnitarioUsd: number;
  costoTotalUsd: number;
  fecha: string;
  kardexDeducted: boolean;
}

export interface WorkOrderEvidencePhoto {
  id: string;
  fecha: string;
  url: string;
}

export interface EnrichedWorkOrderRecord {
  id: string;
  folio: string;
  titulo: string;
  descripcion: string;
  statusKey: WorkOrderStatusKey;
  statusLabel: string;
  rawStatusText: string;
  isOpen: boolean;
  priorityKey: WorkOrderPriorityKey;
  priorityLabel: string;
  priorityRank: number;
  typeKey: WorkOrderTypeKey;
  typeLabel: string;
  sedeId: string | null;
  sedeNombre: string;
  isUnassignedSede: boolean;
  areaNombre: string;
  equipoId: string;
  equipoCodigo: string;
  equipoNombre: string;
  equipoMarcaModelo: string;
  equipoSerie: string;
  assigneeUid: string;
  assigneeName: string;
  assigneeRoleLabel: string;
  fechaCreacion: string;
  fechaProgramada: string;
  fechaCierre: string;
  isOverdue: boolean;
  ageDays: number;
  horasHombre: number;
  avancePct: number;
  diagnostico: string;
  trabajoRealizado: string;
  recomendaciones: string;
  notas: string;
  actividades: WorkOrderChecklistItem[];
  parts: WorkOrderConsumedPart[];
  partsCount: number;
  partsTotalUnits: number;
  partsTotalCostUsd: number;
  evidences: WorkOrderEvidencePhoto[];
  presupuestoReferencia: string;
  planPreventivoCodigo: string;
  firmadoPorCliente: string;
  cargoFirmante: string;
  createdAt: string;
  updatedAt: string;
  rawDoc: Record<string, unknown>;
}

export interface WorkOrderFilterCriteria {
  activeSedeId?: string | null;
  search?: string;
  status?: 'ALL' | WorkOrderStatusKey;
  priority?: 'ALL' | WorkOrderPriorityKey;
  type?: 'ALL' | WorkOrderTypeKey;
  assignee?: string;
  onlyOverdue?: boolean;
  onlyOpen?: boolean;
}

export interface WorkOrdersKpiSummary {
  totalOts: number;
  openCount: number;
  inProgressCount: number;
  criticalOpenCount: number;
  overdueCount: number;
  completedCount: number;
  completionRatePct: number;
  totalPartsConsumed: number;
}

const CEO_EMAILS = new Set([
  'deivy.melendez@igcintegra.com',
  'admin@igcintegra.com'
]);

const MANAGEMENT_ROLES = new Set([
  'CEO',
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE'
]);

const EXECUTION_ROLES = new Set([
  'CEO',
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE',
  'ESPECIALISTA',
  'TECNICO_CAMPO'
]);

const BLOCKED_USER_STATES = new Set([
  'SUSPENDIDO',
  'INACTIVO',
  'RECHAZADO',
  'PENDIENTE'
]);

function toSafeText(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value.trim() || fallback;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}

function safeMoneyCents(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  try {
    return toMinorUnits(n);
  } catch {
    return 0;
  }
}

/**
 * Genera el siguiente folio correlativo `OT-00100`, `OT-00101`... compatible con `HelpdeskPortal.jsx`.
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

export function normalizeWorkOrderStatus(
  rawStatus?: unknown
): WorkOrderStatusKey {
  const clean = toSafeText(rawStatus).toUpperCase();
  if (!clean) return 'POR_HACER';

  if (
    clean === 'CANCELADA' ||
    clean === 'CANCELADO' ||
    clean === 'ANULADA' ||
    clean === 'ANULADO'
  ) {
    return 'CANCELADA';
  }
  if (
    clean === 'TERMINADA' ||
    clean === 'TERMINADO' ||
    clean === 'CERRADA' ||
    clean === 'CERRADO' ||
    clean === 'COMPLETADA' ||
    clean === 'COMPLETADO' ||
    clean === 'FINALIZADA' ||
    clean === 'RESUELTA'
  ) {
    return 'TERMINADA';
  }
  if (
    clean === 'ESPERA_REPUESTO' ||
    clean.includes('MATERIAL') ||
    clean.includes('ESPERA') ||
    clean.includes('REPUESTO') ||
    clean.includes('PARALIZAD')
  ) {
    return 'ESPERA_REPUESTO';
  }
  if (
    clean === 'EN_PROCESO' ||
    clean.includes('REVISI') ||
    clean.includes('PROCESO') ||
    clean.includes('PROGRESO') ||
    clean.includes('EJECUCI')
  ) {
    return 'EN_PROCESO';
  }
  return 'POR_HACER';
}

export function normalizeWorkOrderPriority(
  rawPriority?: unknown
): WorkOrderPriorityKey {
  const clean = toSafeText(rawPriority).toUpperCase();
  if (!clean) return 'MEDIA';

  if (
    clean === 'CRITICA' ||
    clean.includes('CRÍTIC') ||
    clean.includes('CRITIC') ||
    clean.includes('URGENT') ||
    clean.includes('NFPA 99')
  ) {
    return 'CRITICA';
  }
  if (clean === 'ALTA' || clean.includes('ALTA') || clean.includes('HIGH')) {
    return 'ALTA';
  }
  if (clean === 'BAJA' || clean.includes('BAJA') || clean.includes('RUTIN')) {
    return 'BAJA';
  }
  return 'MEDIA';
}

export function normalizeWorkOrderType(rawType?: unknown): WorkOrderTypeKey {
  const clean = toSafeText(rawType).toUpperCase();
  if (!clean) return 'CORRECTIVO';

  if (clean === 'EMERGENCIA' || clean.includes('EMERGENCIA')) {
    return 'EMERGENCIA';
  }
  if (
    clean === 'PREVENTIVO' ||
    clean.includes('PREVENTIV') ||
    clean.includes('RUTINA MP')
  ) {
    return 'PREVENTIVO';
  }
  if (
    clean === 'INSPECCION' ||
    clean.includes('INSPECCI') ||
    clean.includes('CALIBRACI') ||
    clean.includes('CERTIFICACI')
  ) {
    return 'INSPECCION';
  }
  if (
    clean === 'INSTALACION' ||
    clean.includes('INSTALACI') ||
    clean.includes('PROYECTO') ||
    clean.includes('OBRA') ||
    clean.includes('APU')
  ) {
    return 'INSTALACION';
  }
  return 'CORRECTIVO';
}

export function getNextAllowedTransitions(
  currentStatus: WorkOrderStatusKey
): WorkOrderTransitionOption[] {
  switch (currentStatus) {
    case 'POR_HACER':
      return [
        {
          targetStatus: 'EN_PROCESO',
          actionLabel: 'Iniciar ejecución',
          isPrimary: true
        },
        {
          targetStatus: 'ESPERA_REPUESTO',
          actionLabel: 'Pausar por repuesto',
          isPrimary: false
        },
        {
          targetStatus: 'TERMINADA',
          actionLabel: 'Cerrar OT',
          isPrimary: false
        }
      ];
    case 'EN_PROCESO':
      return [
        {
          targetStatus: 'TERMINADA',
          actionLabel: 'Cerrar OT',
          isPrimary: true
        },
        {
          targetStatus: 'ESPERA_REPUESTO',
          actionLabel: 'Pausar por repuesto',
          isPrimary: false
        },
        {
          targetStatus: 'POR_HACER',
          actionLabel: 'Volver a por hacer',
          isPrimary: false
        }
      ];
    case 'ESPERA_REPUESTO':
      return [
        {
          targetStatus: 'EN_PROCESO',
          actionLabel: 'Reanudar ejecución',
          isPrimary: true
        },
        {
          targetStatus: 'TERMINADA',
          actionLabel: 'Cerrar OT',
          isPrimary: false
        }
      ];
    case 'TERMINADA':
    case 'CANCELADA':
      return [
        {
          targetStatus: 'EN_PROCESO',
          actionLabel: 'Reabrir OT',
          isPrimary: false
        }
      ];
  }
}

function resolveUserSession(
  user?: Record<string, unknown> | null,
  esCEO = false
): { approved: boolean; isCeo: boolean; role: string } {
  const email = toSafeText(user?.email ?? user?.emailCorporativo).toLowerCase();
  const isCeoEmail = Boolean(email && CEO_EMAILS.has(email));
  if (esCEO === true || user?.esCEO === true || isCeoEmail) {
    return { approved: true, isCeo: true, role: 'CEO' };
  }
  if (!user || typeof user !== 'object' || user.aprobado === false) {
    return { approved: false, isCeo: false, role: '' };
  }
  const st = toSafeText(user.estado).toUpperCase();
  if (st && BLOCKED_USER_STATES.has(st)) {
    return { approved: false, isCeo: false, role: '' };
  }
  const role = toSafeText(user.rol).toUpperCase();
  return {
    approved: Boolean(role || user.aprobado === true),
    isCeo: role === 'CEO',
    role
  };
}

/**
 * RBAC: Crear, asignar y editar cabecera completa de OTs (`isManagementRole()`).
 */
export function canUserManageWorkOrders(
  usuarioActivo?: Record<string, unknown> | null,
  esCEO = false
): boolean {
  const session = resolveUserSession(usuarioActivo, esCEO);
  if (!session.approved) return false;
  if (session.isCeo) return true;
  return MANAGEMENT_ROLES.has(session.role);
}

/**
 * RBAC: Ejecutar OT en campo/escritorio (estado, informe técnico, checklist, repuestos).
 */
export function canUserExecuteWorkOrders(
  usuarioActivo?: Record<string, unknown> | null,
  esCEO = false
): boolean {
  const session = resolveUserSession(usuarioActivo, esCEO);
  if (!session.approved) return false;
  if (session.isCeo) return true;
  return EXECUTION_ROLES.has(session.role);
}

/**
 * RBAC: Eliminar OT (`allow delete: if isManagementRole()` en `firestore.rules`).
 */
export function canUserDeleteWorkOrders(
  usuarioActivo?: Record<string, unknown> | null,
  esCEO = false
): boolean {
  return canUserManageWorkOrders(usuarioActivo, esCEO);
}

export function normalizeDirectoryStaffList(
  rawDirectory: Array<Record<string, unknown>> = []
): DirectoryStaffMember[] {
  const safe = Array.isArray(rawDirectory) ? rawDirectory : [];
  const members: DirectoryStaffMember[] = [];
  const seen = new Set<string>();

  for (const item of safe) {
    if (!item || typeof item !== 'object') continue;
    if (item.aprobado === false) continue;
    const estado = toSafeText(item.estado).toUpperCase();
    if (estado && BLOCKED_USER_STATES.has(estado)) continue;
    const rol = toSafeText(item.rol).toUpperCase();
    if (rol === 'AUDITOR_CLIENTE' || rol === 'CONTADORA_SENIAT') continue;

    const uid = toSafeText(item.uid ?? item.id);
    const nombre = toSafeText(item.nombre ?? item.displayName);
    if (!nombre) continue;

    const dedupKey = uid || nombre.toLowerCase();
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const cargo = toSafeText(item.cargo);
    const especialidad = toSafeText(item.especialidad);
    const roleHint = especialidad || cargo || rol || 'Operaciones';

    members.push({
      uid: uid || dedupKey,
      nombre,
      cargo,
      especialidad,
      rol,
      sedeAsignada: toSafeText(item.sedeAsignada, 'TODAS'),
      displayLabel: `${nombre} — ${roleHint}`
    });
  }

  return members.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

function parseConsumedParts(
  wo: Record<string, unknown>
): {
  parts: WorkOrderConsumedPart[];
  totalUnits: number;
  totalCostUsd: number;
} {
  const rawList = Array.isArray(wo.recursosCampo)
    ? wo.recursosCampo
    : Array.isArray(wo.repuestosConsumidos)
    ? wo.repuestosConsumidos
    : [];

  const parts: WorkOrderConsumedPart[] = [];
  let totalUnits = 0;
  let totalCostCents = 0;

  rawList.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const rec = raw as Record<string, unknown>;
    const qtyRaw = Number(rec.cantidad ?? 1);
    const cantidad = Number.isFinite(qtyRaw) && qtyRaw > 0 ? qtyRaw : 1;
    const unitCents = safeMoneyCents(rec.costoUnitarioUSD ?? rec.costoUnitarioUsd);
    const explicitTotalCents = safeMoneyCents(
      rec.costoTotalUSD ?? rec.costoTotalUsd
    );
    const computedCents =
      explicitTotalCents > 0
        ? explicitTotalCents
        : Math.round(unitCents * cantidad);

    totalUnits += cantidad;
    totalCostCents += computedCents;

    parts.push({
      id: toSafeText(rec.id) || `part-${idx + 1}`,
      kardexItemId: toSafeText(rec.kardexItemId ?? rec.repuestoId),
      codigoKardex: toSafeText(rec.codigoKardex ?? rec.codigo, 'S/C'),
      nombre: toSafeText(rec.nombre ?? rec.descripcion, 'Repuesto / Insumo'),
      unidad: toSafeText(rec.unidad, 'UND'),
      cantidad,
      costoUnitarioUsd: fromMinorUnits(unitCents),
      costoTotalUsd: fromMinorUnits(computedCents),
      fecha: toSafeText(rec.fecha).slice(0, 10) || '—',
      kardexDeducted: Boolean(rec.kardexDeducted ?? rec.codigoKardex)
    });
  });

  return {
    parts,
    totalUnits,
    totalCostUsd: fromMinorUnits(totalCostCents)
  };
}

function diffDaysBetweenISO(fromISO: string, toISO: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromISO) || !/^\d{4}-\d{2}-\d{2}$/.test(toISO)) {
    return 0;
  }
  const startMs = Date.parse(`${fromISO}T00:00:00Z`);
  const endMs = Date.parse(`${toISO}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;
  return Math.max(0, Math.round((endMs - startMs) / 86_400_000));
}

/**
 * Cruza en `O(n)` cada OT con su sede (`cmmsCore.ts`), equipo/activo, técnico de `igc_directorio_interno`,
 * repuestos consumidos, estado de vencimiento respecto a `hoyCaracasISO()` y antigüedad en días.
 */
export function enrichWorkOrdersWithContext(
  workOrders: Array<Record<string, unknown>> = [],
  zones: Array<Record<string, unknown>> = [],
  equipment: Array<Record<string, unknown>> = [],
  directoryStaff: Array<Record<string, unknown>> = [],
  referenceTodayISO: string = hoyCaracasISO()
): EnrichedWorkOrderRecord[] {
  const safeOts = Array.isArray(workOrders)
    ? workOrders.filter((w): w is Record<string, unknown> =>
        Boolean(w && typeof w === 'object')
      )
    : [];
  const safeZones = Array.isArray(zones)
    ? zones.filter((z): z is Record<string, unknown> =>
        Boolean(z && typeof z === 'object')
      )
    : [];
  const safeEquipment = Array.isArray(equipment)
    ? equipment.filter((e): e is Record<string, unknown> =>
        Boolean(e && typeof e === 'object')
      )
    : [];

  const zonesLookup = new Map<string, Record<string, unknown>>();
  const areaNameById = new Map<string, string>();
  for (const z of safeZones) {
    const zId = toSafeText(z.id ?? z._firestoreId);
    if (zId) zonesLookup.set(zId, z);
    if (zId && !isRootZoneNode(z)) {
      areaNameById.set(zId, toSafeText(z.nombre ?? z.name, zId));
    }
    if (isRootZoneNode(z)) {
      for (const area of extractAreasFromZone(z)) {
        if (area.id && !areaNameById.has(area.id)) {
          areaNameById.set(area.id, area.nombre);
        }
      }
    }
  }

  const eqById = new Map<string, Record<string, unknown>>();
  const eqByCode = new Map<string, Record<string, unknown>>();
  for (const eq of safeEquipment) {
    const eId = toSafeText(eq.id ?? eq._firestoreId);
    const eCode = toSafeText(eq.codigo ?? eq.code).toUpperCase();
    if (eId) eqById.set(eId, eq);
    if (eCode && !eqByCode.has(eCode)) eqByCode.set(eCode, eq);
  }

  const normalizedStaff = normalizeDirectoryStaffList(directoryStaff);
  const staffByUid = new Map<string, DirectoryStaffMember>();
  const staffByLowerName = new Map<string, DirectoryStaffMember>();
  for (const st of normalizedStaff) {
    staffByUid.set(st.uid, st);
    staffByLowerName.set(st.nombre.toLowerCase(), st);
    staffByLowerName.set(st.displayLabel.toLowerCase(), st);
  }

  return safeOts.map((wo, idx) => {
    const id = toSafeText(wo.id ?? wo._firestoreId) || `ot-${idx + 1}`;
    const folio =
      toSafeText(wo.folio ?? wo.codigo ?? wo.numeroOT).toUpperCase() ||
      `OT-${String(100 + idx).padStart(5, '0')}`;
    const titulo =
      toSafeText(wo.titulo ?? wo.title) || 'Orden de trabajo técnica';

    const rawEqId = toSafeText(wo.equipoId ?? wo.equipmentId ?? wo.activoId);
    const rawEqCode = toSafeText(
      wo.equipoCodigo ?? wo.equipmentCode
    ).toUpperCase();
    const matchedEq =
      (rawEqId ? eqById.get(rawEqId) : undefined) ??
      (rawEqCode ? eqByCode.get(rawEqCode) : undefined) ??
      null;

    const directSedeRef = normalizeSedeReference(wo, zonesLookup);
    const eqSedeRef = matchedEq
      ? normalizeSedeReference(matchedEq, zonesLookup)
      : null;
    const finalSedeRef =
      !directSedeRef.isLegacyOrUnassigned || !eqSedeRef
        ? directSedeRef
        : eqSedeRef;

    const eqAreaId = matchedEq
      ? toSafeText(matchedEq.areaId ?? matchedEq.ubicacionId)
      : '';
    const areaNombre =
      toSafeText(wo.areaNombre ?? wo.ubicacion) ||
      (eqAreaId ? areaNameById.get(eqAreaId) ?? '' : '') ||
      (matchedEq
        ? toSafeText(matchedEq.areaNombre ?? matchedEq.ubicacion)
        : '') ||
      'Área general';

    const equipoCodigo =
      rawEqCode ||
      (matchedEq ? toSafeText(matchedEq.codigo ?? matchedEq.code) : '') ||
      'S/TAG';
    const equipoNombre =
      toSafeText(wo.equipoNombre ?? wo.equipmentName) ||
      (matchedEq ? toSafeText(matchedEq.nombre ?? matchedEq.name) : '') ||
      'Infraestructura general';
    const equipoMarcaModelo = matchedEq
      ? [toSafeText(matchedEq.marca), toSafeText(matchedEq.modelo)]
          .filter(Boolean)
          .join(' · ')
      : '';
    const equipoSerie = matchedEq
      ? toSafeText(matchedEq.serie ?? matchedEq.serial)
      : '';

    const rawStatusText = toSafeText(wo.estado ?? wo.status, 'Por Hacer');
    const statusKey = normalizeWorkOrderStatus(rawStatusText);
    const statusMeta = WORK_ORDER_STATUS_META[statusKey];

    const priorityKey = normalizeWorkOrderPriority(
      wo.prioridad ?? wo.priority
    );
    const priorityMeta = WORK_ORDER_PRIORITY_META[priorityKey];

    const typeKey = normalizeWorkOrderType(wo.tipo ?? wo.tipoMantenimiento);
    const typeMeta = WORK_ORDER_TYPE_META[typeKey];

    // Resolución de responsable desde igc_directorio_interno sin PII
    const rawUid = toSafeText(wo.tecnicoAsignadoUid ?? wo.responsableUid);
    const rawAssigneeText = toSafeText(
      wo.tecnicoAsignado ?? wo.assignedTo ?? wo.responsable
    );
    const baseNameCandidate = rawAssigneeText.split('—')[0]?.trim().toLowerCase() || '';

    const matchedStaff =
      (rawUid ? staffByUid.get(rawUid) : undefined) ??
      (rawAssigneeText
        ? staffByLowerName.get(rawAssigneeText.toLowerCase())
        : undefined) ??
      (baseNameCandidate ? staffByLowerName.get(baseNameCandidate) : undefined) ??
      null;

    const assigneeName = matchedStaff
      ? matchedStaff.nombre
      : rawAssigneeText || 'Sin asignar';
    const assigneeRoleLabel = matchedStaff
      ? matchedStaff.especialidad || matchedStaff.cargo || matchedStaff.rol
      : '';

    const createdAt = toSafeText(wo.createdAt);
    const fechaCreacion =
      toSafeText(wo.fechaCreacion).slice(0, 10) ||
      createdAt.slice(0, 10) ||
      referenceTodayISO;
    const fechaProgramada =
      toSafeText(wo.fechaProgramada ?? wo.fechaLimite).slice(0, 10) || '';
    const fechaCierre = toSafeText(wo.fechaCierre).slice(0, 10);

    const isOverdue = Boolean(
      statusMeta.isOpen &&
        fechaProgramada &&
        /^\d{4}-\d{2}-\d{2}$/.test(fechaProgramada) &&
        fechaProgramada < referenceTodayISO
    );

    const ageDays = diffDaysBetweenISO(
      fechaCreacion,
      !statusMeta.isOpen && fechaCierre ? fechaCierre : referenceTodayISO
    );

    const actividades: WorkOrderChecklistItem[] = Array.isArray(wo.actividades)
      ? wo.actividades
          .filter(
            (a): a is Record<string, unknown> =>
              Boolean(a && typeof a === 'object')
          )
          .map((a, aIdx) => ({
            id: toSafeText(a.id) || `act-${aIdx + 1}`,
            descripcion: toSafeText(a.descripcion, `Actividad ${aIdx + 1}`),
            completada: Boolean(a.completada)
          }))
      : [];

    const avancePct =
      statusKey === 'TERMINADA'
        ? 100
        : actividades.length > 0
        ? Math.round(
            (actividades.filter((a) => a.completada).length /
              actividades.length) *
              100
          )
        : Number.isFinite(Number(wo.avancePct))
        ? Math.max(0, Math.min(100, Number(wo.avancePct)))
        : statusKey === 'EN_PROCESO'
        ? 60
        : statusKey === 'ESPERA_REPUESTO'
        ? 35
        : 0;

    const { parts, totalUnits, totalCostUsd } = parseConsumedParts(wo);

    const hoursFromParts = Array.isArray(wo.recursosCampo)
      ? wo.recursosCampo.reduce((acc, r) => {
          const h = Number((r as Record<string, unknown>)?.horasHombre ?? 0);
          return acc + (Number.isFinite(h) && h > 0 ? h : 0);
        }, 0)
      : 0;
    const rawHours = Number(wo.horasHombre ?? 0);
    const horasHombre =
      Number.isFinite(rawHours) && rawHours > 0 ? rawHours : hoursFromParts;

    const evidences: WorkOrderEvidencePhoto[] = Array.isArray(wo.fotosEvidencia)
      ? wo.fotosEvidencia
          .filter(
            (f): f is Record<string, unknown> =>
              Boolean(f && typeof f === 'object' && toSafeText(f.url))
          )
          .map((f, fIdx) => ({
            id: toSafeText(f.id) || `foto-${fIdx + 1}`,
            fecha: toSafeText(f.fecha, fechaCreacion),
            url: toSafeText(f.url)
          }))
      : [];

    return {
      id,
      folio,
      titulo,
      descripcion: toSafeText(wo.descripcion ?? wo.fallaReportada),
      statusKey,
      statusLabel: statusMeta.shortLabel,
      rawStatusText,
      isOpen: statusMeta.isOpen,
      priorityKey,
      priorityLabel: priorityMeta.shortLabel,
      priorityRank: priorityMeta.rank,
      typeKey,
      typeLabel: typeMeta.shortLabel,
      sedeId: finalSedeRef.sedeId,
      sedeNombre: finalSedeRef.sedeNombre,
      isUnassignedSede: finalSedeRef.isLegacyOrUnassigned,
      areaNombre,
      equipoId: rawEqId || (matchedEq ? toSafeText(matchedEq.id) : ''),
      equipoCodigo,
      equipoNombre,
      equipoMarcaModelo,
      equipoSerie,
      assigneeUid: matchedStaff?.uid || rawUid,
      assigneeName,
      assigneeRoleLabel,
      fechaCreacion,
      fechaProgramada,
      fechaCierre,
      isOverdue,
      ageDays,
      horasHombre,
      avancePct,
      diagnostico: toSafeText(wo.diagnostico ?? wo.diagnosticoIA),
      trabajoRealizado: toSafeText(wo.trabajoRealizado ?? wo.informeTecnico),
      recomendaciones: toSafeText(wo.recomendaciones),
      notas: toSafeText(wo.notas ?? wo.observaciones),
      actividades,
      parts,
      partsCount: parts.length,
      partsTotalUnits: totalUnits,
      partsTotalCostUsd: totalCostUsd,
      evidences,
      presupuestoReferencia: toSafeText(
        wo.presupuestoCodigo ?? wo.presupuestoOrigenId
      ),
      planPreventivoCodigo: toSafeText(wo.planPreventivoCodigo),
      firmadoPorCliente: toSafeText(wo.firmadoPorCliente),
      cargoFirmante: toSafeText(wo.cargoFirmante),
      createdAt,
      updatedAt: toSafeText(wo.updatedAt ?? createdAt),
      rawDoc: wo
    };
  });
}

/**
 * Filtra OTs respetando `activeSedeId` del selector global `Sede:`, búsqueda libre,
 * estado, prioridad, tipo, responsable y toggles `onlyOverdue` / `onlyOpen`.
 */
export function filterWorkOrders(
  items: EnrichedWorkOrderRecord[],
  filters: WorkOrderFilterCriteria = {}
): EnrichedWorkOrderRecord[] {
  const list = Array.isArray(items) ? items : [];
  const activeSedeId = toSafeText(filters.activeSedeId);
  const filterByGlobalSede =
    Boolean(activeSedeId) &&
    activeSedeId.toUpperCase() !== 'TODAS' &&
    activeSedeId.toUpperCase() !== 'GLOBAL';

  const statusFilter = filters.status ?? 'ALL';
  const priorityFilter = filters.priority ?? 'ALL';
  const typeFilter = filters.type ?? 'ALL';
  const assigneeFilter = toSafeText(filters.assignee, 'ALL');
  const onlyOverdue = Boolean(filters.onlyOverdue);
  const onlyOpen = Boolean(filters.onlyOpen);
  const query = toSafeText(filters.search).toLowerCase();

  return list.filter((ot) => {
    if (filterByGlobalSede && ot.sedeId !== activeSedeId) return false;
    if (statusFilter !== 'ALL' && ot.statusKey !== statusFilter) return false;
    if (priorityFilter !== 'ALL' && ot.priorityKey !== priorityFilter) {
      return false;
    }
    if (typeFilter !== 'ALL' && ot.typeKey !== typeFilter) return false;
    if (
      assigneeFilter !== 'ALL' &&
      ot.assigneeUid !== assigneeFilter &&
      ot.assigneeName.toLowerCase() !== assigneeFilter.toLowerCase()
    ) {
      return false;
    }
    if (onlyOverdue && !ot.isOverdue) return false;
    if (onlyOpen && !ot.isOpen) return false;

    if (query) {
      const haystack = [
        ot.folio,
        ot.titulo,
        ot.descripcion,
        ot.equipoCodigo,
        ot.equipoNombre,
        ot.sedeNombre,
        ot.areaNombre,
        ot.assigneeName,
        ot.presupuestoReferencia
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

/**
 * Calcula los 4 grupos de KPIs operativos del Centro de Órdenes de Trabajo.
 */
export function computeWorkOrdersKpis(
  items: EnrichedWorkOrderRecord[]
): WorkOrdersKpiSummary {
  const list = Array.isArray(items) ? items : [];
  let nonCancelledTotal = 0;
  let openCount = 0;
  let inProgressCount = 0;
  let criticalOpenCount = 0;
  let overdueCount = 0;
  let completedCount = 0;
  let totalPartsConsumed = 0;

  for (const ot of list) {
    if (ot.statusKey !== 'CANCELADA') {
      nonCancelledTotal += 1;
    }
    if (ot.isOpen) {
      openCount += 1;
      if (ot.statusKey === 'EN_PROCESO') inProgressCount += 1;
      if (ot.priorityKey === 'CRITICA') criticalOpenCount += 1;
      if (ot.isOverdue) overdueCount += 1;
    } else if (ot.statusKey === 'TERMINADA') {
      completedCount += 1;
    }
    totalPartsConsumed += ot.partsCount;
  }

  const completionRatePct =
    nonCancelledTotal > 0
      ? Math.round((completedCount / nonCancelledTotal) * 1000) / 10
      : 0;

  return {
    totalOts: list.length,
    openCount,
    inProgressCount,
    criticalOpenCount,
    overdueCount,
    completedCount,
    completionRatePct,
    totalPartsConsumed
  };
}

/**
 * Agrupa las OTs no canceladas en las 4 columnas del Tablero Kanban,
 * ordenando primero por prioridad (`CRITICA` -> `BAJA`), luego vencidas y fecha programada.
 */
export function groupWorkOrdersByKanbanColumn(
  items: EnrichedWorkOrderRecord[]
): Record<KanbanColumnKey, EnrichedWorkOrderRecord[]> {
  const grouped: Record<KanbanColumnKey, EnrichedWorkOrderRecord[]> = {
    POR_HACER: [],
    EN_PROCESO: [],
    ESPERA_REPUESTO: [],
    TERMINADA: []
  };

  for (const ot of Array.isArray(items) ? items : []) {
    if (ot.statusKey === 'CANCELADA') continue;
    grouped[ot.statusKey].push(ot);
  }

  const sortColumn = (a: EnrichedWorkOrderRecord, b: EnrichedWorkOrderRecord) => {
    if (a.priorityRank !== b.priorityRank) {
      return a.priorityRank - b.priorityRank;
    }
    if (a.isOverdue !== b.isOverdue) {
      return a.isOverdue ? -1 : 1;
    }
    const dateA = a.fechaProgramada || a.fechaCreacion;
    const dateB = b.fechaProgramada || b.fechaCreacion;
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    return b.folio.localeCompare(a.folio);
  };

  for (const col of KANBAN_COLUMNS) {
    grouped[col].sort(sortColumn);
  }

  return grouped;
}

/**
 * Construye las 2 hojas corporativas para `exportSheetsToExcel` (`exceljs` dinámico):
 * 1) `Órdenes de Trabajo`
 * 2) `Repuestos Consumidos`
 */
export function buildWorkOrdersExportSheets(
  enrichedOts: EnrichedWorkOrderRecord[]
): ExcelSheetDefinition[] {
  const list = Array.isArray(enrichedOts) ? enrichedOts : [];

  const otRows: Array<Record<string, unknown>> = list.map((ot) => ({
    folio: ot.folio,
    fechaProgramada: ot.fechaProgramada || ot.fechaCreacion,
    estado: WORK_ORDER_STATUS_META[ot.statusKey].label,
    prioridad: WORK_ORDER_PRIORITY_META[ot.priorityKey].label,
    tipo: WORK_ORDER_TYPE_META[ot.typeKey].label,
    sedeNombre: ot.sedeNombre,
    areaNombre: ot.areaNombre,
    equipo: `${ot.equipoCodigo} — ${ot.equipoNombre}`,
    titulo: ot.titulo,
    responsable: ot.assigneeName,
    horasHombre: ot.horasHombre,
    partsCount: ot.partsCount,
    partsCostUsd: ot.partsTotalCostUsd,
    vencida: ot.isOverdue ? 'SÍ' : 'NO'
  }));

  const partsRows: Array<Record<string, unknown>> = [];
  for (const ot of list) {
    for (const part of ot.parts) {
      partsRows.push({
        folioOt: ot.folio,
        sedeNombre: ot.sedeNombre,
        equipo: `${ot.equipoCodigo} — ${ot.equipoNombre}`,
        codigoKardex: part.codigoKardex,
        repuesto: part.nombre,
        cantidad: part.cantidad,
        unidad: part.unidad,
        costoUnitarioUsd: part.costoUnitarioUsd,
        costoTotalUsd: part.costoTotalUsd,
        fecha: part.fecha
      });
    }
  }

  return [
    {
      name: 'Órdenes de Trabajo',
      columns: [
        { header: 'Folio OT', key: 'folio', width: 14 },
        { header: 'Fecha Prog.', key: 'fechaProgramada', width: 14 },
        { header: 'Estado', key: 'estado', width: 24 },
        { header: 'Prioridad', key: 'prioridad', width: 20 },
        { header: 'Tipo OT', key: 'tipo', width: 26 },
        { header: 'Cliente / Sede', key: 'sedeNombre', width: 28 },
        { header: 'Área', key: 'areaNombre', width: 22 },
        { header: 'Activo / Equipo', key: 'equipo', width: 32 },
        { header: 'Título / Solicitud', key: 'titulo', width: 34 },
        { header: 'Responsable', key: 'responsable', width: 24 },
        {
          header: 'Horas Hombre',
          key: 'horasHombre',
          width: 14,
          numFmt: '#,##0.0'
        },
        { header: 'Repuestos', key: 'partsCount', width: 12, numFmt: '#,##0' },
        {
          header: 'Costo Rep. USD',
          key: 'partsCostUsd',
          width: 16,
          numFmt: '#,##0.00'
        },
        { header: 'Vencida', key: 'vencida', width: 10 }
      ],
      rows: otRows
    },
    {
      name: 'Repuestos Consumidos',
      columns: [
        { header: 'Folio OT', key: 'folioOt', width: 14 },
        { header: 'Cliente / Sede', key: 'sedeNombre', width: 28 },
        { header: 'Activo Intervenido', key: 'equipo', width: 32 },
        { header: 'Código Kardex', key: 'codigoKardex', width: 16 },
        { header: 'Repuesto / Material', key: 'repuesto', width: 32 },
        { header: 'Cantidad', key: 'cantidad', width: 12, numFmt: '#,##0.00' },
        { header: 'Unidad', key: 'unidad', width: 10 },
        {
          header: 'Costo Unit. USD',
          key: 'costoUnitarioUsd',
          width: 16,
          numFmt: '#,##0.00'
        },
        {
          header: 'Costo Total USD',
          key: 'costoTotalUsd',
          width: 16,
          numFmt: '#,##0.00'
        },
        { header: 'Fecha', key: 'fecha', width: 14 }
      ],
      rows: partsRows
    }
  ];
}
