/**
 * View Model puro de Clientes, Sedes y Áreas (MOD_2_ZONAS).
 * Regla de arquitectura: Cero dependencias de React o Firebase.
 */

import {
  FACILITY_TYPES,
  NFPA99_RISK_CATEGORIES,
  extractAreasFromZone,
  isCriticalNfpa99Category,
  isRootZoneNode,
  normalizeSedeReference,
  resolveFacilityType,
  resolveNfpa99Category,
  type CmmsAreaRecord,
  type FacilityTypeKey,
  type Nfpa99CategoryKey
} from '../../domain/cmms/cmmsCore';
import type { ExcelSheetDefinition } from '../../shared/lib/exportExcel';

export interface ZoneEquipmentSummary {
  id: string;
  codigo: string;
  nombre: string;
  marcaModelo: string;
  ubicacion: string;
  estado: string;
  criticidad: string;
}

export interface EnrichedZoneRecord {
  id: string;
  codigo: string;
  nombre: string;
  clienteRazonSocial: string;
  rifCliente: string;
  facilityType: FacilityTypeKey;
  facilityLabel: string;
  ciudadEstado: string;
  direccionFiscal: string;
  atencionContacto: string;
  cargoContacto: string;
  telefonoCliente: string;
  emailCliente: string;
  centroCostos: string;
  planAsignado: string;
  observaciones: string;
  defaultNfpaCategory: Nfpa99CategoryKey;
  areas: CmmsAreaRecord[];
  areasCount: number;
  criticalAreasCount: number;
  equipmentList: ZoneEquipmentSummary[];
  equipmentCount: number;
  openWorkOrdersCount: number;
  totalWorkOrdersCount: number;
  createdAt: string;
  updatedAt: string;
  rawDoc: Record<string, unknown>;
}

export interface ZoneFilterCriteria {
  search?: string;
  facilityType?: 'ALL' | FacilityTypeKey;
  onlyWithCriticalAreas?: boolean;
  activeSedeFilter?: string | null;
}

export interface ZonesKpiSummary {
  totalZones: number;
  totalAreas: number;
  criticalAreasCount: number;
  totalEquipmentCount: number;
  openWorkOrdersCount: number;
  hospitalZonesCount: number;
}

