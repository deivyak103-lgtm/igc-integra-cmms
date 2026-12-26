/**
 * Motor matemático y normativo puro de Ingeniería Clínica e Industrial (MOD_11_INGENIERIA).
 * Estándares de referencia: ASHRAE 170 (Climatización Hospitalaria) y NFPA 99 Cap. 5 (Gases Medicinales).
 * Regla de arquitectura: Cero dependencias de React o Firebase.
 */

import type { ExcelSheetDefinition } from '../../shared/lib/exportExcel';

export type HvacRoomPresetId =
  | 'QUIROFANO_CAT1'
  | 'UCI_CUIDADOS_INTENSIVOS'
  | 'IMAGENOLOGIA_TOMOGRAFIA'
  | 'HOSPITALIZACION_CONSULTORIO'
  | 'SALA_SERVIDORES_TABLEROS'
  | 'OFICINA_COMERCIAL';

export type HvacWallTypeId =
  | 'BLOQUE_ESTANDAR'
  | 'CONCRETO_ARMADO'
  | 'DRYWALL_AISLADO'
  | 'PARED_DOBLE_CAMARA'
  | 'PANEL_PIR_QUIRURGICO';

export type HvacRoofTypeId =
  | 'ENTREPISO_CLIMATIZADO'
  | 'ENTREPISO_NO_CLIMATIZADO'
  | 'AZOTEA_AISLADA'
  | 'AZOTEA_EXPUESTA_SOL';

export type HvacSolarOrientationId =
  | 'SIN_SOL_INTERIOR'
  | 'NORTE_SUR'
  | 'ESTE_MANANA'
  | 'OESTE_TARDE';

export type MedicalGasTypeId =
  | 'O2'
  | 'VAC'
  | 'AIRE'
  | 'N2O'
  | 'AIRE_INSTRUMENTAL';

export type MedicalGasAreaPresetId =
  | 'QUIROFANO_CAT1'
  | 'UCI_EMERGENCIA_CAT1'
  | 'PROCEDIMIENTOS_CAT2'
  | 'HOSPITALIZACION_CAT2';

export interface HvacRoomPreset {
  id: HvacRoomPresetId;
  nombre: string;
  shortLabel: string;
  tempInteriorC: number;
  achRenovaciones: number;
  minAchNormativo: number;
  pctAireExterior: number;
  minPctAireExterior: number;
  wIluminacionM2: number;
  calorPersonaBTU: number;
  presionRecomendada: string;
  filtracionRecomendada: string;
  isClinicalArea: boolean;
}

export interface HvacEnvelopeOption<TId extends string> {
  id: TId;
  nombre: string;
  uValue: number;
}

export interface HvacSolarOrientationOption {
  id: HvacSolarOrientationId;
  nombre: string;
  factorSolarW: number;
}

export interface CommercialHvacUnit {
  btu: number;
  tr: number;
  nombre: string;
}

export interface HvacCalculationInput {
  tipoAmbienteId?: HvacRoomPresetId | string;
  largoM?: number | string;
  anchoM?: number | string;
  alturaM?: number | string;
  tempExteriorC?: number | string;
  tempInteriorC?: number | string;
  tipoParedId?: HvacWallTypeId | string;
  paredesExpuestasSolCount?: number | string;
  tipoTechoId?: HvacRoofTypeId | string;
  orientacionSolarId?: HvacSolarOrientationId | string;
  areaVentanasM2?: number | string;
  cantidadPersonas?: number | string;
  calorPorPersonaBTU?: number | string;
  potenciaEquiposMedicosW?: number | string;
  wIluminacionM2?: number | string;
  achRenovacionesHora?: number | string;
  pctAireExterior?: number | string;
  factorSeguridadPct?: number | string;
}

export interface HvacBreakdownLine {
  key: string;
  label: string;
  formulaDetail: string;
  btuPerHour: number;
  sharePct: number;
}

export interface EngineeringNormativeWarning {
  code: string;
  severity: 'warning' | 'danger' | 'info';
  standard: 'ASHRAE 170' | 'NFPA 99';
  message: string;
}

export interface DefaultHvacInput {
  tipoAmbienteId: HvacRoomPresetId;
  largoM: number;
  anchoM: number;
  alturaM: number;
  tempExteriorC: number;
  tempInteriorC: number;
  tipoParedId: HvacWallTypeId;
  paredesExpuestasSolCount: number;
  tipoTechoId: HvacRoofTypeId;
  orientacionSolarId: HvacSolarOrientationId;
  areaVentanasM2: number;
  cantidadPersonas: number;
  calorPorPersonaBTU: number;
  potenciaEquiposMedicosW: number;
  wIluminacionM2: number;
  achRenovacionesHora: number;
  pctAireExterior: number;
  factorSeguridadPct: number;
}

export interface HvacCalculationResult {
  preset: HvacRoomPreset;
  paredObj: HvacEnvelopeOption<HvacWallTypeId>;
  techoObj: HvacEnvelopeOption<HvacRoofTypeId>;
  orientObj: HvacSolarOrientationOption;
  sanitizedInput: DefaultHvacInput;
  areaPisoM2: number;
  volumenM3: number;
  volumenFt3: number;
  deltaTC: number;
  qTotalParedesBTU: number;
  qTechoBTU: number;
  qVentanasBTU: number;
  qPersonasBTU: number;
  qEquiposBTU: number;
  qIluminacionBTU: number;
  qVentilacionTotalBTU: number;
  subtotalBTU: number;
  btuSeguridad: number;
  totalBTU: number;
  totalTR: number;
  totalKW: number;
  cfmPorRenovaciones: number;
  cfmTermico: number;
  cfmDisenoFinal: number;
  cfmAireExterior: number;
  btuPorM2: number;
  equipoRecomendado: CommercialHvacUnit;
  breakdown: HvacBreakdownLine[];
  warnings: EngineeringNormativeWarning[];
}

export interface MedicalGasServiceMeta {
  id: MedicalGasTypeId;
  nombre: string;
  shortLabel: string;
  legacyLabel: string;
  nominalPressureLabel: string;
  nominalPsi: number;
  unitFlowScfm: number;
  unitFlowLpm: number;
  isVacuum: boolean;
  colorIdentify: string;
}

export interface MedicalGasAreaPreset {
  id: MedicalGasAreaPresetId;
  nombre: string;
  shortLabel: string;
  nfpaCategoryLabel: string;
  recommendedSimultaneityPct: number;
  minOutletsPerBed: number;
}

export interface CylinderBankAutonomyInput {
  activeCylindersCount?: number | string;
  litersPerCylinder?: number | string;
  currentPressurePsi?: number | string;
  fullPressurePsi?: number | string;
  residualSafePressurePsi?: number | string;
  continuousDemandLpm?: number | string;
}

export interface CylinderBankAutonomyResult {
  activeCylindersCount: number;
  litersPerCylinder: number;
  usableFractionPct: number;
  usableVolumeLiters: number;
  usableVolumeM3: number;
  continuousDemandLpm: number;
  autonomyMinutes: number;
  autonomyHours: number;
  meetsNfpa24hReserve: boolean;
}

