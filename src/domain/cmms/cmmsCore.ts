/**
 * Fundación pura del dominio CMMS (Infraestructura, Sedes, Áreas y NFPA 99).
 * Regla de arquitectura: Cero dependencias de React, Firebase o almacenamiento navegador.
 */

export type CmmsBadgeVariant =
  | 'neutral'
  | 'indigo'
  | 'sky'
  | 'success'
  | 'warning'
  | 'danger';

export type Nfpa99CategoryKey =
  | 'CAT_1'
  | 'CAT_2'
  | 'CAT_3'
  | 'CAT_4'
  | 'NO_APLICA';

export interface Nfpa99CategoryMeta {
  key: Nfpa99CategoryKey;
  shortLabel: string;
  label: string;
  legacyLabel: string;
  description: string;
  badgeVariant: CmmsBadgeVariant;
  isCritical: boolean;
}

export const CANONICAL_NFPA99_KEYS: readonly Nfpa99CategoryKey[] = [
  'CAT_1',
  'CAT_2',
  'CAT_3',
  'CAT_4',
  'NO_APLICA'
] as const;

export const NFPA99_RISK_CATEGORIES: Record<
  Nfpa99CategoryKey,
  Nfpa99CategoryMeta
> = {
  CAT_1: {
    key: 'CAT_1',
    shortLabel: 'NFPA 99 · Cat. 1',
    label: 'Categoría 1 · Crítico / Soporte de vida',
    legacyLabel:
      'Cat. 1 - Cuidados Críticos (Falla causa lesión grave/muerte)',
    description:
      'La falla de sistemas o equipos puede causar lesiones graves o muerte a pacientes o personal (Quirófanos, UCI, Central de Gases).',
    badgeVariant: 'danger',
    isCritical: true
  },
  CAT_2: {
    key: 'CAT_2',
    shortLabel: 'NFPA 99 · Cat. 2',
    label: 'Categoría 2 · Mayor / Atención aguda',
    legacyLabel: 'Cat. 2 - Cuidados Generales (Falla causa lesión menor)',
    description:
      'La falla de sistemas puede causar lesiones menores a pacientes o personal (Emergencia, Recuperación, Hospitalización aguda).',
    badgeVariant: 'warning',
    isCritical: true
  },
  CAT_3: {
    key: 'CAT_3',
    shortLabel: 'NFPA 99 · Cat. 3',
    label: 'Categoría 3 · Básico / Consulta general',
    legacyLabel: 'Cat. 3 - Cuidados Básicos (Sin riesgo físico directo)',
    description:
      'La falla no causa lesiones físicas pero interrumpe el confort o atención ambulatoria (Consultorios, Toma de muestras).',
    badgeVariant: 'sky',
    isCritical: false
  },
  CAT_4: {
    key: 'CAT_4',
    shortLabel: 'NFPA 99 · Cat. 4',
    label: 'Categoría 4 · Apoyo / Administrativo-Técnico',
    legacyLabel:
      'Cat. 4 - Soporte / Áreas Técnicas (Sin impacto a pacientes)',
    description:
      'Espacios técnicos, plantas de servicios u oficinas sin impacto directo en soporte a pacientes (Cuartos HVAC, Subestación, Almacén).',
    badgeVariant: 'neutral',
    isCritical: false
  },
  NO_APLICA: {
    key: 'NO_APLICA',
    shortLabel: 'No aplica',
    label: 'No aplica · Industrial / Comercial',
    legacyLabel: 'No Aplica (Sede Corporativa / Industrial)',
    description:
      'Instalación industrial, planta, edificio corporativo o comercio fuera del alcance clínico hospitalario NFPA 99.',
    badgeVariant: 'neutral',
    isCritical: false
  }
};

export type DifferentialPressureMode =
  | 'POSITIVA'
  | 'NEGATIVA'
  | 'NEUTRA'
  | 'NO_APLICA';

export interface CmmsCriticalSystems {
  gasesMedicinales: boolean;
  hvacCritico: boolean;
  energiaRespaldo: boolean;
  presionDiferencial: DifferentialPressureMode;
}

export interface CmmsAreaTemplate {
  codigoSuffix: string;
  nombre: string;
  pisoNivel: string;
  tipoEspacio: string;
  nfpaCategory: Nfpa99CategoryKey;
  criticalSystems: CmmsCriticalSystems;
  gasesList: string[];
  observaciones: string;
}

export type FacilityTypeKey =
  | 'HOSPITAL_CLINICA'
  | 'LABORATORIO_DIAGNOSTICO'
  | 'INDUSTRIA_PLANTA'
  | 'COMERCIO_CORPORATIVO';

export interface FacilityTypeProfile {
  key: FacilityTypeKey;
  label: string;
  shortLabel: string;
  description: string;
  legacySectorLabel: string;
  requiresNfpa99: boolean;
  defaultNfpaCategory: Nfpa99CategoryKey;
  badgeVariant: CmmsBadgeVariant;
  suggestedAreas: readonly CmmsAreaTemplate[];
}

