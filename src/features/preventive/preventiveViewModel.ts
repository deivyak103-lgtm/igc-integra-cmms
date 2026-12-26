import {
  extractAreasFromZone,
  isRootZoneNode,
  normalizeSedeReference
} from '../../domain/cmms/cmmsCore';
import { hoyCaracasISO } from '../../domain/finance/treasuryMath.js';
import type { ExcelSheetDefinition } from '../../shared/lib/exportExcel';

export type RawZoneDocument = Record<string, unknown>;
export type PreventiveZonesLookup = Map<string, Record<string, unknown>>;

export type PreventiveBadgeVariant =
  | 'neutral'
  | 'indigo'
  | 'sky'
  | 'success'
  | 'warning'
  | 'danger';

export type PreventiveFrequencyUnit = 'DIAS' | 'SEMANAS' | 'MESES' | 'ANOS' | 'HORAS';

export type PreventiveUrgencyKey =
  | 'VENCIDO'
  | 'PROXIMO_7D'
  | 'PROXIMO_30D'
  | 'AL_DIA'
  | 'PAUSADO'
  | 'SIN_FECHA';

export type PreventivePriorityKey = 'CRITICA_NFPA99' | 'ALTA' | 'MEDIA' | 'BAJA';

export type PreventiveScopeFilter = 'ALL' | 'EQUIPO' | 'INDEPENDIENTE';

export interface PreventiveFrequencyMeta {
  key: PreventiveFrequencyUnit;
  label: string;
  singularLabel: string;
  shortLabel: string;
  firestoreLabel: string;
}

export interface PreventiveUrgencyMeta {
  key: PreventiveUrgencyKey;
  label: string;
  shortLabel: string;
  badgeVariant: PreventiveBadgeVariant;
  chartColor: string;
  sortRank: number;
}

export interface PreventivePriorityMeta {
  key: PreventivePriorityKey;
  label: string;
  shortLabel: string;
  firestoreValue: string;
  badgeVariant: PreventiveBadgeVariant;
}

export const CANONICAL_FREQUENCY_UNITS: readonly PreventiveFrequencyUnit[] = [
  'DIAS',
  'SEMANAS',
  'MESES',
  'ANOS',
  'HORAS'
] as const;

export const PREVENTIVE_FREQUENCY_META: Record<
  PreventiveFrequencyUnit,
  PreventiveFrequencyMeta
> = {
  DIAS: {
    key: 'DIAS',
    label: 'Días',
    singularLabel: 'día',
    shortLabel: 'd',
    firestoreLabel: 'Días'
  },
  SEMANAS: {
    key: 'SEMANAS',
    label: 'Semanas',
    singularLabel: 'semana',
    shortLabel: 'sem',
    firestoreLabel: 'Semanas'
  },
  MESES: {
    key: 'MESES',
    label: 'Meses',
    singularLabel: 'mes',
    shortLabel: 'mes',
    firestoreLabel: 'Meses'
  },
  ANOS: {
    key: 'ANOS',
    label: 'Años',
    singularLabel: 'año',
    shortLabel: 'año',
    firestoreLabel: 'Años'
  },
  HORAS: {
    key: 'HORAS',
    label: 'Horas de operación',
    singularLabel: 'hora',
    shortLabel: 'h',
    firestoreLabel: 'Horas de uso'
  }
};

export const CANONICAL_URGENCY_KEYS: readonly PreventiveUrgencyKey[] = [
  'VENCIDO',
  'PROXIMO_7D',
  'PROXIMO_30D',
  'AL_DIA',
  'SIN_FECHA',
  'PAUSADO'
] as const;

export const PREVENTIVE_URGENCY_META: Record<PreventiveUrgencyKey, PreventiveUrgencyMeta> = {
  VENCIDO: {
    key: 'VENCIDO',
    label: 'Vencido',
    shortLabel: 'Vencidos',
    badgeVariant: 'danger',
    chartColor: '#e11d48',
    sortRank: 0
  },
  PROXIMO_7D: {
    key: 'PROXIMO_7D',
    label: 'Próximo ≤ 7d',
    shortLabel: 'Próx. 7 días',
    badgeVariant: 'warning',
    chartColor: '#d97706',
    sortRank: 1
  },
  PROXIMO_30D: {
    key: 'PROXIMO_30D',
    label: 'Próximo 8-30d',
    shortLabel: 'Próx. 30 días',
    badgeVariant: 'sky',
    chartColor: '#0284c7',
    sortRank: 2
  },
  AL_DIA: {
    key: 'AL_DIA',
    label: 'Al día (> 30d)',
    shortLabel: 'Al día',
    badgeVariant: 'success',
    chartColor: '#059669',
    sortRank: 3
  },
  SIN_FECHA: {
    key: 'SIN_FECHA',
    label: 'Por horómetro / S/F',
    shortLabel: 'Horómetro / S/F',
    badgeVariant: 'indigo',
    chartColor: '#6366f1',
    sortRank: 4
  },
  PAUSADO: {
    key: 'PAUSADO',
    label: 'Pausado',
    shortLabel: 'Pausados',
    badgeVariant: 'neutral',
    chartColor: '#94a3b8',
    sortRank: 5
  }
};

export const CANONICAL_PREVENTIVE_PRIORITIES: readonly PreventivePriorityKey[] = [
  'CRITICA_NFPA99',
  'ALTA',
  'MEDIA',
  'BAJA'
] as const;

export const PREVENTIVE_PRIORITY_META: Record<
  PreventivePriorityKey,
  PreventivePriorityMeta
> = {
  CRITICA_NFPA99: {
    key: 'CRITICA_NFPA99',
    label: 'Crítica NFPA 99',
    shortLabel: 'Crítica NFPA 99',
    firestoreValue: 'Crítica NFPA 99',
    badgeVariant: 'danger'
  },
  ALTA: {
    key: 'ALTA',
    label: 'Alta',
    shortLabel: 'Alta',
    firestoreValue: 'Alta',
    badgeVariant: 'warning'
  },
  MEDIA: {
    key: 'MEDIA',
    label: 'Media',
    shortLabel: 'Media',
    firestoreValue: 'Media',
    badgeVariant: 'sky'
  },
  BAJA: {
    key: 'BAJA',
    label: 'Baja',
    shortLabel: 'Baja',
    firestoreValue: 'Baja',
    badgeVariant: 'neutral'
  }
};

export const DEFAULT_PREVENTIVE_SPECIALTIES: readonly string[] = [
  'Ingeniería Hospitalaria (Norma NFPA 99)',
  'Sistemas HVAC, Chillers y Salas Limpias (ASHRAE 170)',
  'Gases Medicinales y Vacío Clínico (ISO 7396)',
  'Electromedicina y Soporte de Vida',
  'Plantas Eléctricas, UPS y Sistemas de Potencia (NFPA 110)',
  'Sistemas Contra Incendios y Bombas Hidroneumáticas (NFPA 25)',
  'Esterilización, Autoclaves y Vapor Clínico',
  'Infraestructura y Obras Civiles Clínicas'
] as const;

const CEO_SAFEGUARD_EMAILS = new Set([
  'deivy.melendez@igcintegra.com',
  'admin@igcintegra.com'
]);

const INACTIVE_USER_STATES = new Set(['RECHAZADO', 'INACTIVO', 'SUSPENDIDO']);

const PREVENTIVE_MANAGEMENT_ROLES = new Set([
  'CEO',
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE'
]);

const PREVENTIVE_OT_TRIGGER_ROLES = new Set([
  'CEO',
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE',
  'ESPECIALISTA',
  'TECNICO_CAMPO'
]);

const CLOSED_WO_STATUS_TOKENS = new Set([
  'TERMINADA',
  'TERMINADO',
  'CERRADA',
  'CERRADO',
  'COMPLETADA',
  'COMPLETADO',
  'FINALIZADA',
  'FINALIZADO',
  'CANCELADA',
  'CANCELADO',
  'ANULADA',
  'ANULADO'
]);

