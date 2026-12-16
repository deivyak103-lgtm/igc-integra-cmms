import { describe, expect, it } from 'vitest';
import {
  calcEconomicMarginBps,
  formatRate,
  formatUSD,
  formatVES
} from './formatters';

describe('formatters — Presentación monetaria USD/VES y margen económico en bps', () => {
  describe('formatUSD', () => {
    it('formatea positivos, negativos, cero y valores vacíos con redondeo half-up', () => {
      expect(formatUSD(1250.5)).toBe('$1,250.50');
      expect(formatUSD(1.005)).toBe('$1.01');
      expect(formatUSD(-35.855)).toBe('-$35.86');
      expect(formatUSD(0)).toBe('$0.00');
      expect(formatUSD(-0)).toBe('$0.00');
      expect(formatUSD(null)).toBe('—');
      expect(formatUSD('')).toBe('—');
    });

    it('soporta opciones showSign y fromCents', () => {
      expect(formatUSD(250, { showSign: true })).toBe('+$250.00');
      expect(formatUSD(0, { showSign: true })).toBe('$0.00');
      expect(formatUSD(154080, { fromCents: true })).toBe('$1,540.80');
      expect(formatUSD(-9905, { fromCents: true, showSign: true })).toBe('-$99.05');
    });
  });

  describe('formatVES & formatRate', () => {
    it('formatea bolívares en convención es-VE con showSign y fromCents', () => {
      expect(formatVES(1250.5)).toBe('Bs. 1.250,50');
      expect(formatVES(-4500.25)).toBe('-Bs. 4.500,25');
      expect(formatVES(100, { showSign: true })).toBe('+Bs. 100,00');
      expect(formatVES(0)).toBe('Bs. 0,00');
      expect(formatVES(9899640, { fromCents: true })).toBe('Bs. 98.996,40');
      expect(formatVES(undefined)).toBe('—');
    });

    it('formatea tasas BCV a 4 decimales exactos y devuelve guion si no existe', () => {
      expect(formatRate(64.25)).toBe('64,2500');
      expect(formatRate('64.12345')).toBe('64,1235');
      expect(formatRate(null)).toBe('—');
      expect(formatRate(0)).toBe('—');
    });
  });

  describe('calcEconomicMarginBps', () => {
    it('calcula puntos básicos exactos con BigInt half-up y maneja pérdida cambiaria', () => {
      // Cotizado $1,000 (100,000c), cobrado a reposición $925 (92,500c), costo reposición $600 (60,000c) -> +32.50% = 3250 bps
      expect(calcEconomicMarginBps(92_500, 60_000, 100_000)).toBe(3250);
      // Pérdida real por rezago cambiario: cobrado $550, costo reposición $600 sobre $1,000 -> -5.00% = -500 bps
      expect(calcEconomicMarginBps(55_000, 60_000, 100_000)).toBe(-500);
      expect(calcEconomicMarginBps(60_000, 60_000, 100_000)).toBe(0);
      expect(calcEconomicMarginBps(50_000, 30_000, 0)).toBeNull();
      expect(() => calcEconomicMarginBps(10.5, 5, 100)).toThrow(RangeError);
    });
  });
});
