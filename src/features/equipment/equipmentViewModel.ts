/**
 * View Model puro del Parque Tecnológico y Stickers QR (MOD_3_EQUIPOS).
 * Regla de arquitectura: Cero dependencias de React o Firebase.
 */

import {
  extractAreasFromZone,
  isRootZoneNode,
  normalizeSedeReference,
  type CmmsBadgeVariant
} from '../../domain/cmms/cmmsCore';
import type { ExcelSheetDefinition } from '../../shared/lib/exportExcel';

export type EquipmentOperationalStatus =
  | 'OPERATIVO'
  | 'CON_FALLA'
  | 'EN_MANTENIMIENTO'
  | 'FUERA_DE_SERVICIO'
  | 'BAJA';

export interface EquipmentStatusMeta {
  key: EquipmentOperationalStatus;
  label: string;
  shortLabel: string;
  legacyLabel: string;
  badgeVariant: CmmsBadgeVariant;
}

export const CANONICAL_EQUIPMENT_STATUSES: readonly EquipmentOperationalStatus[] =
  [
    'OPERATIVO',
    'CON_FALLA',
    'EN_MANTENIMIENTO',
    'FUERA_DE_SERVICIO',
    'BAJA'
  ] as const;

export const EQUIPMENT_STATUS_META: Record<
  EquipmentOperationalStatus,
  EquipmentStatusMeta
> = {
  OPERATIVO: {
    key: 'OPERATIVO',
    label: 'Operativo / En Servicio',
    shortLabel: 'Operativo',
    legacyLabel: 'En Servicio',
    badgeVariant: 'success'
  },
  CON_FALLA: {
    key: 'CON_FALLA',
    label: 'Con Falla Operativa',
    shortLabel: 'Con falla',
    legacyLabel: 'En Falla',
    badgeVariant: 'danger'
  },
  EN_MANTENIMIENTO: {
    key: 'EN_MANTENIMIENTO',
    label: 'En Mantenimiento',
    shortLabel: 'En mant.',
    legacyLabel: 'En Mantenimiento',
    badgeVariant: 'warning'
  },
  FUERA_DE_SERVICIO: {
    key: 'FUERA_DE_SERVICIO',
    label: 'Fuera de Servicio',
    shortLabel: 'Fuera serv.',
    legacyLabel: 'Fuera de Servicio',
    badgeVariant: 'danger'
  },
  BAJA: {
    key: 'BAJA',
    label: 'De Baja / Desincorporado',
    shortLabel: 'De baja',
    legacyLabel: 'De Baja',
    badgeVariant: 'neutral'
  }
};

export type EquipmentCriticalityKey = 'CRITICO' | 'ALTO' | 'MEDIO' | 'BAJO';

export interface EquipmentCriticalityMeta {
  key: EquipmentCriticalityKey;
  label: string;
  shortLabel: string;
  legacyLabel: string;
  badgeVariant: CmmsBadgeVariant;
}

export const CANONICAL_EQUIPMENT_CRITICALITIES: readonly EquipmentCriticalityKey[] =
  ['CRITICO', 'ALTO', 'MEDIO', 'BAJO'] as const;

export const EQUIPMENT_CRITICALITY_META: Record<
  EquipmentCriticalityKey,
  EquipmentCriticalityMeta
> = {
  CRITICO: {
    key: 'CRITICO',
    label: 'Crítico · NFPA 99 Cat. 1',
    shortLabel: 'Crítico',
    legacyLabel: 'Crítico NFPA 99 Cat 1',
    badgeVariant: 'danger'
  },
  ALTO: {
    key: 'ALTO',
    label: 'Alto · Prioritario',
    shortLabel: 'Alto',
    legacyLabel: 'Prioritario',
    badgeVariant: 'warning'
  },
  MEDIO: {
    key: 'MEDIO',
    label: 'Medio · Estándar Cat. 2',
    shortLabel: 'Medio',
    legacyLabel: 'Estándar Cat 2',
    badgeVariant: 'sky'
  },
  BAJO: {
    key: 'BAJO',
    label: 'Bajo · Apoyo Cat. 3/4',
    shortLabel: 'Bajo',
    legacyLabel: 'Apoyo General Cat 3/4',
    badgeVariant: 'neutral'
  }
};

export type ReadingObservedState = 'NORMAL' | 'ALERTA' | 'CRITICO';

export interface NormalizedEquipmentReading {
  id: string;
  fecha: string;
  hora: string;
  parametro: string;
  valor: number;
  unidad: string;
  estadoObservado: ReadingObservedState;
  observaciones: string;
  tecnicoNombre: string;
  sortKey: string;
}

