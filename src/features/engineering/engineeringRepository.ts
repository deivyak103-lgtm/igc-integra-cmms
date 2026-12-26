import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc
} from 'firebase/firestore';
import { db } from '../../config/firebase';
import { isRootZoneNode } from '../../domain/cmms/cmmsCore';
import {
  generateEntityId,
  hoyCaracasISO
} from '../../domain/finance/treasuryMath.js';
import { getZones } from '../../services/assetsService';
import { registrarAuditoriaBorrado } from '../../shared/lib/auditLogger';
import type {
  EngineeringProjectMetadata,
  HvacCalculationInput,
  HvacCalculationResult,
  MedicalGasCalculationInput,
  MedicalGasCalculationResult
} from './engineeringCalculators';

const CALCULATIONS_CACHE_KEY = 'igc_engineering_calculations_v1';
const DELETED_CALCULATIONS_CACHE_KEY = 'igc_deleted_engineering_calcs_ids';

const CEO_EMAILS = new Set([
  'deivy.melendez@igcintegra.com',
  'admin@igcintegra.com'
]);

const MANAGEMENT_ROLES = new Set([
  'CEO',
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE'
]);

const BLOCKED_STATES = new Set([
  'SUSPENDIDO',
  'INACTIVO',
  'RECHAZADO',
  'PENDIENTE'
]);

export interface EngineeringSedeOption {
  id: string;
  codigo: string;
  nombre: string;
  rifCliente: string;
  direccionFiscal: string;
  atencionContacto: string;
}

export interface SavedEngineeringMemoryRecord {
  id: string;
  codigoMemoria: string;
  fechaCalculo: string;
  sedeId: string;
  codigoCliente: string;
  clienteNombre: string;
  clienteRif: string;
  direccionFiscal: string;
  atencionA: string;
  nombreEspacioEvaluado: string;
  ingenieroAutor: string;
  observacionesIngenieria: string;
  activeCalculator: 'hvac' | 'gases';
  hvacInput: HvacCalculationInput;
  gasesInput: MedicalGasCalculationInput;
  totalBTU: number;
  totalTR: number;
  cfmDisenoFinal: number;
  gasShortLabel: string;
  caudalLPM: number;
  diametroNominal: string;
  createdAt: string;
  updatedAt: string;
}

export interface EngineeringWorkspaceBundle {
  sedes: EngineeringSedeOption[];
  savedMemories: SavedEngineeringMemoryRecord[];
}

function toSafeText(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val.trim() || fallback;
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return fallback;
}

function toSafeNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function resolveEngineeringActiveSedeId(props: {
  sedeActivaId?: string | null;
  selectedZoneId?: string | null;
  sedeActiva?: string | { id?: string | null; nombre?: string | null } | null;
}): string {
  const candidate =
    props.sedeActivaId ??
    props.selectedZoneId ??
    (typeof props.sedeActiva === 'string'
      ? props.sedeActiva
      : props.sedeActiva?.id) ??
    'TODAS';
  return toSafeText(candidate, 'TODAS') || 'TODAS';
}

export function canUserSaveEngineeringMemory(
  user?: Record<string, unknown> | null,
  esCEO = false
): boolean {
  if (esCEO) return true;
  if (!user) return false;
  const email = toSafeText(user.email).toLowerCase();
  if (CEO_EMAILS.has(email)) return true;
  const estado = toSafeText(user.estado).toUpperCase();
  if (BLOCKED_STATES.has(estado)) return false;
  if (user.aprobado === false) return false;
  const rol = toSafeText(user.rol).toUpperCase();
  return Boolean(rol) && rol !== 'AUDITOR_CLIENTE';
}

export function canUserDeleteEngineeringMemory(
  user?: Record<string, unknown> | null,
  esCEO = false
): boolean {
  if (esCEO) return true;
  if (!user) return false;
  const email = toSafeText(user.email).toLowerCase();
  if (CEO_EMAILS.has(email)) return true;
  const estado = toSafeText(user.estado).toUpperCase();
  if (BLOCKED_STATES.has(estado) || user.aprobado === false) return false;
  const rol = toSafeText(user.rol).toUpperCase();
  return MANAGEMENT_ROLES.has(rol);
}