export interface PreventiveUserSessionLike {
  uid?: string | null;
  email?: string | null;
  nombre?: string | null;
  rol?: string | null;
  estado?: string | null;
  aprobado?: boolean | null;
}

export interface PreventiveDirectoryStaffMember {
  uid: string;
  nombre: string;
  cargo: string;
  especialidad: string;
  rol: string;
  sedeAsignada: string;
}

export type PreventiveChecklistScheduleMode = 'PLAN' | 'FECHA_FIJA' | 'FRECUENCIA';

export interface PreventiveChecklistItem {
  id: string;
  texto: string;
  descripcion: string;
  obligatoria: boolean;
  scheduleMode: PreventiveChecklistScheduleMode;
  fechaFija?: string;
  frequencyValue?: number;
  frequencyUnit?: PreventiveFrequencyUnit;
}

export interface PreventiveExecutionEntry {
  id: string;
  fecha: string;
  responsable: string;
  observaciones: string;
  horometroRegistrado: number | null;
  proximaFechaCalculada: string;
  otFolio?: string;
}

export interface LinkedPreventiveWorkOrderSummary {
  id: string;
  folio: string;
  titulo: string;
  estado: string;
  isOpen: boolean;
  fechaProgramada: string;
  tecnicoAsignado: string;
  avancePct: number;
}