export interface LinkedWorkOrderSummary {
  id: string;
  folio: string;
  titulo: string;
  tipo: string;
  estado: string;
  isOpen: boolean;
  fecha: string;
  tecnicoAsignado: string;
}

export interface LinkedPreventiveSummary {
  id: string;
  codigo: string;
  nombre: string;
  frecuencia: string;
  proximaEjecucion: string;
  estadoSemaforo: string;
}

export interface EquipmentTechnicalSpecs {
  potencia: string;
  voltaje: string;
  presionTrabajo: string;
  refrigerante: string;
  caudal: string;
}

export interface EquipmentExtraSpec {
  clave: string;
  valor: string;
}

export interface EnrichedEquipmentRecord {
  id: string;
  codigo: string;
  nombre: string;
  marca: string;
  modelo: string;
  marcaModelo: string;
  serie: string;
  categoria: string;
  subcategoria: string;
  sedeId: string | null;
  sedeNombre: string;
  isUnassignedSede: boolean;
  areaId: string;
  areaNombre: string;
  plantaReferencia: string;
  statusKey: EquipmentOperationalStatus;
  statusLabel: string;
  rawStatusText: string;
  criticalityKey: EquipmentCriticalityKey;
  criticalityLabel: string;
  rawCriticalityText: string;
  proveedor: string;
  fechaInstalacion: string;
  garantiaEstado: string;
  garantiaVencimiento: string;
  planLigado: string;
  especificaciones: EquipmentTechnicalSpecs;
  especificacionesExtra: EquipmentExtraSpec[];
  fotoUrl: string;
  manualUrl: string;
  notasTecnicas: string;
  readings: NormalizedEquipmentReading[];
  readingsCount: number;
  lastReading: NormalizedEquipmentReading | null;
  linkedWorkOrders: LinkedWorkOrderSummary[];
  openWorkOrdersCount: number;
  totalWorkOrdersCount: number;
  linkedPreventives: LinkedPreventiveSummary[];
  activePreventiveCount: number;
  createdAt: string;
  updatedAt: string;
  rawDoc: Record<string, unknown>;
}

export interface EquipmentFilterCriteria {
  activeSedeId?: string | null;
  search?: string;
  status?: 'ALL' | EquipmentOperationalStatus;
  criticality?: 'ALL' | EquipmentCriticalityKey;
  category?: string;
}