export interface MedicalGasCalculationInput {
  gasTypeId?: MedicalGasTypeId | string;
  tipoGas?: string;
  areaPresetId?: MedicalGasAreaPresetId | string;
  cantidadTomasCriticas?: number | string;
  factorSimultaneidadPct?: number | string;
  longitudTuberiaM?: number | string;
  caidaPresionMaxPSI?: number | string;
  activeCylindersCount?: number | string;
  litersPerCylinder?: number | string;
  currentPressurePsi?: number | string;
  demandUtilizationFactorPct?: number | string;
}

export interface MedicalGasCalculationResult {
  service: MedicalGasServiceMeta;
  areaPreset: MedicalGasAreaPreset;
  cantidadTomas: number;
  factorSimultaneidadPct: number;
  longitudTuberiaM: number;
  longFt: number;
  caidaPresionMaxPSI: number;
  caudalBrutoSCFM: number;
  caudalDisenoSCFM: number;
  caudalLPM: number;
  caudalM3Hora: number;
  diametroNominal: string;
  diametroPulgadas: string;
  caidaPresionEstimadaPSI: number;
  cumpleCaidaPresion: boolean;
  autonomy: CylinderBankAutonomyResult;
  warnings: EngineeringNormativeWarning[];
}

export interface EngineeringProjectMetadata {
  codigoMemoria: string;
  sedeId: string;
  codigoCliente: string;
  clienteNombre: string;
  clienteRif: string;
  direccionFiscal: string;
  atencionA: string;
  nombreEspacioEvaluado: string;
  fechaCalculo: string;
  ingenieroAutor: string;
  observacionesIngenieria: string;
}

export interface EngineeringExportSnapshot {
  activeCalculator: 'hvac' | 'gases';
  project: EngineeringProjectMetadata;
  hvacResult: HvacCalculationResult;
  gasesResult: MedicalGasCalculationResult;
}

export const HVAC_ROOM_PRESETS: readonly HvacRoomPreset[] = [
  {
    id: 'QUIROFANO_CAT1',
    nombre: 'Quirófano Hospitalario (ASHRAE 170 / NFPA 99 Cat. 1)',
    shortLabel: 'Quirófano',
    tempInteriorC: 20,
    achRenovaciones: 20,
    minAchNormativo: 20,
    pctAireExterior: 30,
    minPctAireExterior: 20,
    wIluminacionM2: 25,
    calorPersonaBTU: 1000,
    presionRecomendada: 'Positiva (+2.5 Pa mín.)',
    filtracionRecomendada: 'MERV 8 + MERV 14 + HEPA H14 (99.97%)',
    isClinicalArea: true
  },
  {
    id: 'UCI_CUIDADOS_INTENSIVOS',
    nombre: 'Unidad de Cuidados Intensivos · UCI (ASHRAE 170)',
    shortLabel: 'UCI',
    tempInteriorC: 21,
    achRenovaciones: 6,
    minAchNormativo: 6,
    pctAireExterior: 25,
    minPctAireExterior: 20,
    wIluminacionM2: 18,
    calorPersonaBTU: 600,
    presionRecomendada: 'Positiva / Neutra controlada',
    filtracionRecomendada: 'MERV 8 + MERV 14',
    isClinicalArea: true
  },
  {
    id: 'IMAGENOLOGIA_TOMOGRAFIA',
    nombre: 'Sala de Tomografía / Resonancia / Rayos X',
    shortLabel: 'Imagenología',
    tempInteriorC: 19,
    achRenovaciones: 6,
    minAchNormativo: 6,
    pctAireExterior: 20,
    minPctAireExterior: 15,
    wIluminacionM2: 15,
    calorPersonaBTU: 550,
    presionRecomendada: 'Neutra',
    filtracionRecomendada: 'MERV 8 + MERV 13',
    isClinicalArea: true
  },
  {
    id: 'HOSPITALIZACION_CONSULTORIO',
    nombre: 'Habitación Hospitalización / Consultorio Médico',
    shortLabel: 'Hospitalización',
    tempInteriorC: 22,
    achRenovaciones: 4,
    minAchNormativo: 4,
    pctAireExterior: 15,
    minPctAireExterior: 15,
    wIluminacionM2: 12,
    calorPersonaBTU: 450,
    presionRecomendada: 'Neutra',
    filtracionRecomendada: 'MERV 8 + MERV 13',
    isClinicalArea: true
  },
  {
    id: 'SALA_SERVIDORES_TABLEROS',
    nombre: 'Data Center / Cuarto de Servidores / UPS',
    shortLabel: 'Data Center',
    tempInteriorC: 20,
    achRenovaciones: 2,
    minAchNormativo: 2,
    pctAireExterior: 5,
    minPctAireExterior: 5,
    wIluminacionM2: 10,
    calorPersonaBTU: 450,
    presionRecomendada: 'Positiva ligera (control polvo)',
    filtracionRecomendada: 'MERV 8 · Alta carga sensible 24/7',
    isClinicalArea: false
  },
  {
    id: 'OFICINA_COMERCIAL',
    nombre: 'Oficina Corporativa / Sala de Juntas / Comercio',
    shortLabel: 'Oficina',
    tempInteriorC: 23,
    achRenovaciones: 2,
    minAchNormativo: 2,
    pctAireExterior: 10,
    minPctAireExterior: 10,
    wIluminacionM2: 12,
    calorPersonaBTU: 450,
    presionRecomendada: 'Neutra',
    filtracionRecomendada: 'MERV 8 · Confort ASHRAE 62.1',
    isClinicalArea: false
  }
] as const;

export const HVAC_WALL_TYPES: readonly HvacEnvelopeOption<HvacWallTypeId>[] = [
  {
    id: 'BLOQUE_ESTANDAR',
    nombre: 'Bloque arcilla/concreto 15 cm frisado ambas caras',
    uValue: 2.15
  },
  {
    id: 'CONCRETO_ARMADO',
    nombre: 'Muro de concreto armado estructural sin aislamiento',
    uValue: 2.85
  },
  {
    id: 'DRYWALL_AISLADO',
    nombre: 'Tabiquería Drywall con lana mineral interna',
    uValue: 0.95
  },
  {
    id: 'PARED_DOBLE_CAMARA',
    nombre: 'Pared doble de mampostería con cámara de aire',
    uValue: 0.85
  },
  {
    id: 'PANEL_PIR_QUIRURGICO',
    nombre: 'Panel termoacústico hospitalario PIR / Poliuretano',
    uValue: 0.45
  }
] as const;

export const HVAC_ROOF_TYPES: readonly HvacEnvelopeOption<HvacRoofTypeId>[] = [
  {
    id: 'ENTREPISO_CLIMATIZADO',
    nombre: 'Entrepiso intermedio (piso superior climatizado)',
    uValue: 0.55
  },
  {
    id: 'ENTREPISO_NO_CLIMATIZADO',
    nombre: 'Entrepiso bajo área no climatizada / Plafón retorno',
    uValue: 1.35
  },
  {
    id: 'AZOTEA_AISLADA',
    nombre: 'Azotea impermeabilizada con aislamiento térmico',
    uValue: 1.15
  },
  {
    id: 'AZOTEA_EXPUESTA_SOL',
    nombre: 'Placa / Techo expuesto al sol sin aislamiento',
    uValue: 2.75
  }
] as const;