function readLocalIdSet(key: string): Set<string> {
  if (typeof window === 'undefined') return new Set<string>();
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return new Set<string>();
    return new Set(parsed.map((v) => String(v || '').trim()).filter(Boolean));
  } catch {
    return new Set<string>();
  }
}

export function buildEngineeringSedeOptions(
  rawZones: Array<Record<string, unknown>>
): EngineeringSedeOption[] {
  const list = Array.isArray(rawZones) ? rawZones : [];
  const options: EngineeringSedeOption[] = [];
  const seen = new Set<string>();

  for (const z of list) {
    if (!z || !isRootZoneNode(z)) continue;
    const id = toSafeText(z.id ?? z._firestoreId);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const nombre = toSafeText(z.nombre ?? z.name, 'Sede Institucional');
    const codigo = toSafeText(
      z.codigo ?? z.code,
      nombre.slice(0, 4).toUpperCase()
    ).toUpperCase();

    options.push({
      id,
      codigo,
      nombre,
      rifCliente: toSafeText(z.rifCliente ?? z.rif, 'J-00000000-0'),
      direccionFiscal: toSafeText(
        z.direccionFiscal ?? z.direccion ?? z.ubicacion,
        'Caracas, Distrito Capital'
      ),
      atencionContacto: toSafeText(
        z.atencionContacto ?? z.responsableSede,
        'Gerencia de Ingeniería y Mantenimiento'
      )
    });
  }

  return options.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

function normalizeMemoryDoc(
  raw: Record<string, unknown>
): SavedEngineeringMemoryRecord {
  const legacyHvacRes = (raw.resultadoHVAC ?? {}) as Record<string, unknown>;
  const hvacInput = ((raw.hvacInput ?? raw.paramHVAC) ||
    {}) as HvacCalculationInput;
  const gasesInput = ((raw.gasesInput ?? raw.paramGases) ||
    {}) as MedicalGasCalculationInput;
  const createdAt = toSafeText(raw.createdAt, new Date().toISOString());

  return {
    id: toSafeText(raw.id ?? raw._firestoreId, generateEntityId('eng')),
    codigoMemoria: toSafeText(raw.codigoMemoria, 'MEM-ENG-001'),
    fechaCalculo: toSafeText(raw.fechaCalculo, hoyCaracasISO()).slice(0, 10),
    sedeId: toSafeText(raw.sedeId),
    codigoCliente: toSafeText(raw.codigoCliente, 'IGC'),
    clienteNombre: toSafeText(
      raw.clienteNombre,
      'Proyecto / Sede Corporativa'
    ),
    clienteRif: toSafeText(raw.clienteRif, 'J-00000000-0'),
    direccionFiscal: toSafeText(raw.direccionFiscal, 'Caracas'),
    atencionA: toSafeText(raw.atencionA, 'Gerencia de Ingeniería'),
    nombreEspacioEvaluado: toSafeText(
      raw.nombreEspacioEvaluado,
      'Recinto Evaluado'
    ),
    ingenieroAutor: toSafeText(raw.ingenieroAutor, 'Ing. Deivy Meléndez'),
    observacionesIngenieria: toSafeText(raw.observacionesIngenieria),
    activeCalculator: raw.activeCalculator === 'gases' ? 'gases' : 'hvac',
    hvacInput,
    gasesInput,
    totalBTU: toSafeNum(raw.totalBTU ?? legacyHvacRes.totalBTU, 0),
    totalTR: toSafeNum(raw.totalTR ?? legacyHvacRes.totalTR, 0),
    cfmDisenoFinal: toSafeNum(
      raw.cfmDisenoFinal ?? legacyHvacRes.cfmDisenoFinal,
      0
    ),
    gasShortLabel: toSafeText(raw.gasShortLabel, 'Oxígeno (O2)'),
    caudalLPM: toSafeNum(raw.caudalLPM, 0),
    diametroNominal: toSafeText(raw.diametroNominal, '3/4" (Cobre Tipo K/L)'),
    createdAt,
    updatedAt: toSafeText(raw.updatedAt, createdAt)
  };
}

function writeMemoriesLocalCache(list: SavedEngineeringMemoryRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CALCULATIONS_CACHE_KEY, JSON.stringify(list));
  } catch {
    // Ignorar límites de cuota
  }
}