export interface RawPreventivePlanDocument {
  id?: string;
  _firestoreId?: string;
  codigo?: string;
  nombre?: string;
  titulo?: string;
  descripcion?: string;
  protocoloTexto?: string;
  especialidad?: string;
  origenCriterio?: string;
  prioridad?: string;
  activo?: boolean;
  estado?: string;
  sedeId?: string;
  zoneId?: string;
  zonaId?: string;
  sedeNombre?: string;
  sede?: string;
  cliente?: string;
  areaId?: string;
  areaNombre?: string;
  ubicacion?: string;
  equipoId?: string;
  equipmentId?: string;
  equipoCodigo?: string;
  equipoNombre?: string;
  equiposLigadosIds?: unknown[];
  zonasLigadasIds?: unknown[];
  frecuencia?: string;
  frecuenciaCantidad?: number | string;
  frecuenciaUnidad?: string;
  ultimaEjecucion?: string;
  proximaFecha?: string;
  proximaEjecucion?: string;
  horometroActual?: number | string;
  proximoHorometro?: number | string;
  horometroMeta?: number | string;
  tecnicoAsignadoUid?: string;
  tecnicoAsignado?: string;
  responsable?: string;
  actividadesChecklist?: unknown[];
  tareas?: unknown[];
  checklist?: unknown[];
  historialEjecuciones?: unknown[];
  ultimaOtId?: string;
  ultimaOtFolio?: string;
  ultimaOtFecha?: string;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface EnrichedPreventivePlanRecord {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string;
  protocoloTexto: string;
  especialidad: string;
  origenCriterio: string;
  priorityKey: PreventivePriorityKey;
  priorityLabel: string;
  priorityFirestoreValue: string;
  priorityBadgeVariant: PreventiveBadgeVariant;
  isActive: boolean;
  isStandalone: boolean;
  sedeId: string;
  sedeNombre: string;
  clienteNombre: string;
  areaId: string;
  areaNombre: string;
  equipoId: string;
  equipoCodigo: string;
  equipoNombre: string;
  linkedEquipmentIds: string[];
  linkedZoneAreaIds: string[];
  frequencyValue: number;
  frequencyUnit: PreventiveFrequencyUnit;
  frequencyLabel: string;
  ultimaEjecucion: string;
  proximaFecha: string;
  daysUntilDue: number | null;
  horometroActual: number;
  proximoHorometro: number;
  currentEquipmentHours: number | null;
  urgencyStatus: PreventiveUrgencyKey;
  urgencyLabel: string;
  urgencyBadgeVariant: PreventiveBadgeVariant;
  urgencySortRank: number;
  assigneeUid: string;
  assigneeName: string;
  assigneeRole: string;
  checklistTasks: PreventiveChecklistItem[];
  checklistCount: number;
  executionHistory: PreventiveExecutionEntry[];
  linkedWorkOrders: LinkedPreventiveWorkOrderSummary[];
  openLinkedWorkOrders: LinkedPreventiveWorkOrderSummary[];
  hasActiveOpenOt: boolean;
  latestOpenOtFolio: string;
  ultimaOtFolio: string;
  createdAt: string;
  updatedAt: string;
  rawDoc: RawPreventivePlanDocument;
}

export interface PreventiveFilterCriteria {
  activeSedeId?: string | null;
  search?: string;
  urgency?: 'ALL' | PreventiveUrgencyKey;
  scope?: PreventiveScopeFilter;
}

export interface ReliabilityChartDatum {
  key: string;
  label: string;
  count: number;
  color: string;
}

export interface ReliabilityMetricsSummary {
  totalPlans: number;
  activePlansCount: number;
  pausedPlansCount: number;
  standalonePlansCount: number;
  equipmentPlansCount: number;
  overdueCount: number;
  dueSoon7dCount: number;
  dueSoon30dCount: number;
  upToDateCount: number;
  noDateOrHoursCount: number;
  withOpenOtCount: number;
  scheduleCompliancePct: number;
  preventiveOtsCount: number;
  correctiveOtsCount: number;
  totalAnalyzedOtsCount: number;
  preventiveRatioPct: number;
  urgencyChartSeries: ReliabilityChartDatum[];
  mpVsMcChartSeries: ReliabilityChartDatum[];
}

function cleanText(value: unknown): string {
  return String(value ?? '').trim();
}

function stripDiacriticsUpper(value: unknown): string {
  return cleanText(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

function isActiveApprovedUser(
  user: PreventiveUserSessionLike | null | undefined,
  esCEO = false
): { approved: boolean; isCeo: boolean; role: string } {
  const email = cleanText(user?.email).toLowerCase();
  const isCeoEmail = Boolean(email && CEO_SAFEGUARD_EMAILS.has(email));
  const estado = cleanText(user?.estado).toUpperCase();

  if (estado && INACTIVE_USER_STATES.has(estado)) {
    return { approved: false, isCeo: false, role: '' };
  }

  const role = cleanText(user?.rol).toUpperCase();
  const isCeo = Boolean(esCEO || isCeoEmail || role === 'CEO');

  if (isCeoEmail || esCEO) {
    return { approved: true, isCeo: true, role: role || 'CEO' };
  }

  if (!user || user.aprobado !== true) {
    return { approved: false, isCeo: false, role };
  }

  return { approved: true, isCeo, role };
}

/**
 * Permiso maestro sobre planes preventivos (crear, editar, pausar/activar, eliminar).
 * Alineado con `isManagementRole()` en `firestore.rules` (requerido para `delete` en
 * `preventivePlans` y actualización cruzada de planes ligados en `equipment` y `zones`).
 */
export function canUserManagePreventive(
  usuarioActivo: PreventiveUserSessionLike | null | undefined,
  esCEO = false
): boolean {
  const status = isActiveApprovedUser(usuarioActivo, esCEO);
  if (!status.approved) return false;
  if (status.isCeo) return true;
  return PREVENTIVE_MANAGEMENT_ROLES.has(status.role);
}

/**
 * Permiso operativo para disparar una OT preventiva en `workOrders` o registrar ejecución
 * en `preventivePlans` (`allow create, update: if isInternalStaff()` en `firestore.rules`).
 * Excluye estrictamente a `AUDITOR_CLIENTE` y roles puramente administrativos/fiscales.
 */
export function canUserTriggerPreventiveOt(
  usuarioActivo: PreventiveUserSessionLike | null | undefined,
  esCEO = false
): boolean {
  const status = isActiveApprovedUser(usuarioActivo, esCEO);
  if (!status.approved) return false;
  if (status.isCeo) return true;
  if (status.role === 'AUDITOR_CLIENTE') return false;
  return PREVENTIVE_OT_TRIGGER_ROLES.has(status.role);
}

export function normalizeFrequencyUnit(raw: unknown): PreventiveFrequencyUnit {
  const token = stripDiacriticsUpper(raw);
  if (!token) return 'MESES';
  if (token === 'HORAS' || token.includes('HORA') || token.includes('HOROMETRO')) {
    return 'HORAS';
  }
  if (token === 'DIAS' || token === 'DIA' || token === 'DAY' || token === 'DAYS' || token.startsWith('DIARI')) {
    return 'DIAS';
  }
  if (token === 'SEMANAS' || token === 'SEMANA' || token === 'WEEK' || token === 'WEEKS' || token.startsWith('SEMANAL')) {
    return 'SEMANAS';
  }
  if (token === 'ANOS' || token === 'ANO' || token === 'YEAR' || token === 'YEARS' || token.startsWith('ANUAL')) {
    return 'ANOS';
  }
  return 'MESES';
}

export function normalizePreventivePriority(raw: unknown): PreventivePriorityKey {
  const token = stripDiacriticsUpper(raw);
  if (token.includes('NFPA') || token.includes('CRITIC') || token.includes('EMERGENCIA')) {
    return 'CRITICA_NFPA99';
  }
  if (token.includes('ALTA') || token === 'HIGH') {
    return 'ALTA';
  }
  if (token.includes('BAJA') || token === 'LOW') {
    return 'BAJA';
  }
  return 'MEDIA';
}

export function formatFrequencyLabel(
  frequencyValue: number | string,
  frequencyUnit: PreventiveFrequencyUnit | string
): string {
  const unit = normalizeFrequencyUnit(frequencyUnit);
  const meta = PREVENTIVE_FREQUENCY_META[unit];
  const val = Math.max(1, Math.trunc(Number(frequencyValue) || 1));
  if (unit === 'HORAS') {
    return `Cada ${val} h`;
  }
  if (val === 1) {
    return `Cada 1 ${meta.singularLabel}`;
  }
  return `Cada ${val} ${meta.label.toLowerCase()}`;
}

const NORMATIVE_SPECIALTY_SUFFIX_RE =
  /\s*\((?:norma\s+)?(?:nfpa|iso|ashrae|iec|asme|ieee|astm|nom|din|une)\b[^)]*\)\s*$/i;

export function getPreventiveSpecialtyComparisonKey(raw: unknown): string {
  const collapsed = cleanText(raw).replace(/\s+/g, ' ');
  if (!collapsed) return '';
  const withoutNormativeTag = collapsed.replace(NORMATIVE_SPECIALTY_SUFFIX_RE, '').trim();
  return stripDiacriticsUpper(withoutNormativeTag || collapsed);
}

/**
 * Fusiona y deduplica listas de especialidades técnicas eliminando duplicados por
 * mayúsculas/acentos, espacios repetidos y variantes con/sin etiqueta normativa
 * entre paréntesis (ej. "Gases Medicinales y Vacío Clínico" vs "... (ISO 7396)").
 */
export function deduplicatePreventiveSpecialties(
  ...sources: Array<ReadonlyArray<unknown> | null | undefined>
): string[] {
  const result: string[] = [];
  const indexByKey = new Map<string, number>();

  for (const list of sources) {
    if (!Array.isArray(list)) continue;
    for (const rawItem of list) {
      const collapsed = cleanText(rawItem).replace(/\s+/g, ' ');
      if (!collapsed) continue;
      const key = getPreventiveSpecialtyComparisonKey(collapsed);
      if (!key) continue;

      const existingIdx = indexByKey.get(key);
      if (existingIdx === undefined) {
        indexByKey.set(key, result.length);
        result.push(collapsed);
      } else {
        const existingLabel = result[existingIdx];
        const existingHasNormTag = NORMATIVE_SPECIALTY_SUFFIX_RE.test(existingLabel);
        const candidateHasNormTag = NORMATIVE_SPECIALTY_SUFFIX_RE.test(collapsed);
        if (!existingHasNormTag && candidateHasNormTag) {
          result[existingIdx] = collapsed;
        }
      }
    }
  }

  return result;
}

export function resolvePreventiveSpecialtySelection(
  rawSpecialty: unknown,
  availableSpecialties: ReadonlyArray<string>
): string {
  const collapsed = cleanText(rawSpecialty).replace(/\s+/g, ' ');
  if (!collapsed) {
    return availableSpecialties[0] || DEFAULT_PREVENTIVE_SPECIALTIES[0];
  }
  const exact = availableSpecialties.find((item) => item === collapsed);
  if (exact) return exact;

  const targetKey = getPreventiveSpecialtyComparisonKey(collapsed);
  const canonicalMatch = availableSpecialties.find(
    (item) => getPreventiveSpecialtyComparisonKey(item) === targetKey
  );
  return canonicalMatch || collapsed;
}

function parseGregorianISODate(
  raw: unknown
): { year: number; month: number; day: number; iso: string } | null {
  const text = cleanText(raw);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  if (month < 1 || month > 12) return null;
  const maxDay = getDaysInMonthGregorian(year, month);
  if (day < 1 || day > maxDay) return null;
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, iso };
}

function isLeapYearGregorian(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function getDaysInMonthGregorian(year: number, month1To12: number): number {
  if (month1To12 === 2) {
    return isLeapYearGregorian(year) ? 29 : 28;
  }
  if (month1To12 === 4 || month1To12 === 6 || month1To12 === 9 || month1To12 === 11) {
    return 30;
  }
  return 31;
}

function formatUTCDateToISO(utcDate: Date): string {
  const y = String(utcDate.getUTCFullYear()).padStart(4, '0');
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Calcula la próxima fecha programada `YYYY-MM-DD` de forma 100% determinista sobre
 * calendario gregoriano sin desfase por zona horaria local/UTC y con ajuste de fin de mes
 * (ej. `2026-01-31` + 1 mes -> `2026-02-28`, año bisiesto `2028-01-31` + 1 mes -> `2028-02-29`).
 * Para planes gobernados únicamente por horómetro (`HORAS`), devuelve `''`.
 */
export function calculateNextDueDateISO(
  baseDateISO: string | null | undefined,
  frequencyValue: number | string,
  frequencyUnit: PreventiveFrequencyUnit | string
): string {
  const unit = normalizeFrequencyUnit(frequencyUnit);
  if (unit === 'HORAS') return '';

  const parsed = parseGregorianISODate(baseDateISO);
  if (!parsed) return '';

  const numericFreq = Number(frequencyValue);
  if (!Number.isFinite(numericFreq) || numericFreq <= 0) return '';
  const step = Math.max(1, Math.trunc(numericFreq));

  if (unit === 'DIAS') {
    const nextUtc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + step));
    return formatUTCDateToISO(nextUtc);
  }

  if (unit === 'SEMANAS') {
    const nextUtc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + step * 7));
    return formatUTCDateToISO(nextUtc);
  }

  if (unit === 'MESES') {
    const totalMonths = parsed.year * 12 + (parsed.month - 1) + step;
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonth1To12 = (((totalMonths % 12) + 12) % 12) + 1;
    const clampedDay = Math.min(parsed.day, getDaysInMonthGregorian(nextYear, nextMonth1To12));
    return `${String(nextYear).padStart(4, '0')}-${String(nextMonth1To12).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
  }

  // ANOS
  const nextYear = parsed.year + step;
  const clampedDay = Math.min(parsed.day, getDaysInMonthGregorian(nextYear, parsed.month));
  return `${String(nextYear).padStart(4, '0')}-${String(parsed.month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function diffCalendarDaysISO(
  fromDateISO: string | null | undefined,
  toDateISO: string | null | undefined
): number | null {
  const from = parseGregorianISODate(fromDateISO);
  const to = parseGregorianISODate(toDateISO);
  if (!from || !to) return null;
  const fromMs = Date.UTC(from.year, from.month - 1, from.day);
  const toMs = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((toMs - fromMs) / 86_400_000);
}

export function isPlanActiveState(plan: RawPreventivePlanDocument | null | undefined): boolean {
  if (!plan) return false;
  if (plan.activo === false) return false;
  const estadoToken = stripDiacriticsUpper(plan.estado);
  if (
    estadoToken === 'PAUSADO' ||
    estadoToken === 'INACTIVO' ||
    estadoToken === 'SUSPENDIDO' ||
    estadoToken === 'DESACTIVADO'
  ) {
    return false;
  }
  return true;
}

/**
 * Clasifica el estado de urgencia de un plan preventivo frente a una fecha de referencia
 * `YYYY-MM-DD` (por defecto `hoyCaracasISO()`):
 * - `PAUSADO`: si `activo === false` o `estado === 'PAUSADO' | 'INACTIVO'`.
 * - `VENCIDO`: si `daysUntilDue < 0` o si el horómetro actual alcanza/supera `proximoHorometro`.
 * - `PROXIMO_7D`: `0 <= daysUntilDue <= 7`.
 * - `PROXIMO_30D`: `8 <= daysUntilDue <= 30`.
 * - `AL_DIA`: `daysUntilDue > 30`.
 * - `SIN_FECHA`: si es solo por horómetro (por debajo de la meta) o no tiene fecha programada.
 */
export function classifyPreventiveStatus(
  plan: RawPreventivePlanDocument & { currentEquipmentHours?: number | null },
  referenceDateISO: string = hoyCaracasISO()
): PreventiveUrgencyKey {
  if (!isPlanActiveState(plan)) {
    return 'PAUSADO';
  }

  const targetHours = Number(plan.proximoHorometro ?? plan.horometroMeta ?? 0);
  const rawCurrentHours =
    plan.currentEquipmentHours !== undefined && plan.currentEquipmentHours !== null
      ? Number(plan.currentEquipmentHours)
      : Number(plan.horometroActual ?? NaN);

  if (Number.isFinite(targetHours) && targetHours > 0 && Number.isFinite(rawCurrentHours)) {
    if (rawCurrentHours >= targetHours) {
      return 'VENCIDO';
    }
  }

  const dueISO = parseGregorianISODate(plan.proximaFecha || plan.proximaEjecucion)?.iso || '';
  if (!dueISO) {
    return 'SIN_FECHA';
  }

  const refISO = parseGregorianISODate(referenceDateISO)?.iso || hoyCaracasISO();
  const days = diffCalendarDaysISO(refISO, dueISO);
  if (days === null) return 'SIN_FECHA';
  if (days < 0) return 'VENCIDO';
  if (days <= 7) return 'PROXIMO_7D';
  if (days <= 30) return 'PROXIMO_30D';
  return 'AL_DIA';
}

export function generateNextPreventivePlanCode(
  plans: Array<RawPreventivePlanDocument | null | undefined> = []
): string {
  let maxNumber = 0;
  for (const plan of plans) {
    const code = cleanText(plan?.codigo);
    const match = /^MP-(?:IGC-)?(\d+)$/i.exec(code);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNumber) {
        maxNumber = n;
      }
    }
  }
  return `MP-IGC-${String(maxNumber + 1).padStart(3, '0')}`;
}

export function generateNextPreventiveOtFolio(
  workOrders: Array<Record<string, unknown> | null | undefined> = []
): string {
  let maxNumber = 99;
  for (const wo of workOrders) {
    const folio = cleanText(wo?.folio || wo?.codigo);
    const match = /^OT-(\d+)$/i.exec(folio);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNumber) {
        maxNumber = n;
      }
    }
  }
  return `OT-${String(maxNumber + 1).padStart(5, '0')}`;
}