export const HVAC_SOLAR_ORIENTATIONS: readonly HvacSolarOrientationOption[] = [
  {
    id: 'SIN_SOL_INTERIOR',
    nombre: 'Recinto interior (sin paredes al sol ni ventanas)',
    factorSolarW: 0
  },
  {
    id: 'NORTE_SUR',
    nombre: 'Exposición Norte / Sur (incidencia moderada)',
    factorSolarW: 165
  },
  {
    id: 'ESTE_MANANA',
    nombre: 'Exposición Este (sol directo en la mañana)',
    factorSolarW: 260
  },
  {
    id: 'OESTE_TARDE',
    nombre: 'Exposición Oeste / Suroeste (sol crítico de tarde)',
    factorSolarW: 340
  }
] as const;

export const COMMERCIAL_HVAC_CAPACITIES: readonly CommercialHvacUnit[] = [
  { btu: 12_000, tr: 1.0, nombre: 'Unidad 12,000 BTU/h (1.0 TR)' },
  { btu: 18_000, tr: 1.5, nombre: 'Unidad 18,000 BTU/h (1.5 TR)' },
  { btu: 24_000, tr: 2.0, nombre: 'Unidad 24,000 BTU/h (2.0 TR)' },
  { btu: 36_000, tr: 3.0, nombre: 'Unidad 36,000 BTU/h (3.0 TR)' },
  { btu: 48_000, tr: 4.0, nombre: 'Unidad 48,000 BTU/h (4.0 TR)' },
  { btu: 60_000, tr: 5.0, nombre: 'Unidad 60,000 BTU/h (5.0 TR)' },
  { btu: 90_000, tr: 7.5, nombre: 'UMA / Compacto 90,000 BTU/h (7.5 TR)' },
  { btu: 120_000, tr: 10.0, nombre: 'UMA / Compacto 120,000 BTU/h (10.0 TR)' },
  {
    btu: 180_000,
    tr: 15.0,
    nombre: 'Sistema Agua Helada / UMA 180,000 BTU/h (15.0 TR)'
  },
  {
    btu: 240_000,
    tr: 20.0,
    nombre: 'Sistema Agua Helada / UMA 240,000 BTU/h (20.0 TR)'
  }
] as const;

export const MEDICAL_GAS_SERVICES: readonly MedicalGasServiceMeta[] = [
  {
    id: 'O2',
    nombre: 'Oxígeno Medicinal (O2) — 55 PSI Nominal',
    shortLabel: 'Oxígeno (O2)',
    legacyLabel: 'Oxígeno Medicinal (O2) — 55 PSI Nominal',
    nominalPressureLabel: '50–55 PSI',
    nominalPsi: 55,
    unitFlowScfm: 1.5,
    unitFlowLpm: 42.5,
    isVacuum: false,
    colorIdentify: 'Verde NFPA 99'
  },
  {
    id: 'VAC',
    nombre: 'Vacío Médico-Quirúrgico (VAC) — 19 a 25 inHg',
    shortLabel: 'Vacío Clínico (VAC)',
    legacyLabel: 'Vacío Médico Quirúrgico (VAC) — 19 a 25 inHg',
    nominalPressureLabel: '19–25 inHg',
    nominalPsi: 20,
    unitFlowScfm: 2.5,
    unitFlowLpm: 70.8,
    isVacuum: true,
    colorIdentify: 'Blanco NFPA 99'
  },
  {
    id: 'AIRE',
    nombre: 'Aire Medicinal Grado Clínico — 55 PSI Nominal',
    shortLabel: 'Aire Medicinal',
    legacyLabel: 'Aire Medicinal Grado Clínico — 55 PSI',
    nominalPressureLabel: '50–55 PSI',
    nominalPsi: 55,
    unitFlowScfm: 1.5,
    unitFlowLpm: 42.5,
    isVacuum: false,
    colorIdentify: 'Amarillo NFPA 99'
  },
  {
    id: 'N2O',
    nombre: 'Óxido Nitroso Medicinal (N2O) — 50 PSI Nominal',
    shortLabel: 'Óxido Nitroso (N2O)',
    legacyLabel: 'Óxido Nitroso Medicinal (N2O) — 50 PSI',
    nominalPressureLabel: '50 PSI',
    nominalPsi: 50,
    unitFlowScfm: 1.0,
    unitFlowLpm: 28.3,
    isVacuum: false,
    colorIdentify: 'Azul NFPA 99'
  },
  {
    id: 'AIRE_INSTRUMENTAL',
    nombre: 'Aire Instrumental Quirúrgico — 175 PSI Nominal',
    shortLabel: 'Aire Instrumental',
    legacyLabel: 'Aire Instrumental Quirúrgico — 175 PSI',
    nominalPressureLabel: '160–185 PSI',
    nominalPsi: 175,
    unitFlowScfm: 2.0,
    unitFlowLpm: 56.6,
    isVacuum: false,
    colorIdentify: 'Rojo / Blanco NFPA 99'
  }
] as const;

export const MEDICAL_GAS_AREA_PRESETS: readonly MedicalGasAreaPreset[] = [
  {
    id: 'QUIROFANO_CAT1',
    nombre: 'Quirófanos y Salas de Parto (NFPA 99 Cat. 1)',
    shortLabel: 'Quirófano Cat. 1',
    nfpaCategoryLabel: 'NFPA 99 · Categoría 1',
    recommendedSimultaneityPct: 100,
    minOutletsPerBed: 2
  },
  {
    id: 'UCI_EMERGENCIA_CAT1',
    nombre: 'UCI, Trauma Shock y Recuperación (NFPA 99 Cat. 1)',
    shortLabel: 'UCI / Trauma Cat. 1',
    nfpaCategoryLabel: 'NFPA 99 · Categoría 1',
    recommendedSimultaneityPct: 85,
    minOutletsPerBed: 2
  },
  {
    id: 'PROCEDIMIENTOS_CAT2',
    nombre: 'Emergencia General y Procedimientos (NFPA 99 Cat. 2)',
    shortLabel: 'Emergencia Cat. 2',
    nfpaCategoryLabel: 'NFPA 99 · Categoría 2',
    recommendedSimultaneityPct: 75,
    minOutletsPerBed: 1
  },
  {
    id: 'HOSPITALIZACION_CAT2',
    nombre: 'Hospitalización General y Consultorios (NFPA 99 Cat. 2/3)',
    shortLabel: 'Hospitalización',
    nfpaCategoryLabel: 'NFPA 99 · Categoría 2',
    recommendedSimultaneityPct: 50,
    minOutletsPerBed: 1
  }
] as const;

export interface DefaultMedicalGasesInput {
  gasTypeId: MedicalGasTypeId;
  areaPresetId: MedicalGasAreaPresetId;
  cantidadTomasCriticas: number;
  factorSimultaneidadPct: number;
  longitudTuberiaM: number;
  caidaPresionMaxPSI: number;
  activeCylindersCount: number;
  litersPerCylinder: number;
  currentPressurePsi: number;
  demandUtilizationFactorPct: number;
}