export async function fetchEngineeringWorkspaceBundle(
  sedesFallback: Array<Record<string, unknown>> = []
): Promise<EngineeringWorkspaceBundle> {
  const deletedIds = readLocalIdSet(DELETED_CALCULATIONS_CACHE_KEY);

  const [zonesRes, snapCalcs] = await Promise.all([
    getZones().catch(() => []),
    getDocs(collection(db, 'engineeringCalculations')).catch(() => null)
  ]);

  const rawZones =
    Array.isArray(zonesRes) && zonesRes.length > 0
      ? (zonesRes as Array<Record<string, unknown>>)
      : sedesFallback;

  const sedes = buildEngineeringSedeOptions(rawZones);
  const byId = new Map<string, SavedEngineeringMemoryRecord>();

  if (snapCalcs) {
    snapCalcs.forEach((docSnap) => {
      if (!deletedIds.has(docSnap.id)) {
        const normalized = normalizeMemoryDoc({
          ...docSnap.data(),
          id: docSnap.id
        });
        byId.set(normalized.id, normalized);
      }
    });
  }

  if (byId.size === 0 && typeof window !== 'undefined') {
    try {
      const localRaw = window.localStorage.getItem(CALCULATIONS_CACHE_KEY);
      const parsed = localRaw ? JSON.parse(localRaw) : [];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          const cleanId = toSafeText(item?.id);
          if (cleanId && !deletedIds.has(cleanId) && !byId.has(cleanId)) {
            byId.set(cleanId, normalizeMemoryDoc(item));
          }
        }
      }
    } catch {
      // Ignorar cache corrupto
    }
  }

  const savedMemories = Array.from(byId.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
  writeMemoriesLocalCache(savedMemories);

  return { sedes, savedMemories };
}