export const CANONICAL_FACILITY_TYPES: readonly FacilityTypeKey[] = [
  'HOSPITAL_CLINICA',
  'LABORATORIO_DIAGNOSTICO',
  'INDUSTRIA_PLANTA',
  'COMERCIO_CORPORATIVO'
] as const;

export const FACILITY_TYPES: Record<FacilityTypeKey, FacilityTypeProfile> = {
  HOSPITAL_CLINICA: {
    key: 'HOSPITAL_CLINICA',
    label: 'Hospital / Clínica',
    shortLabel: 'Hospital / Clínica',
    description:
      'Infraestructura médico-asistencial con áreas críticas NFPA 99, gases medicinales, quirófanos y climatización hospitalaria.',
    legacySectorLabel: 'Clínico / Hospitalario (NFPA 99)',
    requiresNfpa99: true,
    defaultNfpaCategory: 'CAT_2',
    badgeVariant: 'indigo',
    suggestedAreas: [
      {
        codigoSuffix: 'QX-01',
        nombre: 'Quirófanos y Área Quirúrgica',
        pisoNivel: 'Piso 2',
        tipoEspacio: 'AREA_CLINICA',
        nfpaCategory: 'CAT_1',
        criticalSystems: {
          gasesMedicinales: true,
          hvacCritico: true,
          energiaRespaldo: true,
          presionDiferencial: 'POSITIVA'
        },
        gasesList: [
          'Oxígeno (O2)',
          'Vacío Medicinal (VAC)',
          'Aire Medicinal'
        ],
        observaciones: 'Filtración HEPA, tablero aislado y respaldo UPS.'
      },
      {
        codigoSuffix: 'UCI-01',
        nombre: 'Unidad de Cuidados Intensivos (UCI)',
        pisoNivel: 'Piso 2',
        tipoEspacio: 'AREA_CLINICA',
        nfpaCategory: 'CAT_1',
        criticalSystems: {
          gasesMedicinales: true,
          hvacCritico: true,
          energiaRespaldo: true,
          presionDiferencial: 'POSITIVA'
        },
        gasesList: [
          'Oxígeno (O2)',
          'Vacío Medicinal (VAC)',
          'Aire Medicinal'
        ],
        observaciones: 'Monitoreo continuo y soporte vital.'
      },
      {
        codigoSuffix: 'EMG-01',
        nombre: 'Emergencia y Trauma Shock',
        pisoNivel: 'Planta Baja',
        tipoEspacio: 'AREA_CLINICA',
        nfpaCategory: 'CAT_2',
        criticalSystems: {
          gasesMedicinales: true,
          hvacCritico: true,
          energiaRespaldo: true,
          presionDiferencial: 'NEUTRA'
        },
        gasesList: ['Oxígeno (O2)', 'Vacío Medicinal (VAC)'],
        observaciones: 'Atención aguda 24/7.'
      },
      {
        codigoSuffix: 'CGM-01',
        nombre: 'Central de Gases Medicinales y Vacío',
        pisoNivel: 'Nivel Servicios',
        tipoEspacio: 'SALA_TECNICA',
        nfpaCategory: 'CAT_1',
        criticalSystems: {
          gasesMedicinales: true,
          hvacCritico: false,
          energiaRespaldo: true,
          presionDiferencial: 'NO_APLICA'
        },
        gasesList: [
          'Oxígeno (O2)',
          'Vacío Medicinal (VAC)',
          'Aire Medicinal'
        ],
        observaciones: 'Manifolds automáticos, bombas de vacío y compresores.'
      },
      {
        codigoSuffix: 'HVAC-01',
        nombre: 'Sala de Máquinas HVAC y Chillers',
        pisoNivel: 'Azotea / Nivel Técnico',
        tipoEspacio: 'SALA_TECNICA',
        nfpaCategory: 'CAT_4',
        criticalSystems: {
          gasesMedicinales: false,
          hvacCritico: true,
          energiaRespaldo: true,
          presionDiferencial: 'NO_APLICA'
        },
        gasesList: [],
        observaciones: 'Chillers, UMAs hospitalarias y bombas de agua helada.'
      }
    ]
  },
  LABORATORIO_DIAGNOSTICO: {
    key: 'LABORATORIO_DIAGNOSTICO',
    label: 'Laboratorio / Diagnóstico',
    shortLabel: 'Laboratorio',
    description:
      'Centros de imagenología, bioanálisis y diagnóstico especializado con control ambiental y cadena de frío.',
    legacySectorLabel: 'Laboratorio / Centro Diagnóstico',
    requiresNfpa99: true,
    defaultNfpaCategory: 'CAT_3',
    badgeVariant: 'sky',
    suggestedAreas: [
      {
        codigoSuffix: 'IMG-01',
        nombre: 'Sala de Imagenología / Tomografía',
        pisoNivel: 'Planta Baja',
        tipoEspacio: 'AREA_CLINICA',
        nfpaCategory: 'CAT_2',
        criticalSystems: {
          gasesMedicinales: false,
          hvacCritico: true,
          energiaRespaldo: true,
          presionDiferencial: 'NEUTRA'
        },
        gasesList: [],
        observaciones: 'Climatización de precisión 20-22°C y UPS dedicado.'
      },
      {
        codigoSuffix: 'BIO-01',
        nombre: 'Área de Procesamiento y Bioseguridad',
        pisoNivel: 'Piso 1',
        tipoEspacio: 'AREA_CLINICA',
        nfpaCategory: 'CAT_2',
        criticalSystems: {
          gasesMedicinales: false,
          hvacCritico: true,
          energiaRespaldo: true,
          presionDiferencial: 'NEGATIVA'
        },
        gasesList: [],
        observaciones: 'Cabinas de bioseguridad y cadena de frío.'
      },
      {
        codigoSuffix: 'TOM-01',
        nombre: 'Toma de Muestras y Consulta',
        pisoNivel: 'Planta Baja',
        tipoEspacio: 'CONSULTORIO',
        nfpaCategory: 'CAT_3',
        criticalSystems: {
          gasesMedicinales: false,
          hvacCritico: false,
          energiaRespaldo: false,
          presionDiferencial: 'NEUTRA'
        },
        gasesList: [],
        observaciones: 'Atención ambulatoria de pacientes.'
      },
      {
        codigoSuffix: 'UPS-01',
        nombre: 'Cuarto Eléctrico, UPS y Planta',
        pisoNivel: 'Nivel Técnico',
        tipoEspacio: 'SALA_TECNICA',
        nfpaCategory: 'CAT_4',
        criticalSystems: {
          gasesMedicinales: false,
          hvacCritico: true,
          energiaRespaldo: true,
          presionDiferencial: 'NO_APLICA'
        },
        gasesList: [],
        observaciones: 'Respaldo energético para analizadores e imagenología.'
      }
    ]
  },
  INDUSTRIA_PLANTA: {
    key: 'INDUSTRIA_PLANTA',
    label: 'Industria / Planta',
    shortLabel: 'Industria / Planta',
    description:
      'Plantas de manufactura, agroindustria, alimentos o farmacéutica con líneas operativas y servicios industriales.',
    legacySectorLabel: 'Industrial / Manufactura',
    requiresNfpa99: false,
    defaultNfpaCategory: 'NO_APLICA',
    badgeVariant: 'warning',
    suggestedAreas: [
      {
        codigoSuffix: 'PROD-01',
        nombre: 'Nave Principal de Producción',
        pisoNivel: 'Planta Industrial',
        tipoEspacio: 'PLANTA_INDUSTRIAL',
        nfpaCategory: 'NO_APLICA',
        criticalSystems: {
          gasesMedicinales: false,
          hvacCritico: false,
          energiaRespaldo: true,
          presionDiferencial: 'NO_APLICA'
        },
        gasesList: [],
        observaciones: 'Líneas principales de proceso y empaque.'
      },
      {
        codigoSuffix: 'COMP-01',
        nombre: 'Sala de Compresores, Vapor y Frío Industrial',
        pisoNivel: 'Servicios Industriales',
        tipoEspacio: 'SALA_TECNICA',
        nfpaCategory: 'NO_APLICA',
        criticalSystems: {
          gasesMedicinales: false,
          hvacCritico: true,
          energiaRespaldo: true,
          presionDiferencial: 'NO_APLICA'
        },
        gasesList: [],
        observaciones: 'Aire comprimido, chillers de proceso y calderas.'
      },
      {
        codigoSuffix: 'SUB-01',
        nombre: 'Subestación Eléctrica y Generadores',
        pisoNivel: 'Patio Técnico',
        tipoEspacio: 'SALA_TECNICA',
        nfpaCategory: 'NO_APLICA',
        criticalSystems: {
          gasesMedicinales: false,
          hvacCritico: false,
          energiaRespaldo: true,
          presionDiferencial: 'NO_APLICA'
        },
        gasesList: [],
        observaciones: 'Transformadores, ATS y bancos de condensadores.'
      },
      {
        codigoSuffix: 'ALM-01',
        nombre: 'Almacén Logístico y Despacho',
        pisoNivel: 'Galpón Logístico',
        tipoEspacio: 'ALMACEN',
        nfpaCategory: 'NO_APLICA',
        criticalSystems: {
          gasesMedicinales: false,
          hvacCritico: false,
          energiaRespaldo: false,
          presionDiferencial: 'NO_APLICA'
        },
        gasesList: [],
        observaciones: 'Recepción de insumos y producto terminado.'
      }
    ]
  },
  COMERCIO_CORPORATIVO: {
    key: 'COMERCIO_CORPORATIVO',
    label: 'Comercio / Edificio',
    shortLabel: 'Comercio / Edificio',
    description:
      'Torres corporativas, centros comerciales, hoteles, banca o condominios con HVAC, plantas eléctricas e hidroneumáticos.',
    legacySectorLabel: 'Comercial / Corporativo / Condominio',
    requiresNfpa99: false,
    defaultNfpaCategory: 'NO_APLICA',
    badgeVariant: 'neutral',
    suggestedAreas: [
      {
        codigoSuffix: 'OFI-01',
        nombre: 'Lobby y Pisos Corporativos / Comerciales',
        pisoNivel: 'Planta Baja / Pisos',
        tipoEspacio: 'OFICINA',
        nfpaCategory: 'NO_APLICA',
        criticalSystems: {
          gasesMedicinales: false,
          hvacCritico: false,
          energiaRespaldo: false,
          presionDiferencial: 'NO_APLICA'
        },
        gasesList: [],
        observaciones: 'Áreas de atención comercial y oficinas.'
      },
      {
        codigoSuffix: 'CLIM-01',
        nombre: 'Cuarto de Climatización Central / UMAs',
        pisoNivel: 'Azotea / Nivel Técnico',
        tipoEspacio: 'SALA_TECNICA',
        nfpaCategory: 'NO_APLICA',
        criticalSystems: {
          gasesMedicinales: false,
          hvacCritico: true,
          energiaRespaldo: false,
          presionDiferencial: 'NO_APLICA'
        },
        gasesList: [],
        observaciones: 'Unidades condensadoras, VRF o chillers de confort.'
      },
      {
        codigoSuffix: 'GEN-01',
        nombre: 'Planta Eléctrica de Emergencia y Tableros',
        pisoNivel: 'Sótano Técnico',
        tipoEspacio: 'SALA_TECNICA',
        nfpaCategory: 'NO_APLICA',
        criticalSystems: {
          gasesMedicinales: false,
          hvacCritico: false,
          energiaRespaldo: true,
          presionDiferencial: 'NO_APLICA'
        },
        gasesList: [],
        observaciones: 'Grupo electrógeno, transferencia ATS y distribución.'
      },
      {
        codigoSuffix: 'HID-01',
        nombre: 'Sistema Hidroneumático y Contra Incendios',
        pisoNivel: 'Sótano Técnico',
        tipoEspacio: 'SALA_TECNICA',
        nfpaCategory: 'NO_APLICA',
        criticalSystems: {
          gasesMedicinales: false,
          hvacCritico: false,
          energiaRespaldo: true,
          presionDiferencial: 'NO_APLICA'
        },
        gasesList: [],
        observaciones: 'Bombas de agua potable y red húmeda contra incendios.'
      }
    ]
  }
};