export const DEFAULT_HVAC_INPUT: DefaultHvacInput = {
  tipoAmbienteId: 'QUIROFANO_CAT1',
  largoM: 7,
  anchoM: 6,
  alturaM: 3,
  tempExteriorC: 33,
  tempInteriorC: 20,
  tipoParedId: 'DRYWALL_AISLADO',
  paredesExpuestasSolCount: 1,
  tipoTechoId: 'ENTREPISO_CLIMATIZADO',
  orientacionSolarId: 'OESTE_TARDE',
  areaVentanasM2: 2.5,
  cantidadPersonas: 8,
  calorPorPersonaBTU: 1000,
  potenciaEquiposMedicosW: 2400,
  wIluminacionM2: 25,
  achRenovacionesHora: 20,
  pctAireExterior: 30,
  factorSeguridadPct: 10
};

export const DEFAULT_MEDICAL_GASES_INPUT: DefaultMedicalGasesInput = {
  gasTypeId: 'O2',
  areaPresetId: 'UCI_EMERGENCIA_CAT1',
  cantidadTomasCriticas: 12,
  factorSimultaneidadPct: 85,
  longitudTuberiaM: 45,
  caidaPresionMaxPSI: 2.5,
  activeCylindersCount: 8,
  litersPerCylinder: 6800,
  currentPressurePsi: 2000,
  demandUtilizationFactorPct: 35
};

