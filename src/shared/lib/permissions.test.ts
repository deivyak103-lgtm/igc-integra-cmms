import { describe, expect, it } from 'vitest';
import {
  DESKTOP_MODULES_CONFIG,
  canAccessModule,
  getAllowedDesktopModules,
  getDefaultModuleForRole,
  getUserPermissions
} from './permissions';

const CEO_EMAILS = ['deivy.melendez@igcintegra.com', 'admin@igcintegra.com'];

describe('permissions — Matriz RBAC Zero-Trust (4 Dominios · 11 Módulos)', () => {
  it('define exactamente 11 módulos de escritorio y excluye MOD_9_MOVIL', () => {
    expect(DESKTOP_MODULES_CONFIG).toHaveLength(11);
    expect(DESKTOP_MODULES_CONFIG.some((m) => (m.id as string) === 'MOD_9_MOVIL')).toBe(false);
  });

  it('CEO tiene acceso completo a los 11 módulos, catálogos, chat, móvil y panel Admin CEO', () => {
    const perms = getUserPermissions(
      {
        uid: 'u-ceo',
        email: 'deivy.melendez@igcintegra.com',
        rol: 'CEO',
        aprobado: true,
        estado: 'ACTIVO'
      },
      CEO_EMAILS
    );
    expect(perms.isCEO).toBe(true);
    expect(perms.isFinancialRole).toBe(true);
    expect(perms.canOpenCeoAdmin).toBe(true);
    expect(perms.canManageCatalogs).toBe(true);
    expect(perms.canOpenMobileApp).toBe(true);
    expect(perms.canOpenChat).toBe(true);
    expect(getAllowedDesktopModules(perms)).toHaveLength(11);
    expect(getDefaultModuleForRole(perms)).toBe('MOD_1_BI');
    expect(canAccessModule('MOD_9_MOVIL', perms)).toBe(false);
  });

  it('DIRECTOR_OPERACIONES accede a los 11 módulos y catálogos, pero NO a Admin CEO', () => {
    const perms = getUserPermissions(
      {
        uid: 'u-dir',
        email: 'director@igcintegra.com',
        rol: 'DIRECTOR_OPERACIONES',
        aprobado: true,
        estado: 'ACTIVO'
      },
      CEO_EMAILS
    );
    expect(perms.isCEO).toBe(false);
    expect(perms.isFinancialRole).toBe(true);
    expect(perms.canOpenCeoAdmin).toBe(false);
    expect(perms.canManageCatalogs).toBe(true);
    expect(getAllowedDesktopModules(perms)).toHaveLength(11);
    expect(getDefaultModuleForRole(perms)).toBe('MOD_1_BI');
  });

  it('COORDINADOR_SEDE accede a los 11 módulos con precedencia financiera correcta', () => {
    const perms = getUserPermissions(
      {
        uid: 'u-coord',
        email: 'coordinador@igcintegra.com',
        rol: 'COORDINADOR_SEDE',
        aprobado: true,
        estado: 'ACTIVO'
      },
      CEO_EMAILS
    );
    expect(perms.isFinancialRole).toBe(true);
    expect(perms.canManageCatalogs).toBe(true);
    expect(perms.canOpenCeoAdmin).toBe(false);
    expect(getAllowedDesktopModules(perms)).toHaveLength(11);
  });

  it('CONTADORA_SENIAT solo accede a los 4 módulos financieros/comerciales y no abre App Móvil', () => {
    const perms = getUserPermissions(
      {
        uid: 'u-cont',
        email: 'contadora@igcintegra.com',
        rol: 'CONTADORA_SENIAT',
        aprobado: true,
        estado: 'ACTIVO'
      },
      CEO_EMAILS
    );
    const ids = getAllowedDesktopModules(perms).map((m) => m.id);
    expect(ids).toEqual(['MOD_1_BI', 'MOD_7_SENIAT', 'MOD_6_COMERCIAL', 'MOD_12_VENTAS']);
    expect(perms.isFinancialRole).toBe(true);
    expect(perms.isAccountingRole).toBe(true);
    expect(perms.canOpenMobileApp).toBe(false);
    expect(perms.canManageCatalogs).toBe(false);
    expect(getDefaultModuleForRole(perms)).toBe('MOD_7_SENIAT');
  });

  it('ADMINISTRACION_FINANZAS accede a los 4 módulos de contadora más MOD_2_ZONAS y MOD_8_RECURSOS', () => {
    const perms = getUserPermissions(
      {
        uid: 'u-adm',
        email: 'adminfinanzas@igcintegra.com',
        rol: 'ADMINISTRACION_FINANZAS',
        aprobado: true,
        estado: 'ACTIVO'
      },
      CEO_EMAILS
    );
    const ids = getAllowedDesktopModules(perms).map((m) => m.id);
    expect(ids).toEqual([
      'MOD_1_BI',
      'MOD_7_SENIAT',
      'MOD_6_COMERCIAL',
      'MOD_12_VENTAS',
      'MOD_2_ZONAS',
      'MOD_8_RECURSOS'
    ]);
    expect(perms.isFinancialRole).toBe(true);
    expect(perms.canOpenMobileApp).toBe(false);
    expect(getDefaultModuleForRole(perms)).toBe('MOD_7_SENIAT');
  });

  it('TECNICO_CAMPO y ESPECIALISTA ven únicamente los 7 módulos operativos CMMS/Ingeniería', () => {
    for (const rol of ['TECNICO_CAMPO', 'ESPECIALISTA'] as const) {
      const perms = getUserPermissions(
        {
          uid: `u-${rol}`,
          email: `${rol.toLowerCase()}@igcintegra.com`,
          rol,
          aprobado: true,
          estado: 'ACTIVO'
        },
        CEO_EMAILS
      );
      const ids = getAllowedDesktopModules(perms).map((m) => m.id);
      expect(ids).toEqual([
        'MOD_2_ZONAS',
        'MOD_3_EQUIPOS',
        'MOD_4_OTS',
        'MOD_5_PREVENTIVOS',
        'MOD_8_RECURSOS',
        'MOD_10_HELPDESK',
        'MOD_11_INGENIERIA'
      ]);
      expect(perms.isFinancialRole).toBe(false);
      expect(perms.canOpenMobileApp).toBe(true);
      expect(perms.canOpenChat).toBe(true);
      expect(getDefaultModuleForRole(perms)).toBe('MOD_4_OTS');
    }
  });

  it('AUDITOR_CLIENTE queda aislado de finanzas, comercial, recursos, móvil, catálogos y chat', () => {
    const perms = getUserPermissions(
      {
        uid: 'u-aud',
        email: 'auditor@clinica.com',
        rol: 'AUDITOR_CLIENTE',
        aprobado: true,
        estado: 'ACTIVO'
      },
      CEO_EMAILS
    );
    const ids = getAllowedDesktopModules(perms).map((m) => m.id);
    expect(ids).toEqual([
      'MOD_2_ZONAS',
      'MOD_3_EQUIPOS',
      'MOD_4_OTS',
      'MOD_5_PREVENTIVOS',
      'MOD_10_HELPDESK',
      'MOD_11_INGENIERIA'
    ]);
    expect(canAccessModule('MOD_1_BI', perms)).toBe(false);
    expect(canAccessModule('MOD_6_COMERCIAL', perms)).toBe(false);
    expect(canAccessModule('MOD_7_SENIAT', perms)).toBe(false);
    expect(canAccessModule('MOD_12_VENTAS', perms)).toBe(false);
    expect(canAccessModule('MOD_8_RECURSOS', perms)).toBe(false);
    expect(perms.canOpenMobileApp).toBe(false);
    expect(perms.canOpenChat).toBe(false);
    expect(perms.canManageCatalogs).toBe(false);
    expect(perms.canOpenCeoAdmin).toBe(false);
  });

  it('bloquea el 100% de los módulos a usuarios en estado PENDIENTE, SUSPENDIDO, INACTIVO o RECHAZADO', () => {
    for (const estado of ['PENDIENTE', 'SUSPENDIDO', 'INACTIVO', 'RECHAZADO']) {
      const perms = getUserPermissions(
        {
          uid: `u-${estado}`,
          email: 'deivy.melendez@igcintegra.com',
          rol: 'CEO',
          aprobado: true,
          estado
        },
        CEO_EMAILS
      );
      expect(perms.isApproved).toBe(false);
      expect(perms.isCEO).toBe(false);
      expect(getAllowedDesktopModules(perms)).toHaveLength(0);
      for (const mod of DESKTOP_MODULES_CONFIG) {
        expect(canAccessModule(mod.id, perms)).toBe(false);
      }
    }
  });
});