export interface CmmsAreaRecord {
  id: string;
  codigo: string;
  nombre: string;
  pisoNivel: string;
  tipoEspacio: string;
  nfpaCategory: Nfpa99CategoryKey;
  criticalSystems: CmmsCriticalSystems;
  gasesList: string[];
  areaM2: number;
  responsableArea: string;
  observaciones: string;
  sourceKind: 'EMBEDDED' | 'CHILD_DOC';
  childDocId?: string;
}

export interface NormalizedSedeReference {
  sedeId: string | null;
  sedeNombre: string;
  isLegacyOrUnassigned: boolean;
}

const UNASSIGNED_SEDE_TOKENS = new Set([
  '',
  'TODAS',
  'GLOBAL',
  'ALL',
  'NONE',
  'NULL',
  'UNDEFINED',
  'SIN_SEDE',
  'SIN-SEDE',
  'SEDE-GENERAL',
  'SEDE_GENERAL'
]);

/**
 * Genera un identificador criptográficamente seguro sin usar `Math.random()`.
 */
export function generateCmmsId(prefix = 'cmms'): string {
  const cleanPrefix = String(prefix || 'cmms')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '') || 'cmms';

  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return `${cleanPrefix}-${cryptoObj.randomUUID()}`;
  }
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    cryptoObj.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(
      ''
    );
    return `${cleanPrefix}-${hex}`;
  }
  return `${cleanPrefix}-${Date.now().toString(36)}`;
}