export function normalizePreventiveDirectoryStaff(
  rawList: Array<Record<string, unknown> | null | undefined> = []
): PreventiveDirectoryStaffMember[] {
  const seen = new Set<string>();
  const out: PreventiveDirectoryStaffMember[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const estado = cleanText(item.estado).toUpperCase();
    if (estado && INACTIVE_USER_STATES.has(estado)) continue;
    if (item.aprobado === false) continue;
    const rol = cleanText(item.rol).toUpperCase();
    if (rol === 'AUDITOR_CLIENTE') continue;

    const uid = cleanText(item.uid || item.id);
    const nombre = cleanText(item.nombre);
    if (!nombre) continue;

    const dedupeKey = uid || nombre.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    out.push({
      uid: uid || dedupeKey,
      nombre,
      cargo: cleanText(item.cargo) || 'Personal técnico',
      especialidad: cleanText(item.especialidad),
      rol: rol || 'TECNICO_CAMPO',
      sedeAsignada: cleanText(item.sedeAsignada) || 'TODAS'
    });
  }

  return out.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

export function normalizeChecklistScheduleMode(raw: unknown): PreventiveChecklistScheduleMode {
  const token = stripDiacriticsUpper(raw);
  if (
    token === 'FECHA_FIJA' ||
    token === 'FECHA_PARTICULAR' ||
    token === 'FECHA' ||
    token === 'PARTICULAR' ||
    token === 'FIXED_DATE'
  ) {
    return 'FECHA_FIJA';
  }
  if (
    token === 'FRECUENCIA' ||
    token === 'FRECUENCIA_PROPIA' ||
    token === 'FREQUENCY' ||
    token === 'CUSTOM_FREQUENCY'
  ) {
    return 'FRECUENCIA';
  }
  return 'PLAN';
}

export function normalizeChecklistItem(
  entry: unknown,
  index = 0
): PreventiveChecklistItem | null {
  if (typeof entry === 'string') {
    const texto = entry.trim();
    if (!texto) return null;
    return {
      id: `chk_${index + 1}`,
      texto,
      descripcion: texto,
      obligatoria: true,
      scheduleMode: 'PLAN'
    };
  }

  if (entry && typeof entry === 'object') {
    const rec = entry as Record<string, unknown>;
    const texto = cleanText(rec.texto || rec.descripcion || rec.titulo || rec.nombre);
    if (!texto) return null;

    const id = cleanText(rec.id) || `chk_${index + 1}`;
    const obligatoria = rec.obligatoria !== false;
    const parsedFixedDate =
      parseGregorianISODate(
        rec.fechaFija ?? rec.fechaParticular ?? rec.dueDate ?? rec.fecha
      )?.iso || '';

    const hasExplicitMode = cleanText(rec.scheduleMode).length > 0;
    const hasCustomFreqFields =
      rec.frequencyValue !== undefined ||
      rec.frequencyUnit !== undefined ||
      rec.frecuenciaCantidad !== undefined ||
      rec.frecuenciaUnidad !== undefined;

    const requestedMode: PreventiveChecklistScheduleMode = hasExplicitMode
      ? normalizeChecklistScheduleMode(rec.scheduleMode)
      : parsedFixedDate
        ? 'FECHA_FIJA'
        : hasCustomFreqFields
          ? 'FRECUENCIA'
          : 'PLAN';

    if (requestedMode === 'FECHA_FIJA') {
      if (parsedFixedDate) {
        return {
          id,
          texto,
          descripcion: texto,
          obligatoria,
          scheduleMode: 'FECHA_FIJA',
          fechaFija: parsedFixedDate
        };
      }
      return {
        id,
        texto,
        descripcion: texto,
        obligatoria,
        scheduleMode: 'PLAN'
      };
    }

    if (requestedMode === 'FRECUENCIA') {
      const frequencyValue = Math.max(
        1,
        Math.trunc(Number(rec.frequencyValue ?? rec.frecuenciaCantidad) || 1)
      );
      const frequencyUnit = normalizeFrequencyUnit(
        rec.frequencyUnit ?? rec.frecuenciaUnidad
      );
      return {
        id,
        texto,
        descripcion: texto,
        obligatoria,
        scheduleMode: 'FRECUENCIA',
        frequencyValue,
        frequencyUnit
      };
    }

    return {
      id,
      texto,
      descripcion: texto,
      obligatoria,
      scheduleMode: 'PLAN'
    };
  }

  return null;
}

export function formatChecklistItemSchedule(item: unknown): string {
  if (!item || typeof item === 'string') {
    return 'Según plan';
  }
  if (typeof item !== 'object') {
    return 'Según plan';
  }

  const rec = item as Record<string, unknown>;
  const parsedFixedDate =
    parseGregorianISODate(
      rec.fechaFija ?? rec.fechaParticular ?? rec.dueDate ?? rec.fecha
    )?.iso || '';
  const hasExplicitMode = cleanText(rec.scheduleMode).length > 0;
  const hasCustomFreqFields =
    rec.frequencyValue !== undefined ||
    rec.frequencyUnit !== undefined ||
    rec.frecuenciaCantidad !== undefined ||
    rec.frecuenciaUnidad !== undefined;

  const mode: PreventiveChecklistScheduleMode = hasExplicitMode
    ? normalizeChecklistScheduleMode(rec.scheduleMode)
    : parsedFixedDate
      ? 'FECHA_FIJA'
      : hasCustomFreqFields
        ? 'FRECUENCIA'
        : 'PLAN';

  if (mode === 'FECHA_FIJA' && parsedFixedDate) {
    return `Fecha: ${parsedFixedDate}`;
  }

  if (mode === 'FRECUENCIA') {
    const val = Math.max(
      1,
      Math.trunc(Number(rec.frequencyValue ?? rec.frecuenciaCantidad) || 1)
    );
    const unit = normalizeFrequencyUnit(rec.frequencyUnit ?? rec.frecuenciaUnidad);
    return formatFrequencyLabel(val, unit);
  }

  return 'Según plan';
}

export function formatChecklistTaskForWorkOrderActivity(
  task: PreventiveChecklistItem | Record<string, unknown> | string
): string {
  const normalized = normalizeChecklistItem(task, 0);
  if (!normalized) return '';
  if (normalized.scheduleMode === 'PLAN') {
    return normalized.texto;
  }
  const scheduleLabel = formatChecklistItemSchedule(normalized);
  return scheduleLabel && scheduleLabel !== 'Según plan'
    ? `${normalized.texto} [${scheduleLabel}]`
    : normalized.texto;
}

export function normalizeChecklistTasks(
  rawPlan: RawPreventivePlanDocument
): PreventiveChecklistItem[] {
  const rawList = Array.isArray(rawPlan.actividadesChecklist)
    ? rawPlan.actividadesChecklist
    : Array.isArray(rawPlan.tareas)
      ? rawPlan.tareas
      : Array.isArray(rawPlan.checklist)
        ? rawPlan.checklist
        : [];

  const tasks: PreventiveChecklistItem[] = [];
  rawList.forEach((entry, index) => {
    const normalized = normalizeChecklistItem(entry, index);
    if (normalized) {
      tasks.push(normalized);
    }
  });

  return tasks;
}

function normalizeExecutionHistory(rawPlan: RawPreventivePlanDocument): PreventiveExecutionEntry[] {
  if (!Array.isArray(rawPlan.historialEjecuciones)) return [];
  const entries: PreventiveExecutionEntry[] = [];

  rawPlan.historialEjecuciones.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const rec = entry as Record<string, unknown>;
    const fecha = parseGregorianISODate(rec.fecha)?.iso || cleanText(rec.fecha) || '';
    if (!fecha && !cleanText(rec.observaciones)) return;
    const rawHours = Number(rec.horometroRegistrado);
    entries.push({
      id: cleanText(rec.id) || `exec_${idx + 1}`,
      fecha,
      responsable: cleanText(rec.responsable || rec.usuario) || 'Ingeniería IGC',
      observaciones: cleanText(rec.observaciones || rec.notas) || 'Mantenimiento preventivo ejecutado.',
      horometroRegistrado: Number.isFinite(rawHours) && rawHours > 0 ? rawHours : null,
      proximaFechaCalculada: cleanText(rec.proximaFechaCalculada),
      otFolio: cleanText(rec.otFolio) || undefined
    });
  });

  return entries.sort((a, b) => b.fecha.localeCompare(a.fecha));
}

