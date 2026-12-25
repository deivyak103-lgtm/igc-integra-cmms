import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { generateEntityId, hoyCaracasISO } from '../../domain/finance/treasuryMath.js';
import { getEquipment, getZones } from '../../services/assetsService';
import {
  addSpecialty,
  DEFAULT_SPECIALTIES,
  getPreventivePlans,
  getSpecialties,
  getWorkOrders,
  linkPlanToTargets
} from '../../services/maintenanceService';
import { registrarAuditoriaBorrado } from '../../shared/lib/auditLogger';
import {
  calculateNextDueDateISO,
  deduplicatePreventiveSpecialties,
  DEFAULT_PREVENTIVE_SPECIALTIES,
  formatChecklistItemSchedule,
  formatChecklistTaskForWorkOrderActivity,
  formatFrequencyLabel,
  generateNextPreventiveOtFolio,
  generateNextPreventivePlanCode,
  normalizeChecklistItem,
  normalizeFrequencyUnit,
  normalizePreventiveDirectoryStaff,
  normalizePreventivePriority,
  PREVENTIVE_FREQUENCY_META,
  PREVENTIVE_PRIORITY_META,
  resolvePreventiveSpecialtySelection,
  type EnrichedPreventivePlanRecord,
  type PreventiveChecklistItem,
  type PreventiveDirectoryStaffMember,
  type PreventiveExecutionEntry,
  type PreventiveFrequencyUnit,
  type PreventivePriorityKey,
  type PreventiveUserSessionLike,
  type RawPreventivePlanDocument,
  type RawZoneDocument
} from './preventiveViewModel';

const PREVENTIVE_CACHE_KEY = 'igc_preventive_cache';
const DELETED_PLANS_CACHE_KEY = 'igc_deleted_preventive_ids';
const WORKORDERS_CACHE_KEY = 'igc_workorders_cache';
const DELETED_WORKORDERS_CACHE_KEY = 'igc_deleted_workorders_ids';

export interface PreventiveWorkspaceBundle {
  plans: RawPreventivePlanDocument[];
  workOrders: Array<Record<string, unknown>>;
  zones: RawZoneDocument[];
  equipment: Array<Record<string, unknown>>;
  directoryStaff: PreventiveDirectoryStaffMember[];
  specialties: string[];
}

export interface SavePreventivePlanInput {
  id?: string;
  codigo?: string;
  nombre: string;
  descripcion?: string;
  especialidad?: string;
  origenCriterio?: string;
  priorityKey: PreventivePriorityKey;
  isStandalone: boolean;
  sedeId: string;
  sedeNombre?: string;
  areaId?: string;
  areaNombre?: string;
  equipoId?: string;
  equipoCodigo?: string;
  equipoNombre?: string;
  frequencyValue: number;
  frequencyUnit: PreventiveFrequencyUnit;
  ultimaEjecucion?: string;
  proximaFecha?: string;
  horometroActual?: number;
  proximoHorometro?: number;
  assigneeUid?: string;
  assigneeName?: string;
  isActive: boolean;
  checklistTasks: PreventiveChecklistItem[];
}

export interface MarkPlanExecutedInput {
  fechaEjecucion: string;
  observaciones: string;
  horometroRegistrado?: number | null;
  proximaFechaOverride?: string;
}

export interface TriggerPreventiveOtResult {
  workOrder: Record<string, unknown>;
  updatedPlan: RawPreventivePlanDocument;
}