/**
 * Resuelve cualquier valor canónico o texto legacy de NFPA 99 hacia `Nfpa99CategoryKey`.
 */
export function resolveNfpa99Category(
  rawValue?: unknown,
  fallback: Nfpa99CategoryKey = 'NO_APLICA'
): Nfpa99CategoryKey {
  if (rawValue === null || rawValue === undefined) return fallback;
  const raw = String(rawValue).trim();
  if (!raw) return fallback;

  const upper = raw.toUpperCase();
  if (
    upper === 'CAT_1' ||
    upper === 'CAT1' ||
    upper === '1' ||
    /^CAT(?:EGOR[IÍ]A)?\.?\s*1\b/i.test(raw) ||
    upper.includes('CAT. 1') ||
    upper.includes('CUIDADOS CRÍTICOS') ||
    upper.includes('CUIDADOS CRITICOS') ||
    upper.includes('SOPORTE DE VIDA')
  ) {
    return 'CAT_1';
  }
  if (
    upper === 'CAT_2' ||
    upper === 'CAT2' ||
    upper === '2' ||
    /^CAT(?:EGOR[IÍ]A)?\.?\s*2\b/i.test(raw) ||
    upper.includes('CAT. 2')
  ) {
    return 'CAT_2';
  }
  if (
    upper === 'CAT_3' ||
    upper === 'CAT3' ||
    upper === '3' ||
    /^CAT(?:EGOR[IÍ]A)?\.?\s*3\b/i.test(raw) ||
    upper.includes('CAT. 3')
  ) {
    return 'CAT_3';
  }
  if (
    upper === 'CAT_4' ||
    upper === 'CAT4' ||
    upper === '4' ||
    /^CAT(?:EGOR[IÍ]A)?\.?\s*4\b/i.test(raw) ||
    upper.includes('CAT. 4')
  ) {
    return 'CAT_4';
  }
  if (
    upper === 'NO_APLICA' ||
    upper === 'N/A' ||
    upper === 'NA' ||
    upper.includes('NO APLICA')
  ) {
    return 'NO_APLICA';
  }

  return fallback;
}

