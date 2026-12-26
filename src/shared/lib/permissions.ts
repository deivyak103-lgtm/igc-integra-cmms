export const ROLES_SISTEMA = [
  'CEO',
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE',
  'ADMINISTRACION_FINANZAS',
  'CONTADORA_SENIAT',
  'ESPECIALISTA',
  'TECNICO_CAMPO',
  'AUDITOR_CLIENTE'
] as const;

export const CEO_MASTER_EMAILS: readonly string[] = [
  'deivy.melendez@igcintegra.com',
  'admin@igcintegra.com'
];

export type SystemRole = (typeof ROLES_SISTEMA)[number];

export const REVOKED_USER_STATES = ['SUSPENDIDO', 'INACTIVO', 'RECHAZADO'] as const;
export const UNAUTHORIZED_USER_STATES = [
  'PENDIENTE',
  'SUSPENDIDO',
  'INACTIVO',
  'RECHAZADO'
] as const;

export type DesktopDomainId =
  | 'DIRECCION_FINANZAS'
  | 'COMERCIAL'
  | 'OPERACIONES_CMMS'
  | 'INGENIERIA_SOPORTE';

export type DesktopModuleId =
  | 'MOD_1_BI'
  | 'MOD_7_SENIAT'
  | 'MOD_6_COMERCIAL'
  | 'MOD_12_VENTAS'
  | 'MOD_2_ZONAS'
  | 'MOD_3_EQUIPOS'
  | 'MOD_4_OTS'
  | 'MOD_5_PREVENTIVOS'
  | 'MOD_8_RECURSOS'
  | 'MOD_10_HELPDESK'
  | 'MOD_11_INGENIERIA';

export interface DesktopDomainMeta {
  id: DesktopDomainId;
  label: string;
}

export interface DesktopModuleMeta {
  id: DesktopModuleId;
  domainId: DesktopDomainId;
  domainLabel: string;
  label: string;
  keywords: string[];
  soloFinanzas: boolean;
  visibleContadora: boolean;
  isGlobalScope: boolean;
}

export interface UserSessionInput {
  uid?: string;
  id?: string;
  email?: string;
  emailCorporativo?: string;
  nombre?: string;
  cargo?: string;
  rol?: string;
  aprobado?: boolean;
  estado?: string;
  sedeAsignada?: string;
  permisoFirma?: boolean;
}

export interface ResolvedPermissions {
  isApproved: boolean;
  role: SystemRole | string;
  isCEO: boolean;
  isFinancialRole: boolean;
  isAccountingRole: boolean;
  isAuditorCliente: boolean;
  canOpenMobileApp: boolean;
  canOpenChat: boolean;
  canManageCatalogs: boolean;
  canOpenCeoAdmin: boolean;
}

export const DESKTOP_DOMAINS: readonly DesktopDomainMeta[] = [
  { id: 'DIRECCION_FINANZAS', label: 'DIRECCIÓN Y FINANZAS' },
  { id: 'COMERCIAL', label: 'COMERCIAL' },
  { id: 'OPERACIONES_CMMS', label: 'OPERACIONES CMMS' },
  { id: 'INGENIERIA_SOPORTE', label: 'INGENIERÍA Y SOPORTE' }
] as const;