function toFiniteNumber(value: unknown, fallback: number): number {
  if (value === null || value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clampNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function roundDecimals(val: number, decimals = 2): number {
  if (!Number.isFinite(val)) return 0;
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

/**
 * Convierte capacidad térmica en BTU/h a Toneladas de Refrigeración (1 TR = 12,000 BTU/h).
 */
export function btuToTonsRefrigeration(btuPerHour: unknown): number {
  const btu = toFiniteNumber(btuPerHour, 0);
  if (btu <= 0) return 0;
  return roundDecimals(btu / 12_000, 2);
}

/**
 * Convierte capacidad térmica en BTU/h a Kilovatios térmicos (1 kW = 3,412.14 BTU/h).
 */
export function btuToKilowattsThermal(btuPerHour: unknown): number {
  const btu = toFiniteNumber(btuPerHour, 0);
  if (btu <= 0) return 0;
  return roundDecimals(btu / 3412.14, 2);
}

/**
 * Calcula el caudal de suministro en CFM a partir del volumen en m³ y renovaciones por hora (ACH).
 */
export function calculateCfmFromAch(volumeM3: unknown, ach: unknown): number {
  const vol = toFiniteNumber(volumeM3, 0);
  const changes = toFiniteNumber(ach, 0);
  if (vol <= 0 || changes <= 0) return 0;
  const volumeFt3 = vol * 35.3147;
  return Math.round((volumeFt3 * changes) / 60);
}

/**
 * Calcula el perfil térmico HVAC completo (BTU/h, TR, CFM, ACH y selección comercial)
 * preservando 100% la física de transferencia térmica de IGC INTEGRA con validación ASHRAE 170.
 */
export function calculateHvacThermalLoad(
  input: HvacCalculationInput = {}
): HvacCalculationResult {
  const preset =
    HVAC_ROOM_PRESETS.find((p) => p.id === input.tipoAmbienteId) ??
    HVAC_ROOM_PRESETS[0];

  const paredObj =
    HVAC_WALL_TYPES.find((p) => p.id === input.tipoParedId) ??
    HVAC_WALL_TYPES[0];

  const techoObj =
    HVAC_ROOF_TYPES.find((t) => t.id === input.tipoTechoId) ??
    HVAC_ROOF_TYPES[0];

  const orientObj =
    HVAC_SOLAR_ORIENTATIONS.find((o) => o.id === input.orientacionSolarId) ??
    HVAC_SOLAR_ORIENTATIONS[0];

  const rawLargo = toFiniteNumber(input.largoM, DEFAULT_HVAC_INPUT.largoM);
  const rawAncho = toFiniteNumber(input.anchoM, DEFAULT_HVAC_INPUT.anchoM);
  const rawAlto = toFiniteNumber(input.alturaM, DEFAULT_HVAC_INPUT.alturaM);

  const largo = clampNumber(rawLargo > 0 ? rawLargo : 1, 1, 500);
  const ancho = clampNumber(rawAncho > 0 ? rawAncho : 1, 1, 500);
  const alto = clampNumber(rawAlto > 0 ? rawAlto : 2, 2, 40);

  const areaPisoM2 = roundDecimals(largo * ancho, 2);
  const volumenM3 = roundDecimals(areaPisoM2 * alto, 2);
  const volumenFt3 = Math.round(volumenM3 * 35.3147);

  const tExt = clampNumber(
    toFiniteNumber(input.tempExteriorC, DEFAULT_HVAC_INPUT.tempExteriorC),
    -10,
    60
  );
  const tInt = clampNumber(
    toFiniteNumber(input.tempInteriorC, preset.tempInteriorC),
    12,
    32
  );
  const deltaTC = roundDecimals(Math.max(2, tExt - tInt), 1);
  const deltaTF = deltaTC * 1.8;

  const perimetroM = 2 * (largo + ancho);
  const maxWallGrossArea = perimetroM * alto;
  const rawVentanas = Math.max(0, toFiniteNumber(input.areaVentanasM2, 0));
  const areaVidrio = roundDecimals(
    Math.min(rawVentanas, maxWallGrossArea),
    2
  );
  const areaTotalParedesM2 = Math.max(0, maxWallGrossArea - areaVidrio);

  const numExpuestas = Math.round(
    clampNumber(toFiniteNumber(input.paredesExpuestasSolCount, 0), 0, 4)
  );
  const fraccionExpuesta = numExpuestas / 4;
  const areaParedExterior = areaTotalParedesM2 * fraccionExpuesta;
  const areaParedInterior = areaTotalParedesM2 * (1 - fraccionExpuesta);

  const qParedesExteriorBTU =
    paredObj.uValue * areaParedExterior * (deltaTC + 5) * 3.41214;
  const qParedesInteriorBTU =
    paredObj.uValue * areaParedInterior * (deltaTC * 0.45) * 3.41214;
  const qTotalParedesBTU = Math.round(
    qParedesExteriorBTU + qParedesInteriorBTU
  );

  const deltaTTecho =
    techoObj.id === 'AZOTEA_EXPUESTA_SOL'
      ? deltaTC + 12
      : techoObj.id === 'ENTREPISO_CLIMATIZADO'
      ? 3
      : deltaTC * 0.7;
  const qTechoBTU = Math.round(
    techoObj.uValue * areaPisoM2 * deltaTTecho * 3.41214
  );

  const uVidrio = 3.2;
  const qVentanasBTU = Math.round(
    areaVidrio * (uVidrio * deltaTC + orientObj.factorSolarW) * 3.41214
  );

  const personasCount = Math.round(
    clampNumber(toFiniteNumber(input.cantidadPersonas, 0), 0, 2000)
  );
  const btuPorPersona = clampNumber(
    toFiniteNumber(input.calorPorPersonaBTU, preset.calorPersonaBTU),
    350,
    2500
  );
  const qPersonasBTU = Math.round(personasCount * btuPorPersona);

  const wattsEquipos = clampNumber(
    Math.max(0, toFiniteNumber(input.potenciaEquiposMedicosW, 0)),
    0,
    500_000
  );
  const wLucesM2 = clampNumber(
    Math.max(0, toFiniteNumber(input.wIluminacionM2, preset.wIluminacionM2)),
    0,
    200
  );
  const wattsLuces = areaPisoM2 * wLucesM2;
  const qEquiposBTU = Math.round(wattsEquipos * 3.41214);
  const qIluminacionBTU = Math.round(wattsLuces * 3.41214);

  const ach = clampNumber(
    toFiniteNumber(input.achRenovacionesHora, preset.achRenovaciones),
    1,
    60
  );
  const pctAireExt = clampNumber(
    toFiniteNumber(input.pctAireExterior, preset.pctAireExterior),
    5,
    100
  );
  const pctOA = pctAireExt / 100;

  const cfmPorRenovaciones = calculateCfmFromAch(volumenM3, ach);
  const cfmAireExterior = Math.round(cfmPorRenovaciones * pctOA);

  const qVentilacionSensible = 1.08 * cfmAireExterior * deltaTF * 0.35;
  const qVentilacionLatente = cfmAireExterior * 18.5 * 0.35;
  const qVentilacionTotalBTU = Math.round(
    qVentilacionSensible + qVentilacionLatente
  );

  const subtotalBTU =
    qTotalParedesBTU +
    qTechoBTU +
    qVentanasBTU +
    qPersonasBTU +
    qEquiposBTU +
    qIluminacionBTU +
    qVentilacionTotalBTU;

  const factorSegPct = clampNumber(
    Math.max(0, toFiniteNumber(input.factorSeguridadPct, 10)),
    0,
    100
  );
  const btuSeguridad = Math.round(subtotalBTU * (factorSegPct / 100));
  const totalBTU = subtotalBTU + btuSeguridad;
  const totalTR = btuToTonsRefrigeration(totalBTU);
  const totalKW = btuToKilowattsThermal(totalBTU);

  const cfmTermico = Math.round(totalTR * 400);
  const cfmDisenoFinal = Math.max(cfmTermico, cfmPorRenovaciones);
  const btuPorM2 = areaPisoM2 > 0 ? Math.round(totalBTU / areaPisoM2) : 0;

  const roundedTrUp = Math.max(1, Math.ceil(totalTR));
  const equipoRecomendado: CommercialHvacUnit =
    COMMERCIAL_HVAC_CAPACITIES.find((c) => c.btu >= totalBTU) ?? {
      btu: roundedTrUp * 12_000,
      tr: roundedTrUp,
      nombre: `Sistema Chiller / UMA Hospitalaria de ${roundedTrUp} TR (${(
        roundedTrUp * 12_000
      ).toLocaleString('en-US')} BTU/h)`
    };

  const safeTotalForPct = totalBTU > 0 ? totalBTU : 1;
  const breakdown: HvacBreakdownLine[] = [
    {
      key: 'paredes',
      label: '1. Conducción en paredes',
      formulaDetail: `U = ${paredObj.uValue} W/m²K · ${numExpuestas} muro(s) al sol · ΔT = ${deltaTC} °C`,
      btuPerHour: qTotalParedesBTU,
      sharePct: roundDecimals((qTotalParedesBTU / safeTotalForPct) * 100, 1)
    },
    {
      key: 'techo',
      label: '2. Conducción en techo / losa',
      formulaDetail: `${techoObj.nombre} (U = ${techoObj.uValue} W/m²K)`,
      btuPerHour: qTechoBTU,
      sharePct: roundDecimals((qTechoBTU / safeTotalForPct) * 100, 1)
    },
    {
      key: 'ventanas',
      label: '3. Radiación solar y conducción en vidrios',
      formulaDetail: `${areaVidrio} m² · ${orientObj.nombre}`,
      btuPerHour: qVentanasBTU,
      sharePct: roundDecimals((qVentanasBTU / safeTotalForPct) * 100, 1)
    },
    {
      key: 'personas',
      label: '4. Carga metabólica por ocupantes',
      formulaDetail: `${personasCount} persona(s) × ${btuPorPersona} BTU/h`,
      btuPerHour: qPersonasBTU,
      sharePct: roundDecimals((qPersonasBTU / safeTotalForPct) * 100, 1)
    },
    {
      key: 'equiposLuces',
      label: '5. Equipos médicos / electrónicos e iluminación',
      formulaDetail: `${wattsEquipos} W equipos + ${wLucesM2} W/m² iluminación`,
      btuPerHour: qEquiposBTU + qIluminacionBTU,
      sharePct: roundDecimals(
        ((qEquiposBTU + qIluminacionBTU) / safeTotalForPct) * 100,
        1
      )
    },
    {
      key: 'ventilacion',
      label: '6. Ventilación, volumen y aire exterior',
      formulaDetail: `${ach} ACH · ${cfmAireExterior} CFM aire exterior (${pctAireExt}%)`,
      btuPerHour: qVentilacionTotalBTU,
      sharePct: roundDecimals(
        (qVentilacionTotalBTU / safeTotalForPct) * 100,
        1
      )
    },
    {
      key: 'seguridad',
      label: `7. Factor de seguridad de ingeniería (${factorSegPct}%)`,
      formulaDetail: `Mayoración sobre subtotal de ${subtotalBTU.toLocaleString('en-US')} BTU/h`,
      btuPerHour: btuSeguridad,
      sharePct: roundDecimals((btuSeguridad / safeTotalForPct) * 100, 1)
    }
  ];

  const warnings: EngineeringNormativeWarning[] = [];
  if (rawLargo <= 0 || rawAncho <= 0 || rawAlto <= 0) {
    warnings.push({
      code: 'HVAC_CLAMPED_DIMENSIONS',
      severity: 'warning',
      standard: 'ASHRAE 170',
      message:
        'Se ajustaron dimensiones geométricas no positivas a límites físicos mínimos seguros (1 m × 1 m × 2 m).'
    });
  }
  if (ach < preset.minAchNormativo) {
    warnings.push({
      code: 'HVAC_LOW_ACH',
      severity: 'danger',
      standard: 'ASHRAE 170',
      message: `El recinto ${preset.shortLabel} exige mínimo ${preset.minAchNormativo} ACH totales según ASHRAE 170 (configurado: ${ach} ACH).`
    });
  }
  if (pctAireExt < preset.minPctAireExterior) {
    warnings.push({
      code: 'HVAC_LOW_OUTDOOR_AIR',
      severity: 'warning',
      standard: 'ASHRAE 170',
      message: `La fracción de aire exterior (${pctAireExt}%) es inferior al mínimo recomendado (${preset.minPctAireExterior}%) para ${preset.shortLabel}.`
    });
  }
  if (preset.isClinicalArea && tInt > 24) {
    warnings.push({
      code: 'HVAC_HIGH_INDOOR_TEMP',
      severity: 'warning',
      standard: 'ASHRAE 170',
      message: `Temperatura interior de diseño (${tInt} °C) por encima del rango clínico habitual ASHRAE 170 (18–24 °C).`
    });
  }

  return {
    preset,
    paredObj,
    techoObj,
    orientObj,
    sanitizedInput: {
      tipoAmbienteId: preset.id,
      largoM: largo,
      anchoM: ancho,
      alturaM: alto,
      tempExteriorC: tExt,
      tempInteriorC: tInt,
      tipoParedId: paredObj.id,
      paredesExpuestasSolCount: numExpuestas,
      tipoTechoId: techoObj.id,
      orientacionSolarId: orientObj.id,
      areaVentanasM2: areaVidrio,
      cantidadPersonas: personasCount,
      calorPorPersonaBTU: btuPorPersona,
      potenciaEquiposMedicosW: wattsEquipos,
      wIluminacionM2: wLucesM2,
      achRenovacionesHora: ach,
      pctAireExterior: pctAireExt,
      factorSeguridadPct: factorSegPct
    },
    areaPisoM2,
    volumenM3,
    volumenFt3,
    deltaTC,
    qTotalParedesBTU,
    qTechoBTU,
    qVentanasBTU,
    qPersonasBTU,
    qEquiposBTU,
    qIluminacionBTU,
    qVentilacionTotalBTU,
    subtotalBTU,
    btuSeguridad,
    totalBTU,
    totalTR,
    totalKW,
    cfmPorRenovaciones,
    cfmTermico,
    cfmDisenoFinal,
    cfmAireExterior,
    btuPorM2,
    equipoRecomendado,
    breakdown,
    warnings
  };
}

/**
 * Calcula la autonomía útil de un banco de cilindros / manifold de reserva bajo NFPA 99
 * evitando divisiones por cero o presiones negativas.
 */
export function calculateCylinderBankAutonomy(
  input: CylinderBankAutonomyInput = {}
): CylinderBankAutonomyResult {
  const activeCylindersCount = Math.max(
    0,
    Math.round(toFiniteNumber(input.activeCylindersCount, 0))
  );
  const litersPerCylinder = Math.max(
    0,
    toFiniteNumber(input.litersPerCylinder, 6800)
  );
  const fullPressurePsi = Math.max(
    100,
    toFiniteNumber(input.fullPressurePsi, 2200)
  );
  const residualSafePressurePsi = clampNumber(
    Math.max(0, toFiniteNumber(input.residualSafePressurePsi, 200)),
    0,
    fullPressurePsi - 50
  );
  const currentPressurePsi = clampNumber(
    Math.max(0, toFiniteNumber(input.currentPressurePsi, 2000)),
    0,
    fullPressurePsi * 1.25
  );
  const continuousDemandLpm = Math.max(
    0,
    roundDecimals(toFiniteNumber(input.continuousDemandLpm, 0), 2)
  );

  const usableSpan = fullPressurePsi - residualSafePressurePsi;
  const usableFraction =
    usableSpan > 0
      ? clampNumber(
          (currentPressurePsi - residualSafePressurePsi) / usableSpan,
          0,
          1
        )
      : 0;

  const usableVolumeLiters = Math.round(
    activeCylindersCount * litersPerCylinder * usableFraction
  );
  const usableVolumeM3 = roundDecimals(usableVolumeLiters / 1000, 2);

  if (continuousDemandLpm <= 0 || usableVolumeLiters <= 0) {
    return {
      activeCylindersCount,
      litersPerCylinder,
      usableFractionPct: roundDecimals(usableFraction * 100, 1),
      usableVolumeLiters,
      usableVolumeM3,
      continuousDemandLpm,
      autonomyMinutes: 0,
      autonomyHours: 0,
      meetsNfpa24hReserve: false
    };
  }

  const autonomyMinutes = Math.round(usableVolumeLiters / continuousDemandLpm);
  const autonomyHours = roundDecimals(autonomyMinutes / 60, 1);

  return {
    activeCylindersCount,
    litersPerCylinder,
    usableFractionPct: roundDecimals(usableFraction * 100, 1),
    usableVolumeLiters,
    usableVolumeM3,
    continuousDemandLpm,
    autonomyMinutes,
    autonomyHours,
    meetsNfpa24hReserve: autonomyHours >= 24
  };
}

function resolveMedicalGasService(
  gasTypeId?: unknown,
  legacyTipoGas?: unknown
): MedicalGasServiceMeta {
  const cleanId = String(gasTypeId || '')
    .trim()
    .toUpperCase();
  const direct = MEDICAL_GAS_SERVICES.find((g) => g.id === cleanId);
  if (direct) return direct;

  const legacyText = String(legacyTipoGas || '').toLowerCase();
  if (legacyText.includes('vacío') || legacyText.includes('vacio')) {
    return MEDICAL_GAS_SERVICES.find((g) => g.id === 'VAC')!;
  }
  if (legacyText.includes('nitroso') || legacyText.includes('n2o')) {
    return MEDICAL_GAS_SERVICES.find((g) => g.id === 'N2O')!;
  }
  if (legacyText.includes('instrumental')) {
    return MEDICAL_GAS_SERVICES.find((g) => g.id === 'AIRE_INSTRUMENTAL')!;
  }
  if (legacyText.includes('aire')) {
    return MEDICAL_GAS_SERVICES.find((g) => g.id === 'AIRE')!;
  }
  return MEDICAL_GAS_SERVICES[0];
}

interface CopperPipeTier {
  label: string;
  inches: string;
  maxFlowScfmStandard: number;
  innerDiameterMm: number;
}

const COPPER_PIPE_TIERS_NFPA99: readonly CopperPipeTier[] = [
  {
    label: '1/2" (Cobre Tipo K/L)',
    inches: '1/2"',
    maxFlowScfmStandard: 8,
    innerDiameterMm: 13.4
  },
  {
    label: '3/4" (Cobre Tipo K/L)',
    inches: '3/4"',
    maxFlowScfmStandard: 18,
    innerDiameterMm: 19.9
  },
  {
    label: '1" (Cobre Tipo K/L)',
    inches: '1"',
    maxFlowScfmStandard: 40,
    innerDiameterMm: 26.0
  },
  {
    label: '1-1/4" (Cobre Tipo K/L)',
    inches: '1-1/4"',
    maxFlowScfmStandard: 85,
    innerDiameterMm: 32.1
  },
  {
    label: '1-1/2" (Troncal Cobre Tipo K/L)',
    inches: '1-1/2"',
    maxFlowScfmStandard: 140,
    innerDiameterMm: 38.2
  },
  {
    label: '2" (Troncal Principal Cobre Tipo K/L)',
    inches: '2"',
    maxFlowScfmStandard: 999_999,
    innerDiameterMm: 50.4
  }
] as const;

function estimateLinePressureDropPsi(
  flowScfm: number,
  lengthM: number,
  innerDiameterMm: number,
  isVacuum: boolean
): number {
  if (flowScfm <= 0 || lengthM <= 0 || innerDiameterMm <= 0) return 0;
  // Factor hidráulico calibrado sobre tubería de cobre médico Tipo K/L limpia (base 100 m, d en mm)
  const baseCoeff = isVacuum ? 42_000 : 24_000;
  const drop =
    baseCoeff *
    (lengthM / 100) *
    (flowScfm ** 1.85 / innerDiameterMm ** 4.87);
  return roundDecimals(Math.max(0.05, drop), 2);
}

/**
 * Dimensiona redes de Gases Medicinales y Vacío Clínico según NFPA 99 Cap. 5,
 * incluyendo caudal simultáneo (SCFM / LPM), selección de tubería Tipo K/L y autonomía de manifold.
 */
export function calculateMedicalGasNetwork(
  input: MedicalGasCalculationInput = {}
): MedicalGasCalculationResult {
  const service = resolveMedicalGasService(input.gasTypeId, input.tipoGas);
  const areaPreset =
    MEDICAL_GAS_AREA_PRESETS.find((a) => a.id === input.areaPresetId) ??
    MEDICAL_GAS_AREA_PRESETS[1];

  const rawTomas = toFiniteNumber(
    input.cantidadTomasCriticas,
    DEFAULT_MEDICAL_GASES_INPUT.cantidadTomasCriticas
  );
  const cantidadTomas = Math.round(
    clampNumber(rawTomas > 0 ? rawTomas : 1, 1, 2000)
  );

  const rawSimult = toFiniteNumber(
    input.factorSimultaneidadPct,
    areaPreset.recommendedSimultaneityPct
  );
  const factorSimultaneidadPct = roundDecimals(
    clampNumber(rawSimult, 20, 100),
    1
  );
  const simultFraction = factorSimultaneidadPct / 100;

  const rawLongM = toFiniteNumber(
    input.longitudTuberiaM,
    DEFAULT_MEDICAL_GASES_INPUT.longitudTuberiaM
  );
  const longitudTuberiaM = roundDecimals(
    clampNumber(rawLongM > 0 ? rawLongM : 5, 5, 2500),
    1
  );
  const longFt = Math.round(longitudTuberiaM * 3.28084);

  const defaultMaxDrop = service.isVacuum ? 4.0 : 2.5;
  const rawMaxDrop = toFiniteNumber(input.caidaPresionMaxPSI, defaultMaxDrop);
  const caidaPresionMaxPSI = roundDecimals(
    clampNumber(rawMaxDrop > 0 ? rawMaxDrop : defaultMaxDrop, 0.5, 15),
    2
  );

  const caudalBrutoSCFM = roundDecimals(
    cantidadTomas * service.unitFlowScfm,
    2
  );
  const caudalDisenoSCFM = roundDecimals(
    cantidadTomas * service.unitFlowScfm * simultFraction,
    2
  );
  const caudalLPM = roundDecimals(caudalDisenoSCFM * 28.3168, 1);
  const caudalM3Hora = roundDecimals((caudalLPM * 60) / 1000, 2);

  // Selección de tubería NFPA 99: inicia en el escalón de caudal y sube si la caída de presión por longitud supera el máximo admisible
  let selectedTierIndex = COPPER_PIPE_TIERS_NFPA99.findIndex(
    (t) => caudalDisenoSCFM <= t.maxFlowScfmStandard
  );
  if (selectedTierIndex < 0) {
    selectedTierIndex = COPPER_PIPE_TIERS_NFPA99.length - 1;
  }

  let estimatedDrop = estimateLinePressureDropPsi(
    caudalDisenoSCFM,
    longitudTuberiaM,
    COPPER_PIPE_TIERS_NFPA99[selectedTierIndex].innerDiameterMm,
    service.isVacuum
  );

  while (
    estimatedDrop > caidaPresionMaxPSI &&
    selectedTierIndex < COPPER_PIPE_TIERS_NFPA99.length - 1
  ) {
    selectedTierIndex += 1;
    estimatedDrop = estimateLinePressureDropPsi(
      caudalDisenoSCFM,
      longitudTuberiaM,
      COPPER_PIPE_TIERS_NFPA99[selectedTierIndex].innerDiameterMm,
      service.isVacuum
    );
  }

  const chosenTier = COPPER_PIPE_TIERS_NFPA99[selectedTierIndex];
  const cumpleCaidaPresion = estimatedDrop <= caidaPresionMaxPSI;

  const utilizationPct = clampNumber(
    toFiniteNumber(
      input.demandUtilizationFactorPct,
      DEFAULT_MEDICAL_GASES_INPUT.demandUtilizationFactorPct
    ),
    10,
    100
  );
  const continuousDemandLpm = service.isVacuum
    ? 0
    : roundDecimals(caudalLPM * (utilizationPct / 100), 1);

  const autonomy = calculateCylinderBankAutonomy({
    activeCylindersCount: service.isVacuum
      ? 0
      : input.activeCylindersCount ??
        DEFAULT_MEDICAL_GASES_INPUT.activeCylindersCount,
    litersPerCylinder:
      input.litersPerCylinder ?? DEFAULT_MEDICAL_GASES_INPUT.litersPerCylinder,
    currentPressurePsi:
      input.currentPressurePsi ??
      DEFAULT_MEDICAL_GASES_INPUT.currentPressurePsi,
    continuousDemandLpm
  });

  const warnings: EngineeringNormativeWarning[] = [];

  if (rawTomas <= 0) {
    warnings.push({
      code: 'GAS_CLAMPED_OUTLETS',
      severity: 'warning',
      standard: 'NFPA 99',
      message:
        'La cantidad de tomas no puede ser cero o negativa; se evaluó con 1 toma mínima.'
    });
  }

  if (
    service.isVacuum &&
    chosenTier.inches === '1/2"'
  ) {
    warnings.push({
      code: 'NFPA99_VACUUM_MIN_3_4',
      severity: 'info',
      standard: 'NFPA 99',
      message:
        'NFPA 99 Cap. 5 recomienda mínimo Ø 3/4" en ramales de vacío médico-quirúrgico para evitar obstrucción y pérdida de succión.'
    });
  }

  if (factorSimultaneidadPct < areaPreset.recommendedSimultaneityPct) {
    warnings.push({
      code: 'NFPA99_LOW_SIMULTANEITY',
      severity: 'warning',
      standard: 'NFPA 99',
      message: `Simultaneidad (${factorSimultaneidadPct}%) inferior al factor normativo recomendado (${areaPreset.recommendedSimultaneityPct}%) para ${areaPreset.shortLabel}.`
    });
  }

  if (!cumpleCaidaPresion) {
    warnings.push({
      code: 'NFPA99_PRESSURE_DROP_EXCEEDED',
      severity: 'danger',
      standard: 'NFPA 99',
      message: `La caída de presión estimada (${estimatedDrop} PSI) excede el máximo permitido (${caidaPresionMaxPSI} PSI); considere dividir anillos o aumentar diámetro troncal.`
    });
  }

  if (!service.isVacuum && !autonomy.meetsNfpa24hReserve) {
    warnings.push({
      code: 'NFPA99_LOW_MANIFOLD_AUTONOMY',
      severity: 'warning',
      standard: 'NFPA 99',
      message: `Autonomía estimada del banco activo (${autonomy.autonomyHours} h) menor a las 24 h recomendadas de respaldo primario/reserva bajo NFPA 99.`
    });
  }

  return {
    service,
    areaPreset,
    cantidadTomas,
    factorSimultaneidadPct,
    longitudTuberiaM,
    longFt,
    caidaPresionMaxPSI,
    caudalBrutoSCFM,
    caudalDisenoSCFM,
    caudalLPM,
    caudalM3Hora,
    diametroNominal: chosenTier.label,
    diametroPulgadas: chosenTier.inches,
    caidaPresionEstimadaPSI: estimatedDrop,
    cumpleCaidaPresion,
    autonomy,
    warnings
  };
}

/**
 * Construye las hojas `Memoria de Cálculo` y `Tabla de Parámetros` para `exportSheetsToExcel`.
 */
export function buildEngineeringExportSheets(
  snapshot: EngineeringExportSnapshot
): ExcelSheetDefinition[] {
  const { project, hvacResult, gasesResult } = snapshot;

  const memoriaRows: Array<Record<string, unknown>> = [
    {
      seccion: 'Proyecto / Sede',
      concepto: 'Código Memoria / Cliente',
      detalle: `${project.codigoMemoria} · ${project.clienteNombre}`,
      valor: 0,
      unidad: project.fechaCalculo
    },
    {
      seccion: 'Proyecto / Sede',
      concepto: 'Espacio Evaluado',
      detalle: project.nombreEspacioEvaluado,
      valor: hvacResult.areaPisoM2,
      unidad: 'm²'
    },
    ...hvacResult.breakdown.map((b) => ({
      seccion: 'HVAC · ASHRAE 170',
      concepto: b.label,
      detalle: b.formulaDetail,
      valor: b.btuPerHour,
      unidad: 'BTU/h'
    })),
    {
      seccion: 'HVAC · Resultado',
      concepto: 'Capacidad Térmica Total de Diseño',
      detalle: hvacResult.equipoRecomendado.nombre,
      valor: hvacResult.totalBTU,
      unidad: 'BTU/h'
    },
    {
      seccion: 'HVAC · Resultado',
      concepto: 'Toneladas de Refrigeración (TR)',
      detalle: `${hvacResult.totalKW} kW térmicos`,
      valor: hvacResult.totalTR,
      unidad: 'TR'
    },
    {
      seccion: 'HVAC · Resultado',
      concepto: 'Caudal de Aire de Suministro',
      detalle: `${hvacResult.sanitizedInput.achRenovacionesHora} ACH · ${hvacResult.cfmAireExterior} CFM exterior`,
      valor: hvacResult.cfmDisenoFinal,
      unidad: 'CFM'
    },
    {
      seccion: 'Gases · NFPA 99',
      concepto: `Caudal Simultáneo · ${gasesResult.service.shortLabel}`,
      detalle: `${gasesResult.cantidadTomas} tomas @ ${gasesResult.factorSimultaneidadPct}% (${gasesResult.diametroNominal})`,
      valor: gasesResult.caudalLPM,
      unidad: 'LPM'
    },
    {
      seccion: 'Gases · NFPA 99',
      concepto: 'Caudal Simultáneo Estándar',
      detalle: `Caída estimada: ${gasesResult.caidaPresionEstimadaPSI} PSI en ${gasesResult.longitudTuberiaM} m`,
      valor: gasesResult.caudalDisenoSCFM,
      unidad: 'SCFM'
    },
    {
      seccion: 'Gases · Reserva',
      concepto: 'Autonomía Banco Cilindros / Manifold',
      detalle: gasesResult.service.isVacuum
        ? 'Sistema de bombas de vacío dúplex/tríplex (no aplica cilindros)'
        : `${gasesResult.autonomy.activeCylindersCount} cilindros activos (${gasesResult.autonomy.usableVolumeLiters} L útiles)`,
      valor: gasesResult.autonomy.autonomyHours,
      unidad: 'Horas'
    }
  ];

  const parametrosRows: Array<Record<string, unknown>> = [
    {
      calculadora: 'HVAC (ASHRAE 170)',
      parametro: 'Preset de Recinto',
      valor: hvacResult.preset.nombre,
      unidad: '—'
    },
    {
      calculadora: 'HVAC (ASHRAE 170)',
      parametro: 'Dimensiones (L × A × H)',
      valor: `${hvacResult.sanitizedInput.largoM} × ${hvacResult.sanitizedInput.anchoM} × ${hvacResult.sanitizedInput.alturaM}`,
      unidad: 'm'
    },
    {
      calculadora: 'HVAC (ASHRAE 170)',
      parametro: 'Volumen del Recinto',
      valor: hvacResult.volumenM3,
      unidad: 'm³'
    },
    {
      calculadora: 'HVAC (ASHRAE 170)',
      parametro: 'Temperatura Exterior / Interior',
      valor: `${hvacResult.sanitizedInput.tempExteriorC} / ${hvacResult.sanitizedInput.tempInteriorC} (ΔT = ${hvacResult.deltaTC})`,
      unidad: '°C'
    },
    {
      calculadora: 'HVAC (ASHRAE 170)',
      parametro: 'Muros y Coeficiente U',
      valor: `${hvacResult.paredObj.nombre} (U=${hvacResult.paredObj.uValue})`,
      unidad: 'W/m²K'
    },
    {
      calculadora: 'HVAC (ASHRAE 170)',
      parametro: 'Techo y Coeficiente U',
      valor: `${hvacResult.techoObj.nombre} (U=${hvacResult.techoObj.uValue})`,
      unidad: 'W/m²K'
    },
    {
      calculadora: 'HVAC (ASHRAE 170)',
      parametro: 'Ocupantes y Potencia Equipos',
      valor: `${hvacResult.sanitizedInput.cantidadPersonas} pers. / ${hvacResult.sanitizedInput.potenciaEquiposMedicosW} W`,
      unidad: 'pers · W'
    },
    {
      calculadora: 'HVAC (ASHRAE 170)',
      parametro: 'Renovaciones ACH / % Aire Exterior',
      valor: `${hvacResult.sanitizedInput.achRenovacionesHora} ACH / ${hvacResult.sanitizedInput.pctAireExterior}%`,
      unidad: 'ACH · %'
    },
    {
      calculadora: 'Gases (NFPA 99)',
      parametro: 'Servicio y Presión Nominal',
      valor: `${gasesResult.service.nombre}`,
      unidad: gasesResult.service.nominalPressureLabel
    },
    {
      calculadora: 'Gases (NFPA 99)',
      parametro: 'Área Clínica y Tomas Murales',
      valor: `${gasesResult.areaPreset.shortLabel} · ${gasesResult.cantidadTomas} tomas`,
      unidad: 'tomas'
    },
    {
      calculadora: 'Gases (NFPA 99)',
      parametro: 'Factor de Simultaneidad NFPA 99',
      valor: gasesResult.factorSimultaneidadPct,
      unidad: '%'
    },
    {
      calculadora: 'Gases (NFPA 99)',
      parametro: 'Longitud Equivalente y Diámetro Seleccionado',
      valor: `${gasesResult.longitudTuberiaM} m (${gasesResult.longFt} ft) -> Ø ${gasesResult.diametroNominal}`,
      unidad: 'm · pulg'
    }
  ];

  return [
    {
      name: 'Memoria de Cálculo',
      columns: [
        { header: 'Sección', key: 'seccion', width: 22 },
        { header: 'Concepto / Fuente', key: 'concepto', width: 36 },
        { header: 'Ecuación / Especificación', key: 'detalle', width: 46 },
        {
          header: 'Resultado Numérico',
          key: 'valor',
          width: 20,
          numFmt: '#,##0.00'
        },
        { header: 'Unidad', key: 'unidad', width: 14 }
      ],
      rows: memoriaRows
    },
    {
      name: 'Tabla de Parámetros',
      columns: [
        { header: 'Calculadora', key: 'calculadora', width: 22 },
        { header: 'Parámetro de Diseño', key: 'parametro', width: 34 },
        { header: 'Valor Configurado', key: 'valor', width: 44 },
        { header: 'Unidad', key: 'unidad', width: 16 }
      ],
      rows: parametrosRows
    }
  ];
}