export function isCriticalNfpa99Category(value?: unknown): boolean {
  const key = resolveNfpa99Category(value, 'NO_APLICA');
  return NFPA99_RISK_CATEGORIES[key].isCritical;
}

/**
 * Infiere el perfil adaptativo de infraestructura tolerando documentos legacy de `zones`.
 */
export function resolveFacilityType(
  zone?: Record<string, unknown> | null
): FacilityTypeKey {
  if (!zone || typeof zone !== 'object') return 'COMERCIO_CORPORATIVO';

  const explicit = String(
    zone.facilityType ?? zone.tipoInfraestructura ?? ''
  )
    .trim()
    .toUpperCase();
  if (
    explicit === 'HOSPITAL_CLINICA' ||
    explicit === 'LABORATORIO_DIAGNOSTICO' ||
    explicit === 'INDUSTRIA_PLANTA' ||
    explicit === 'COMERCIO_CORPORATIVO'
  ) {
    return explicit;
  }

  const sectorText = [
    zone.sectorCliente,
    zone.tipoSede,
    zone.sector,
    zone.nombre,
    zone.name
  ]
    .filter((v) => typeof v === 'string' && v.trim() !== '')
    .join(' ')
    .toLowerCase();

  if (
    sectorText.includes('laboratorio') ||
    sectorText.includes('diagnós') ||
    sectorText.includes('diagnos') ||
    sectorText.includes('imagenolog') ||
    sectorText.includes('bioanálisis') ||
    sectorText.includes('bioanalisis')
  ) {
    return 'LABORATORIO_DIAGNOSTICO';
  }

  if (
    sectorText.includes('industr') ||
    sectorText.includes('manufactur') ||
    sectorText.includes('fábrica') ||
    sectorText.includes('fabrica') ||
    sectorText.includes('agroindustr') ||
    sectorText.includes('planta ')
  ) {
    return 'INDUSTRIA_PLANTA';
  }

  if (
    sectorText.includes('clínic') ||
    sectorText.includes('clinic') ||
    sectorText.includes('hospital') ||
    sectorText.includes('médic') ||
    sectorText.includes('medic') ||
    sectorText.includes('salud') ||
    sectorText.includes('sanatori') ||
    sectorText.includes('quirúrg') ||
    sectorText.includes('nfpa')
  ) {
    return 'HOSPITAL_CLINICA';
  }

  if (
    sectorText.includes('comerc') ||
    sectorText.includes('corporat') ||
    sectorText.includes('edificio') ||
    sectorText.includes('condominio') ||
    sectorText.includes('torre') ||
    sectorText.includes('hotel') ||
    sectorText.includes('banc')
  ) {
    return 'COMERCIO_CORPORATIVO';
  }

  const nfpaFromDoc = resolveNfpa99Category(zone.categoriaNFPA99, 'NO_APLICA');
  if (nfpaFromDoc !== 'NO_APLICA') {
    return 'HOSPITAL_CLINICA';
  }

  return 'COMERCIO_CORPORATIVO';
}

/**
 * Determina si un nodo de `zones` es una Sede/Cliente raíz (alineado con `cargarSedesGlobales` en `App.jsx`).
 */