export const DESKTOP_MODULES_CONFIG: readonly DesktopModuleMeta[] = [
  {
    id: 'MOD_1_BI',
    domainId: 'DIRECCION_FINANZAS',
    domainLabel: 'DIRECCIÓN Y FINANZAS',
    label: 'Tesorería y BI',
    keywords: ['tesoreria', 'finanzas', 'cajas', 'bancos', 'bcv', 'dashboard', 'bi', 'liquidez'],
    soloFinanzas: true,
    visibleContadora: true,
    isGlobalScope: true
  },
  {
    id: 'MOD_7_SENIAT',
    domainId: 'DIRECCION_FINANZAS',
    domainLabel: 'DIRECCIÓN Y FINANZAS',
    label: 'Administración y SENIAT',
    keywords: ['seniat', 'facturas', 'iva', 'islr', 'igtf', 'retenciones', 'tributos', 'fiscal'],
    soloFinanzas: true,
    visibleContadora: true,
    isGlobalScope: true
  },
  {
    id: 'MOD_6_COMERCIAL',
    domainId: 'COMERCIAL',
    domainLabel: 'COMERCIAL',
    label: 'Presupuestos y APU',
    keywords: ['presupuestos', 'apu', 'propuestas', 'cartera', 'anticipos', 'cxc', 'comercial'],
    soloFinanzas: true,
    visibleContadora: true,
    isGlobalScope: false
  },
  {
    id: 'MOD_12_VENTAS',
    domainId: 'COMERCIAL',
    domainLabel: 'COMERCIAL',
    label: 'Ventas y Catálogo',
    keywords: ['ventas', 'catalogo', 'cotizaciones', 'equipos', 'precios', 'vitrina'],
    soloFinanzas: true,
    visibleContadora: true,
    isGlobalScope: false
  },
  {
    id: 'MOD_2_ZONAS',
    domainId: 'OPERACIONES_CMMS',
    domainLabel: 'OPERACIONES CMMS',
    label: 'Clientes, Sedes y Áreas',
    keywords: ['clientes', 'sedes', 'zonas', 'areas', 'clinicas', 'arquitectura'],
    soloFinanzas: false,
    visibleContadora: false,
    isGlobalScope: false
  },
  {
    id: 'MOD_3_EQUIPOS',
    domainId: 'OPERACIONES_CMMS',
    domainLabel: 'OPERACIONES CMMS',
    label: 'Parque Tecnológico y QR',
    keywords: ['equipos', 'activos', 'parque', 'qr', 'stickers', 'biomedicos'],
    soloFinanzas: false,
    visibleContadora: false,
    isGlobalScope: false
  },
  {
    id: 'MOD_4_OTS',
    domainId: 'OPERACIONES_CMMS',
    domainLabel: 'OPERACIONES CMMS',
    label: 'Órdenes de Trabajo',
    keywords: ['ordenes', 'ots', 'mantenimiento', 'correctivo', 'operaciones'],
    soloFinanzas: false,
    visibleContadora: false,
    isGlobalScope: false
  },
  {
    id: 'MOD_5_PREVENTIVOS',
    domainId: 'OPERACIONES_CMMS',
    domainLabel: 'OPERACIONES CMMS',
    label: 'Confiabilidad y MP',
    keywords: ['preventivos', 'confiabilidad', 'mp', 'nfpa99', 'planes', 'alertas'],
    soloFinanzas: false,
    visibleContadora: false,
    isGlobalScope: false
  },
  {
    id: 'MOD_8_RECURSOS',
    domainId: 'OPERACIONES_CMMS',
    domainLabel: 'OPERACIONES CMMS',
    label: 'Proveedores, Kardex y RRHH',
    keywords: ['proveedores', 'kardex', 'inventario', 'almacen', 'repuestos', 'rrhh', 'personal'],
    soloFinanzas: false,
    visibleContadora: false,
    isGlobalScope: false
  },
  {
    id: 'MOD_10_HELPDESK',
    domainId: 'INGENIERIA_SOPORTE',
    domainLabel: 'INGENIERÍA Y SOPORTE',
    label: 'Mesa de Ayuda QR',
    keywords: ['helpdesk', 'tickets', 'sla', 'qr', 'fallas', 'mesa de ayuda'],
    soloFinanzas: false,
    visibleContadora: false,
    isGlobalScope: false
  },
  {
    id: 'MOD_11_INGENIERIA',
    domainId: 'INGENIERIA_SOPORTE',
    domainLabel: 'INGENIERÍA Y SOPORTE',
    label: 'HVAC y Gases',
    keywords: ['ingenieria', 'hvac', 'btu', 'gases', 'calculadoras', 'oxigeno', 'vacio'],
    soloFinanzas: false,
    visibleContadora: false,
    isGlobalScope: false
  }
] as const;

const ROLES_ACCESO_FINANCIERO: readonly string[] = [
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE',
  'ADMINISTRACION_FINANZAS',
  'CONTADORA_SENIAT'
];

export function isRevokedUserState(estado: unknown): boolean {
  const norm = String(estado ?? '').trim().toUpperCase();
  return REVOKED_USER_STATES.includes(norm as (typeof REVOKED_USER_STATES)[number]);
}

export function isApprovedUserState(aprobado: unknown, estado: unknown): boolean {
  if (aprobado !== true) return false;
  const norm = String(estado ?? '').trim().toUpperCase();
  return !UNAUTHORIZED_USER_STATES.includes(
    norm as (typeof UNAUTHORIZED_USER_STATES)[number]
  );
}