export interface EquipmentKpiSummary {
  totalEquipment: number;
  operationalCount: number;
  operationalPct: number;
  criticalOrFaultCount: number;
  withOpenOtsCount: number;
  totalReadingsCount: number;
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

const CLOSED_WORK_ORDER_STATES = new Set([
  'CERRADA',
  'CERRADO',
  'COMPLETADA',
  'COMPLETADO',
  'FINALIZADA',
  'FINALIZADO',
  'RESUELTA',
  'RESUELTO',
  'TERMINADA',
  'TERMINADO',
  'ANULADA',
  'ANULADO',
  'CANCELADA',
  'CANCELADO',
  'ARCHIVADA',
  'CLOSED',
  'COMPLETED',
  'CANCELLED'
]);

function toSafeText(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value.trim() || fallback;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}

export function normalizeEquipmentStatus(
  rawStatus?: unknown
): EquipmentOperationalStatus {
  const clean = toSafeText(rawStatus).toUpperCase();
  if (!clean) return 'OPERATIVO';

  if (
    clean === 'BAJA' ||
    clean.includes('DE BAJA') ||
    clean.includes('DESINCORPOR') ||
    clean.includes('RETIRAD')
  ) {
    return 'BAJA';
  }
  if (
    clean === 'FUERA_DE_SERVICIO' ||
    clean.includes('FUERA DE SERVICIO') ||
    clean.includes('INOPERATIV') ||
    clean.includes('PARADO') ||
    clean.includes('DETENID')
  ) {
    return 'FUERA_DE_SERVICIO';
  }
  if (
    clean === 'EN_MANTENIMIENTO' ||
    clean.includes('MANTENIMIENTO') ||
    clean.includes('REPARACI') ||
    clean.includes('CALIBRACI')
  ) {
    return 'EN_MANTENIMIENTO';
  }
  if (
    clean === 'CON_FALLA' ||
    clean.includes('FALLA') ||
    clean.includes('AVERIAD') ||
    clean.includes('AFECTAD') ||
    clean.includes('ALERTA')
  ) {
    return 'CON_FALLA';
  }
  return 'OPERATIVO';
}

export function normalizeEquipmentCriticality(
  rawCriticality?: unknown
): EquipmentCriticalityKey {
  const clean = toSafeText(rawCriticality).toUpperCase();
  if (!clean) return 'MEDIO';

  if (
    clean === 'CRITICO' ||
    clean.includes('CRÍTIC') ||
    clean.includes('CRITIC') ||
    clean.includes('CAT 1') ||
    clean.includes('CAT. 1') ||
    clean.includes('CAT_1') ||
    clean.includes('SOPORTE DE VIDA')
  ) {
    return 'CRITICO';
  }
  if (
    clean === 'ALTO' ||
    clean === 'ALTA' ||
    clean.includes('PRIORITARI') ||
    clean.includes('ALTA PRIORIDAD')
  ) {
    return 'ALTO';
  }
  if (
    clean === 'BAJO' ||
    clean === 'BAJA' ||
    clean.includes('APOYO') ||
    clean.includes('CAT 3') ||
    clean.includes('CAT 4') ||
    clean.includes('CAT_3') ||
    clean.includes('CAT_4') ||
    clean.includes('RUTINARI')
  ) {
    return 'BAJO';
  }
  return 'MEDIO';
}

function isApprovedActiveSession(
  user?: Record<string, unknown> | null,
  esCEO = false
): { approved: boolean; isCeoPrivilege: boolean; role: string } {
  const email = toSafeText(user?.email ?? user?.emailCorporativo).toLowerCase();
  const isCeoEmail = Boolean(email && CEO_EMAILS.has(email));
  const isCeoFlag = esCEO === true || user?.esCEO === true;

  if (isCeoFlag || isCeoEmail) {
    return { approved: true, isCeoPrivilege: true, role: 'CEO' };
  }

  if (!user || typeof user !== 'object') {
    return { approved: false, isCeoPrivilege: false, role: '' };
  }

  if (user.aprobado === false) {
    return { approved: false, isCeoPrivilege: false, role: '' };
  }

  const stateUpper = toSafeText(user.estado).toUpperCase();
  if (stateUpper && BLOCKED_USER_STATES.has(stateUpper)) {
    return { approved: false, isCeoPrivilege: false, role: '' };
  }

  const role = toSafeText(user.rol).toUpperCase();
  return {
    approved: Boolean(role || user.aprobado === true),
    isCeoPrivilege: role === 'CEO',
    role
  };
}

/**
 * RBAC `equipment` (crear, editar ficha completa, eliminar): exclusivo `isManagementRole()`.
 */
export function canUserManageEquipment(
  usuarioActivo?: Record<string, unknown> | null,
  esCEO = false
): boolean {
  const session = isApprovedActiveSession(usuarioActivo, esCEO);
  if (!session.approved) return false;
  if (session.isCeoPrivilege) return true;
  return MANAGEMENT_ROLES.has(session.role);
}

/**
 * RBAC `equipment` (`['lecturas', 'updatedAt']`): permitido a todo `isInternalStaff()`
 * (incluye `TECNICO_CAMPO` y `ESPECIALISTA`; excluye `AUDITOR_CLIENTE` y no aprobados).
 */
export function canUserRecordReadings(
  usuarioActivo?: Record<string, unknown> | null,
  esCEO = false
): boolean {
  const session = isApprovedActiveSession(usuarioActivo, esCEO);
  if (!session.approved) return false;
  if (session.isCeoPrivilege) return true;
  if (!session.role || session.role === 'AUDITOR_CLIENTE') return false;
  return INTERNAL_STAFF_ROLES.has(session.role);
}

function normalizeObservedReadingState(raw: unknown): ReadingObservedState {
  const upper = toSafeText(raw).toUpperCase();
  if (upper === 'CRITICO' || upper === 'CRÍTICO') return 'CRITICO';
  if (upper === 'ALERTA' || upper === 'ADVERTENCIA') return 'ALERTA';
  return 'NORMAL';
}

function normalizeReadingsList(rawReadings: unknown): NormalizedEquipmentReading[] {
  if (!Array.isArray(rawReadings)) return [];

  const parsed: NormalizedEquipmentReading[] = [];
  rawReadings.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const rec = item as Record<string, unknown>;
    const fecha =
      toSafeText(rec.fecha ?? rec.date ?? rec.createdAt).slice(0, 10) ||
      '1970-01-01';
    const hora = toSafeText(rec.hora ?? rec.time);
    const numVal = Number(rec.valor ?? rec.value ?? 0);
    const valor = Number.isFinite(numVal) ? numVal : 0;
    const parametro =
      toSafeText(rec.parametro ?? rec.tipo ?? 'Medición Técnica') ||
      'Medición Técnica';
    const unidad = toSafeText(rec.unidad ?? rec.unit ?? 'Horas') || 'Horas';
    const estadoObservado = normalizeObservedReadingState(
      rec.estadoObservado ?? rec.estado
    );
    const observaciones = toSafeText(rec.observaciones ?? rec.notas);
    const tecnicoNombre = toSafeText(
      rec.tecnicoNombre ?? rec.tecnico ?? rec.usuarioNombre
    );
    const id =
      toSafeText(rec.id) || `lec-${fecha}-${String(idx + 1).padStart(3, '0')}`;
    const createdIso = toSafeText(rec.createdAt);
    const sortKey =
      createdIso || `${fecha}T${hora || '00:00:00'}_${String(9999 - idx).padStart(4, '0')}`;

    parsed.push({
      id,
      fecha,
      hora,
      parametro,
      valor,
      unidad,
      estadoObservado,
      observaciones,
      tecnicoNombre,
      sortKey
    });
  });

  return parsed.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
}