export function isRootZoneNode(
  zone?: Record<string, unknown> | null
): boolean {
  if (!zone || typeof zone !== 'object') return false;
  const parentId =
    typeof zone.parentId === 'string' ? zone.parentId.trim() : '';
  const tipo =
    typeof zone.tipo === 'string' ? zone.tipo.trim().toUpperCase() : '';

  return (
    !parentId ||
    parentId.toUpperCase() === 'ROOT' ||
    tipo === 'SEDE' ||
    tipo === 'CLIENTE'
  );
}

function toZonesLookupMap(
  zonesById?:
    | Map<string, Record<string, unknown>>
    | Record<string, Record<string, unknown>>
    | Array<Record<string, unknown>>
    | null
): Map<string, Record<string, unknown>> {
  if (!zonesById) return new Map();
  if (zonesById instanceof Map) return zonesById;
  const map = new Map<string, Record<string, unknown>>();
  if (Array.isArray(zonesById)) {
    for (const item of zonesById) {
      if (item && typeof item === 'object') {
        const id = String(item.id ?? item._firestoreId ?? '').trim();
        if (id) map.set(id, item);
      }
    }
    return map;
  }
  for (const [key, val] of Object.entries(zonesById)) {
    if (val && typeof val === 'object') {
      map.set(key, val);
    }
  }
  return map;
}

function resolveRootZoneFromId(
  candidateId: string,
  lookup: Map<string, Record<string, unknown>>
): Record<string, unknown> | null {
  let current = lookup.get(candidateId) ?? null;
  if (!current) return null;

  const visited = new Set<string>();
  let hops = 0;

  while (current && hops < 12) {
    const curId = String(current.id ?? current._firestoreId ?? '').trim();
    if (curId) visited.add(curId);

    if (isRootZoneNode(current)) {
      return current;
    }

    const parentId =
      typeof current.parentId === 'string' ? current.parentId.trim() : '';
    const rootSedeId =
      typeof current.sedeId === 'string' ? current.sedeId.trim() : '';

    const nextId =
      parentId && parentId.toUpperCase() !== 'ROOT' && !visited.has(parentId)
        ? parentId
        : rootSedeId && !visited.has(rootSedeId)
        ? rootSedeId
        : '';

    if (!nextId) break;
    const parentNode = lookup.get(nextId);
    if (!parentNode) break;
    current = parentNode;
    hops += 1;
  }

  return current;
}

/**
 * Normaliza de forma determinista la referencia de sede de cualquier documento
 * (`equipment`, `workOrders`, `preventivePlans`, `helpdeskTickets` o sub-áreas),
 * tolerando campos legacy (`sedeId`, `zonaId`, `zoneId`, `clienteSedeId`, vacíos o `'sede-general'`).
 */
export function normalizeSedeReference(
  record?: Record<string, unknown> | null,
  zonesById?:
    | Map<string, Record<string, unknown>>
    | Record<string, Record<string, unknown>>
    | Array<Record<string, unknown>>
    | null
): NormalizedSedeReference {
  if (!record || typeof record !== 'object') {
    return {
      sedeId: null,
      sedeNombre: 'Sin sede asignada',
      isLegacyOrUnassigned: true
    };
  }

  const lookup = toZonesLookupMap(zonesById);

  const rawCandidates = [
    record.sedeId,
    record.rootSedeId,
    record.clienteSedeId,
    record.zonaId,
    record.zoneId,
    record.ubicacionId,
    record.parentId
  ];

  let chosenCandidate = '';
  for (const cand of rawCandidates) {
    if (typeof cand !== 'string' && typeof cand !== 'number') continue;
    const trimmed = String(cand).trim();
    if (!trimmed) continue;
    if (UNASSIGNED_SEDE_TOKENS.has(trimmed.toUpperCase())) continue;

    // Si existe directamente en el catálogo de zonas, priorizarlo de inmediato
    if (lookup.has(trimmed)) {
      chosenCandidate = trimmed;
      break;
    }
    if (!chosenCandidate) {
      chosenCandidate = trimmed;
    }
  }

  if (!chosenCandidate) {
    return {
      sedeId: null,
      sedeNombre: 'Sin sede asignada',
      isLegacyOrUnassigned: true
    };
  }

  const resolvedZone = resolveRootZoneFromId(chosenCandidate, lookup);
  if (resolvedZone) {
    const canonicalId = String(
      resolvedZone.id ?? resolvedZone._firestoreId ?? chosenCandidate
    ).trim();
    const canonicalName = String(
      resolvedZone.nombre ??
        resolvedZone.name ??
        record.sedeNombre ??
        canonicalId
    ).trim();

    return {
      sedeId: canonicalId,
      sedeNombre: canonicalName || canonicalId,
      isLegacyOrUnassigned: false
    };
  }

  const fallbackRecordName = [
    record.sedeNombre,
    record.clienteNombre,
    record.zonaNombre
  ].find((v) => typeof v === 'string' && v.trim() !== '') as
    | string
    | undefined;

  return {
    sedeId: chosenCandidate,
    sedeNombre: fallbackRecordName?.trim() || chosenCandidate,
    isLegacyOrUnassigned: true
  };
}