function extractLatestEquipmentHorometro(eq: Record<string, unknown> | undefined): number | null {
  if (!eq) return null;
  const directHours = Number(eq.horometroActual ?? eq.horometro ?? NaN);
  let latestFromReadings: number | null = null;

  if (Array.isArray(eq.lecturas)) {
    for (const r of eq.lecturas) {
      if (!r || typeof r !== 'object') continue;
      const rec = r as Record<string, unknown>;
      const unitToken = stripDiacriticsUpper(
        `${rec.parametro ?? ''} ${rec.tipo ?? ''} ${rec.unidad ?? ''}`
      );
      if (unitToken.includes('HOR') || unitToken === 'H' || unitToken.includes('HRS')) {
        const val = Number(rec.valor ?? rec.lectura ?? NaN);
        if (Number.isFinite(val) && val >= 0) {
          if (latestFromReadings === null || val > latestFromReadings) {
            latestFromReadings = val;
          }
        }
      }
    }
  }

  if (latestFromReadings !== null) return latestFromReadings;
  if (Number.isFinite(directHours) && directHours > 0) return directHours;
  return null;
}

export function isWorkOrderClosedStatus(rawStatus: unknown): boolean {
  const token = stripDiacriticsUpper(rawStatus);
  if (!token) return false;
  if (CLOSED_WO_STATUS_TOKENS.has(token)) return true;
  for (const closed of CLOSED_WO_STATUS_TOKENS) {
    if (token.includes(closed)) return true;
  }
  return false;
}

export function isPreventiveWorkOrderRecord(wo: Record<string, unknown>): boolean {
  if (cleanText(wo.planPreventivoId) || cleanText(wo.planPreventivoCodigo)) {
    return true;
  }
  const tipoToken = stripDiacriticsUpper(wo.tipo || wo.type);
  return tipoToken.includes('PREVENTIV') || tipoToken === 'MP';
}

export function buildPreventiveZonesMap(zones: RawZoneDocument[] = []): PreventiveZonesLookup {
  const map: PreventiveZonesLookup = new Map();
  for (const z of zones) {
    if (!z || typeof z !== 'object') continue;
    const id = cleanText(z.id || z._firestoreId);
    if (!id) continue;
    const resolvedName =
      cleanText(z.nombre || z.sede || z.name || z.cliente || z.sedeNombre) || id;
    map.set(id, {
      ...z,
      nombre: resolvedName
    });
  }
  return map;
}

export function doesPreventiveRecordMatchSede(
  record: Record<string, unknown>,
  activeSedeId: string | null | undefined,
  zonesLookup?: PreventiveZonesLookup
): boolean {
  const cleanFilter = cleanText(activeSedeId);
  if (!cleanFilter || cleanFilter === 'TODAS') return true;
  const ref = normalizeSedeReference(record, zonesLookup);
  if (ref.sedeId && ref.sedeId === cleanFilter) return true;
  if (stripDiacriticsUpper(ref.sedeNombre) === stripDiacriticsUpper(cleanFilter)) return true;
  const directSede = cleanText(record.sedeId || record.zoneId || record.zonaId);
  return directSede === cleanFilter;
}