function readJsonIdSet(storageKey: string): Set<string> {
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

function syncPreventiveLocalCache(
  upsertedPlan: RawPreventivePlanDocument | null,
  deletedPlanId?: string
): void {
  if (typeof window === 'undefined') return;
  try {
    const currentRaw = window.localStorage.getItem(PREVENTIVE_CACHE_KEY);
    const list: RawPreventivePlanDocument[] = currentRaw ? JSON.parse(currentRaw) : [];
    const safeList = Array.isArray(list) ? list : [];

    if (deletedPlanId) {
      const nextList = safeList.filter((p) => String(p?.id || '') !== deletedPlanId);
      window.localStorage.setItem(PREVENTIVE_CACHE_KEY, JSON.stringify(nextList));
      const deletedSet = readJsonIdSet(DELETED_PLANS_CACHE_KEY);
      deletedSet.add(deletedPlanId);
      window.localStorage.setItem(
        DELETED_PLANS_CACHE_KEY,
        JSON.stringify(Array.from(deletedSet))
      );
      return;
    }

    if (upsertedPlan && upsertedPlan.id) {
      const cleanId = String(upsertedPlan.id);
      const nextList = [
        upsertedPlan,
        ...safeList.filter((p) => String(p?.id || '') !== cleanId)
      ];
      window.localStorage.setItem(PREVENTIVE_CACHE_KEY, JSON.stringify(nextList));

      const deletedSet = readJsonIdSet(DELETED_PLANS_CACHE_KEY);
      if (deletedSet.has(cleanId)) {
        deletedSet.delete(cleanId);
        window.localStorage.setItem(
          DELETED_PLANS_CACHE_KEY,
          JSON.stringify(Array.from(deletedSet))
        );
      }
    }
  } catch {
    // Ignorar fallo de cuota en localStorage
  }
}

function appendWorkOrderToLocalCache(workOrder: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(WORKORDERS_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(parsed) ? parsed : [];
    const id = String(workOrder.id || '');
    const nextList = [
      workOrder,
      ...safeList.filter((item: Record<string, unknown>) => String(item?.id || '') !== id)
    ];
    window.localStorage.setItem(WORKORDERS_CACHE_KEY, JSON.stringify(nextList));
  } catch {
    // Ignorar fallo de cuota en localStorage
  }
}

async function fetchDirectoryStaffSafe(): Promise<PreventiveDirectoryStaffMember[]> {
  try {
    const snap = await getDocs(collection(db, 'igc_directorio_interno'));
    const rows: Array<Record<string, unknown>> = [];
    snap.forEach((docSnap) => {
      rows.push({ uid: docSnap.id, ...docSnap.data() });
    });
    return normalizePreventiveDirectoryStaff(rows);
  } catch {
    return [];
  }
}

async function fetchWorkOrdersTolerant(): Promise<Array<Record<string, unknown>>> {
  const deletedIds = readJsonIdSet(DELETED_WORKORDERS_CACHE_KEY);
  const byId = new Map<string, Record<string, unknown>>();

  try {
    const snap = await getDocs(collection(db, 'workOrders'));
    snap.forEach((docSnap) => {
      if (!deletedIds.has(docSnap.id)) {
        byId.set(docSnap.id, {
          id: docSnap.id,
          _firestoreId: docSnap.id,
          ...docSnap.data()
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

async function fetchPreventiveSpecialtiesCatalogSafe(): Promise<string[]> {
  try {
    const snap = await getDoc(doc(db, 'igc_catalogos', 'especialidades_preventivas'));
    if (snap.exists()) {
      const data = snap.data();
      if (Array.isArray(data?.lista)) {
        return data.lista.map((item) => String(item || '').trim()).filter(Boolean);
      }
    }
  } catch {
    // Fallback silencioso si no hay red o permisos
  }
  return [];
}

/**
 * Registra una nueva especialidad técnica sin duplicados, disponible de inmediato y
 * persistida de forma tolerante en `maintenanceService.addSpecialty` (Firestore/localStorage)
 * y en `igc_catalogos/especialidades_preventivas`.
 */
export async function registerPreventiveSpecialtyRecord(
  rawSpecialty: string,
  currentSpecialties: ReadonlyArray<string> = []
): Promise<{ specialty: string; specialties: string[] }> {
  const clean = String(rawSpecialty ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) {
    throw new Error('Escribe un nombre válido para la especialidad técnica.');
  }

  const persistedFromService = await addSpecialty(clean).catch(() => []);
  const deduplicated = deduplicatePreventiveSpecialties(
    DEFAULT_PREVENTIVE_SPECIALTIES,
    currentSpecialties,
    Array.isArray(persistedFromService) ? persistedFromService : [],
    [clean]
  );

  await setDoc(
    doc(db, 'igc_catalogos', 'especialidades_preventivas'),
    {
      lista: deduplicated,
      updatedAt: new Date().toISOString()
    },
    { merge: true }
  ).catch(() => {
    // Fallback tolerante si el rol actual o la conexión no permiten escritura remota
  });

  const resolved = resolvePreventiveSpecialtySelection(clean, deduplicated);
  return {
    specialty: resolved,
    specialties: deduplicated
  };
}

/**
 * Carga paralela tolerante del espacio de trabajo de Confiabilidad y MP (`MOD_5_PREVENTIVOS`).
 * Lee exclusivamente `igc_directorio_interno` para personal técnico (cero PII).
 */
export async function fetchPreventiveWorkspaceBundle(
  sedesGlobalesFallback: RawZoneDocument[] = []
): Promise<PreventiveWorkspaceBundle> {
  const [plansRes, woRes, zonesRes, eqRes, dirRes, specRes, catalogSpecRes] = await Promise.all([
    getPreventivePlans().catch(() => []),
    fetchWorkOrdersTolerant(),
    getZones().catch(() => []),
    getEquipment().catch(() => []),
    fetchDirectoryStaffSafe(),
    getSpecialties().catch(() => [...DEFAULT_SPECIALTIES]),
    fetchPreventiveSpecialtiesCatalogSafe()
  ]);

  const deletedPlans = readJsonIdSet(DELETED_PLANS_CACHE_KEY);
  const plans = (Array.isArray(plansRes) ? plansRes : []).filter(
    (p) => p && p.id && !deletedPlans.has(String(p.id))
  );

  const zones =
    Array.isArray(zonesRes) && zonesRes.length > 0
      ? (zonesRes as RawZoneDocument[])
      : sedesGlobalesFallback;

  const equipment = Array.isArray(eqRes) ? (eqRes as Array<Record<string, unknown>>) : [];

  const planSpecialties = plans
    .map((p) => String(p?.especialidad || '').trim())
    .filter(Boolean);

  const deduplicatedSpecialties = deduplicatePreventiveSpecialties(
    DEFAULT_PREVENTIVE_SPECIALTIES,
    Array.isArray(specRes) ? specRes : DEFAULT_SPECIALTIES,
    catalogSpecRes,
    planSpecialties
  );

  return {
    plans,
    workOrders: woRes,
    zones,
    equipment,
    directoryStaff: dirRes,
    specialties: deduplicatedSpecialties
  };
}

/**
 * Crea o actualiza un plan preventivo en `preventivePlans` preservando todos los campos
 * preexistentes del documento y manteniendo compatibilidad dual con `equiposLigadosIds` y `equipoId`.
 */
export async function savePreventivePlanRecord(
  input: SavePreventivePlanInput,
  allExistingPlans: RawPreventivePlanDocument[] = [],
  existingRawDoc?: RawPreventivePlanDocument | null
): Promise<RawPreventivePlanDocument> {
  const nombre = String(input.nombre || '').trim();
  if (!nombre) {
    throw new Error('El título del plan preventivo es obligatorio.');
  }
  const sedeId = String(input.sedeId || '').trim();
  if (!sedeId) {
    throw new Error('Selecciona la sede responsable del plan preventivo.');
  }
  if (!input.isStandalone && !String(input.equipoId || '').trim()) {
    throw new Error('Selecciona el equipo vinculado o cambia el alcance a Plan de Sede / Área.');
  }

  const isEditing = Boolean(existingRawDoc?.id || input.id);
  const planId = String(existingRawDoc?.id || input.id || generateEntityId('mp')).trim();
  const nowISO = new Date().toISOString();

  const codigo = (
    String(input.codigo || existingRawDoc?.codigo || '').trim() ||
    generateNextPreventivePlanCode(allExistingPlans)
  ).toUpperCase();

  const frequencyUnit = normalizeFrequencyUnit(input.frequencyUnit);
  const frequencyMeta = PREVENTIVE_FREQUENCY_META[frequencyUnit];
  const frequencyValue = Math.max(1, Math.trunc(Number(input.frequencyValue) || 1));

  const priorityKey = normalizePreventivePriority(input.priorityKey);
  const priorityMeta = PREVENTIVE_PRIORITY_META[priorityKey];

  const ultimaEjecucion = String(input.ultimaEjecucion || '').trim() || hoyCaracasISO();
  const computedNext =
    frequencyUnit === 'HORAS'
      ? ''
      : calculateNextDueDateISO(ultimaEjecucion, frequencyValue, frequencyUnit);
  const proximaFecha =
    String(input.proximaFecha || '').trim() || computedNext;

  const cleanEquipoId = input.isStandalone ? '' : String(input.equipoId || '').trim();
  const cleanAreaId = String(input.areaId || '').trim();

  const equiposLigadosIds = cleanEquipoId ? [cleanEquipoId] : [];
  const zonasLigadasIds = input.isStandalone && cleanAreaId ? [cleanAreaId] : [];

  const serializedChecklist = (input.checklistTasks || [])
    .map((task, idx) => normalizeChecklistItem(task, idx))
    .filter((task): task is PreventiveChecklistItem => Boolean(task))
    .map((task) => {
      const record: Record<string, unknown> = {
        id: task.id,
        texto: task.texto,
        descripcion: task.texto,
        obligatoria: task.obligatoria !== false,
        scheduleMode: task.scheduleMode
      };
      if (task.scheduleMode === 'FECHA_FIJA' && task.fechaFija) {
        record.fechaFija = task.fechaFija;
      } else if (task.scheduleMode === 'FRECUENCIA') {
        record.frequencyValue = task.frequencyValue ?? 1;
        record.frequencyUnit = task.frequencyUnit ?? 'MESES';
      }
      return record;
    });

  const cleanEspecialidad =
    String(input.especialidad || '').replace(/\s+/g, ' ').trim() ||
    DEFAULT_PREVENTIVE_SPECIALTIES[0];

  const descripcionText = String(input.descripcion || '').trim();
  const horometroActual = Math.max(0, Number(input.horometroActual) || 0);
  const proximoHorometro =
    frequencyUnit === 'HORAS'
      ? Math.max(
          0,
          Number(input.proximoHorometro) || horometroActual + frequencyValue
        )
      : Math.max(0, Number(input.proximoHorometro) || 0);

  const documentToSave: RawPreventivePlanDocument = {
    ...(existingRawDoc || {}),
    id: planId,
    codigo,
    nombre,
    titulo: nombre,
    descripcion: descripcionText,
    protocoloTexto: descripcionText,
    especialidad: cleanEspecialidad,
    origenCriterio:
      String(input.origenCriterio || existingRawDoc?.origenCriterio || '').trim() ||
      'Norma NFPA 99 / Manual del Fabricante',
    prioridad: priorityMeta.firestoreValue,
    activo: Boolean(input.isActive),
    estado: input.isActive ? 'ACTIVO' : 'PAUSADO',
    sedeId,
    zoneId: sedeId,
    sedeNombre: String(input.sedeNombre || existingRawDoc?.sedeNombre || '').trim(),
    areaId: cleanAreaId,
    areaNombre: String(input.areaNombre || '').trim() || 'Área general',
    equipoId: cleanEquipoId,
    equipoCodigo: input.isStandalone ? '' : String(input.equipoCodigo || '').trim(),
    equipoNombre: input.isStandalone ? '' : String(input.equipoNombre || '').trim(),
    equiposLigadosIds,
    zonasLigadasIds,
    frecuenciaCantidad: frequencyValue,
    frecuenciaUnidad: frequencyMeta.firestoreLabel,
    frecuencia: formatFrequencyLabel(frequencyValue, frequencyUnit),
    ultimaEjecucion,
    proximaFecha,
    proximaEjecucion: proximaFecha,
    horometroActual,
    proximoHorometro,
    tecnicoAsignadoUid: String(input.assigneeUid || '').trim(),
    tecnicoAsignado: String(input.assigneeName || '').trim() || 'Sin asignar',
    responsable: String(input.assigneeName || '').trim() || 'Sin asignar',
    actividadesChecklist: serializedChecklist,
    historialEjecuciones: Array.isArray(existingRawDoc?.historialEjecuciones)
      ? existingRawDoc!.historialEjecuciones
      : [],
    createdAt: isEditing
      ? String(existingRawDoc?.createdAt || nowISO)
      : nowISO,
    updatedAt: nowISO
  };

  await setDoc(doc(db, 'preventivePlans', planId), documentToSave, { merge: true });
  syncPreventiveLocalCache(documentToSave);
  void registerPreventiveSpecialtyRecord(cleanEspecialidad).catch(() => {});

  if (equiposLigadosIds.length > 0 || zonasLigadasIds.length > 0) {
    const linkTargetsFn = linkPlanToTargets as unknown as (
      targetPlanId: string,
      targets: { equiposIds: string[]; zonasIds: string[] }
    ) => Promise<unknown>;
    await linkTargetsFn(planId, {
      equiposIds: equiposLigadosIds,
      zonasIds: zonasLigadasIds
    }).catch(() => {});
  }

  return documentToSave;
}

/**
 * Pausa o reactiva un plan preventivo en `preventivePlans`.
 */
export async function togglePreventivePlanActiveRecord(
  plan: EnrichedPreventivePlanRecord,
  nextActive: boolean
): Promise<RawPreventivePlanDocument> {
  const nowISO = new Date().toISOString();
  const updatedDoc: RawPreventivePlanDocument = {
    ...plan.rawDoc,
    id: plan.id,
    activo: nextActive,
    estado: nextActive ? 'ACTIVO' : 'PAUSADO',
    updatedAt: nowISO
  };

  await setDoc(doc(db, 'preventivePlans', plan.id), updatedDoc, { merge: true });
  syncPreventiveLocalCache(updatedDoc);
  return updatedDoc;
}

/**
 * Dispara en 1 clic una Orden de Trabajo Preventiva real en `workOrders` con estado `'Por Hacer'`,
 * folio secuencial `OT-00100+` y checklist de tareas precargado, actualizando la trazabilidad del plan.
 */
export async function triggerWorkOrderFromPlan(
  plan: EnrichedPreventivePlanRecord,
  allWorkOrders: Array<Record<string, unknown>>,
  usuarioActivo?: PreventiveUserSessionLike | null
): Promise<TriggerPreventiveOtResult> {
  const nowISO = new Date().toISOString();
  const todayCaracas = hoyCaracasISO();
  const folio = generateNextPreventiveOtFolio(allWorkOrders);
  const woId = generateEntityId('ot');

  const checklistActivities =
    plan.checklistTasks.length > 0
      ? plan.checklistTasks.map((task) => ({
          id: generateEntityId('act'),
          descripcion: formatChecklistTaskForWorkOrderActivity(task),
          programacion: formatChecklistItemSchedule(task),
          scheduleMode: task.scheduleMode,
          completada: false
        }))
      : [
          {
            id: generateEntityId('act'),
            descripcion:
              plan.protocoloTexto ||
              `Ejecutar protocolo preventivo ${plan.codigo} (${plan.nombre})`,
            programacion: 'Según plan',
            scheduleMode: 'PLAN',
            completada: false
          }
        ];

  const scheduledDate = plan.proximaFecha || todayCaracas;
  const targetAssetLabel = plan.isStandalone
    ? `Infraestructura · ${plan.areaNombre}`
    : plan.equipoNombre;

  const newWorkOrder: Record<string, unknown> = {
    id: woId,
    folio,
    planPreventivoId: plan.id,
    planPreventivoCodigo: plan.codigo,
    titulo: `[${plan.codigo}] ${plan.nombre}`,
    title: `[${plan.codigo}] ${plan.nombre}`,
    descripcion:
      plan.protocoloTexto ||
      `Orden de trabajo preventiva disparada desde el plan maestro ${plan.codigo}.`,
    equipoId: plan.isStandalone ? '' : plan.equipoId,
    equipoCodigo: plan.isStandalone ? 'SEDE' : plan.equipoCodigo,
    equipoNombre: targetAssetLabel,
    equipmentName: targetAssetLabel,
    sedeId: plan.sedeId,
    zoneId: plan.sedeId,
    sedeNombre: plan.sedeNombre,
    areaNombre: plan.areaNombre,
    ubicacion: `${plan.sedeNombre} · ${plan.areaNombre}`,
    tipo: 'Preventivo Programado',
    prioridad: plan.priorityFirestoreValue,
    priority: plan.priorityFirestoreValue,
    estado: 'Por Hacer',
    status: 'Por Hacer',
    tecnicoAsignadoUid: plan.assigneeUid || '',
    tecnicoAsignado: plan.assigneeName || 'Sin asignar',
    assignedTo: plan.assigneeName || 'Sin asignar',
    responsable: plan.assigneeName || 'Sin asignar',
    creadoPor: String(usuarioActivo?.nombre || usuarioActivo?.email || 'Ingeniería MP').trim(),
    fechaCreacion: todayCaracas,
    fechaProgramada: scheduledDate,
    avancePct: 0,
    diagnostico: `Mantenimiento Preventivo Programado (${plan.frequencyLabel}) · ${plan.especialidad}.`,
    diagnosticoIA: plan.protocoloTexto
      ? `Protocolo ${plan.codigo}: ${plan.protocoloTexto}`
      : `Protocolo preventivo ${plan.codigo} generado automáticamente.`,
    actividades: checklistActivities,
    recursosCampo: [],
    fotosEvidencia: [],
    costoTotalUSD: 0,
    createdAt: nowISO,
    updatedAt: nowISO
  };

  await setDoc(doc(db, 'workOrders', woId), newWorkOrder);
  appendWorkOrderToLocalCache(newWorkOrder);

  const updatedPlan: RawPreventivePlanDocument = {
    ...plan.rawDoc,
    id: plan.id,
    ultimaOtId: woId,
    ultimaOtFolio: folio,
    ultimaOtFecha: todayCaracas,
    updatedAt: nowISO
  };

  await setDoc(doc(db, 'preventivePlans', plan.id), updatedPlan, { merge: true });
  syncPreventiveLocalCache(updatedPlan);

  return {
    workOrder: newWorkOrder,
    updatedPlan
  };
}

/**
 * Registra la ejecución completada de un ciclo preventivo, agrega la entrada al historial
 * y avanza automáticamente `proximaFecha` (o `proximoHorometro` para planes por horas).
 */
export async function markPlanExecutedRecord(
  plan: EnrichedPreventivePlanRecord,
  input: MarkPlanExecutedInput,
  usuarioActivo?: PreventiveUserSessionLike | null
): Promise<RawPreventivePlanDocument> {
  const fechaEjecucion = String(input.fechaEjecucion || '').trim() || hoyCaracasISO();
  const observaciones =
    String(input.observaciones || '').trim() || 'Ciclo preventivo completado conforme a protocolo.';
  const nowISO = new Date().toISOString();

  const computedNextDate =
    plan.frequencyUnit === 'HORAS'
      ? ''
      : calculateNextDueDateISO(fechaEjecucion, plan.frequencyValue, plan.frequencyUnit);

  const nextDueDate =
    String(input.proximaFechaOverride || '').trim() || computedNextDate;

  const currentHoursVal =
    input.horometroRegistrado !== undefined &&
    input.horometroRegistrado !== null &&
    Number.isFinite(Number(input.horometroRegistrado)) &&
    Number(input.horometroRegistrado) > 0
      ? Number(input.horometroRegistrado)
      : plan.currentEquipmentHours ?? plan.horometroActual;

  const nextTargetHours =
    plan.frequencyUnit === 'HORAS'
      ? Math.max(0, (Number(currentHoursVal) || 0) + plan.frequencyValue)
      : plan.proximoHorometro;

  const responsibleName =
    String(usuarioActivo?.nombre || usuarioActivo?.email || plan.assigneeName || 'Ingeniería IGC').trim();

  const newEntry: PreventiveExecutionEntry = {
    id: generateEntityId('mpexec'),
    fecha: fechaEjecucion,
    responsable: responsibleName,
    observaciones,
    horometroRegistrado:
      input.horometroRegistrado !== undefined &&
      input.horometroRegistrado !== null &&
      Number(input.horometroRegistrado) > 0
        ? Number(input.horometroRegistrado)
        : null,
    proximaFechaCalculada:
      nextDueDate || (nextTargetHours > 0 ? `${nextTargetHours} h` : ''),
    otFolio: plan.latestOpenOtFolio || plan.ultimaOtFolio || undefined
  };

  const prevHistory = Array.isArray(plan.rawDoc.historialEjecuciones)
    ? plan.rawDoc.historialEjecuciones
    : [];

  const updatedPlan: RawPreventivePlanDocument = {
    ...plan.rawDoc,
    id: plan.id,
    ultimaEjecucion: fechaEjecucion,
    proximaFecha: nextDueDate,
    proximaEjecucion: nextDueDate,
    horometroActual: Number(currentHoursVal) || 0,
    proximoHorometro: nextTargetHours,
    historialEjecuciones: [newEntry, ...prevHistory],
    updatedAt: nowISO
  };

  await setDoc(doc(db, 'preventivePlans', plan.id), updatedPlan, { merge: true });
  syncPreventiveLocalCache(updatedPlan);
  return updatedPlan;
}

/**
 * Elimina un plan preventivo en Cloud Firestore (`isManagementRole()`) y registra
 * la bitácora forense en `igc_audit_logs` únicamente tras confirmar el borrado en nube.
 */
export async function deletePreventivePlanRecord(
  plan: EnrichedPreventivePlanRecord,
  motivo: string,
  usuarioActivo?: PreventiveUserSessionLike | null
): Promise<void> {
  if (!plan?.id) {
    throw new Error('Identificador de plan preventivo inválido.');
  }

  await deleteDoc(doc(db, 'preventivePlans', plan.id));
  syncPreventiveLocalCache(null, plan.id);

  const auditFn = registrarAuditoriaBorrado as unknown as (
    payload: Record<string, unknown>
  ) => Promise<unknown>;

  await auditFn({
    modulo: 'MOD_5_PREVENTIVOS · Confiabilidad y MP',
    tipoRegistro: 'Plan Preventivo Maestro',
    codigo: plan.codigo,
    nombre: plan.nombre,
    detalle: `Sede: ${plan.sedeNombre} · Frecuencia: ${plan.frequencyLabel} · Motivo: ${String(
      motivo || 'Depuración autorizada'
    ).trim()}`,
    usuario: usuarioActivo || null
  });
}