export async function saveEngineeringMemoryRecord(params: {
  project: EngineeringProjectMetadata;
  activeCalculator: 'hvac' | 'gases';
  hvacInput: HvacCalculationInput;
  gasesInput: MedicalGasCalculationInput;
  hvacResult: HvacCalculationResult;
  gasesResult: MedicalGasCalculationResult;
  existingMemories: SavedEngineeringMemoryRecord[];
  usuarioActivo?: Record<string, unknown> | null;
  esCEO?: boolean;
}): Promise<SavedEngineeringMemoryRecord> {
  if (!canUserSaveEngineeringMemory(params.usuarioActivo, params.esCEO)) {
    throw new Error(
      'Tu perfil actual no cuenta con permisos para guardar memorias técnicas.'
    );
  }

  const nowIso = new Date().toISOString();
  const id = generateEntityId('eng');
  const record: SavedEngineeringMemoryRecord = {
    id,
    codigoMemoria:
      params.project.codigoMemoria.trim() || `MEM-ENG-${id.slice(-4).toUpperCase()}`,
    fechaCalculo: params.project.fechaCalculo || hoyCaracasISO(),
    sedeId: params.project.sedeId,
    codigoCliente: params.project.codigoCliente || 'IGC',
    clienteNombre:
      params.project.clienteNombre.trim() || 'Proyecto Corporativo IGC',
    clienteRif: params.project.clienteRif.trim() || 'J-00000000-0',
    direccionFiscal: params.project.direccionFiscal.trim() || 'Caracas',
    atencionA: params.project.atencionA.trim() || 'Gerencia de Ingeniería',
    nombreEspacioEvaluado:
      params.project.nombreEspacioEvaluado.trim() || 'Recinto Clínico / Industrial',
    ingenieroAutor:
      params.project.ingenieroAutor.trim() ||
      toSafeText(params.usuarioActivo?.nombre, 'Ing. Deivy Meléndez'),
    observacionesIngenieria: params.project.observacionesIngenieria.trim(),
    activeCalculator: params.activeCalculator,
    hvacInput: params.hvacResult.sanitizedInput,
    gasesInput: {
      gasTypeId: params.gasesResult.service.id,
      areaPresetId: params.gasesResult.areaPreset.id,
      cantidadTomasCriticas: params.gasesResult.cantidadTomas,
      factorSimultaneidadPct: params.gasesResult.factorSimultaneidadPct,
      longitudTuberiaM: params.gasesResult.longitudTuberiaM,
      caidaPresionMaxPSI: params.gasesResult.caidaPresionMaxPSI,
      activeCylindersCount: params.gasesResult.autonomy.activeCylindersCount,
      litersPerCylinder: params.gasesResult.autonomy.litersPerCylinder,
      currentPressurePsi: toSafeNum(params.gasesInput.currentPressurePsi, 2000),
      demandUtilizationFactorPct: toSafeNum(
        params.gasesInput.demandUtilizationFactorPct,
        35
      )
    },
    totalBTU: params.hvacResult.totalBTU,
    totalTR: params.hvacResult.totalTR,
    cfmDisenoFinal: params.hvacResult.cfmDisenoFinal,
    gasShortLabel: params.gasesResult.service.shortLabel,
    caudalLPM: params.gasesResult.caudalLPM,
    diametroNominal: params.gasesResult.diametroNominal,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  try {
    await setDoc(doc(db, 'engineeringCalculations', id), record, {
      merge: true
    });
  } catch {
    // Respaldo tolerante en cache local si Firestore no está accesible temporalmente
  }

  const nextList = [
    record,
    ...params.existingMemories.filter((m) => m.id !== id)
  ];
  writeMemoriesLocalCache(nextList);

  return record;
}

export async function deleteEngineeringMemoryRecord(params: {
  memory: SavedEngineeringMemoryRecord;
  existingMemories: SavedEngineeringMemoryRecord[];
  usuarioActivo?: Record<string, unknown> | null;
  esCEO?: boolean;
}): Promise<void> {
  if (!canUserDeleteEngineeringMemory(params.usuarioActivo, params.esCEO)) {
    throw new Error(
      'Solo roles de coordinación o dirección pueden eliminar memorias guardadas.'
    );
  }

  await deleteDoc(doc(db, 'engineeringCalculations', params.memory.id)).catch(
    () => {}
  );

  if (typeof window !== 'undefined') {
    try {
      const deletedSet = readLocalIdSet(DELETED_CALCULATIONS_CACHE_KEY);
      deletedSet.add(params.memory.id);
      window.localStorage.setItem(
        DELETED_CALCULATIONS_CACHE_KEY,
        JSON.stringify(Array.from(deletedSet))
      );
    } catch {
      // Ignorar storage
    }
  }

  const nextList = params.existingMemories.filter(
    (m) => m.id !== params.memory.id
  );
  writeMemoriesLocalCache(nextList);

  const auditFn = registrarAuditoriaBorrado as unknown as (
    payload: Record<string, unknown>
  ) => Promise<unknown>;

  await auditFn({
    modulo: 'MOD_11_INGENIERIA · Ingeniería HVAC y Gases',
    tipoRegistro: 'Memoria Técnica de Cálculo',
    codigo: params.memory.codigoMemoria,
    nombre: params.memory.nombreEspacioEvaluado,
    detalle: `Cliente/Sede: ${params.memory.clienteNombre} · ${params.memory.totalBTU} BTU/h (${params.memory.totalTR} TR)`,
    usuario: params.usuarioActivo ?? null
  });
}