export function enrichPreventivePlans(
  plans: RawPreventivePlanDocument[] = [],
  zones: RawZoneDocument[] = [],
  equipment: Array<Record<string, unknown>> = [],
  workOrders: Array<Record<string, unknown>> = [],
  directoryStaff: PreventiveDirectoryStaffMember[] = [],
  referenceDateISO: string = hoyCaracasISO()
): EnrichedPreventivePlanRecord[] {
  const zonesLookup: PreventiveZonesLookup = buildPreventiveZonesMap(zones);
  const cleanRefDate = parseGregorianISODate(referenceDateISO)?.iso || hoyCaracasISO();

  // Mapas O(n) de equipos, sub-áreas de zonas, personal y OTs por plan
  const equipmentById = new Map<string, Record<string, unknown>>();
  for (const eq of equipment) {
    if (!eq || typeof eq !== 'object') continue;
    const eqId = cleanText(eq.id || eq._firestoreId);
    if (eqId) equipmentById.set(eqId, eq);
    const firestoreId = cleanText(eq._firestoreId);
    if (firestoreId) equipmentById.set(firestoreId, eq);
  }

  const areaInfoBySubZoneId = new Map<
    string,
    { parentZoneId: string; areaName: string; sedeNombre: string; clienteNombre: string }
  >();
  for (const z of zones) {
    if (!z || typeof z !== 'object') continue;
    const parentId = cleanText(z.id || z._firestoreId);
    if (!parentId || !isRootZoneNode(z)) continue;
    const parentRef = normalizeSedeReference({ sedeId: parentId }, zonesLookup);
    const clienteNombre =
      cleanText(z.cliente || z.clienteNombre || parentRef.sedeNombre) || parentRef.sedeNombre;
    const extractedAreas = extractAreasFromZone(z, zones);
    for (const area of extractedAreas) {
      if (area.id) {
        areaInfoBySubZoneId.set(area.id, {
          parentZoneId: parentId,
          areaName: area.nombre,
          sedeNombre: parentRef.sedeNombre,
          clienteNombre
        });
      }
    }
  }

  const staffByUid = new Map<string, PreventiveDirectoryStaffMember>();
  const staffByName = new Map<string, PreventiveDirectoryStaffMember>();
  for (const member of directoryStaff) {
    if (member.uid) staffByUid.set(member.uid, member);
    if (member.nombre) staffByName.set(member.nombre.toLowerCase(), member);
  }

  const wosByPlanId = new Map<string, LinkedPreventiveWorkOrderSummary[]>();
  const wosByPlanCode = new Map<string, LinkedPreventiveWorkOrderSummary[]>();

  for (const wo of workOrders) {
    if (!wo || typeof wo !== 'object') continue;
    const planId = cleanText(wo.planPreventivoId);
    const planCode = cleanText(wo.planPreventivoCodigo).toUpperCase();
    if (!planId && !planCode) continue;

    const estado = cleanText(wo.estado || wo.status) || 'Por Hacer';
    const summary: LinkedPreventiveWorkOrderSummary = {
      id: cleanText(wo.id || wo._firestoreId),
      folio: cleanText(wo.folio || wo.codigo) || 'S/F',
      titulo: cleanText(wo.titulo || wo.title) || 'Orden preventiva',
      estado,
      isOpen: !isWorkOrderClosedStatus(estado),
      fechaProgramada:
        parseGregorianISODate(wo.fechaProgramada || wo.fechaCreacion || wo.createdAt)?.iso || '',
      tecnicoAsignado:
        cleanText(wo.tecnicoAsignado || wo.assignedTo || wo.responsable) || 'Sin asignar',
      avancePct: Math.min(100, Math.max(0, Math.round(Number(wo.avancePct) || 0)))
    };

    if (planId) {
      const arr = wosByPlanId.get(planId) || [];
      arr.push(summary);
      wosByPlanId.set(planId, arr);
    }
    if (planCode) {
      const arr = wosByPlanCode.get(planCode) || [];
      arr.push(summary);
      wosByPlanCode.set(planCode, arr);
    }
  }

  const enriched: EnrichedPreventivePlanRecord[] = [];

  for (const raw of plans) {
    if (!raw || typeof raw !== 'object') continue;
    const id = cleanText(raw.id || raw._firestoreId);
    if (!id) continue;

    const codigo = cleanText(raw.codigo) || `MP-${id.slice(-4).toUpperCase()}`;
    const nombre = cleanText(raw.nombre || raw.titulo) || 'Plan preventivo sin título';

    const linkedEquipmentIds = Array.isArray(raw.equiposLigadosIds)
      ? raw.equiposLigadosIds.map((v) => cleanText(v)).filter(Boolean)
      : [];
    const primaryEquipoId =
      cleanText(raw.equipoId || raw.equipmentId) || linkedEquipmentIds[0] || '';
    if (primaryEquipoId && !linkedEquipmentIds.includes(primaryEquipoId)) {
      linkedEquipmentIds.unshift(primaryEquipoId);
    }

    const linkedEq = primaryEquipoId ? equipmentById.get(primaryEquipoId) : undefined;

    const linkedZoneAreaIds = Array.isArray(raw.zonasLigadasIds)
      ? raw.zonasLigadasIds.map((v) => cleanText(v)).filter(Boolean)
      : [];

    const primaryAreaId = cleanText(raw.areaId) || linkedZoneAreaIds[0] || '';
    const subAreaMatch = primaryAreaId ? areaInfoBySubZoneId.get(primaryAreaId) : undefined;

    // Resolución canónica de sede: directa -> equipo vinculado -> sub-área de zona
    let sedeRef = normalizeSedeReference(raw as Record<string, unknown>, zonesLookup);
    if (!sedeRef.sedeId && linkedEq) {
      sedeRef = normalizeSedeReference(linkedEq, zonesLookup);
    }
    if (!sedeRef.sedeId && subAreaMatch) {
      sedeRef = normalizeSedeReference(
        { sedeId: subAreaMatch.parentZoneId, sedeNombre: subAreaMatch.sedeNombre },
        zonesLookup
      );
    }
    if (!sedeRef.sedeId && primaryAreaId && zonesLookup.has(primaryAreaId)) {
      sedeRef = normalizeSedeReference({ sedeId: primaryAreaId }, zonesLookup);
    }

    const resolvedSedeId = sedeRef.sedeId ?? '';
    const rootZoneDoc = resolvedSedeId ? zonesLookup.get(resolvedSedeId) : undefined;
    const resolvedClienteNombre =
      cleanText(rootZoneDoc?.cliente || rootZoneDoc?.clienteNombre) ||
      subAreaMatch?.clienteNombre ||
      sedeRef.sedeNombre ||
      'IGC Integra';

    const equipoCodigo =
      cleanText(raw.equipoCodigo) ||
      cleanText(linkedEq?.codigo || linkedEq?.tag || linkedEq?.codigoInterno);
    const equipoNombre =
      cleanText(raw.equipoNombre) ||
      cleanText(linkedEq?.nombre || linkedEq?.equipo || linkedEq?.descripcion);

    const isStandalone = !primaryEquipoId && !equipoNombre;

    const areaNombre =
      cleanText(raw.areaNombre || raw.ubicacion) ||
      cleanText(linkedEq?.areaNombre || linkedEq?.ubicacion || linkedEq?.servicio) ||
      subAreaMatch?.areaName ||
      'Área general';

    const frequencyUnit = normalizeFrequencyUnit(raw.frecuenciaUnidad || raw.frecuencia);
    const frequencyValue = Math.max(1, Math.trunc(Number(raw.frecuenciaCantidad) || 1));
    const frequencyLabel = formatFrequencyLabel(frequencyValue, frequencyUnit);

    const ultimaEjecucion = parseGregorianISODate(raw.ultimaEjecucion)?.iso || '';
    const proximaFecha =
      parseGregorianISODate(raw.proximaFecha || raw.proximaEjecucion)?.iso || '';

    const horometroActual = Math.max(0, Number(raw.horometroActual) || 0);
    const proximoHorometro = Math.max(
      0,
      Number(raw.proximoHorometro ?? raw.horometroMeta ?? 0) || 0
    );
    const currentEquipmentHours = extractLatestEquipmentHorometro(linkedEq);

    const urgencyStatus = classifyPreventiveStatus(
      { ...raw, proximaFecha, currentEquipmentHours },
      cleanRefDate
    );
    const urgencyMeta = PREVENTIVE_URGENCY_META[urgencyStatus];
    const daysUntilDue = proximaFecha ? diffCalendarDaysISO(cleanRefDate, proximaFecha) : null;

    const priorityKey = normalizePreventivePriority(raw.prioridad);
    const priorityMeta = PREVENTIVE_PRIORITY_META[priorityKey];

    const rawAssigneeUid = cleanText(raw.tecnicoAsignadoUid);
    const rawAssigneeName = cleanText(raw.tecnicoAsignado || raw.responsable);
    const matchedStaff =
      (rawAssigneeUid && staffByUid.get(rawAssigneeUid)) ||
      (rawAssigneeName && staffByName.get(rawAssigneeName.toLowerCase())) ||
      undefined;

    const assigneeUid = matchedStaff?.uid || rawAssigneeUid;
    const assigneeName = matchedStaff?.nombre || rawAssigneeName || 'Sin asignar';
    const assigneeRole = matchedStaff?.cargo || '';

    const checklistTasks = normalizeChecklistTasks(raw);
    const executionHistory = normalizeExecutionHistory(raw);

    // OTs vinculadas (sin duplicados cuando coincide id + código)
    const seenWoIds = new Set<string>();
    const linkedWorkOrders: LinkedPreventiveWorkOrderSummary[] = [];
    const byIdList = wosByPlanId.get(id) || [];
    const byCodeList = wosByPlanCode.get(codigo.toUpperCase()) || [];
    for (const item of [...byIdList, ...byCodeList]) {
      const key = item.id || item.folio;
      if (!key || seenWoIds.has(key)) continue;
      seenWoIds.add(key);
      linkedWorkOrders.push(item);
    }
    linkedWorkOrders.sort((a, b) => b.folio.localeCompare(a.folio));

    const openLinkedWorkOrders = linkedWorkOrders.filter((wo) => wo.isOpen);
    const hasActiveOpenOt = openLinkedWorkOrders.length > 0;
    const latestOpenOtFolio = openLinkedWorkOrders[0]?.folio || '';

    enriched.push({
      id,
      codigo,
      nombre,
      descripcion: cleanText(raw.descripcion || raw.protocoloTexto),
      protocoloTexto: cleanText(raw.protocoloTexto || raw.descripcion),
      especialidad: cleanText(raw.especialidad) || DEFAULT_PREVENTIVE_SPECIALTIES[0],
      origenCriterio: cleanText(raw.origenCriterio) || 'Norma NFPA 99 / Manual del Fabricante',
      priorityKey,
      priorityLabel: priorityMeta.label,
      priorityFirestoreValue: priorityMeta.firestoreValue,
      priorityBadgeVariant: priorityMeta.badgeVariant,
      isActive: isPlanActiveState(raw),
      isStandalone,
      sedeId: resolvedSedeId,
      sedeNombre:
        resolvedSedeId || !sedeRef.isLegacyOrUnassigned ? sedeRef.sedeNombre : 'Sede general',
      clienteNombre: resolvedClienteNombre,
      areaId: primaryAreaId,
      areaNombre,
      equipoId: primaryEquipoId,
      equipoCodigo: equipoCodigo || (isStandalone ? 'SEDE' : 'S/TAG'),
      equipoNombre: equipoNombre || (isStandalone ? `Plan de Sede · ${areaNombre}` : 'Equipo vinculado'),
      linkedEquipmentIds,
      linkedZoneAreaIds,
      frequencyValue,
      frequencyUnit,
      frequencyLabel,
      ultimaEjecucion,
      proximaFecha,
      daysUntilDue,
      horometroActual,
      proximoHorometro,
      currentEquipmentHours,
      urgencyStatus,
      urgencyLabel: urgencyMeta.label,
      urgencyBadgeVariant: urgencyMeta.badgeVariant,
      urgencySortRank: urgencyMeta.sortRank,
      assigneeUid,
      assigneeName,
      assigneeRole,
      checklistTasks,
      checklistCount: checklistTasks.length,
      executionHistory,
      linkedWorkOrders,
      openLinkedWorkOrders,
      hasActiveOpenOt,
      latestOpenOtFolio,
      ultimaOtFolio: cleanText(raw.ultimaOtFolio) || linkedWorkOrders[0]?.folio || '',
      createdAt: cleanText(raw.createdAt),
      updatedAt: cleanText(raw.updatedAt),
      rawDoc: raw
    });
  }

  return enriched.sort((a, b) => {
    if (a.urgencySortRank !== b.urgencySortRank) {
      return a.urgencySortRank - b.urgencySortRank;
    }
    const dateA = a.proximaFecha || '9999-12-31';
    const dateB = b.proximaFecha || '9999-12-31';
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    return a.codigo.localeCompare(b.codigo);
  });
}

