import { describe, expect, it, vi } from 'vitest';
import {
  calcPctOfCents,
  fromMinorUnits,
  generateEntityId,
  hoyCaracasISO,
  normalizeTimestampSortKey,
  parseOptionalMoney,
  roundMoney,
  toMinorUnits,
  toRate4d,
  toUsdCents,
  toVesCents
} from './treasuryMath';

describe('treasuryMath — Aritmética financiera exacta (centavos + BigInt)', () => {
  describe('toMinorUnits & fromMinorUnits & roundMoney', () => {
    it('redondea half-up alejándose de cero sin sesgo binario IEEE-754', () => {
      expect(toMinorUnits(1.005)).toBe(101);
      expect(toMinorUnits(-1.005)).toBe(-101);
      expect(toMinorUnits(35.855)).toBe(3586);
      expect(toMinorUnits('1250.995')).toBe(125100);
      expect(toMinorUnits('1e-2')).toBe(1);
      expect(toMinorUnits('5e-3')).toBe(1);
      expect(toMinorUnits('4e-3')).toBe(0);
    });

    it('normaliza 0 y -0 a 0 positivo exacto', () => {
      expect(toMinorUnits(0)).toBe(0);
      expect(Object.is(toMinorUnits(-0), 0)).toBe(true);
      expect(Object.is(toMinorUnits('-0.0001'), 0)).toBe(true);
      expect(Object.is(fromMinorUnits(0), 0)).toBe(true);
    });

    it('rechaza valores no finitos, vacíos o no numéricos con RangeError', () => {
      const invalidValues = [
        NaN,
        Infinity,
        -Infinity,
        '',
        '   ',
        null,
        undefined,
        'abc',
        '12.34.56',
        true,
        false,
        {},
        []
      ];
      for (const bad of invalidValues) {
        expect(() => toMinorUnits(bad)).toThrow(RangeError);
      }
    });

    it('convierte centavos seguros de vuelta a decimal con 2 posiciones', () => {
      expect(fromMinorUnits(101)).toBe(1.01);
      expect(fromMinorUnits(-3586)).toBe(-35.86);
      expect(roundMoney(1.005)).toBe(1.01);
      expect(roundMoney(35.855)).toBe(35.86);
      expect(() => fromMinorUnits(1.5)).toThrow(RangeError);
    });
  });

  describe('toRate4d, toUsdCents, toVesCents & calcPctOfCents', () => {
    it('escala tasas BCV a 4 decimales exactos y rechaza tasas <= 0', () => {
      expect(toRate4d(45.5)).toBe(455000);
      expect(toRate4d('64.12345')).toBe(641235);
      expect(() => toRate4d(0)).toThrow(RangeError);
      expect(() => toRate4d(-36.5)).toThrow(RangeError);
    });

    it('convierte USD <-> VES ida y vuelta con precisión al centavo', () => {
      const rate4d = toRate4d('64.2500');
      const usdOriginalCents = toMinorUnits('1540.80');
      const vesCents = toVesCents(usdOriginalCents, rate4d);
      // 1540.80 * 64.25 = 98996.40 Bs -> 9,899,640 céntimos
      expect(vesCents).toBe(9899640);
      const usdBackCents = toUsdCents(vesCents, 'BS', rate4d);
      expect(usdBackCents).toBe(usdOriginalCents);
      expect(toUsdCents(usdOriginalCents, 'USD')).toBe(usdOriginalCents);
    });

    it('soporta montos muy altos en bolívares vía BigInt sin desbordamiento intermedio', () => {
      // Bs. 25,000,000,000.00 (2.5e12 céntimos) a tasa 50.0000 = USD 500,000,000.00 (5e10 centavos)
      const hugeVesCents = toMinorUnits('25000000000.00');
      const rate4d = toRate4d(50);
      const usdCents = toUsdCents(hugeVesCents, 'BS', rate4d);
      expect(usdCents).toBe(50_000_000_000);
      expect(toVesCents(usdCents, rate4d)).toBe(hugeVesCents);
      expect(toUsdCents(-hugeVesCents, 'BS', rate4d)).toBe(-50_000_000_000);
    });

    it('calcula porcentajes tributarios (IVA 16%, Ret 75%, ISLR 2%, IGTF 3%) con half-up', () => {
      expect(calcPctOfCents(100_000, 16)).toBe(16_000);
      expect(calcPctOfCents(16_000, 75)).toBe(12_000);
      expect(calcPctOfCents(100_000, 2)).toBe(2_000);
      expect(calcPctOfCents(33_333, 3)).toBe(1_000); // 333.33 * 3% = 9.9999 -> 10.00
    });
  });

  describe('hoyCaracasISO (America/Caracas UTC-4)', () => {
    it('calcula correctamente el cambio de día en Caracas frente a UTC', () => {
      expect(hoyCaracasISO(new Date('2027-01-01T03:30:00Z'))).toBe('2026-12-31');
      expect(hoyCaracasISO(new Date('2027-01-01T04:05:00Z'))).toBe('2027-01-01');
    });
  });

  describe('parseOptionalMoney', () => {
    it('devuelve defaultValue cuando el campo está vacío y respeta 0 explícito', () => {
      expect(parseOptionalMoney('', 160)).toBe(160);
      expect(parseOptionalMoney('   ', 160)).toBe(160);
      expect(parseOptionalMoney(null, 160)).toBe(160);
      expect(parseOptionalMoney(undefined, 160)).toBe(160);
      expect(parseOptionalMoney(0, 160)).toBe(0);
      expect(parseOptionalMoney('0', 160)).toBe(0);
      expect(parseOptionalMoney('48.555', 160)).toBe(48.56);
    });
  });

  describe('generateEntityId & normalizeTimestampSortKey', () => {
    it('genera IDs con prefijo, formato UUID v4 y unicidad criptográfica', () => {
      const uuidWithPrefixRegex =
        /^mov-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const seen = new Set();
      for (let i = 0; i < 250; i += 1) {
        const id = generateEntityId('mov');
        expect(id).toMatch(uuidWithPrefixRegex);
        seen.add(id);
      }
      expect(seen.size).toBe(250);
    });

    it('usa getRandomValues cuando randomUUID no está disponible', () => {
      const origRandomUUID = globalThis.crypto.randomUUID;
      vi.spyOn(globalThis.crypto, 'randomUUID').mockImplementation(undefined);
      try {
        // Forzar rama fallback redefiniendo temporalmente si es configurable
        Object.defineProperty(globalThis.crypto, 'randomUUID', {
          value: undefined,
          configurable: true
        });
        const id = generateEntityId('fac');
        expect(id).toMatch(
          /^fac-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        );
      } finally {
        Object.defineProperty(globalThis.crypto, 'randomUUID', {
          value: origRandomUUID,
          configurable: true
        });
      }
    });

    it('normaliza timestamps de Firestore, objetos seconds y strings ISO', () => {
      const iso = '2026-12-15T14:00:00.000Z';
      expect(normalizeTimestampSortKey(iso)).toBe(iso);
      expect(normalizeTimestampSortKey({ toDate: () => new Date(iso) })).toBe(iso);
      expect(normalizeTimestampSortKey({ seconds: 1797343200, nanoseconds: 0 })).toBe(
        new Date(1797343200 * 1000).toISOString()
      );
      expect(normalizeTimestampSortKey(null)).toBe('');
    });
  });
});