function resolveDifferentialPressure(
  rawSystems?: unknown,
  legacyPresionSala?: unknown
): DifferentialPressureMode {
  if (
    rawSystems &&
    typeof rawSystems === 'object' &&
    'presionDiferencial' in rawSystems
  ) {
    const val = String(
      (rawSystems as Record<string, unknown>).presionDiferencial ?? ''
    )
      .trim()
      .toUpperCase();
    if (
      val === 'POSITIVA' ||
      val === 'NEGATIVA' ||
      val === 'NEUTRA' ||
      val === 'NO_APLICA'
    ) {
      return val;
    }
  }

  const legacy = String(legacyPresionSala ?? '').toLowerCase();
  if (legacy.includes('positiv')) return 'POSITIVA';
  if (legacy.includes('negativ')) return 'NEGATIVA';
  if (legacy.includes('neutr')) return 'NEUTRA';
  return 'NO_APLICA';
}

function normalizeAreaItem(
  raw: Record<string, unknown>,
  index: number,
  sedeCode: string,
  defaultNfpa: Nfpa99CategoryKey,
  sourceKind: 'EMBEDDED' | 'CHILD_DOC'
): CmmsAreaRecord {
  const id =
    String(raw.id ?? raw.areaId ?? raw._firestoreId ?? '').trim() ||
    `${sedeCode || 'SEDE'}-AREA-${String(index + 1).padStart(2, '0')}`;

  const codigo =
    String(raw.codigo ?? raw.code ?? '').trim() ||
    `${sedeCode || 'LOC'}-${String(index + 1).padStart(2, '0')}`;

  const nombre =
    String(raw.nombre ?? raw.name ?? raw.titulo ?? '').trim() ||
    `Área ${index + 1}`;

  const pisoNivel = String(
    raw.pisoNivel ?? raw.piso ?? raw.nivel ?? raw.ubicacion ?? ''
  ).trim();

  const tipoEspacio =
    String(raw.tipoEspacio ?? raw.tipo ?? 'AREA_TECNICA')
      .trim()
      .toUpperCase() || 'AREA_TECNICA';

  const nfpaCategory = resolveNfpa99Category(
    raw.nfpaCategory ?? raw.categoriaNFPA99 ?? raw.riesgoNfpa99,
    defaultNfpa
  );

  const gasesList = Array.isArray(raw.gasesList)
    ? raw.gasesList.map((g) => String(g).trim()).filter(Boolean)
    : Array.isArray(raw.gasesMedicinales)
    ? raw.gasesMedicinales.map((g) => String(g).trim()).filter(Boolean)
    : [];

  const rawSystems =
    raw.criticalSystems && typeof raw.criticalSystems === 'object'
      ? (raw.criticalSystems as Record<string, unknown>)
      : null;

  const presionDiferencial = resolveDifferentialPressure(
    rawSystems,
    raw.presionSala ?? raw.presionDiferencial
  );

  const gasesMedicinales =
    typeof rawSystems?.gasesMedicinales === 'boolean'
      ? rawSystems.gasesMedicinales
      : typeof raw.tieneGasesMedicinales === 'boolean'
      ? raw.tieneGasesMedicinales
      : gasesList.length > 0;

  const hvacCritico =
    typeof rawSystems?.hvacCritico === 'boolean'
      ? rawSystems.hvacCritico
      : typeof raw.hvacCritico === 'boolean'
      ? raw.hvacCritico
      : presionDiferencial === 'POSITIVA' || presionDiferencial === 'NEGATIVA';

  const energiaRespaldo =
    typeof rawSystems?.energiaRespaldo === 'boolean'
      ? rawSystems.energiaRespaldo
      : typeof raw.energiaRespaldo === 'boolean'
      ? raw.energiaRespaldo
      : nfpaCategory === 'CAT_1' || nfpaCategory === 'CAT_2';

  const parsedAreaM2 = Number(raw.areaM2 ?? 0);
  const areaM2 =
    Number.isFinite(parsedAreaM2) && parsedAreaM2 >= 0 ? parsedAreaM2 : 0;

  const responsableArea = String(
    raw.responsableArea ?? raw.responsable ?? ''
  ).trim();
  const observaciones = String(
    raw.observaciones ?? raw.notas ?? raw.descripcion ?? ''
  ).trim();

  return {
    id,
    codigo,
    nombre,
    pisoNivel,
    tipoEspacio,
    nfpaCategory,
    criticalSystems: {
      gasesMedicinales,
      hvacCritico,
      energiaRespaldo,
      presionDiferencial
    },
    gasesList,
    areaM2,
    responsableArea,
    observaciones,
    sourceKind,
    ...(sourceKind === 'CHILD_DOC' ? { childDocId: id } : {})
  };
}