function isWorkOrderOpen(wo: Record<string, unknown>): boolean {
  if (wo.anulado === true || wo.eliminado === true) return false;
  const rawState = toSafeText(
    wo.estado ?? wo.status ?? wo.estadoOT,
    'ABIERTA'
  ).toUpperCase();
  return !CLOSED_WORK_ORDER_STATES.has(rawState);
}

/**
 * Cruza en `O(n)` cada activo de `equipment` con su sede y área (`cmmsCore.ts`),
 * órdenes de trabajo abiertas/totales, planes preventivos vinculados y última lectura.
 */
export function enrichEquipmentWithContext(
  equipmentList: Array<Record<string, unknown>> = [],
  zones: Array<Record<string, unknown>> = [],
  workOrders: Array<Record<string, unknown>> = [],
  preventivePlans: Array<Record<string, unknown>> = []
): EnrichedEquipmentRecord[] {
  const safeEquipment = Array.isArray(equipmentList)
    ? equipmentList.filter((e): e is Record<string, unknown> =>
        Boolean(e && typeof e === 'object')
      )
    : [];
  const safeZones = Array.isArray(zones)
    ? zones.filter((z): z is Record<string, unknown> =>
        Boolean(z && typeof z === 'object')
      )
    : [];
  const safeWorkOrders = Array.isArray(workOrders)
    ? workOrders.filter((w): w is Record<string, unknown> =>
        Boolean(w && typeof w === 'object')
      )
    : [];
  const safePreventives = Array.isArray(preventivePlans)
    ? preventivePlans.filter((p): p is Record<string, unknown> =>
        Boolean(p && typeof p === 'object')
      )
    : [];

  // Mapa O(Z) de sedes y áreas
  const zonesLookup = new Map<string, Record<string, unknown>>();
  for (const z of safeZones) {
    const zId = toSafeText(z.id ?? z._firestoreId);
    if (zId) zonesLookup.set(zId, z);
  }

  const areaNameById = new Map<string, string>();
  for (const z of safeZones) {
    const zId = toSafeText(z.id ?? z._firestoreId);
    if (zId && !isRootZoneNode(z)) {
      areaNameById.set(zId, toSafeText(z.nombre ?? z.name, zId));
    }
    if (isRootZoneNode(z)) {
      const extracted = extractAreasFromZone(z);
      for (const area of extracted) {
        if (area.id && !areaNameById.has(area.id)) {
          areaNameById.set(
            area.id,
            area.pisoNivel ? `${area.nombre} (${area.pisoNivel})` : area.nombre
          );
        }
      }
    }
  }

  // Índices O(W) de Órdenes de Trabajo por equipoId y código
  const woByEqId = new Map<string, LinkedWorkOrderSummary[]>();
  const woByEqCode = new Map<string, LinkedWorkOrderSummary[]>();

  safeWorkOrders.forEach((wo, idx) => {
    const id = toSafeText(wo.id ?? wo._firestoreId) || `ot-${idx + 1}`;
    const folio =
      toSafeText(wo.folio ?? wo.codigo ?? wo.numeroOT) || id.toUpperCase();
    const summary: LinkedWorkOrderSummary = {
      id,
      folio,
      titulo:
        toSafeText(wo.titulo ?? wo.title ?? wo.descripcion) ||
        'Orden de trabajo',
      tipo: toSafeText(wo.tipo ?? wo.tipoMantenimiento, 'Correctivo'),
      estado: toSafeText(wo.estado ?? wo.status, 'Abierta'),
      isOpen: isWorkOrderOpen(wo),
      fecha:
        toSafeText(
          wo.fechaProgramada ?? wo.fechaCreacion ?? wo.createdAt
        ).slice(0, 10) || '—',
      tecnicoAsignado: toSafeText(
        wo.tecnicoAsignado ?? wo.assignedTo ?? wo.responsable,
        'Sin asignar'
      )
    };

    const eqId = toSafeText(wo.equipoId ?? wo.equipmentId ?? wo.activoId);
    if (eqId) {
      const bucket = woByEqId.get(eqId);
      if (bucket) bucket.push(summary);
      else woByEqId.set(eqId, [summary]);
    } else {
      const eqCode = toSafeText(wo.equipoCodigo ?? wo.equipmentCode).toUpperCase();
      if (eqCode) {
        const bucket = woByEqCode.get(eqCode);
        if (bucket) bucket.push(summary);
        else woByEqCode.set(eqCode, [summary]);
      }
    }
  });

  // Índices O(P) de Planes Preventivos por equipoId y por etiqueta de plan
  const mpByEqId = new Map<string, LinkedPreventiveSummary[]>();
  const mpByPlanLabel = new Map<string, LinkedPreventiveSummary>();

  safePreventives.forEach((mp, idx) => {
    const id = toSafeText(mp.id ?? mp._firestoreId) || `mp-${idx + 1}`;
    const codigo = toSafeText(mp.codigo ?? mp.code) || `MP-${idx + 1}`;
    const nombre = toSafeText(mp.nombre ?? mp.title) || 'Plan preventivo';
    const summary: LinkedPreventiveSummary = {
      id,
      codigo,
      nombre,
      frecuencia: toSafeText(mp.frecuencia, 'Mensual'),
      proximaEjecucion: toSafeText(
        mp.proximaFecha ?? mp.proximaEjecucion ?? mp.fechaProxima,
        'Programado'
      ),
      estadoSemaforo: toSafeText(mp.estadoSemaforo ?? mp.estado, 'Vigente')
    };

    mpByPlanLabel.set(nombre.toLowerCase(), summary);
    mpByPlanLabel.set(`${codigo} - ${nombre}`.toLowerCase(), summary);
    mpByPlanLabel.set(`${codigo} — ${nombre}`.toLowerCase(), summary);

    const linkedIds = Array.isArray(mp.equiposLigadosIds)
      ? mp.equiposLigadosIds
      : mp.equipoId
      ? [mp.equipoId]
      : [];

    for (const rawEqId of linkedIds) {
      const eqId = toSafeText(rawEqId);
      if (!eqId) continue;
      const bucket = mpByEqId.get(eqId);
      if (bucket) bucket.push(summary);
      else mpByEqId.set(eqId, [summary]);
    }
  });

  return safeEquipment.map((eq, idx) => {
    const id = toSafeText(eq.id ?? eq._firestoreId) || `eq-${idx + 1}`;
    const codigo =
      toSafeText(eq.codigo ?? eq.code ?? eq.tag).toUpperCase() ||
      `EQ-${String(idx + 1).padStart(3, '0')}`;
    const nombre =
      toSafeText(eq.nombre ?? eq.name) || 'Activo sin denominación';
    const marca = toSafeText(eq.marca ?? eq.brand);
    const modelo = toSafeText(eq.modelo ?? eq.model);
    const marcaModelo =
      [marca, modelo].filter(Boolean).join(' · ') || 'Sin marca/modelo';
    const serie = toSafeText(eq.serie ?? eq.serial ?? eq.serialNumber);

    const categoria =
      toSafeText(eq.clasificacion1 ?? eq.categoria ?? eq.especialidad) ||
      'Infraestructura General';
    const subcategoria = toSafeText(eq.clasificacion2 ?? eq.subcategoria);

    const sedeRef = normalizeSedeReference(eq, zonesLookup);
    const areaId = toSafeText(eq.areaId ?? eq.ubicacionId);
    const explicitAreaName = toSafeText(
      eq.areaNombre ?? eq.ubicacionEspecifica ?? eq.ubicacion ?? eq.location
    );
    const resolvedAreaFromMap = areaId ? areaNameById.get(areaId) ?? '' : '';
    const areaNombre =
      resolvedAreaFromMap ||
      (explicitAreaName && explicitAreaName !== sedeRef.sedeNombre
        ? explicitAreaName
        : 'Área general');

    const rawStatusText =
      toSafeText(eq.estado ?? eq.status ?? eq.estadoOperativo) || 'En Servicio';
    const statusKey = normalizeEquipmentStatus(rawStatusText);

    const rawCriticalityText =
      toSafeText(eq.criticidad ?? eq.criticality ?? eq.prioridad) ||
      'Estándar Cat 2';
    const criticalityKey = normalizeEquipmentCriticality(rawCriticalityText);

    const rawSpecs =
      eq.especificaciones && typeof eq.especificaciones === 'object'
        ? (eq.especificaciones as Record<string, unknown>)
        : {};
    const especificaciones: EquipmentTechnicalSpecs = {
      potencia: toSafeText(rawSpecs.potencia ?? eq.potencia),
      voltaje: toSafeText(rawSpecs.voltaje ?? eq.voltaje),
      presionTrabajo: toSafeText(rawSpecs.presionTrabajo ?? eq.presionTrabajo),
      refrigerante: toSafeText(rawSpecs.refrigerante ?? eq.refrigerante),
      caudal: toSafeText(rawSpecs.caudal ?? eq.caudal)
    };

    const especificacionesExtra: EquipmentExtraSpec[] = Array.isArray(
      eq.especificacionesExtra
    )
      ? eq.especificacionesExtra
          .filter(
            (x): x is Record<string, unknown> =>
              Boolean(x && typeof x === 'object')
          )
          .map((x) => ({
            clave: toSafeText(x.clave),
            valor: toSafeText(x.valor)
          }))
          .filter((x) => Boolean(x.clave || x.valor))
      : [];

    const readings = normalizeReadingsList(eq.lecturas);
    const readingsCount = readings.length;
    const lastReading = readings[0] ?? null;

    // Vincular OTs sin duplicados entre equipoId y equipoCodigo
    const linkedWoMap = new Map<string, LinkedWorkOrderSummary>();
    for (const wo of woByEqId.get(id) ?? []) linkedWoMap.set(wo.id, wo);
    for (const wo of woByEqCode.get(codigo) ?? []) {
      if (!linkedWoMap.has(wo.id)) linkedWoMap.set(wo.id, wo);
    }
    const linkedWorkOrders = Array.from(linkedWoMap.values()).sort((a, b) =>
      b.fecha.localeCompare(a.fecha)
    );
    const openWorkOrdersCount = linkedWorkOrders.filter((w) => w.isOpen).length;

    // Vincular Planes Preventivos
    const linkedMpMap = new Map<string, LinkedPreventiveSummary>();
    for (const mp of mpByEqId.get(id) ?? []) linkedMpMap.set(mp.id, mp);
    const planLigado = toSafeText(eq.planLigado);
    if (planLigado && planLigado.toLowerCase() !== 'sin plan ligado') {
      const matchedPlan = mpByPlanLabel.get(planLigado.toLowerCase());
      if (matchedPlan && !linkedMpMap.has(matchedPlan.id)) {
        linkedMpMap.set(matchedPlan.id, matchedPlan);
      }
    }
    const linkedPreventives = Array.from(linkedMpMap.values());

    return {
      id,
      codigo,
      nombre,
      marca,
      modelo,
      marcaModelo,
      serie,
      categoria,
      subcategoria,
      sedeId: sedeRef.sedeId,
      sedeNombre: sedeRef.sedeNombre,
      isUnassignedSede: sedeRef.isLegacyOrUnassigned,
      areaId,
      areaNombre,
      plantaReferencia: toSafeText(eq.plantaReferencia),
      statusKey,
      statusLabel: EQUIPMENT_STATUS_META[statusKey].shortLabel,
      rawStatusText,
      criticalityKey,
      criticalityLabel: EQUIPMENT_CRITICALITY_META[criticalityKey].shortLabel,
      rawCriticalityText,
      proveedor: toSafeText(eq.proveedor),
      fechaInstalacion: toSafeText(eq.fechaInstalacion ?? eq.instalacionFecha),
      garantiaEstado: toSafeText(eq.garantiaEstado, 'Vigente'),
      garantiaVencimiento: toSafeText(eq.garantiaVencimiento),
      planLigado: planLigado || 'Sin plan ligado',
      especificaciones,
      especificacionesExtra,
      fotoUrl: toSafeText(
        eq.fotoUrl ?? eq.imagenUrl ?? eq.imageUrl ?? eq.foto
      ),
      manualUrl: toSafeText(eq.manualUrl),
      notasTecnicas: toSafeText(
        eq.notasTecnicas ?? eq.observaciones ?? eq.notas
      ),
      readings,
      readingsCount,
      lastReading,
      linkedWorkOrders,
      openWorkOrdersCount,
      totalWorkOrdersCount: linkedWorkOrders.length,
      linkedPreventives,
      activePreventiveCount: linkedPreventives.length,
      createdAt: toSafeText(eq.createdAt),
      updatedAt: toSafeText(eq.updatedAt ?? eq.createdAt),
      rawDoc: eq
    };
  });
}