const MANAGEMENT_ROLES_FOR_ZONES = new Set([
  'CEO',
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE'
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

/**
 * Segregación RBAC alineada 100% con `isManagementRole()` en `firestore.rules` para `zones`.
 */
export function canUserManageZones(
  rol?: string | null,
  esCEO = false
): boolean {
  if (esCEO === true) return true;
  const cleanRole = String(rol ?? '')
    .trim()
    .toUpperCase();
  return MANAGEMENT_ROLES_FOR_ZONES.has(cleanRole);
}

/**
 * Indica si una sede coincide con el selector global `Sede:` de la cabecera de `App.jsx`.
 */
export function isZoneSelectedInGlobalHeader(
  zoneId: string,
  activeSedeFilter?: string | null
): boolean {
  if (!zoneId || !activeSedeFilter) return false;
  const cleanFilter = String(activeSedeFilter).trim();
  if (
    !cleanFilter ||
    cleanFilter.toUpperCase() === 'TODAS' ||
    cleanFilter.toUpperCase() === 'GLOBAL'
  ) {
    return false;
  }
  return zoneId === cleanFilter;
}

export function isWorkOrderOpen(wo?: Record<string, unknown> | null): boolean {
  if (!wo || typeof wo !== 'object') return false;
  if (wo.anulado === true || wo.eliminado === true) return false;

  const rawState = String(
    wo.estado ?? wo.status ?? wo.estadoOT ?? 'ABIERTA'
  )
    .trim()
    .toUpperCase();

  if (!rawState) return true;
  return !CLOSED_WORK_ORDER_STATES.has(rawState);
}

function toSafeText(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value.trim() || fallback;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}

function summarizeEquipmentItem(
  eq: Record<string, unknown>,
  idx: number
): ZoneEquipmentSummary {
  const id =
    toSafeText(eq.id ?? eq._firestoreId) || `eq-${String(idx + 1)}`;
  const codigo =
    toSafeText(eq.codigo ?? eq.code ?? eq.tag) || 'S/C';
  const nombre =
    toSafeText(eq.nombre ?? eq.name ?? eq.equipoNombre) || 'Equipo';
  const marca = toSafeText(eq.marca ?? eq.brand);
  const modelo = toSafeText(eq.modelo ?? eq.model);
  const marcaModelo =
    toSafeText(eq.marcaModelo) ||
    [marca, modelo].filter(Boolean).join(' · ') ||
    '—';
  const ubicacion =
    toSafeText(
      eq.ubicacionEspecifica ??
        eq.ubicacion ??
        eq.areaNombre ??
        eq.zonaNombre
    ) || 'General';
  const estado =
    toSafeText(eq.estadoOperativo ?? eq.estado ?? eq.status) || 'Operativo';
  const criticidad =
    toSafeText(eq.criticidad ?? eq.riesgo ?? eq.prioridad) || 'Estándar';

  return {
    id,
    codigo,
    nombre,
    marcaModelo,
    ubicacion,
    estado,
    criticidad
  };
}

/**
 * Cruza en `O(n)` cada sede raíz con sus áreas internas, áreas críticas NFPA 99 (Cat. 1–2),
 * equipos vinculados y órdenes de trabajo abiertas, tolerando esquemas legacy o colecciones vacías.
 */
export function enrichZonesWithOperationalStats(
  zones: Array<Record<string, unknown>> = [],
  equipment: Array<Record<string, unknown>> = [],
  workOrders: Array<Record<string, unknown>> = []
): EnrichedZoneRecord[] {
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
  const safeWorkOrders = Array.isArray(workOrders)
    ? workOrders.filter((w): w is Record<string, unknown> =>
        Boolean(w && typeof w === 'object')
      )
    : [];

  const zonesLookup = new Map<string, Record<string, unknown>>();
  for (const z of safeZones) {
    const id = toSafeText(z.id ?? z._firestoreId);
    if (id) zonesLookup.set(id, z);
  }

  const rootZones = safeZones.filter((z) => isRootZoneNode(z));
  const rootIdSet = new Set<string>();
  const rootIdByLowerName = new Map<string, string>();

  for (const rz of rootZones) {
    const id = toSafeText(rz.id ?? rz._firestoreId);
    if (!id) continue;
    rootIdSet.add(id);
    const lowerName = toSafeText(rz.nombre ?? rz.name).toLowerCase();
    if (lowerName && !rootIdByLowerName.has(lowerName)) {
      rootIdByLowerName.set(lowerName, id);
    }
  }

  // Agrupar sub-nodos hijos por sede raíz en una sola pasada O(Z)
  const childDocsByRootId = new Map<string, Array<Record<string, unknown>>>();
  for (const z of safeZones) {
    if (isRootZoneNode(z)) continue;
    const ref = normalizeSedeReference(z, zonesLookup);
    if (ref.sedeId && rootIdSet.has(ref.sedeId)) {
      const bucket = childDocsByRootId.get(ref.sedeId);
      if (bucket) {
        bucket.push(z);
      } else {
        childDocsByRootId.set(ref.sedeId, [z]);
      }
    }
  }

  // Agrupar equipos por sede raíz en una sola pasada O(E)
  const equipmentByRootId = new Map<string, ZoneEquipmentSummary[]>();
  const equipmentSedeById = new Map<string, string>();

  safeEquipment.forEach((eq, idx) => {
    const ref = normalizeSedeReference(eq, zonesLookup);
    let targetRootId =
      ref.sedeId && rootIdSet.has(ref.sedeId) ? ref.sedeId : '';

    if (!targetRootId) {
      const byName = toSafeText(
        eq.sedeNombre ?? eq.clienteNombre ?? eq.zonaNombre
      ).toLowerCase();
      if (byName && rootIdByLowerName.has(byName)) {
        targetRootId = rootIdByLowerName.get(byName) ?? '';
      }
    }

    if (!targetRootId) return;

    const eqId = toSafeText(eq.id ?? eq._firestoreId);
    if (eqId) {
      equipmentSedeById.set(eqId, targetRootId);
    }

    const summary = summarizeEquipmentItem(eq, idx);
    const list = equipmentByRootId.get(targetRootId);
    if (list) {
      list.push(summary);
    } else {
      equipmentByRootId.set(targetRootId, [summary]);
    }
  });

  // Agrupar OTs abiertas y totales por sede raíz en una sola pasada O(W)
  const openWoCountByRootId = new Map<string, number>();
  const totalWoCountByRootId = new Map<string, number>();

  for (const wo of safeWorkOrders) {
    const ref = normalizeSedeReference(wo, zonesLookup);
    let targetRootId =
      ref.sedeId && rootIdSet.has(ref.sedeId) ? ref.sedeId : '';

    if (!targetRootId) {
      const linkedEqId = toSafeText(
        wo.equipoId ?? wo.equipmentId ?? wo.activoId
      );
      if (linkedEqId && equipmentSedeById.has(linkedEqId)) {
        targetRootId = equipmentSedeById.get(linkedEqId) ?? '';
      }
    }

    if (!targetRootId) {
      const byName = toSafeText(
        wo.sedeNombre ?? wo.clienteNombre ?? wo.cliente
      ).toLowerCase();
      if (byName && rootIdByLowerName.has(byName)) {
        targetRootId = rootIdByLowerName.get(byName) ?? '';
      }
    }

    if (!targetRootId) continue;

    totalWoCountByRootId.set(
      targetRootId,
      (totalWoCountByRootId.get(targetRootId) ?? 0) + 1
    );

    if (isWorkOrderOpen(wo)) {
      openWoCountByRootId.set(
        targetRootId,
        (openWoCountByRootId.get(targetRootId) ?? 0) + 1
      );
    }
  }

  return rootZones.map((rz, idx) => {
    const id =
      toSafeText(rz.id ?? rz._firestoreId) || `sede-${String(idx + 1)}`;
    const codigo =
      toSafeText(rz.codigo ?? rz.code).toUpperCase() ||
      `SEDE-${String(idx + 1).padStart(2, '0')}`;
    const nombre =
      toSafeText(rz.nombre ?? rz.name) || 'Sede sin nombre';
    const clienteRazonSocial =
      toSafeText(rz.razonSocial ?? rz.clienteNombre) || nombre;
    const rifCliente = toSafeText(
      rz.rifCliente ?? rz.clienteRif ?? rz.rif
    ).toUpperCase();

    const facilityType = resolveFacilityType(rz);
    const facilityProfile = FACILITY_TYPES[facilityType];

    const childDocs = childDocsByRootId.get(id) ?? [];
    const areas = extractAreasFromZone(rz, [rz, ...childDocs]);
    const areasCount = areas.length;
    const criticalAreasCount = areas.filter((a) =>
      isCriticalNfpa99Category(a.nfpaCategory)
    ).length;

    const equipmentList = equipmentByRootId.get(id) ?? [];
    const equipmentCount = equipmentList.length;
    const openWorkOrdersCount = openWoCountByRootId.get(id) ?? 0;
    const totalWorkOrdersCount = totalWoCountByRootId.get(id) ?? 0;

    const defaultNfpaCategory = facilityProfile.requiresNfpa99
      ? resolveNfpa99Category(
          rz.categoriaNFPA99,
          facilityProfile.defaultNfpaCategory
        )
      : 'NO_APLICA';

    return {
      id,
      codigo,
      nombre,
      clienteRazonSocial,
      rifCliente,
      facilityType,
      facilityLabel: facilityProfile.label,
      ciudadEstado: toSafeText(rz.ciudadEstado ?? rz.ciudad),
      direccionFiscal: toSafeText(
        rz.direccionFiscal ?? rz.direccion ?? rz.ubicacion
      ),
      atencionContacto: toSafeText(
        rz.atencionContacto ?? rz.contactoPrincipal ?? rz.responsableArea
      ),
      cargoContacto: toSafeText(rz.cargoContacto ?? rz.cargoAtencion),
      telefonoCliente: toSafeText(rz.telefonoCliente ?? rz.telefono),
      emailCliente: toSafeText(rz.emailCliente ?? rz.email),
      centroCostos: toSafeText(rz.centroCostos),
      planAsignado: toSafeText(rz.planAsignado ?? rz.contratoSla),
      observaciones: toSafeText(rz.observaciones ?? rz.notas),
      defaultNfpaCategory,
      areas,
      areasCount,
      criticalAreasCount,
      equipmentList,
      equipmentCount,
      openWorkOrdersCount,
      totalWorkOrdersCount,
      createdAt: toSafeText(rz.createdAt),
      updatedAt: toSafeText(rz.updatedAt ?? rz.createdAt),
      rawDoc: rz
    };
  });
}

/**
 * Filtra sedes por búsqueda libre (incluyendo nombres/códigos de áreas internas),
 * tipo de infraestructura y áreas críticas NFPA 99, priorizando la sede activa
 * en cabecera global sin ocultar la administración multi-sede.
 */
export function filterZones(
  zones: EnrichedZoneRecord[],
  filters: ZoneFilterCriteria = {}
): EnrichedZoneRecord[] {
  const list = Array.isArray(zones) ? zones : [];
  const query = String(filters.search ?? '')
    .trim()
    .toLowerCase();
  const facilityType = filters.facilityType ?? 'ALL';
  const onlyWithCriticalAreas = Boolean(filters.onlyWithCriticalAreas);
  const activeSedeFilter = filters.activeSedeFilter ?? null;

  const filtered = list.filter((z) => {
    if (facilityType !== 'ALL' && z.facilityType !== facilityType) {
      return false;
    }

    if (onlyWithCriticalAreas && z.criticalAreasCount <= 0) {
      return false;
    }

    if (query) {
      const topFieldsMatch = [
        z.nombre,
        z.clienteRazonSocial,
        z.codigo,
        z.rifCliente,
        z.ciudadEstado,
        z.direccionFiscal,
        z.atencionContacto,
        z.emailCliente,
        z.telefonoCliente,
        z.facilityLabel
      ].some((field) => field.toLowerCase().includes(query));

      if (topFieldsMatch) return true;

      const areaMatch = z.areas.some(
        (area) =>
          area.nombre.toLowerCase().includes(query) ||
          area.codigo.toLowerCase().includes(query) ||
          area.pisoNivel.toLowerCase().includes(query)
      );

      return areaMatch;
    }

    return true;
  });

  if (
    activeSedeFilter &&
    String(activeSedeFilter).trim().toUpperCase() !== 'TODAS' &&
    String(activeSedeFilter).trim() !== ''
  ) {
    const cleanActive = String(activeSedeFilter).trim();
    return [...filtered].sort((a, b) => {
      const aActive = a.id === cleanActive ? 1 : 0;
      const bActive = b.id === cleanActive ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      return a.nombre.localeCompare(b.nombre, 'es');
    });
  }

  return filtered;
}

/**
 * Calcula los KPIs globales del módulo de Clientes, Sedes y Áreas.
 */
export function computeZonesKpis(
  enrichedZones: EnrichedZoneRecord[]
): ZonesKpiSummary {
  const list = Array.isArray(enrichedZones) ? enrichedZones : [];
  let totalAreas = 0;
  let criticalAreasCount = 0;
  let totalEquipmentCount = 0;
  let openWorkOrdersCount = 0;
  let hospitalZonesCount = 0;

  for (const z of list) {
    totalAreas += z.areasCount;
    criticalAreasCount += z.criticalAreasCount;
    totalEquipmentCount += z.equipmentCount;
    openWorkOrdersCount += z.openWorkOrdersCount;
    if (z.facilityType === 'HOSPITAL_CLINICA') {
      hospitalZonesCount += 1;
    }
  }

  return {
    totalZones: list.length,
    totalAreas,
    criticalAreasCount,
    totalEquipmentCount,
    openWorkOrdersCount,
    hospitalZonesCount
  };
}

function formatCriticalSystemsSummary(area: CmmsAreaRecord): string {
  const tags: string[] = [];
  if (area.criticalSystems.gasesMedicinales) {
    const detail =
      area.gasesList.length > 0 ? ` (${area.gasesList.join(', ')})` : '';
    tags.push(`Gases Med.${detail}`);
  }
  if (area.criticalSystems.hvacCritico) {
    tags.push('HVAC Crítico');
  }
  if (area.criticalSystems.energiaRespaldo) {
    tags.push('Energía Respaldo');
  }
  if (area.criticalSystems.presionDiferencial !== 'NO_APLICA') {
    tags.push(`Presión ${area.criticalSystems.presionDiferencial}`);
  }
  return tags.length > 0 ? tags.join(' | ') : 'Estándar';
}

/**
 * Construye las 2 hojas corporativas para `exportSheetsToExcel` (`exceljs` dinámico):
 * 1) `Clientes y Sedes`
 * 2) `Mapa de Áreas y NFPA 99`
 */
export function buildZonesExportSheets(
  enrichedZones: EnrichedZoneRecord[]
): ExcelSheetDefinition[] {
  const list = Array.isArray(enrichedZones) ? enrichedZones : [];

  const sedesRows: Array<Record<string, unknown>> = list.map((z) => ({
    codigo: z.codigo,
    nombre: z.nombre,
    rifCliente: z.rifCliente || '—',
    tipoInfraestructura: z.facilityLabel,
    ubicacion:
      [z.ciudadEstado, z.direccionFiscal].filter(Boolean).join(' — ') || '—',
    contacto:
      [z.atencionContacto, z.cargoContacto].filter(Boolean).join(' · ') || '—',
    telefonoEmail:
      [z.telefonoCliente, z.emailCliente].filter(Boolean).join(' / ') || '—',
    areasCount: z.areasCount,
    criticalAreasCount: z.criticalAreasCount,
    equipmentCount: z.equipmentCount,
    openWorkOrdersCount: z.openWorkOrdersCount,
    planAsignado: z.planAsignado || '—'
  }));

  const areasRows: Array<Record<string, unknown>> = [];
  for (const z of list) {
    for (const area of z.areas) {
      const nfpaMeta = NFPA99_RISK_CATEGORIES[area.nfpaCategory];
      areasRows.push({
        sedeCodigo: z.codigo,
        sedeNombre: z.nombre,
        areaCodigo: area.codigo,
        areaNombre: area.nombre,
        pisoNivel: area.pisoNivel || 'General',
        categoriaNfpa99: nfpaMeta.label,
        esCritica: nfpaMeta.isCritical ? 'SÍ' : 'NO',
        sistemasCriticos: formatCriticalSystemsSummary(area),
        areaM2: area.areaM2 > 0 ? area.areaM2 : '',
        observaciones: area.observaciones || ''
      });
    }
  }

  return [
    {
      name: 'Clientes y Sedes',
      columns: [
        { header: 'Código', key: 'codigo', width: 14 },
        { header: 'Cliente / Sede', key: 'nombre', width: 32 },
        { header: 'RIF', key: 'rifCliente', width: 16 },
        {
          header: 'Tipo Infraestructura',
          key: 'tipoInfraestructura',
          width: 24
        },
        { header: 'Ciudad / Dirección', key: 'ubicacion', width: 34 },
        { header: 'Contacto Principal', key: 'contacto', width: 26 },
        { header: 'Teléfono / Email', key: 'telefonoEmail', width: 28 },
        { header: 'Áreas', key: 'areasCount', width: 10, numFmt: '#,##0' },
        {
          header: 'Áreas Críticas NFPA 99',
          key: 'criticalAreasCount',
          width: 22,
          numFmt: '#,##0'
        },
        {
          header: 'Equipos',
          key: 'equipmentCount',
          width: 12,
          numFmt: '#,##0'
        },
        {
          header: 'OTs Abiertas',
          key: 'openWorkOrdersCount',
          width: 14,
          numFmt: '#,##0'
        },
        { header: 'Contrato / Plan', key: 'planAsignado', width: 22 }
      ],
      rows: sedesRows
    },
    {
      name: 'Mapa de Áreas y NFPA 99',
      columns: [
        { header: 'Código Sede', key: 'sedeCodigo', width: 14 },
        { header: 'Cliente / Sede', key: 'sedeNombre', width: 28 },
        { header: 'Código Área', key: 'areaCodigo', width: 15 },
        { header: 'Área / Espacio Técnico', key: 'areaNombre', width: 30 },
        { header: 'Piso / Ubicación', key: 'pisoNivel', width: 20 },
        { header: 'Clasificación NFPA 99', key: 'categoriaNfpa99', width: 34 },
        { header: 'Crítica', key: 'esCritica', width: 10 },
        {
          header: 'Servicios Técnicos Críticos',
          key: 'sistemasCriticos',
          width: 38
        },
        { header: 'Área (m²)', key: 'areaM2', width: 12, numFmt: '#,##0.00' },
        { header: 'Observaciones', key: 'observaciones', width: 32 }
      ],
      rows: areasRows
    }
  ];
}
