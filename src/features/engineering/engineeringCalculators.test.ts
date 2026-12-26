import { describe, expect, it } from 'vitest';
import {
  btuToKilowattsThermal,
  btuToTonsRefrigeration,
  buildEngineeringExportSheets,
  calculateCfmFromAch,
  calculateCylinderBankAutonomy,
  calculateHvacThermalLoad,
  calculateMedicalGasNetwork
} from './engineeringCalculators';

describe('engineeringCalculators — Física HVAC ASHRAE 170 y Gases Medicinales NFPA 99', () => {
  it('convierte exactamente BTU/h a Toneladas de Refrigeración (TR) y kW térmicos', () => {
    expect(btuToTonsRefrigeration(12_000)).toBe(1);
    expect(btuToTonsRefrigeration(36_000)).toBe(3);
    expect(btuToTonsRefrigeration(90_000)).toBe(7.5);
    expect(btuToKilowattsThermal(34_121.4)).toBe(10);
  });

  it('maneja ceros, negativos y NaN sin producir NaN ni Infinity en conversiones base', () => {
    expect(btuToTonsRefrigeration(0)).toBe(0);
    expect(btuToTonsRefrigeration(-15_000)).toBe(0);
    expect(btuToTonsRefrigeration(Number.NaN)).toBe(0);
    expect(btuToKilowattsThermal(Number.POSITIVE_INFINITY)).toBe(0);
    expect(calculateCfmFromAch(0, 20)).toBe(0);
    expect(calculateCfmFromAch(120, -4)).toBe(0);
  });

  it('calcula correctamente el caudal CFM requerido por renovaciones por hora (ACH)', () => {
    // 100 m³ = 3531.47 ft³; a 20 ACH -> (3531.47 * 20) / 60 = 1177.15 -> 1177 CFM
    expect(calculateCfmFromAch(100, 20)).toBe(1177);
    // 60 m³ a 6 ACH -> (2118.882 * 6) / 60 = 211.888 -> 212 CFM
    expect(calculateCfmFromAch(60, 6)).toBe(212);
  });

  it('calcula carga térmica integral HVAC con ocupación, equipos médicos y selección comercial', () => {
    const res = calculateHvacThermalLoad({
      tipoAmbienteId: 'QUIROFANO_CAT1',
      largoM: 6,
      anchoM: 6,
      alturaM: 3,
      tempExteriorC: 33,
      tempInteriorC: 20,
      tipoParedId: 'PANEL_PIR_QUIRURGICO',
      paredesExpuestasSolCount: 1,
      tipoTechoId: 'ENTREPISO_CLIMATIZADO',
      orientacionSolarId: 'SIN_SOL_INTERIOR',
      areaVentanasM2: 0,
      cantidadPersonas: 8,
      calorPorPersonaBTU: 1000,
      potenciaEquiposMedicosW: 2500,
      wIluminacionM2: 25,
      achRenovacionesHora: 20,
      pctAireExterior: 30,
      factorSeguridadPct: 10
    });

    expect(res.areaPisoM2).toBe(36);
    expect(res.volumenM3).toBe(108);
    expect(res.qPersonasBTU).toBe(8000);
    expect(res.qEquiposBTU).toBe(Math.round(2500 * 3.41214));
    expect(res.totalBTU).toBe(res.subtotalBTU + res.btuSeguridad);
    expect(res.totalTR).toBeGreaterThan(2);
    expect(res.equipoRecomendado.btu).toBeGreaterThanOrEqual(res.totalBTU);
    expect(res.cfmDisenoFinal).toBeGreaterThanOrEqual(res.cfmPorRenovaciones);
    expect(res.warnings).toHaveLength(0);
  });

  it('emite alertas normativas ASHRAE 170 cuando ACH o aire exterior están por debajo del mínimo de quirófano', () => {
    const res = calculateHvacThermalLoad({
      tipoAmbienteId: 'QUIROFANO_CAT1',
      largoM: 6,
      anchoM: 5,
      alturaM: 3,
      achRenovacionesHora: 8,
      pctAireExterior: 10
    });

    const codes = res.warnings.map((w) => w.code);
    expect(codes).toContain('HVAC_LOW_ACH');
    expect(codes).toContain('HVAC_LOW_OUTDOOR_AIR');
  });

  it('protege calculateHvacThermalLoad frente a dimensiones cero o negativas sin NaN', () => {
    const res = calculateHvacThermalLoad({
      largoM: -5,
      anchoM: 0,
      alturaM: -2,
      cantidadPersonas: -10,
      potenciaEquiposMedicosW: -400
    });

    expect(Number.isFinite(res.totalBTU)).toBe(true);
    expect(res.totalBTU).toBeGreaterThan(0);
    expect(res.areaPisoM2).toBe(1);
    expect(res.volumenM3).toBe(2);
    expect(res.warnings.some((w) => w.code === 'HVAC_CLAMPED_DIMENSIONS')).toBe(
      true
    );
  });

  it('calcula demanda simultánea de Oxígeno Medicinal (O2) en SCFM, LPM y diámetro NFPA 99', () => {
    // 12 tomas * 1.5 SCFM * 0.85 = 15.3 SCFM -> 15.3 * 28.3168 = 433.2 LPM -> Ø 3/4"
    const res = calculateMedicalGasNetwork({
      gasTypeId: 'O2',
      areaPresetId: 'UCI_EMERGENCIA_CAT1',
      cantidadTomasCriticas: 12,
      factorSimultaneidadPct: 85,
      longitudTuberiaM: 30,
      caidaPresionMaxPSI: 2.5
    });

    expect(res.caudalDisenoSCFM).toBe(15.3);
    expect(res.caudalLPM).toBe(433.2);
    expect(res.diametroPulgadas).toBe('3/4"');
    expect(res.cumpleCaidaPresion).toBe(true);
  });

  it('calcula demanda de Vacío Médico-Quirúrgico (2.5 SCFM/toma) y desactiva cilindros comprimidos', () => {
    // 20 tomas * 2.5 SCFM * 1.0 = 50 SCFM -> Ø 1-1/4"
    const res = calculateMedicalGasNetwork({
      gasTypeId: 'VAC',
      areaPresetId: 'QUIROFANO_CAT1',
      cantidadTomasCriticas: 20,
      factorSimultaneidadPct: 100,
      longitudTuberiaM: 25
    });

    expect(res.service.isVacuum).toBe(true);
    expect(res.caudalDisenoSCFM).toBe(50);
    expect(res.diametroPulgadas).toBe('1-1/4"');
    expect(res.autonomy.activeCylindersCount).toBe(0);
    expect(res.autonomy.autonomyHours).toBe(0);
  });

  it('incrementa diámetro de tubería cuando una longitud extensa supera la caída máxima de presión PSI', () => {
    const shortRun = calculateMedicalGasNetwork({
      gasTypeId: 'O2',
      cantidadTomasCriticas: 6,
      factorSimultaneidadPct: 100, // 9 SCFM
      longitudTuberiaM: 15,
      caidaPresionMaxPSI: 1.5
    });

    const longRun = calculateMedicalGasNetwork({
      gasTypeId: 'O2',
      cantidadTomasCriticas: 6,
      factorSimultaneidadPct: 100, // 9 SCFM
      longitudTuberiaM: 320,
      caidaPresionMaxPSI: 1.5
    });

    expect(shortRun.diametroPulgadas).toBe('3/4"');
    expect(longRun.diametroPulgadas).not.toBe('3/4"');
  });

  it('calcula autonomía de reserva de banco de cilindros y protege ante demanda cero o presión agotada', () => {
    // 10 cilindros * 6800 L = 68,000 L nominales; a 2200 PSI (200 PSI residual) => 100% útil = 68,000 L
    // Consumo continuo 20 LPM => 3,400 min = 56.7 horas (>= 24h NFPA 99)
    const fullBank = calculateCylinderBankAutonomy({
      activeCylindersCount: 10,
      litersPerCylinder: 6800,
      currentPressurePsi: 2200,
      fullPressurePsi: 2200,
      residualSafePressurePsi: 200,
      continuousDemandLpm: 20
    });

    expect(fullBank.usableVolumeLiters).toBe(68_000);
    expect(fullBank.autonomyMinutes).toBe(3400);
    expect(fullBank.autonomyHours).toBe(56.7);
    expect(fullBank.meetsNfpa24hReserve).toBe(true);

    const zeroDemand = calculateCylinderBankAutonomy({
      activeCylindersCount: 6,
      currentPressurePsi: 150,
      residualSafePressurePsi: 200,
      continuousDemandLpm: 0
    });

    expect(zeroDemand.usableVolumeLiters).toBe(0);
    expect(zeroDemand.autonomyHours).toBe(0);
    expect(Number.isFinite(zeroDemand.autonomyHours)).toBe(true);
  });

  it('construye hojas limpias Memoria de Cálculo y Tabla de Parámetros para exportSheetsToExcel', () => {
    const hvacResult = calculateHvacThermalLoad({ largoM: 6, anchoM: 5, alturaM: 3 });
    const gasesResult = calculateMedicalGasNetwork({
      gasTypeId: 'AIRE',
      cantidadTomasCriticas: 10,
      factorSimultaneidadPct: 80
    });

    const sheets = buildEngineeringExportSheets({
      activeCalculator: 'hvac',
      project: {
        codigoMemoria: 'MEM-ENG-001',
        sedeId: 'sede-hcc',
        codigoCliente: 'HCC',
        clienteNombre: 'HOSPITAL DE CLINICAS CARACAS',
        clienteRif: 'J-00107494-5',
        direccionFiscal: 'San Bernardino, Caracas',
        atencionA: 'Gerencia de Ingeniería',
        nombreEspacioEvaluado: 'Quirófano Nro 1',
        fechaCalculo: '2026-11-15',
        ingenieroAutor: 'Ing. Deivy Meléndez',
        observacionesIngenieria: 'Cumple ASHRAE 170 y NFPA 99.'
      },
      hvacResult,
      gasesResult
    });

    expect(sheets).toHaveLength(2);
    expect(sheets[0].name).toBe('Memoria de Cálculo');
    expect(sheets[1].name).toBe('Tabla de Parámetros');
    expect(sheets[0].rows.length).toBeGreaterThan(8);
    expect(sheets[1].rows.length).toBeGreaterThan(8);
  });
});