/**
 * Filtra el parque tecnológico respetando `activeSedeId` del selector global `Sede:` de `App.jsx`,
 * búsqueda libre (tag, nombre, marca, modelo, serial, categoría, sede y área), estado, criticidad y categoría.
 */
export function filterEquipment(
  items: EnrichedEquipmentRecord[],
  filters: EquipmentFilterCriteria = {}
): EnrichedEquipmentRecord[] {
  const list = Array.isArray(items) ? items : [];
  const activeSedeId = toSafeText(filters.activeSedeId);
  const filterByGlobalSede =
    Boolean(activeSedeId) &&
    activeSedeId.toUpperCase() !== 'TODAS' &&
    activeSedeId.toUpperCase() !== 'GLOBAL';

  const statusFilter = filters.status ?? 'ALL';
  const criticalityFilter = filters.criticality ?? 'ALL';
  const categoryFilter = toSafeText(filters.category, 'ALL');
  const query = toSafeText(filters.search).toLowerCase();

  return list.filter((item) => {
    if (filterByGlobalSede && item.sedeId !== activeSedeId) {
      return false;
    }

    if (statusFilter !== 'ALL' && item.statusKey !== statusFilter) {
      return false;
    }

    if (
      criticalityFilter !== 'ALL' &&
      item.criticalityKey !== criticalityFilter
    ) {
      return false;
    }

    if (
      categoryFilter !== 'ALL' &&
      categoryFilter !== 'TODAS' &&
      item.categoria !== categoryFilter
    ) {
      return false;
    }

    if (query) {
      const searchable = [
        item.codigo,
        item.nombre,
        item.marca,
        item.modelo,
        item.serie,
        item.categoria,
        item.subcategoria,
        item.sedeNombre,
        item.areaNombre
      ]
        .join(' ')
        .toLowerCase();

      if (!searchable.includes(query)) return false;
    }

    return true;
  });
}