export function getUserPermissions(
  usuarioActivo: UserSessionInput | null | undefined,
  ceoMasterEmails: readonly string[] = []
): ResolvedPermissions {
  if (!usuarioActivo) {
    return {
      isApproved: false,
      role: 'TECNICO_CAMPO',
      isCEO: false,
      isFinancialRole: false,
      isAccountingRole: false,
      isAuditorCliente: false,
      canOpenMobileApp: false,
      canOpenChat: false,
      canManageCatalogs: false,
      canOpenCeoAdmin: false
    };
  }

  const email = String(
    usuarioActivo.emailCorporativo || usuarioActivo.email || ''
  )
    .trim()
    .toLowerCase();
  const normalizedCeoEmails = ceoMasterEmails.map((e) => String(e).trim().toLowerCase());
  const isApproved = isApprovedUserState(usuarioActivo.aprobado, usuarioActivo.estado);
  const rawRole = String(usuarioActivo.rol || 'TECNICO_CAMPO').trim();
  const isCEO =
    isApproved && (rawRole === 'CEO' || (Boolean(email) && normalizedCeoEmails.includes(email)));
  const effectiveRole = isCEO ? 'CEO' : rawRole;

  const isFinancialRole =
    isApproved && (isCEO || ROLES_ACCESO_FINANCIERO.includes(effectiveRole));
  const isAccountingRole =
    isApproved &&
    (effectiveRole === 'ADMINISTRACION_FINANZAS' || effectiveRole === 'CONTADORA_SENIAT');
  const isAuditorCliente = isApproved && effectiveRole === 'AUDITOR_CLIENTE';

  return {
    isApproved,
    role: effectiveRole,
    isCEO,
    isFinancialRole,
    isAccountingRole,
    isAuditorCliente,
    canOpenMobileApp: isApproved && !isAccountingRole && !isAuditorCliente,
    canOpenChat: isApproved && !isAuditorCliente,
    canManageCatalogs:
      isApproved &&
      !isAuditorCliente &&
      (isCEO ||
        effectiveRole === 'DIRECTOR_OPERACIONES' ||
        effectiveRole === 'COORDINADOR_SEDE'),
    canOpenCeoAdmin: isCEO
  };
}

export function canAccessModule(
  moduleId: string | null | undefined,
  permissions: ResolvedPermissions
): moduleId is DesktopModuleId {
  if (!permissions.isApproved || !moduleId) {
    return false;
  }

  const mod = DESKTOP_MODULES_CONFIG.find((m) => m.id === moduleId);
  if (!mod) {
    return false;
  }

  const rol = permissions.role;
  if (
    permissions.isCEO ||
    rol === 'DIRECTOR_OPERACIONES' ||
    rol === 'COORDINADOR_SEDE'
  ) {
    return true;
  }

  if (rol === 'CONTADORA_SENIAT') {
    return mod.visibleContadora;
  }

  if (rol === 'ADMINISTRACION_FINANZAS') {
    return mod.visibleContadora || mod.id === 'MOD_2_ZONAS' || mod.id === 'MOD_8_RECURSOS';
  }

  if (rol === 'AUDITOR_CLIENTE' || permissions.isAuditorCliente) {
    // Bloqueado hasta Sprint 6B (normalización de sedeId y consultas filtradas en servidor)
    return false;
  }

  if (rol === 'ESPECIALISTA' || rol === 'TECNICO_CAMPO') {
    return !mod.soloFinanzas;
  }

  return false;
}

export function getAllowedDesktopModules(
  permissions: ResolvedPermissions
): DesktopModuleMeta[] {
  if (!permissions.isApproved || permissions.isAuditorCliente) return [];
  return DESKTOP_MODULES_CONFIG.filter((m) => canAccessModule(m.id, permissions));
}

export function getDefaultModuleForRole(
  permissions: ResolvedPermissions
): DesktopModuleId {
  const rol = permissions.role;
  if (rol === 'CONTADORA_SENIAT' || rol === 'ADMINISTRACION_FINANZAS') {
    return 'MOD_7_SENIAT';
  }
  if (
    permissions.isCEO ||
    rol === 'DIRECTOR_OPERACIONES' ||
    rol === 'COORDINADOR_SEDE'
  ) {
    return 'MOD_1_BI';
  }
  return 'MOD_4_OTS';
}