/**
 * Adaptador tolerante que extrae la lista tipada de áreas/pisos/espacios
 * de un documento `zones` (tanto arrays embebidos `areas`/`pisos`/`espacios`/`niveles`
 * como sub-documentos jerárquicos legacy con `parentId`/`sedeId`), sin perder información.
 */
export function extractAreasFromZone(
  zone?: Record<string, unknown> | null,
  allZones?: Array<Record<string, unknown>> | null
): CmmsAreaRecord[] {
  if (!zone || typeof zone !== 'object') return [];

  const zoneId = String(zone.id ?? zone._firestoreId ?? '').trim();
  const zoneCode = String(zone.codigo ?? zone.code ?? 'SEDE')
    .trim()
    .toUpperCase();
  const facilityType = resolveFacilityType(zone);
  const defaultNfpa = FACILITY_TYPES[facilityType].requiresNfpa99
    ? resolveNfpa99Category(zone.categoriaNFPA99, 'CAT_4')
    : 'NO_APLICA';

  const results: CmmsAreaRecord[] = [];
  const seenIds = new Set<string>();

  const embeddedCandidates = [
    zone.areas,
    zone.espacios,
    zone.pisos,
    zone.niveles,
    zone.subAreas,
    zone.children
  ];

  for (const list of embeddedCandidates) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const normalized = normalizeAreaItem(
        item as Record<string, unknown>,
        results.length,
        zoneCode,
        defaultNfpa,
        'EMBEDDED'
      );
      if (!seenIds.has(normalized.id)) {
        seenIds.add(normalized.id);
        results.push(normalized);
      }
    }
  }

  if (zoneId && Array.isArray(allZones) && allZones.length > 0) {
    const lookup = toZonesLookupMap(allZones);
    for (const candidate of allZones) {
      if (!candidate || typeof candidate !== 'object') continue;
      const candId = String(
        candidate.id ?? candidate._firestoreId ?? ''
      ).trim();
      if (!candId || candId === zoneId || seenIds.has(candId)) continue;
      if (isRootZoneNode(candidate)) continue;

      const rootForChild = resolveRootZoneFromId(candId, lookup);
      const rootId = rootForChild
        ? String(rootForChild.id ?? rootForChild._firestoreId ?? '').trim()
        : '';

      const directSedeId =
        typeof candidate.sedeId === 'string' ? candidate.sedeId.trim() : '';
      const directParentId =
        typeof candidate.parentId === 'string'
          ? candidate.parentId.trim()
          : '';

      if (
        rootId === zoneId ||
        directSedeId === zoneId ||
        directParentId === zoneId
      ) {
        // Inferir piso/nivel desde el nodo padre intermedio si el hijo cuelga de un PISO/EDIFICIO
        let inferredFloor = String(
          candidate.pisoNivel ?? candidate.piso ?? candidate.nivel ?? ''
        ).trim();
        if (
          !inferredFloor &&
          directParentId &&
          directParentId !== zoneId &&
          lookup.has(directParentId)
        ) {
          const parentDoc = lookup.get(directParentId);
          inferredFloor = String(
            parentDoc?.nombre ?? parentDoc?.name ?? ''
          ).trim();
        }

        const normalizedChild = normalizeAreaItem(
          {
            ...candidate,
            ...(inferredFloor ? { pisoNivel: inferredFloor } : {})
          },
          results.length,
          zoneCode,
          defaultNfpa,
          'CHILD_DOC'
        );
        seenIds.add(normalizedChild.id);
        results.push(normalizedChild);
      }
    }
  }

  return results;
}

/**
 * Construye una lista limpia de áreas sugeridas según el tipo de infraestructura,
 * ideal al crear una sede nueva o al agregar plantillas faltantes sin pisar existentes.
 */
export function buildSuggestedAreasForFacility(
  facilityType: FacilityTypeKey,
  sedeCode = 'SEDE'
): CmmsAreaRecord[] {
  const profile =
    FACILITY_TYPES[facilityType] ?? FACILITY_TYPES.COMERCIO_CORPORATIVO;
  const cleanCode =
    String(sedeCode || 'SEDE')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '-') || 'SEDE';

  return profile.suggestedAreas.map((tpl) => ({
    id: generateCmmsId('area'),
    codigo: `${cleanCode}-${tpl.codigoSuffix}`,
    nombre: tpl.nombre,
    pisoNivel: tpl.pisoNivel,
    tipoEspacio: tpl.tipoEspacio,
    nfpaCategory: tpl.nfpaCategory,
    criticalSystems: { ...tpl.criticalSystems },
    gasesList: [...tpl.gasesList],
    areaM2: 0,
    responsableArea: '',
    observaciones: tpl.observaciones,
    sourceKind: 'EMBEDDED'
  }));
}
