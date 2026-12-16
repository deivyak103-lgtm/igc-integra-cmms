import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../config/firebase';
import {
  FACILITY_TYPES,
  NFPA99_RISK_CATEGORIES,
  generateCmmsId,
  type CmmsAreaRecord,
  type FacilityTypeKey,
  type Nfpa99CategoryKey
} from '../../domain/cmms/cmmsCore';
import {
  createZone,
  deleteZone,
  getEquipment,
  getZones,
  updateZone
} from '../../services/assetsService';
import { registrarAuditoriaBorrado } from '../../shared/lib/auditLogger';
import type { EnrichedZoneRecord } from './zonesViewModel';

export interface ZonesWorkspaceDataBundle {
  zones: Array<Record<string, unknown>>;
  equipment: Array<Record<string, unknown>>;
  workOrders: Array<Record<string, unknown>>;
}

export interface ZoneUpsertInput {
  codigo: string;
  nombre: string;
  clienteRazonSocial: string;
  rifCliente: string;
  facilityType: FacilityTypeKey;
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
}

function getDeletedWorkOrderIds(): Set<string> {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const parsed = JSON.parse(
      localStorage.getItem('igc_deleted_workorders_ids') || '[]'
    );
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

/**
 * Lee las órdenes de trabajo activas desde `workOrders` con respaldo a caché local
 * y filtro contra `igc_deleted_workorders_ids`.
 */
export async function fetchWorkOrdersForZones(): Promise<
  Array<Record<string, unknown>>
> {
  const deletedIds = getDeletedWorkOrderIds();
  const byId = new Map<string, Record<string, unknown>>();

  try {
    const snap = await getDocs(collection(db, 'workOrders'));
    snap.forEach((docSnap) => {
      const data = (docSnap.data() ?? {}) as Record<string, unknown>;
      const docId = docSnap.id;
      const internalId =
        typeof data.id === 'string' && data.id.trim() ? data.id.trim() : docId;
      if (deletedIds.has(docId) || deletedIds.has(internalId)) return;
      byId.set(docId, { ...data, id: internalId, _firestoreId: docId });
    });
  } catch {
    // Fallback silencioso a caché local si no hay red temporalmente
  }

  if (byId.size === 0 && typeof localStorage !== 'undefined') {
    try {
      const cached = JSON.parse(
        localStorage.getItem('igc_workorders_cache') || '[]'
      );
      if (Array.isArray(cached)) {
        for (const item of cached) {
          if (!item || typeof item !== 'object') continue;
          const record = item as Record<string, unknown>;
          const id = String(record.id ?? record._firestoreId ?? '').trim();
          if (!id || deletedIds.has(id) || byId.has(id)) continue;
          byId.set(id, record);
        }
      }
    } catch {
      // Ignorar caché corrupto
    }
  }

  return Array.from(byId.values());
}

/**
 * Carga en paralelo `zones`, `equipment` y `workOrders` para cruzar estadísticas operativas.
 */
export async function fetchZonesWorkspaceBundle(): Promise<ZonesWorkspaceDataBundle> {
  const [zonesRaw, equipmentRaw, workOrdersRaw] = await Promise.all([
    getZones().catch(() => []),
    getEquipment().catch(() => []),
    fetchWorkOrdersForZones().catch(() => [])
  ]);

  return {
    zones: Array.isArray(zonesRaw)
      ? (zonesRaw as Array<Record<string, unknown>>)
      : [],
    equipment: Array.isArray(equipmentRaw)
      ? (equipmentRaw as Array<Record<string, unknown>>)
      : [],
    workOrders: Array.isArray(workOrdersRaw) ? workOrdersRaw : []
  };
}

function serializeEmbeddedArea(area: CmmsAreaRecord): Record<string, unknown> {
  const gasesList = area.criticalSystems.gasesMedicinales
    ? area.gasesList.length > 0
      ? area.gasesList
      : ['Oxígeno (O2)', 'Vacío Medicinal (VAC)']
    : [];

  return {
    id: area.id || generateCmmsId('area'),
    codigo: area.codigo.trim().toUpperCase(),
    nombre: area.nombre.trim(),
    pisoNivel: area.pisoNivel.trim(),
    tipoEspacio: area.tipoEspacio || 'AREA_TECNICA',
    nfpaCategory: area.nfpaCategory,
    categoriaNFPA99: NFPA99_RISK_CATEGORIES[area.nfpaCategory].legacyLabel,
    criticalSystems: {
      gasesMedicinales: Boolean(area.criticalSystems.gasesMedicinales),
      hvacCritico: Boolean(area.criticalSystems.hvacCritico),
      energiaRespaldo: Boolean(area.criticalSystems.energiaRespaldo),
      presionDiferencial: area.criticalSystems.presionDiferencial
    },
    gasesList,
    gasesMedicinales: gasesList,
    areaM2: Number.isFinite(area.areaM2) && area.areaM2 >= 0 ? area.areaM2 : 0,
    responsableArea: area.responsableArea.trim(),
    observaciones: area.observaciones.trim()
  };
}

/**
 * Crea o actualiza una sede/cliente raíz preservando el 100% de los campos
 * originales del documento en `zones` y sincronizando tanto áreas embebidas
 * como posibles sub-documentos legacy (`CHILD_DOC`).
 */
export async function saveZoneRecord(
  existingZone: EnrichedZoneRecord | null,
  input: ZoneUpsertInput
): Promise<Record<string, unknown>> {
  const facilityProfile = FACILITY_TYPES[input.facilityType];
  const resolvedDefaultNfpa: Nfpa99CategoryKey = facilityProfile.requiresNfpa99
    ? input.defaultNfpaCategory === 'NO_APLICA'
      ? facilityProfile.defaultNfpaCategory
      : input.defaultNfpaCategory
    : 'NO_APLICA';

  const cleanName = input.nombre.trim();
  const cleanCode =
    input.codigo.trim().toUpperCase() ||
    `SEDE-${cleanName.slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}`;

  // Separar áreas embebidas vs sub-documentos legacy existentes
  const embeddedAreasToSave: Array<Record<string, unknown>> = [];
  const keptChildDocIds = new Set<string>();

  for (const area of input.areas) {
    if (area.sourceKind === 'CHILD_DOC' && area.childDocId) {
      keptChildDocIds.add(area.childDocId);
      await updateZone(area.childDocId, {
        codigo: area.codigo.trim().toUpperCase(),
        code: area.codigo.trim().toUpperCase(),
        nombre: area.nombre.trim(),
        name: area.nombre.trim(),
        pisoNivel: area.pisoNivel.trim(),
        nfpaCategory: area.nfpaCategory,
        categoriaNFPA99: NFPA99_RISK_CATEGORIES[area.nfpaCategory].legacyLabel,
        criticalSystems: { ...area.criticalSystems },
        gasesMedicinales: area.criticalSystems.gasesMedicinales
          ? area.gasesList.length > 0
            ? area.gasesList
            : ['Oxígeno (O2)', 'Vacío Medicinal (VAC)']
          : [],
        areaM2: area.areaM2,
        responsableArea: area.responsableArea.trim(),
        observaciones: area.observaciones.trim()
      });
    } else {
      embeddedAreasToSave.push(serializeEmbeddedArea(area));
    }
  }

  // Si en edición se quitó un sub-documento hijo legacy, eliminarlo limpiamente
  if (existingZone) {
    for (const prevArea of existingZone.areas) {
      if (
        prevArea.sourceKind === 'CHILD_DOC' &&
        prevArea.childDocId &&
        !keptChildDocIds.has(prevArea.childDocId)
      ) {
        await deleteZone(prevArea.childDocId);
      }
    }
  }

  const basePayload: Record<string, unknown> = {
    ...(existingZone?.rawDoc ?? {}),
    codigo: cleanCode,
    code: cleanCode,
    nombre: cleanName,
    name: cleanName,
    razonSocial: input.clienteRazonSocial.trim() || cleanName,
    clienteNombre: input.clienteRazonSocial.trim() || cleanName,
    rifCliente: input.rifCliente.trim().toUpperCase(),
    facilityType: input.facilityType,
    sectorCliente: facilityProfile.legacySectorLabel,
    categoriaNFPA99: NFPA99_RISK_CATEGORIES[resolvedDefaultNfpa].legacyLabel,
    ciudadEstado: input.ciudadEstado.trim(),
    direccionFiscal: input.direccionFiscal.trim(),
    atencionContacto: input.atencionContacto.trim(),
    cargoContacto: input.cargoContacto.trim(),
    telefonoCliente: input.telefonoCliente.trim(),
    emailCliente: input.emailCliente.trim(),
    centroCostos: input.centroCostos.trim(),
    planAsignado: input.planAsignado.trim(),
    observaciones: input.observaciones.trim(),
    tipo:
      typeof existingZone?.rawDoc?.tipo === 'string' &&
      (existingZone.rawDoc.tipo === 'SEDE' ||
        existingZone.rawDoc.tipo === 'CLIENTE')
        ? existingZone.rawDoc.tipo
        : 'SEDE',
    parentId: null,
    areas: embeddedAreasToSave
  };

  if (existingZone) {
    const updated = await updateZone(existingZone.id, {
      ...basePayload,
      sedeId: existingZone.id
    });
    return (updated ?? basePayload) as Record<string, unknown>;
  }

  const newId = generateCmmsId('sede');
  const created = await createZone({
    ...basePayload,
    id: newId,
    sedeId: newId
  });
  return (created ?? { ...basePayload, id: newId }) as Record<string, unknown>;
}

/**
 * Agrega o actualiza un área puntual desde `ZoneDetailDrawer` / `AreaQuickModal`.
 */
export async function upsertSingleAreaInZone(
  zone: EnrichedZoneRecord,
  areaToSave: CmmsAreaRecord
): Promise<void> {
  if (areaToSave.sourceKind === 'CHILD_DOC' && areaToSave.childDocId) {
    await updateZone(areaToSave.childDocId, {
      codigo: areaToSave.codigo.trim().toUpperCase(),
      code: areaToSave.codigo.trim().toUpperCase(),
      nombre: areaToSave.nombre.trim(),
      name: areaToSave.nombre.trim(),
      pisoNivel: areaToSave.pisoNivel.trim(),
      nfpaCategory: areaToSave.nfpaCategory,
      categoriaNFPA99:
        NFPA99_RISK_CATEGORIES[areaToSave.nfpaCategory].legacyLabel,
      criticalSystems: { ...areaToSave.criticalSystems },
      gasesMedicinales: areaToSave.criticalSystems.gasesMedicinales
        ? areaToSave.gasesList.length > 0
          ? areaToSave.gasesList
          : ['Oxígeno (O2)', 'Vacío Medicinal (VAC)']
        : [],
      areaM2: areaToSave.areaM2,
      responsableArea: areaToSave.responsableArea.trim(),
      observaciones: areaToSave.observaciones.trim()
    });
    return;
  }

  const currentEmbedded = zone.areas.filter(
    (a) => a.sourceKind !== 'CHILD_DOC'
  );
  const exists = currentEmbedded.some((a) => a.id === areaToSave.id);
  const nextEmbedded = exists
    ? currentEmbedded.map((a) =>
        a.id === areaToSave.id
          ? serializeEmbeddedArea(areaToSave)
          : serializeEmbeddedArea(a)
      )
    : [
        ...currentEmbedded.map((a) => serializeEmbeddedArea(a)),
        serializeEmbeddedArea({
          ...areaToSave,
          id: areaToSave.id || generateCmmsId('area'),
          sourceKind: 'EMBEDDED'
        })
      ];

  await updateZone(zone.id, {
    ...zone.rawDoc,
    id: zone.id,
    parentId: null,
    areas: nextEmbedded
  });
}

/**
 * Quita un área individual de una sede desde `ZoneDetailDrawer`.
 */
export async function removeSingleAreaFromZone(
  zone: EnrichedZoneRecord,
  areaToRemove: CmmsAreaRecord,
  auditContext?: {
    usuarioActivo?: Record<string, unknown> | null;
    registrarAuditoria?: ((payload: Record<string, unknown>) => Promise<unknown>) | null;
  }
): Promise<void> {
  if (areaToRemove.sourceKind === 'CHILD_DOC' && areaToRemove.childDocId) {
    await deleteZone(areaToRemove.childDocId);
  } else {
    const remainingEmbedded = zone.areas
      .filter((a) => a.sourceKind !== 'CHILD_DOC' && a.id !== areaToRemove.id)
      .map((a) => serializeEmbeddedArea(a));

    await updateZone(zone.id, {
      ...zone.rawDoc,
      id: zone.id,
      parentId: null,
      areas: remainingEmbedded
    });
  }

  const auditFn: (payload: Record<string, unknown>) => Promise<unknown> =
    auditContext?.registrarAuditoria ||
    (typeof window !== 'undefined'
      ? (
          window as unknown as {
            registrarAuditoriaIGC?: (
              p: Record<string, unknown>
            ) => Promise<unknown>;
          }
        ).registrarAuditoriaIGC
      : undefined) ||
    (registrarAuditoriaBorrado as unknown as (
      p: Record<string, unknown>
    ) => Promise<unknown>);

  await auditFn({
    modulo: 'Clientes, Sedes y Áreas (MOD_2)',
    tipoRegistro: 'Área Interna / Espacio Técnico',
    codigo: areaToRemove.codigo || 'S/C',
    nombre: `${areaToRemove.nombre} (${zone.nombre})`,
    detalle: `Área retirada de sede ${zone.codigo} (${zone.nombre}). Clasificación: ${areaToRemove.nfpaCategory}.`,
    usuario: auditContext?.usuarioActivo ?? null
  }).catch(() => null);
}

/**
 * Elimina una sede completa en cascada (`assetsService.deleteZone`) y registra
 * la trazabilidad forense en `igc_audit_logs`.
 */
export async function deleteZoneWithAudit(
  zone: EnrichedZoneRecord,
  auditContext?: {
    usuarioActivo?: Record<string, unknown> | null;
    registrarAuditoria?: ((payload: Record<string, unknown>) => Promise<unknown>) | null;
  }
): Promise<void> {
  await deleteZone(zone.id);

  const auditFn: (payload: Record<string, unknown>) => Promise<unknown> =
    auditContext?.registrarAuditoria ||
    (typeof window !== 'undefined'
      ? (
          window as unknown as {
            registrarAuditoriaIGC?: (
              p: Record<string, unknown>
            ) => Promise<unknown>;
          }
        ).registrarAuditoriaIGC
      : undefined) ||
    (registrarAuditoriaBorrado as unknown as (
      p: Record<string, unknown>
    ) => Promise<unknown>);

  await auditFn({
    modulo: 'Clientes, Sedes y Áreas (MOD_2)',
    tipoRegistro: 'Cliente / Sede Principal',
    codigo: zone.codigo || 'S/C',
    nombre: zone.nombre,
    detalle: `Eliminación de sede ${zone.nombre} (RIF: ${
      zone.rifCliente || 'S/R'
    }) con ${zone.areasCount} áreas registradas, ${
      zone.equipmentCount
    } equipos asociados y ${zone.openWorkOrdersCount} OTs abiertas.`,
    usuario: auditContext?.usuarioActivo ?? null
  }).catch(() => null);
}

/**
 * Notifica al Shell global (`src/App.jsx`) para refrescar al instante el selector `Sede:`.
 */
export async function notifyGlobalZonesChanged(callbacks?: {
  onSedesChange?: (() => Promise<unknown> | unknown) | null;
  recargarSedesGlobales?: (() => Promise<unknown> | unknown) | null;
}): Promise<void> {
  try {
    if (typeof callbacks?.onSedesChange === 'function') {
      await callbacks.onSedesChange();
    } else if (typeof callbacks?.recargarSedesGlobales === 'function') {
      await callbacks.recargarSedesGlobales();
    }
  } catch {
    // No interrumpir flujo UI si el callback externo falla
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('igc-zones-updated'));
  }
}