export function filterPreventivePlans(
  plans: EnrichedPreventivePlanRecord[] = [],
  filters: PreventiveFilterCriteria = {},
  zonesLookup?: PreventiveZonesLookup
): EnrichedPreventivePlanRecord[] {
  const activeSedeId = cleanText(filters.activeSedeId);
  const urgency = filters.urgency || 'ALL';
  const scope = filters.scope || 'ALL';
  const searchToken = stripDiacriticsUpper(filters.search);

  return plans.filter((plan) => {
    if (
      activeSedeId &&
      activeSedeId !== 'TODAS' &&
      !doesPreventiveRecordMatchSede(
        { sedeId: plan.sedeId, sedeNombre: plan.sedeNombre },
        activeSedeId,
        zonesLookup
      )
    ) {
      return false;
    }

    if (urgency !== 'ALL' && plan.urgencyStatus !== urgency) {
      return false;
    }

    if (scope === 'EQUIPO' && plan.isStandalone) {
      return false;
    }
    if (scope === 'INDEPENDIENTE' && !plan.isStandalone) {
      return false;
    }

    if (searchToken) {
      const haystack = stripDiacriticsUpper(
        `${plan.codigo} ${plan.nombre} ${plan.sedeNombre} ${plan.areaNombre} ${plan.equipoCodigo} ${plan.equipoNombre} ${plan.especialidad} ${plan.assigneeName}`
      );
      if (!haystack.includes(searchToken)) {
        return false;
      }
    }

    return true;
  });
}