/**
 * Calcula los 4 grupos de KPIs simétricos del Parque Tecnológico.
 */
export function computeEquipmentKpis(
  items: EnrichedEquipmentRecord[]
): EquipmentKpiSummary {
  const list = Array.isArray(items) ? items : [];
  const totalEquipment = list.length;
  let operationalCount = 0;
  let criticalOrFaultCount = 0;
  let withOpenOtsCount = 0;
  let totalReadingsCount = 0;

  for (const item of list) {
    if (item.statusKey === 'OPERATIVO') {
      operationalCount += 1;
    }
    if (
      item.criticalityKey === 'CRITICO' ||
      item.statusKey === 'CON_FALLA' ||
      item.statusKey === 'FUERA_DE_SERVICIO'
    ) {
      criticalOrFaultCount += 1;
    }
    if (item.openWorkOrdersCount > 0) {
      withOpenOtsCount += 1;
    }
    totalReadingsCount += item.readingsCount;
  }

  const operationalPct =
    totalEquipment > 0
      ? Math.round((operationalCount / totalEquipment) * 1000) / 10
      : 0;

  return {
    totalEquipment,
    operationalCount,
    operationalPct,
    criticalOrFaultCount,
    withOpenOtsCount,
    totalReadingsCount
  };
}

function resolveQrOriginBase(originUrl?: string | null): string {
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
 * Genera exactamente el deep-link oficial de etiqueta QR compatible con `MobileFieldApp.jsx`
 * y con `construirUrlQrActivo`, sin hardcodear nunca `localhost`.
 */
export function buildEquipmentQrPayload(
  equipment?: Record<string, unknown> | EnrichedEquipmentRecord | null,
  originUrl?: string | null
): string {
  const base = resolveQrOriginBase(originUrl);
  if (!equipment || typeof equipment !== 'object') {
    return `${base}/?modo=movil`;
  }

  const rec = equipment as Record<string, unknown>;
  const codigo = encodeURIComponent(toSafeText(rec.codigo ?? rec.code));
  const id = encodeURIComponent(toSafeText(rec.id));
  const sede = encodeURIComponent(
    toSafeText(rec.sedeId ?? rec.zoneId ?? rec.zonaId, 'TODAS')
  );

  return `${base}/?modo=movil&qr=${codigo}&equipoId=${id}&sede=${sede}`;
}

/**
 * Construye las 2 hojas corporativas para `exportSheetsToExcel` (`exceljs` dinámico):
 * 1) `Parque Tecnológico`
 * 2) `Historial de Lecturas`
 */
export function buildEquipmentExportSheets(
  enrichedEquipment: EnrichedEquipmentRecord[],
  originUrl?: string | null
): ExcelSheetDefinition[] {
  const list = Array.isArray(enrichedEquipment) ? enrichedEquipment : [];

  const assetsRows: Array<Record<string, unknown>> = list.map((eq) => ({
    codigo: eq.codigo,
    nombre: eq.nombre,
    marca: eq.marca || '—',
    modelo: eq.modelo || '—',
    serie: eq.serie || '—',
    categoria: eq.categoria,
    subcategoria: eq.subcategoria || '—',
    sedeNombre: eq.sedeNombre,
    areaNombre: eq.areaNombre,
    estado: EQUIPMENT_STATUS_META[eq.statusKey].label,
    criticidad: EQUIPMENT_CRITICALITY_META[eq.criticalityKey].label,
    garantia: eq.garantiaVencimiento
      ? `${eq.garantiaEstado} (${eq.garantiaVencimiento})`
      : eq.garantiaEstado || '—',
    openWorkOrdersCount: eq.openWorkOrdersCount,
    readingsCount: eq.readingsCount,
    ultimaLectura: eq.lastReading
      ? `${eq.lastReading.parametro}: ${eq.lastReading.valor} ${eq.lastReading.unidad} (${eq.lastReading.fecha})`
      : 'Sin lecturas',
    qrUrl: buildEquipmentQrPayload(eq, originUrl)
  }));

  const readingsRows: Array<Record<string, unknown>> = [];
  for (const eq of list) {
    for (const lec of eq.readings) {
      readingsRows.push({
        codigoEquipo: eq.codigo,
        nombreEquipo: eq.nombre,
        sedeArea: `${eq.sedeNombre} · ${eq.areaNombre}`,
        fecha: lec.hora ? `${lec.fecha} ${lec.hora}` : lec.fecha,
        parametro: lec.parametro,
        valor: lec.valor,
        unidad: lec.unidad,
        estadoObservado: lec.estadoObservado,
        tecnicoNombre: lec.tecnicoNombre || '—',
        observaciones: lec.observaciones || ''
      });
    }
  }

  return [
    {
      name: 'Parque Tecnológico',
      columns: [
        { header: 'Tag / Código', key: 'codigo', width: 16 },
        { header: 'Nombre del Equipo', key: 'nombre', width: 32 },
        { header: 'Marca', key: 'marca', width: 18 },
        { header: 'Modelo', key: 'modelo', width: 18 },
        { header: 'Serial (S/N)', key: 'serie', width: 20 },
        { header: 'Categoría / Familia', key: 'categoria', width: 30 },
        { header: 'Subfamilia', key: 'subcategoria', width: 26 },
        { header: 'Cliente / Sede', key: 'sedeNombre', width: 28 },
        { header: 'Área / Ubicación', key: 'areaNombre', width: 24 },
        { header: 'Estado Operativo', key: 'estado', width: 22 },
        { header: 'Criticidad', key: 'criticidad', width: 24 },
        { header: 'Garantía', key: 'garantia', width: 22 },
        {
          header: 'OTs Abiertas',
          key: 'openWorkOrdersCount',
          width: 14,
          numFmt: '#,##0'
        },
        {
          header: 'Lecturas',
          key: 'readingsCount',
          width: 12,
          numFmt: '#,##0'
        },
        { header: 'Última Lectura', key: 'ultimaLectura', width: 34 },
        { header: 'Enlace QR Campo', key: 'qrUrl', width: 48 }
      ],
      rows: assetsRows
    },
    {
      name: 'Historial de Lecturas',
      columns: [
        { header: 'Tag Equipo', key: 'codigoEquipo', width: 16 },
        { header: 'Equipo', key: 'nombreEquipo', width: 30 },
        { header: 'Sede / Área', key: 'sedeArea', width: 32 },
        { header: 'Fecha / Hora', key: 'fecha', width: 18 },
        { header: 'Parámetro Medido', key: 'parametro', width: 24 },
        { header: 'Valor', key: 'valor', width: 14, numFmt: '#,##0.00' },
        { header: 'Unidad', key: 'unidad', width: 12 },
        { header: 'Estado Observado', key: 'estadoObservado', width: 16 },
        { header: 'Técnico', key: 'tecnicoNombre', width: 24 },
        { header: 'Observaciones', key: 'observaciones', width: 34 }
      ],
      rows: readingsRows
    }
  ];
}