export function computeReliabilityMetrics(
  plansInScope: EnrichedPreventivePlanRecord[] = [],
  workOrders: Array<Record<string, unknown>> = [],
  activeSedeId?: string | null,
  zonesLookup?: PreventiveZonesLookup
): ReliabilityMetricsSummary {
  let activePlansCount = 0;
  let pausedPlansCount = 0;
  let standalonePlansCount = 0;
  let equipmentPlansCount = 0;
  let overdueCount = 0;
  let dueSoon7dCount = 0;
  let dueSoon30dCount = 0;
  let upToDateCount = 0;
  let noDateOrHoursCount = 0;
  let withOpenOtCount = 0;

  for (const plan of plansInScope) {
    if (plan.isStandalone) {
      standalonePlansCount += 1;
    } else {
      equipmentPlansCount += 1;
    }

    if (plan.hasActiveOpenOt) {
      withOpenOtCount += 1;
    }

    if (!plan.isActive || plan.urgencyStatus === 'PAUSADO') {
      pausedPlansCount += 1;
      continue;
    }

    activePlansCount += 1;
    switch (plan.urgencyStatus) {
      case 'VENCIDO':
        overdueCount += 1;
        break;
      case 'PROXIMO_7D':
        dueSoon7dCount += 1;
        break;
      case 'PROXIMO_30D':
        dueSoon30dCount += 1;
        break;
      case 'AL_DIA':
        upToDateCount += 1;
        break;
      case 'SIN_FECHA':
        noDateOrHoursCount += 1;
        break;
      default:
        break;
    }
  }

  const scheduleCompliancePct =
    activePlansCount > 0
      ? Math.round(((activePlansCount - overdueCount) / activePlansCount) * 1000) / 10
      : 100;

  let preventiveOtsCount = 0;
  let correctiveOtsCount = 0;
  const cleanSede = cleanText(activeSedeId);

  for (const wo of workOrders) {
    if (!wo || typeof wo !== 'object') continue;
    const estadoToken = stripDiacriticsUpper(wo.estado || wo.status);
    if (estadoToken === 'CANCELADA' || estadoToken === 'CANCELADO' || estadoToken === 'ANULADA' || estadoToken === 'ANULADO') {
      continue;
    }

    if (
      cleanSede &&
      cleanSede !== 'TODAS' &&
      !doesPreventiveRecordMatchSede(wo, cleanSede, zonesLookup)
    ) {
      continue;
    }

    if (isPreventiveWorkOrderRecord(wo)) {
      preventiveOtsCount += 1;
    } else {
      correctiveOtsCount += 1;
    }
  }

  const totalAnalyzedOtsCount = preventiveOtsCount + correctiveOtsCount;
  const preventiveRatioPct =
    totalAnalyzedOtsCount > 0
      ? Math.round((preventiveOtsCount / totalAnalyzedOtsCount) * 1000) / 10
      : 0;

  const urgencyChartSeries: ReliabilityChartDatum[] = [
    {
      key: 'VENCIDO',
      label: 'Vencidos',
      count: overdueCount,
      color: PREVENTIVE_URGENCY_META.VENCIDO.chartColor
    },
    {
      key: 'PROXIMO_7D',
      label: 'Próx. ≤ 7d',
      count: dueSoon7dCount,
      color: PREVENTIVE_URGENCY_META.PROXIMO_7D.chartColor
    },
    {
      key: 'PROXIMO_30D',
      label: 'Próx. 8-30d',
      count: dueSoon30dCount,
      color: PREVENTIVE_URGENCY_META.PROXIMO_30D.chartColor
    },
    {
      key: 'AL_DIA',
      label: 'Al día',
      count: upToDateCount + noDateOrHoursCount,
      color: PREVENTIVE_URGENCY_META.AL_DIA.chartColor
    },
    {
      key: 'PAUSADO',
      label: 'Pausados',
      count: pausedPlansCount,
      color: PREVENTIVE_URGENCY_META.PAUSADO.chartColor
    }
  ];

  const mpVsMcChartSeries: ReliabilityChartDatum[] = [
    {
      key: 'PREVENTIVO',
      label: 'OTs Preventivas (MP)',
      count: preventiveOtsCount,
      color: '#059669'
    },
    {
      key: 'CORRECTIVO',
      label: 'OTs Correctivas / Otras',
      count: correctiveOtsCount,
      color: '#d97706'
    }
  ];

  return {
    totalPlans: plansInScope.length,
    activePlansCount,
    pausedPlansCount,
    standalonePlansCount,
    equipmentPlansCount,
    overdueCount,
    dueSoon7dCount,
    dueSoon30dCount,
    upToDateCount,
    noDateOrHoursCount,
    withOpenOtCount,
    scheduleCompliancePct,
    preventiveOtsCount,
    correctiveOtsCount,
    totalAnalyzedOtsCount,
    preventiveRatioPct,
    urgencyChartSeries,
    mpVsMcChartSeries
  };
}

export function buildPreventiveExportSheets(
  plans: EnrichedPreventivePlanRecord[] = []
): ExcelSheetDefinition[] {
  const planRows = plans.map((plan) => ({
    codigo: plan.codigo,
    nombre: plan.nombre,
    alcance: plan.isStandalone ? 'Plan de Sede / Área' : 'Vinculado a Equipo',
    sede: plan.sedeNombre,
    area: plan.areaNombre,
    activo: plan.isStandalone ? 'N/A (Infraestructura)' : `${plan.equipoCodigo} · ${plan.equipoNombre}`,
    especialidad: plan.especialidad,
    prioridad: plan.priorityLabel,
    frecuencia: plan.frequencyLabel,
    ultimaEjecucion: plan.ultimaEjecucion || 'Sin registro',
    proximaFecha: plan.proximaFecha || (plan.proximoHorometro > 0 ? `${plan.proximoHorometro} h` : 'S/F'),
    diasRestantes: plan.daysUntilDue ?? '',
    estadoUrgencia: plan.urgencyLabel,
    responsable: plan.assigneeName,
    tareasCount: plan.checklistCount,
    otEnCurso: plan.hasActiveOpenOt ? plan.latestOpenOtFolio : 'No'
  }));

  const checklistRows: Array<Record<string, unknown>> = [];
  for (const plan of plans) {
    if (plan.checklistTasks.length === 0) {
      checklistRows.push({
        planCodigo: plan.codigo,
        planNombre: plan.nombre,
        sede: plan.sedeNombre,
        activo: plan.isStandalone ? plan.areaNombre : `${plan.equipoCodigo} · ${plan.equipoNombre}`,
        pasoNumero: 1,
        descripcionTarea: plan.protocoloTexto || 'Inspección preventiva general',
        programacionTarea: 'Según plan',
        obligatoria: 'Sí'
      });
      continue;
    }
    plan.checklistTasks.forEach((task, index) => {
      checklistRows.push({
        planCodigo: plan.codigo,
        planNombre: plan.nombre,
        sede: plan.sedeNombre,
        activo: plan.isStandalone ? plan.areaNombre : `${plan.equipoCodigo} · ${plan.equipoNombre}`,
        pasoNumero: index + 1,
        descripcionTarea: task.texto || task.descripcion,
        programacionTarea: formatChecklistItemSchedule(task),
        obligatoria: task.obligatoria ? 'Sí' : 'Opcional'
      });
    });
  }

  return [
    {
      name: 'Planes Preventivos',
      columns: [
        { header: 'Código MP', key: 'codigo', width: 15 },
        { header: 'Título del Plan', key: 'nombre', width: 34 },
        { header: 'Alcance', key: 'alcance', width: 22 },
        { header: 'Sede / Cliente', key: 'sede', width: 26 },
        { header: 'Área / Ubicación', key: 'area', width: 24 },
        { header: 'Activo Vinculado', key: 'activo', width: 30 },
        { header: 'Especialidad', key: 'especialidad', width: 32 },
        { header: 'Prioridad', key: 'prioridad', width: 18 },
        { header: 'Frecuencia', key: 'frecuencia', width: 18 },
        { header: 'Última Ejecución', key: 'ultimaEjecucion', width: 16 },
        { header: 'Próxima Fecha', key: 'proximaFecha', width: 16 },
        { header: 'Días Rest.', key: 'diasRestantes', width: 12, numFmt: '#,##0' },
        { header: 'Semáforo', key: 'estadoUrgencia', width: 18 },
        { header: 'Responsable', key: 'responsable', width: 24 },
        { header: 'Tareas', key: 'tareasCount', width: 10, numFmt: '#,##0' },
        { header: 'OT Activa', key: 'otEnCurso', width: 14 }
      ],
      rows: planRows
    },
    {
      name: 'Checklist de Tareas',
      columns: [
        { header: 'Código MP', key: 'planCodigo', width: 15 },
        { header: 'Plan Preventivo', key: 'planNombre', width: 34 },
        { header: 'Sede', key: 'sede', width: 24 },
        { header: 'Activo / Área', key: 'activo', width: 28 },
        { header: 'Paso #', key: 'pasoNumero', width: 10, numFmt: '#,##0' },
        { header: 'Actividad / Verificación', key: 'descripcionTarea', width: 52 },
        { header: 'Programación Tarea', key: 'programacionTarea', width: 22 },
        { header: 'Requerido', key: 'obligatoria', width: 12 }
      ],
      rows: checklistRows
    }
  ];
}
