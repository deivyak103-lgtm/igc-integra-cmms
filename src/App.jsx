import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, getDocs, setDoc, doc, getDoc, onSnapshot } from 'firebase/firestore';
import { Toaster } from 'sonner';
import {
  AlertTriangle,
  Building2,
  Clock,
  Globe,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Sliders,
  Smartphone,
  X
} from 'lucide-react';

import { auth, db } from './config/firebase';
import CorporateLogo from './components/CorporateLogo';
import { CommandPalette, MODULE_ICON_MAP } from './app/CommandPalette';
import { syncUserToInternalDirectory } from './shared/lib/directorySync';
import { registrarAuditoriaBorrado } from './shared/lib/auditLogger';
import {
  CEO_MASTER_EMAILS,
  DESKTOP_DOMAINS,
  canAccessModule,
  getAllowedDesktopModules,
  getDefaultModuleForRole,
  getUserPermissions,
  isApprovedUserState,
  isRevokedUserState
} from './shared/lib/permissions';
import { readUrlParam, writeUrlParam } from './shared/hooks/useUrlState';
import {
  Badge,
  Button,
  EmptyState,
  ModuleErrorBoundary,
  Tooltip,
  TooltipProvider
} from './shared/ui';

// Tiempo máximo de inactividad permitido: 30 minutos
const INACTIVIDAD_LIMITE_MS = 30 * 60 * 1000;
const INACTIVIDAD_THROTTLE_MS = 1000;
const STORAGE_KEY_LAST_ACTIVITY = 'igc_last_activity_ts';

const limpiarEstadoSensibleAlCerrarSesion = () => {
  if (typeof window !== 'undefined') {
    window.__igcActiveUserProfile = null;
  }
  try {
    localStorage.removeItem('igc_firma_ceo_base64');
    localStorage.removeItem('igc_chat_cache_v1');
    localStorage.removeItem('igc_internal_chat_v1');
    localStorage.removeItem(STORAGE_KEY_LAST_ACTIVITY);
  } catch {
    // Ignorar errores de storage restringido
  }
};

const obtenerInicialesUsuario = (nombre = '', email = '') => {
  const base = String(nombre || email || 'IG').trim();
  const partes = base.split(/\s+/).filter(Boolean);
  if (partes.length >= 2) {
    return `${partes[0][0]}${partes[1][0]}`.toUpperCase();
  }
  return base.slice(0, 2).toUpperCase();
};

// ============================================================================
// CARGA PEREZOSA (LAZY LOADING) DE LOS MÓDULOS CORPORATIVOS
// ============================================================================
const DashboardV3Container = React.lazy(() =>
  import('./pages/dashboard/DashboardV3Container')
);
const ZoneBuilder = React.lazy(() => import('./pages/assets/ZoneBuilder'));
const EquipmentCatalog = React.lazy(() => import('./pages/assets/EquipmentCatalog'));
const WorkOrders = React.lazy(() => import('./pages/maintenance/WorkOrders'));
const PreventiveAlerts = React.lazy(() => import('./pages/maintenance/PreventiveAlerts'));
const BudgetsPortal = React.lazy(() => import('./pages/finance/BudgetsV3Container'));
const ResourcesPortal = React.lazy(() => import('./pages/resources/ResourcesPortal'));
const MobileFieldApp = React.lazy(() => import('./pages/mobile/MobileFieldApp'));
const HelpdeskPortal = React.lazy(() => import('./pages/maintenance/HelpdeskPortal'));
const EngineeringCalculators = React.lazy(() =>
  import('./pages/maintenance/EngineeringCalculators')
);
const SalesCatalogPortal = React.lazy(() =>
  import('./pages/finance/SalesCatalogPortal')
);
const PublicStorefront = React.lazy(() =>
  import('./features/catalog/PublicStorefront')
);
const LoginPortal = React.lazy(() => import('./pages/auth/LoginPortal'));
const CatalogManagerModal = React.lazy(() =>
  import('./components/CatalogManagerModal')
);
const CorporateChat = React.lazy(() => import('./components/CorporateChat'));
const CeoControlModal = React.lazy(() =>
  import('./features/admin/CeoControlModal')
);

export default function App() {
  // ============================================================================
  // DETECTOR ESTRICTO DE LOS 3 SUBDOMINIOS CORPORATIVOS:
  // 1. catalogo.igcintegra.com -> Catálogo Público Directo (solo catalogo_publico)
  // 2. appmovil.igcintegra.com -> App Móvil de Campo a Pantalla Completa
  // 3. app.igcintegra.com      -> Panel ERP de Escritorio Completo (Modo PC)
  // ============================================================================
  const [modoCatalogoPublicoExterno, setModoCatalogoPublicoExterno] = useState(() => {
    try {
      const host = window.location.hostname.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      return host.startsWith('catalogo.') || params.get('catalogo') === 'publico';
    } catch {
      return false;
    }
  });

  const [vistaMovilPantallaCompleta, setVistaMovilPantallaCompleta] = useState(() => {
    try {
      const host = window.location.hostname.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      if (
        host.startsWith('appmovil.') ||
        host.includes('appmovil') ||
        params.get('modo') === 'movil'
      ) {
        return true;
      }
      if (host.startsWith('app.') && window.innerWidth >= 768) {
        return false;
      }
      return window.innerWidth < 768;
    } catch {
      return false;
    }
  });

  // 1. Estado Real de Sesión Firebase Auth + Perfil Zero-Trust en igc_usuarios/{uid}
  const [cargandoSesionAuth, setCargandoSesionAuth] = useState(true);
  const [usuarioActivo, setUsuarioActivo] = useState(null);
  const [avisoCierreInactividad, setAvisoCierreInactividad] = useState('');
  const [avisoReconexionPerfil, setAvisoReconexionPerfil] = useState('');

  // 2. Navegación de los 11 Módulos de Escritorio + Paleta Ctrl+K
  const [moduloActivo, setModuloActivoState] = useState(() => {
    return readUrlParam('module') || 'MOD_4_OTS';
  });
  const [menuLateralAbierto, setMenuLateralAbierto] = useState(true);
  const [drawerLateralMovilAbierto, setDrawerLateralMovilAbierto] = useState(false);
  const [paletaComandosAbierta, setPaletaComandosAbierta] = useState(false);

  // 3. Selector Global de Sede Activa
  const [sedesDisponibles, setSedesDisponibles] = useState([]);
  const [sedeActivaId, setSedeActivaId] = useState(() => {
    try {
      return localStorage.getItem('igc_sede_activa_id') || 'TODAS';
    } catch {
      return 'TODAS';
    }
  });

  // 4. Estado global de Directorio, Modal CEO, Catálogos y Bitácora
  const [modalUsuariosAbierto, setModalUsuariosAbierto] = useState(false);
  const [modalCatalogosAbierto, setModalCatalogosAbierto] = useState(false);
  const [usuariosRegistrados, setUsuariosRegistrados] = useState([]);
  const [solicitudesPendientes, setSolicitudesPendientes] = useState([]);
  const [usuariosSuspendidos, setUsuariosSuspendidos] = useState([]);
  const [bitacoraBorrados, setBitacoraBorrados] = useState([]);

  // 5. Chat Interno Corporativo Unificado (<CorporateChat />)
  const [chatAbierto, setChatAbierto] = useState(false);
  const [conteoMensajesChat, setConteoMensajesChat] = useState(0);

  const ultimaActividadMsRef = useRef(0);
  const ultimoThrottleActividadRef = useRef(0);
  const usuarioActivoRef = useRef(null);
  const moduloInicializadoUidRef = useRef(null);
  const ceoDirectorioSincronizadoUidRef = useRef(null);

  useEffect(() => {
    usuarioActivoRef.current = usuarioActivo;
  }, [usuarioActivo]);

  // Purga inicial de almacenamiento legacy inseguro y listas negras huérfanas en localStorage
  useEffect(() => {
    try {
      localStorage.removeItem('igc_session_user');
      localStorage.removeItem('igc_usuarios_registrados');
      localStorage.removeItem('igc_solicitudes_acceso');
      localStorage.removeItem('igc_ceo_custom_password');

      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const key = localStorage.key(i);
        if (key && key.startsWith('igc_deleted_')) {
          localStorage.removeItem(key);
        }
      }
    } catch {
      // Ignorar
    }
  }, []);

  // ============================================================================
  // ESCUCHADOR OFICIAL FIREBASE AUTH + VERIFICACIÓN ZERO-TRUST igc_usuarios/{uid}
  // ============================================================================
  useEffect(() => {
    let unsubPerfil = null;
    let fallbackTimer = null;

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubPerfil) {
        unsubPerfil();
        unsubPerfil = null;
      }
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }

      if (!fbUser) {
        setUsuarioActivo(null);
        usuarioActivoRef.current = null;
        moduloInicializadoUidRef.current = null;
        ceoDirectorioSincronizadoUidRef.current = null;
        setAvisoReconexionPerfil('');
        if (typeof window !== 'undefined') {
          window.__igcActiveUserProfile = null;
        }
        setCargandoSesionAuth(false);
        return;
      }

      const emailAuth = (fbUser.email || '').trim().toLowerCase();
      const esCorreoCEO = CEO_MASTER_EMAILS.includes(emailAuth);
      const refPerfil = doc(db, 'igc_usuarios', fbUser.uid);

      unsubPerfil = onSnapshot(
        refPerfil,
        async (docSnap) => {
          setAvisoReconexionPerfil('');

          if (!docSnap.exists()) {
            if (esCorreoCEO) {
              const perfilCEO = {
                uid: fbUser.uid,
                email: emailAuth,
                emailCorporativo: emailAuth,
                nombre:
                  emailAuth === 'admin@igcintegra.com'
                    ? 'Administrador Maestro IGC'
                    : 'Ing. Deivy Meléndez',
                cargo: 'Presidente / CEO',
                especialidad: 'Ingeniería Hospitalaria (NFPA 99)',
                rol: 'CEO',
                aprobado: true,
                estado: 'ACTIVO',
                permisoFirma: true,
                sedeAsignada: 'TODAS',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              };
              try {
                await setDoc(refPerfil, perfilCEO);
                await syncUserToInternalDirectory(fbUser.uid, perfilCEO).catch(() => {});
              } catch (err) {
                console.error('Error creando perfil inicial CEO:', err);
              }
              const sesionCEO = { id: fbUser.uid, ...perfilCEO };
              setUsuarioActivo(sesionCEO);
              usuarioActivoRef.current = sesionCEO;
              if (typeof window !== 'undefined') window.__igcActiveUserProfile = sesionCEO;
              setCargandoSesionAuth(false);
              return;
            }

            const perfilPendienteMem = {
              id: fbUser.uid,
              uid: fbUser.uid,
              email: emailAuth,
              emailCorporativo: emailAuth,
              nombre: fbUser.displayName || emailAuth.split('@')[0] || 'Solicitante',
              cargo: 'Técnico de Campo',
              rol: 'TECNICO_CAMPO',
              aprobado: false,
              estado: 'PENDIENTE',
              permisoFirma: false
            };
            setUsuarioActivo(perfilPendienteMem);
            usuarioActivoRef.current = perfilPendienteMem;
            if (typeof window !== 'undefined') {
              window.__igcActiveUserProfile = perfilPendienteMem;
            }
            setCargandoSesionAuth(false);

            if (!fallbackTimer) {
              fallbackTimer = setTimeout(async () => {
                try {
                  const verificacion = await getDoc(refPerfil);
                  if (!verificacion.exists() && auth.currentUser?.uid === fbUser.uid) {
                    const ahora = new Date().toISOString();
                    await setDoc(
                      refPerfil,
                      {
                        uid: fbUser.uid,
                        email: emailAuth,
                        emailCorporativo: emailAuth,
                        nombre:
                          fbUser.displayName || emailAuth.split('@')[0] || 'Solicitante',
                        cargo: 'Técnico de Campo',
                        especialidad: 'Ingeniería Hospitalaria (NFPA 99)',
                        rol: 'TECNICO_CAMPO',
                        aprobado: false,
                        estado: 'PENDIENTE',
                        permisoFirma: false,
                        sedeAsignada: 'TODAS',
                        fechaSolicitud: ahora,
                        createdAt: ahora,
                        updatedAt: ahora
                      },
                      { merge: true }
                    );
                  }
                } catch (err) {
                  console.warn('Verificación diferida de perfil:', err?.code || err);
                }
              }, 3000);
            }
            return;
          }

          if (fallbackTimer) {
            clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }

          const rawData = docSnap.data() || {};
          const { password: _legacyPassword, ...datosLimpios } = rawData;

          const rolEfectivo = esCorreoCEO ? 'CEO' : datosLimpios.rol || 'TECNICO_CAMPO';
          const estadoEfectivo = esCorreoCEO ? 'ACTIVO' : datosLimpios.estado || 'PENDIENTE';
          const aprobadoEfectivo = esCorreoCEO
            ? true
            : isApprovedUserState(datosLimpios.aprobado, estadoEfectivo);

          const perfilConsolidado = {
            ...datosLimpios,
            id: docSnap.id,
            uid: fbUser.uid,
            email: emailAuth,
            emailCorporativo: emailAuth,
            rol: rolEfectivo,
            aprobado: aprobadoEfectivo,
            estado: estadoEfectivo,
            permisoFirma: esCorreoCEO ? true : Boolean(datosLimpios.permisoFirma)
          };

          if (esCorreoCEO && ceoDirectorioSincronizadoUidRef.current !== fbUser.uid) {
            ceoDirectorioSincronizadoUidRef.current = fbUser.uid;
            syncUserToInternalDirectory(fbUser.uid, perfilConsolidado).catch(() => {});
          }

          setUsuarioActivo(perfilConsolidado);
          usuarioActivoRef.current = perfilConsolidado;

          if (typeof window !== 'undefined') {
            window.__igcActiveUserProfile = perfilConsolidado;
          }
          setCargandoSesionAuth(false);
        },
        (errorSnap) => {
          console.error('Error leyendo perfil Zero-Trust:', errorSnap);
          const actualEnMemoria = usuarioActivoRef.current;

          // Si ya existía una sesión aprobada en memoria, NO degradarla a PENDIENTE ante microcortes
          if (
            actualEnMemoria &&
            actualEnMemoria.uid === fbUser.uid &&
            isApprovedUserState(actualEnMemoria.aprobado, actualEnMemoria.estado)
          ) {
            setAvisoReconexionPerfil(
              'Reconectando verificación de perfil con Cloud Firestore. Tu sesión activa se mantiene en memoria.'
            );
            setCargandoSesionAuth(false);
            return;
          }

          if (esCorreoCEO) {
            const perfilEmergenciaCEO = {
              id: fbUser.uid,
              uid: fbUser.uid,
              email: emailAuth,
              emailCorporativo: emailAuth,
              nombre:
                emailAuth === 'admin@igcintegra.com'
                  ? 'Administrador Maestro IGC'
                  : 'Ing. Deivy Meléndez',
              cargo: 'Presidente / CEO',
              rol: 'CEO',
              aprobado: true,
              estado: 'ACTIVO',
              permisoFirma: true
            };
            setUsuarioActivo(perfilEmergenciaCEO);
            usuarioActivoRef.current = perfilEmergenciaCEO;
          } else {
            const pendienteFallback = {
              id: fbUser.uid,
              uid: fbUser.uid,
              email: emailAuth,
              nombre: fbUser.displayName || emailAuth,
              rol: 'TECNICO_CAMPO',
              aprobado: false,
              estado: 'PENDIENTE'
            };
            setUsuarioActivo(pendienteFallback);
            usuarioActivoRef.current = pendienteFallback;
          }
          setCargandoSesionAuth(false);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubPerfil) unsubPerfil();
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, []);

  // ============================================================================
  // PERMISOS RBAC CENTRALIZADOS + NAVEGACIÓN POR URL (?module=)
  // ============================================================================
  const permissions = useMemo(
    () => getUserPermissions(usuarioActivo, CEO_MASTER_EMAILS),
    [usuarioActivo]
  );

  const {
    isApproved: usuarioEstaAprobado,
    isCEO: esCEO,
    isFinancialRole: esRolFinanciero,
    isAccountingRole: esRolContable,
    isAuditorCliente: esAuditorCliente
  } = permissions;

  const modulosPermitidos = useMemo(
    () => getAllowedDesktopModules(permissions),
    [permissions]
  );

  const enEscritorioActivo =
    !modoCatalogoPublicoExterno &&
    usuarioEstaAprobado &&
    !(vistaMovilPantallaCompleta && !esAuditorCliente);

  const seleccionarModulo = useCallback(
    (candidateModuleId) => {
      if (modulosPermitidos.length === 0) {
        setDrawerLateralMovilAbierto(false);
        if (enEscritorioActivo) {
          writeUrlParam('module', null);
        }
        return;
      }
      const defaultMod = getDefaultModuleForRole(permissions);
      const target = canAccessModule(candidateModuleId, permissions)
        ? candidateModuleId
        : canAccessModule(defaultMod, permissions)
        ? defaultMod
        : modulosPermitidos[0].id;
      setModuloActivoState(target);
      setDrawerLateralMovilAbierto(false);
      if (enEscritorioActivo) {
        writeUrlParam('module', target);
      }
    },
    [enEscritorioActivo, modulosPermitidos, permissions]
  );

  // Inicialización por UID respetando ?module= válido en URL o módulo por defecto del rol
  useEffect(() => {
    if (!usuarioEstaAprobado || !usuarioActivo?.uid) return;
    if (moduloInicializadoUidRef.current === usuarioActivo.uid) return;

    moduloInicializadoUidRef.current = usuarioActivo.uid;
    if (modulosPermitidos.length === 0) {
      if (!modoCatalogoPublicoExterno && !(vistaMovilPantallaCompleta && !esAuditorCliente)) {
        writeUrlParam('module', null);
      }
      return;
    }

    const fromUrl = readUrlParam('module');
    const defaultMod = getDefaultModuleForRole(permissions);
    const inicial =
      fromUrl && canAccessModule(fromUrl, permissions)
        ? fromUrl
        : canAccessModule(defaultMod, permissions)
        ? defaultMod
        : modulosPermitidos[0].id;

    setModuloActivoState(inicial);
    if (!modoCatalogoPublicoExterno && !(vistaMovilPantallaCompleta && !esAuditorCliente)) {
      writeUrlParam('module', inicial);
    }
  }, [
    esAuditorCliente,
    modoCatalogoPublicoExterno,
    modulosPermitidos,
    permissions,
    usuarioActivo?.uid,
    usuarioEstaAprobado,
    vistaMovilPantallaCompleta
  ]);

  // Guarda continua de autorización sobre moduloActivo + sincronización con URL y botón Atrás
  useEffect(() => {
    if (!usuarioEstaAprobado) return;
    if (modulosPermitidos.length === 0) {
      if (enEscritorioActivo) {
        writeUrlParam('module', null);
      }
      return;
    }

    if (!canAccessModule(moduloActivo, permissions)) {
      const fallback = getDefaultModuleForRole(permissions);
      const safeFallback = canAccessModule(fallback, permissions)
        ? fallback
        : modulosPermitidos[0].id;
      setModuloActivoState(safeFallback);
      if (enEscritorioActivo) {
        writeUrlParam('module', safeFallback);
      }
      return;
    }

    if (enEscritorioActivo) {
      writeUrlParam('module', moduloActivo);
    }
  }, [
    enEscritorioActivo,
    moduloActivo,
    modulosPermitidos,
    permissions,
    usuarioEstaAprobado
  ]);

  useEffect(() => {
    if (!enEscritorioActivo) return undefined;
    const onPopState = () => {
      if (modulosPermitidos.length === 0) {
        writeUrlParam('module', null);
        return;
      }
      const raw = readUrlParam('module');
      const defaultMod = getDefaultModuleForRole(permissions);
      const valid =
        raw && canAccessModule(raw, permissions)
          ? raw
          : canAccessModule(defaultMod, permissions)
          ? defaultMod
          : modulosPermitidos[0].id;
      setModuloActivoState(valid);
      writeUrlParam('module', valid);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [enEscritorioActivo, modulosPermitidos, permissions]);

  // ============================================================================
  // CIERRE AUTOMÁTICO POR INACTIVIDAD (30 MIN) CON THROTTLE 1s Y SYNC MULTIPESTAÑA
  // ============================================================================
  useEffect(() => {
    if (!usuarioActivo?.uid) return undefined;

    let timerId = null;

    const leerUltimaActividadCompartida = () => {
      let compartida;
      try {
        compartida = Number(localStorage.getItem(STORAGE_KEY_LAST_ACTIVITY) || 0);
      } catch {
        compartida = 0;
      }
      return Math.max(ultimaActividadMsRef.current, compartida || 0);
    };

    const ejecutarCierrePorInactividad = async () => {
      const ultimaGlobal = leerUltimaActividadCompartida();
      const restante = INACTIVIDAD_LIMITE_MS - (Date.now() - ultimaGlobal);

      if (restante > 1000) {
        ultimaActividadMsRef.current = ultimaGlobal;
        if (timerId) clearTimeout(timerId);
        timerId = setTimeout(ejecutarCierrePorInactividad, restante);
        return;
      }

      limpiarEstadoSensibleAlCerrarSesion();
      try {
        await signOut(auth);
      } catch (err) {
        console.error('Error cerrando sesión por inactividad:', err);
      }
      setUsuarioActivo(null);
      setModalUsuariosAbierto(false);
      setModalCatalogosAbierto(false);
      setPaletaComandosAbierta(false);
      setChatAbierto(false);
      setAvisoCierreInactividad(
        'Por seguridad corporativa Zero-Trust, tu sesión se cerró automáticamente tras 30 minutos de inactividad.'
      );
    };

    const programarTemporizador = (duracionMs = INACTIVIDAD_LIMITE_MS) => {
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(ejecutarCierrePorInactividad, Math.max(1000, duracionMs));
    };

    const registrarActividadLocal = (forzar = false) => {
      const ahora = Date.now();
      if (!forzar && ahora - ultimoThrottleActividadRef.current < INACTIVIDAD_THROTTLE_MS) {
        return;
      }
      ultimoThrottleActividadRef.current = ahora;
      ultimaActividadMsRef.current = ahora;
      try {
        localStorage.setItem(STORAGE_KEY_LAST_ACTIVITY, String(ahora));
      } catch {
        // Ignorar
      }
      programarTemporizador(INACTIVIDAD_LIMITE_MS);
    };

    const manejarStorageExterno = (ev) => {
      if (ev.key === STORAGE_KEY_LAST_ACTIVITY && ev.newValue) {
        const tsExterno = Number(ev.newValue);
        if (!Number.isNaN(tsExterno) && tsExterno > ultimaActividadMsRef.current) {
          ultimaActividadMsRef.current = tsExterno;
          const restante = INACTIVIDAD_LIMITE_MS - (Date.now() - tsExterno);
          if (restante > 0) {
            programarTemporizador(restante);
          }
        }
      }
    };

    const verificarAlVolverAPestana = () => {
      if (document.visibilityState === 'visible') {
        const ultimaGlobal = leerUltimaActividadCompartida();
        if (Date.now() - ultimaGlobal >= INACTIVIDAD_LIMITE_MS) {
          ejecutarCierrePorInactividad();
        } else {
          registrarActividadLocal(true);
        }
      }
    };

    const manejarEventoUsuario = () => registrarActividadLocal(false);

    const eventosActividad = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
      'click'
    ];

    eventosActividad.forEach((ev) =>
      window.addEventListener(ev, manejarEventoUsuario, { passive: true })
    );
    window.addEventListener('storage', manejarStorageExterno);
    document.addEventListener('visibilitychange', verificarAlVolverAPestana);
    registrarActividadLocal(true);

    return () => {
      if (timerId) clearTimeout(timerId);
      eventosActividad.forEach((ev) =>
        window.removeEventListener(ev, manejarEventoUsuario)
      );
      window.removeEventListener('storage', manejarStorageExterno);
      document.removeEventListener('visibilitychange', verificarAlVolverAPestana);
    };
  }, [usuarioActivo?.uid]);

  useEffect(() => {
    window.onAuditLogAddedIGC = (nuevoLog) => {
      if (!nuevoLog) return;
      setBitacoraBorrados((prev) =>
        Array.isArray(nuevoLog) ? nuevoLog : [nuevoLog, ...prev]
      );
    };
    return () => {
      window.onAuditLogAddedIGC = null;
    };
  }, []);

  // ============================================================================
  // CARGA GLOBAL POR SESIÓN APROBADA (SIN DEPENDENCIA DE moduloActivo)
  // ============================================================================
  const cargarBitacoraAuditoria = useCallback(async () => {
    if (!esCEO) return;
    try {
      const logs = [];
      const snapLogs = await getDocs(collection(db, 'igc_audit_logs'));
      snapLogs.forEach((d) => logs.push({ id: d.id, ...d.data() }));
      logs.sort((a, b) => String(b.fechaISO || '').localeCompare(String(a.fechaISO || '')));
      setBitacoraBorrados(logs);
    } catch (error) {
      console.error('Error cargando bitácora de auditoría:', error);
    }
  }, [esCEO]);

  const cargarSedesGlobales = useCallback(async () => {
    if (!usuarioEstaAprobado || esAuditorCliente) {
      setSedesDisponibles([]);
      return;
    }
    try {
      const mapaSedes = new Map();
      let leyoNubeExitosamente = false;

      try {
        const snap = await getDocs(collection(db, 'zones'));
        leyoNubeExitosamente = true;
        snap.forEach((d) => {
          const data = d.data() || {};
          if (
            !data.parentId ||
            data.parentId === 'ROOT' ||
            data.tipo === 'CLIENTE' ||
            data.tipo === 'SEDE'
          ) {
            mapaSedes.set(d.id, { id: d.id, ...data });
          }
        });
      } catch (e) {
        console.warn('Usando respaldo offline de sedes:', e?.code || e);
      }

      if (leyoNubeExitosamente) {
        const listaNube = Array.from(mapaSedes.values());
        setSedesDisponibles(listaNube);
        try {
          localStorage.setItem('igc_zones_cache', JSON.stringify(listaNube));
        } catch {
          // Ignorar
        }
        setSedeActivaId((prevId) => {
          if (prevId !== 'TODAS' && !listaNube.some((s) => s.id === prevId)) {
            try {
              localStorage.setItem('igc_sede_activa_id', 'TODAS');
            } catch {
              // Ignorar
            }
            return 'TODAS';
          }
          return prevId;
        });
        return;
      }

      // Solo cuando !leyoNubeExitosamente se usa el respaldo local
      try {
        const locales = JSON.parse(localStorage.getItem('igc_zones_cache') || '[]');
        if (Array.isArray(locales)) {
          locales.forEach((z) => {
            if (!z || !z.id) return;
            if (
              !z.parentId ||
              z.parentId === 'ROOT' ||
              z.tipo === 'SEDE' ||
              z.tipo === 'CLIENTE'
            ) {
              mapaSedes.set(z.id, z);
            }
          });
        }
      } catch {
        // Ignorar
      }

      setSedesDisponibles(Array.from(mapaSedes.values()));
    } catch (error) {
      console.error('Error cargando sedes:', error);
      setSedesDisponibles([]);
    }
  }, [esAuditorCliente, usuarioEstaAprobado]);

  const cargarUsuariosYSolicitudes = useCallback(async () => {
    if (!usuarioEstaAprobado || esAuditorCliente) return;

    if (!esCEO) {
      try {
        const activosInternos = [];
        const snapDir = await getDocs(collection(db, 'igc_directorio_interno'));
        snapDir.forEach((d) => {
          const data = d.data() || {};
          if (isApprovedUserState(data.aprobado, data.estado)) {
            activosInternos.push({
              ...data,
              id: d.id,
              uid: data.uid || d.id
            });
          }
        });
        setUsuariosRegistrados(activosInternos);
        setSolicitudesPendientes([]);
        setUsuariosSuspendidos([]);
      } catch (err) {
        console.warn('Directorio interno no disponible:', err?.code || err);
      }
      return;
    }

    try {
      const aprobados = [];
      const pendientes = [];
      const suspendidos = [];

      const snapU = await getDocs(collection(db, 'igc_usuarios'));
      snapU.forEach((d) => {
        const raw = d.data() || {};
        const { password: _discard, ...perfil } = raw;
        const correo = String(perfil.email || '').trim().toLowerCase();
        if (!correo) return;

        const esCuentaMaestra = CEO_MASTER_EMAILS.includes(correo);
        const estadoNormalizado = esCuentaMaestra
          ? 'ACTIVO'
          : String(perfil.estado || 'PENDIENTE').toUpperCase();
        const item = {
          ...perfil,
          id: d.id,
          uid: perfil.uid || d.id,
          email: correo,
          estado: estadoNormalizado,
          aprobado: esCuentaMaestra
            ? true
            : isApprovedUserState(perfil.aprobado, estadoNormalizado),
          rol: esCuentaMaestra ? 'CEO' : perfil.rol || 'TECNICO_CAMPO'
        };

        if (!esCuentaMaestra && isRevokedUserState(estadoNormalizado)) {
          suspendidos.push({ ...item, origenColeccion: 'igc_usuarios' });
        } else if (item.aprobado === true) {
          aprobados.push(item);
        } else {
          pendientes.push({ ...item, origenColeccion: 'igc_usuarios' });
        }
      });

      setUsuariosRegistrados(aprobados);
      setSolicitudesPendientes(pendientes);
      setUsuariosSuspendidos(suspendidos);
    } catch (error) {
      console.error('Error cargando directorio de usuarios desde Firestore:', error);
    }
  }, [esAuditorCliente, esCEO, usuarioEstaAprobado]);

  useEffect(() => {
    if (!usuarioEstaAprobado) return;

    cargarSedesGlobales();
    if (!esAuditorCliente) {
      cargarUsuariosYSolicitudes();
    } else {
      setUsuariosRegistrados([]);
      setSolicitudesPendientes([]);
      setUsuariosSuspendidos([]);
    }
    if (esCEO) {
      cargarBitacoraAuditoria();
    }
  }, [
    cargarBitacoraAuditoria,
    cargarSedesGlobales,
    cargarUsuariosYSolicitudes,
    esAuditorCliente,
    esCEO,
    usuarioActivo?.uid,
    usuarioEstaAprobado
  ]);

  const cerrarSesion = async () => {
    limpiarEstadoSensibleAlCerrarSesion();
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Error al cerrar sesión:', err);
    }
    setUsuarioActivo(null);
    setModalUsuariosAbierto(false);
    setModalCatalogosAbierto(false);
    setPaletaComandosAbierta(false);
    setChatAbierto(false);
  };

  // ============================================================================
  // PUERTA 1: VITRINA PÚBLICA EXTERNA (catalogo.igcintegra.com o ?catalogo=publico)
  // ============================================================================
  if (modoCatalogoPublicoExterno) {
    return (
      <TooltipProvider delayDuration={200}>
        <Toaster position="top-right" richColors closeButton />
        <div className="min-h-dvh bg-slate-50 p-3 text-slate-900">
          <div className="mx-auto mb-3 flex max-w-7xl flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-2xs">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
              <Globe className="h-4 w-4 text-indigo-600 shrink-0" />
              <span>CATÁLOGO COMERCIAL OFICIAL · IGC INTEGRA, C.A. (RIF: J-507899632)</span>
            </span>

            <Button
              variant="primary"
              size="sm"
              leftIcon={<LogIn className="h-3.5 w-3.5" />}
              onClick={() => {
                window.history.replaceState({}, document.title, window.location.pathname);
                setModoCatalogoPublicoExterno(false);
              }}
            >
              Acceso Personal IGC INTEGRA
            </Button>
          </div>

          <div className="mx-auto max-w-7xl">
            <ModuleErrorBoundary>
              <Suspense
                fallback={
                  <div className="flex items-center justify-center gap-2 py-14 text-sm font-medium text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                    <span>Cargando Catálogo Público IGC INTEGRA...</span>
                  </div>
                }
              >
                <PublicStorefront />
              </Suspense>
            </ModuleErrorBoundary>
          </div>
        </div>
      </TooltipProvider>
    );
  }

  // Pantalla de verificación inicial de Firebase Auth
  if (cargandoSesionAuth) {
    return (
      <div className="min-h-dvh bg-slate-950 text-white flex flex-col items-center justify-center gap-4 px-4">
        <div className="bg-white rounded-xl p-2.5 shadow-md">
          <CorporateLogo maxHeight="48px" maxWidth="160px" />
        </div>
        <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
          <span>Verificando sesión segura Zero-Trust en Firebase Authentication...</span>
        </div>
      </div>
    );
  }

  // Pantalla de Inicio de Sesión si no hay sesión autenticada
  if (!usuarioActivo) {
    return (
      <div>
        <Toaster position="top-right" richColors closeButton />
        {avisoCierreInactividad && (
          <div className="bg-red-900 text-white px-4 py-2.5 text-center text-xs font-semibold flex items-center justify-center gap-2">
            <Clock className="h-4 w-4 shrink-0" />
            <span>{avisoCierreInactividad}</span>
          </div>
        )}
        <Suspense
          fallback={
            <div className="min-h-dvh bg-slate-950 text-white flex flex-col items-center justify-center gap-4 px-4">
              <div className="bg-white rounded-xl p-2.5 shadow-md">
                <CorporateLogo maxHeight="48px" maxWidth="160px" />
              </div>
              <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-300">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
                <span>Cargando portal seguro IGC INTEGRA...</span>
              </div>
            </div>
          }
        >
          <LoginPortal
            onLoginSuccess={() => {
              setAvisoCierreInactividad('');
              const host = window.location.hostname.toLowerCase();
              if (host.startsWith('appmovil.') || host.includes('appmovil')) {
                setVistaMovilPantallaCompleta(true);
              } else if (host.startsWith('app.') && window.innerWidth >= 768) {
                setVistaMovilPantallaCompleta(false);
              } else if (window.innerWidth < 768) {
                setVistaMovilPantallaCompleta(true);
              }
            }}
          />
        </Suspense>
      </div>
    );
  }

  // ============================================================================
  // BLOQUEO ESTRICTO ZERO-TRUST MIENTRAS !usuarioEstaAprobado (CERO LECTURAS FIRESTORE)
  // ============================================================================
  if (!usuarioEstaAprobado) {
    const fueSuspendido = isRevokedUserState(usuarioActivo.estado);

    return (
      <div className="min-h-dvh bg-slate-950 flex items-center justify-center p-5">
        <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-800 bg-white shadow-2xl">
          <div className="bg-[#0f172a] px-6 py-6 text-center text-white border-b border-slate-800">
            <div className="mb-3 inline-flex items-center justify-center bg-white rounded-xl p-2 shadow-sm">
              <CorporateLogo maxHeight="44px" maxWidth="150px" />
            </div>
            <h2 className="text-lg font-bold tracking-tight">
              Acceso pendiente de aprobación por Presidencia
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Control de Acceso Zero-Trust · IGC INTEGRA, C.A.
            </p>
          </div>

          <div className="p-6 text-center">
            <div
              className={`mx-auto mb-3.5 inline-flex h-12 w-12 items-center justify-center rounded-full ${
                fueSuspendido
                  ? 'bg-red-50 text-red-600 ring-1 ring-red-200'
                  : 'bg-amber-50 text-amber-600 ring-1 ring-amber-200'
              }`}
            >
              <Lock className="h-6 w-6" />
            </div>

            <div className="text-sm font-bold text-slate-900 mb-1.5">
              {fueSuspendido
                ? 'Tu cuenta no cuenta con autorización activa'
                : 'Acceso pendiente de aprobación por Presidencia'}
            </div>

            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Tu cuenta <strong className="text-slate-900">{usuarioActivo.email}</strong>{' '}
              fue autenticada en Firebase, pero requiere autorización expresa de
              Presidencia (CEO) para consultar módulos operativos o financieros de IGC
              INTEGRA.
            </p>

            <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-left text-xs text-slate-700 space-y-1">
              <div>
                <span className="font-semibold text-slate-900">Solicitante:</span>{' '}
                {usuarioActivo.nombre || 'Registrado'}
              </div>
              <div>
                <span className="font-semibold text-slate-900">
                  Rol inicial asignado:
                </span>{' '}
                {usuarioActivo.rol || 'TECNICO_CAMPO'}
              </div>
              <div>
                <span className="font-semibold text-slate-900">Estado actual:</span>{' '}
                {usuarioActivo.estado || 'PENDIENTE'}
              </div>
            </div>

            <Button
              variant="danger"
              className="w-full"
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={cerrarSesion}
            >
              Cerrar Sesión
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const sedeObjetoActivo =
    sedeActivaId === 'TODAS'
      ? { id: 'TODAS', nombre: 'Todas las Sedes Consolidado', codigo: 'GLOBAL' }
      : (sedesDisponibles || []).find((s) => s.id === sedeActivaId) || {
          id: sedeActivaId,
          nombre: 'Todas las Sedes Consolidado',
          codigo: 'GLOBAL'
        };

  const propsUniversalesModulo = {
    sedeActivaId,
    sedeActivaNombre: sedeObjetoActivo.nombre,
    sedeActiva: sedeObjetoActivo,
    selectedZoneId: sedeActivaId,
    usuarioActivo,
    currentUser: usuarioActivo,
    usuariosDirectorio: usuariosRegistrados,
    esRolContable,
    esRolFinanciero,
    esCEO,
    registrarAuditoriaBorrado,
    onSedesChange: cargarSedesGlobales
  };

  // ============================================================================
  // PUERTA 2: APP MÓVIL NATIVA A PANTALLA COMPLETA (appmovil.igcintegra.com)
  // ============================================================================
  if (vistaMovilPantallaCompleta && !esAuditorCliente) {
    return (
      <TooltipProvider delayDuration={200}>
        <Toaster position="top-right" richColors closeButton />
        <div className="min-h-dvh w-full bg-slate-50 flex flex-col">
          <ModuleErrorBoundary>
            <Suspense
              fallback={
                <div className="flex items-center justify-center gap-2 py-14 text-sm font-medium text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  <span>Iniciando App Móvil IGC INTEGRA...</span>
                </div>
              }
            >
              <MobileFieldApp
                {...propsUniversalesModulo}
                modoPantallaCompleta={true}
                sedesDisponibles={sedesDisponibles}
                onCambiarSede={(nuevaSedeId) => {
                  setSedeActivaId(nuevaSedeId);
                  try {
                    localStorage.setItem('igc_sede_activa_id', nuevaSedeId);
                  } catch {
                    // Ignorar
                  }
                }}
                onIrAEscritorioERP={() => setVistaMovilPantallaCompleta(false)}
                onCerrarSesion={cerrarSesion}
              />
            </Suspense>
          </ModuleErrorBoundary>
        </div>
      </TooltipProvider>
    );
  }

  const esVistaGlobalFinanciera =
    moduloActivo === 'MOD_1_BI' || moduloActivo === 'MOD_7_SENIAT';

  const abrirPanelCeo = () => {
    cargarUsuariosYSolicitudes();
    cargarBitacoraAuditoria();
    setModalUsuariosAbierto(true);
  };

  const renderSidebarContent = (expandido, esDrawerMovil = false) => (
    <div className="flex h-full flex-col bg-[#0f172a] text-slate-200 select-none">
      {/* CABECERA SIDEBAR CON PASTILLA BLANCA DE ALTO CONTRASTE */}
      <div
        className={`flex h-14 shrink-0 items-center border-b border-slate-800/90 ${
          expandido ? 'justify-between px-3.5' : 'justify-center px-2'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="bg-white rounded-lg p-1.5 shadow-sm shrink-0 flex items-center justify-center">
            <CorporateLogo
              maxHeight="24px"
              maxWidth={expandido ? '86px' : '28px'}
            />
          </div>
          {expandido && (
            <div className="min-w-0">
              <div className="truncate text-xs font-bold tracking-wide text-white">
                IGC INTEGRA
              </div>
              <div className="truncate text-[10px] font-medium text-indigo-300">
                CMMS-ERP v3.0
              </div>
            </div>
          )}
        </div>

        {esDrawerMovil && (
          <button
            type="button"
            onClick={() => setDrawerLateralMovilAbierto(false)}
            aria-label="Cerrar menú lateral"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* NAVEGACIÓN AGRUPADA EN 4 DOMINIOS · 11 MÓDULOS */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {modulosPermitidos.length === 0 ? (
          expandido ? (
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2.5 text-[11px] leading-relaxed text-slate-400">
              Sin módulos de escritorio habilitados para este perfil.
            </div>
          ) : null
        ) : (
          DESKTOP_DOMAINS.map((domain) => {
            const domainModules = modulosPermitidos.filter(
              (m) => m.domainId === domain.id
            );
            if (domainModules.length === 0) return null;

            return (
              <div key={domain.id}>
                {expandido ? (
                  <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {domain.label}
                  </div>
                ) : (
                  <div className="mx-2 my-1.5 border-t border-slate-800" />
                )}

                <div className="space-y-0.5">
                  {domainModules.map((mod) => {
                    const Icono = MODULE_ICON_MAP[mod.id];
                    const activo = moduloActivo === mod.id;

                    const navBtn = (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => seleccionarModulo(mod.id)}
                        aria-current={activo ? 'page' : undefined}
                        className={`group flex w-full items-center rounded-lg text-xs transition-colors ${
                          expandido
                            ? 'gap-2.5 px-2.5 py-2 text-left'
                            : 'justify-center p-2.5'
                        } ${
                          activo
                            ? 'bg-indigo-600 font-semibold text-white shadow-xs'
                            : 'font-medium text-slate-300 hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        <Icono
                          className={`h-4 w-4 shrink-0 ${
                            activo
                              ? 'text-white'
                              : 'text-slate-400 group-hover:text-slate-200'
                          }`}
                        />
                        {expandido && <span className="truncate">{mod.label}</span>}
                      </button>
                    );

                    if (expandido) return navBtn;

                    return (
                      <Tooltip key={mod.id} content={mod.label} side="right">
                        {navBtn}
                      </Tooltip>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </nav>

      {/* PIE DEL SIDEBAR: PERFIL Y CIERRE DE SESIÓN */}
      <div className="shrink-0 border-t border-slate-800/90 bg-slate-950/40 p-2.5">
        {expandido ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 text-xs font-bold text-indigo-300 ring-1 ring-inset ring-indigo-400/30">
                {obtenerInicialesUsuario(usuarioActivo.nombre, usuarioActivo.email)}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-white">
                  {usuarioActivo.nombre}
                </div>
                <div className="truncate text-[10.5px] text-slate-400">
                  {usuarioActivo.cargo || 'Personal'} · {usuarioActivo.rol}
                </div>
              </div>
            </div>

            <Tooltip content="Cerrar sesión" side="top">
              <button
                type="button"
                onClick={cerrarSesion}
                aria-label="Cerrar sesión"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/15 hover:text-red-400 transition-colors"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </Tooltip>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <Tooltip
              content={`${usuarioActivo.nombre} (${usuarioActivo.rol})`}
              side="right"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 text-xs font-bold text-indigo-300 ring-1 ring-inset ring-indigo-400/30">
                {obtenerInicialesUsuario(usuarioActivo.nombre, usuarioActivo.email)}
              </div>
            </Tooltip>

            <Tooltip content="Cerrar sesión" side="right">
              <button
                type="button"
                onClick={cerrarSesion}
                aria-label="Cerrar sesión"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/15 hover:text-red-400 transition-colors"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </Tooltip>
          </div>
        )}
      </div>
    </div>
  );

  // ============================================================================
  // PUERTA 3: PANEL CORPORATIVO ERP DE ESCRITORIO (app.igcintegra.com)
  // ============================================================================
  return (
    <TooltipProvider delayDuration={200}>
      <Toaster position="top-right" richColors closeButton />

      <div className="app-shell-root flex min-h-screen bg-[#f8fafc] text-slate-900">
        {/* SIDEBAR FIJO EN ESCRITORIO (>= 1024px) */}
        <aside
          className={`no-print hidden lg:flex lg:flex-col lg:shrink-0 transition-[width] duration-200 ease-out border-r border-slate-800 ${
            menuLateralAbierto ? 'lg:w-[252px]' : 'lg:w-[68px]'
          }`}
        >
          <div className="sticky top-0 h-screen">
            {renderSidebarContent(menuLateralAbierto, false)}
          </div>
        </aside>

        {/* SIDEBAR SUPERPUESTO EN PANTALLAS < 1024px */}
        {drawerLateralMovilAbierto && (
          <div className="no-print fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
              onClick={() => setDrawerLateralMovilAbierto(false)}
              aria-hidden="true"
            />
            <aside className="relative z-50 flex w-[252px] max-w-[82vw] flex-col shadow-2xl">
              {renderSidebarContent(true, true)}
            </aside>
          </div>
        )}

        {/* CONTENEDOR PRINCIPAL DERECHO */}
        <div className="app-shell-body flex flex-1 flex-col min-w-0">
          {/* CABECERA SUPERIOR FIJA DE 1 FILA (56px / h-14) */}
          <header className="no-print sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 lg:px-6">
            {/* IZQUIERDA: TOGGLE SIDEBAR + SELECTOR SEDE + BADGE VISTA GLOBAL */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerLateralMovilAbierto(true)}
                aria-label="Abrir navegación"
                className="inline-flex lg:hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              >
                <Menu className="h-4 w-4" />
              </button>

              <Tooltip
                content={
                  menuLateralAbierto ? 'Colapsar barra lateral' : 'Expandir barra lateral'
                }
                side="bottom"
              >
                <button
                  type="button"
                  onClick={() => setMenuLateralAbierto((prev) => !prev)}
                  aria-label="Alternar barra lateral"
                  className="hidden lg:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                >
                  {menuLateralAbierto ? (
                    <PanelLeftClose className="h-4 w-4" />
                  ) : (
                    <PanelLeftOpen className="h-4 w-4" />
                  )}
                </button>
              </Tooltip>

              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 h-8 min-w-0">
                <Building2 className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                <span className="hidden sm:inline text-xs font-medium text-slate-500 whitespace-nowrap">
                  Sede:
                </span>
                <select
                  value={sedeActivaId}
                  onChange={(e) => {
                    setSedeActivaId(e.target.value);
                    try {
                      localStorage.setItem('igc_sede_activa_id', e.target.value);
                    } catch {
                      // Ignorar
                    }
                  }}
                  aria-label="Seleccionar sede activa"
                  className="max-w-[180px] sm:max-w-[260px] truncate bg-transparent text-xs font-semibold text-slate-900 focus:outline-none cursor-pointer"
                >
                  <option value="TODAS">
                    Todas las sedes ({(sedesDisponibles || []).length})
                  </option>
                  {(sedesDisponibles || []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre} {s.codigo ? `(${s.codigo})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {esVistaGlobalFinanciera && (
                <Badge variant="sky" className="hidden md:inline-flex">
                  Vista global
                </Badge>
              )}
            </div>

            {/* DERECHA: PALETA CTRL+K + ACCIONES DE CABECERA SEGÚN ROL */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPaletaComandosAbierta(true)}
                className="inline-flex h-8 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 text-xs text-slate-500 hover:border-slate-300 hover:bg-slate-100/80 hover:text-slate-800 transition-colors whitespace-nowrap"
              >
                <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="hidden sm:inline">Buscar…</span>
                <kbd className="hidden md:inline-flex items-center rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                  Ctrl+K
                </kbd>
              </button>

              {permissions.canOpenMobileApp && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Smartphone className="h-3.5 w-3.5 text-slate-600" />}
                  onClick={() => setVistaMovilPantallaCompleta(true)}
                  title="Abrir App Móvil a pantalla completa"
                >
                  <span className="hidden xl:inline">App Móvil</span>
                </Button>
              )}

              {permissions.canOpenChat && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<MessageSquare className="h-3.5 w-3.5 text-slate-600" />}
                  onClick={() => setChatAbierto((prev) => !prev)}
                >
                  <span className="hidden sm:inline">Chat</span>
                  {conteoMensajesChat > 0 && (
                    <span className="inline-flex items-center justify-center rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 ring-1 ring-inset ring-indigo-200 tabular-nums">
                      {conteoMensajesChat}
                    </span>
                  )}
                </Button>
              )}

              {permissions.canManageCatalogs && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Sliders className="h-3.5 w-3.5 text-slate-600" />}
                  onClick={() => setModalCatalogosAbierto(true)}
                  title="Configuración Maestra de Catálogos Dinámicos"
                >
                  <span className="hidden lg:inline">Catálogos</span>
                </Button>
              )}

              {permissions.canOpenCeoAdmin && (
                <button
                  type="button"
                  onClick={abrirPanelCeo}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shadow-2xs"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
                  <span>Admin CEO</span>
                  {solicitudesPendientes.length > 0 && (
                    <span className="inline-flex items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                      {solicitudesPendientes.length}
                    </span>
                  )}
                </button>
              )}
            </div>
          </header>

          {/* BANNER DISCRETO DE RECONEXIÓN DE PERFIL (errorSnap) */}
          {avisoReconexionPerfil && (
            <div className="no-print flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-5 py-2 text-xs font-medium text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>{avisoReconexionPerfil}</span>
            </div>
          )}

          {/* ÁREA DE TRABAJO PRINCIPAL */}
          <main className="app-shell-main flex-1 overflow-y-auto p-4 lg:p-5">
            {modulosPermitidos.length === 0 ? (
              <div className="mx-auto max-w-xl py-12">
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
                  <EmptyState
                    icon={<Lock className="h-5 w-5" />}
                    title="Portal restringido por aislamiento Zero-Trust"
                    description={`Tu sesión (${usuarioActivo.email} · Rol: ${usuarioActivo.rol}) está activa, pero este perfil no tiene módulos internos habilitados hasta completar la segregación por sede asignada.`}
                  />
                  <div className="mt-4 flex justify-center">
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<LogOut className="h-3.5 w-3.5" />}
                      onClick={cerrarSesion}
                    >
                      Cerrar Sesión
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <ModuleErrorBoundary key={moduloActivo}>
                <Suspense
                  fallback={
                    <div className="flex items-center justify-center gap-2 py-16 text-xs font-medium text-slate-500">
                      <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                      <span>Cargando módulo corporativo IGC INTEGRA...</span>
                    </div>
                  }
                >
                  {moduloActivo === 'MOD_1_BI' &&
                    esRolFinanciero &&
                    canAccessModule('MOD_1_BI', permissions) && (
                      <DashboardV3Container {...propsUniversalesModulo} />
                    )}
                  {moduloActivo === 'MOD_2_ZONAS' &&
                    canAccessModule('MOD_2_ZONAS', permissions) && (
                      <ZoneBuilder {...propsUniversalesModulo} />
                    )}
                  {moduloActivo === 'MOD_3_EQUIPOS' &&
                    canAccessModule('MOD_3_EQUIPOS', permissions) && (
                      <EquipmentCatalog {...propsUniversalesModulo} />
                    )}
                  {moduloActivo === 'MOD_4_OTS' &&
                    canAccessModule('MOD_4_OTS', permissions) && (
                      <WorkOrders {...propsUniversalesModulo} />
                    )}
                  {moduloActivo === 'MOD_5_PREVENTIVOS' &&
                    canAccessModule('MOD_5_PREVENTIVOS', permissions) && (
                      <PreventiveAlerts {...propsUniversalesModulo} />
                    )}
                  {moduloActivo === 'MOD_6_COMERCIAL' &&
                    esRolFinanciero &&
                    canAccessModule('MOD_6_COMERCIAL', permissions) && (
                      <BudgetsPortal
                        key="MOD_6_COMERCIAL"
                        {...propsUniversalesModulo}
                        modoModulo="COMERCIAL"
                        initialTab="comercial"
                      />
                    )}
                  {moduloActivo === 'MOD_7_SENIAT' &&
                    esRolFinanciero &&
                    canAccessModule('MOD_7_SENIAT', permissions) && (
                      <BudgetsPortal
                        key="MOD_7_SENIAT"
                        {...propsUniversalesModulo}
                        modoModulo="FISCAL"
                        initialTab="fiscal"
                      />
                    )}
                  {moduloActivo === 'MOD_8_RECURSOS' &&
                    !esAuditorCliente &&
                    canAccessModule('MOD_8_RECURSOS', permissions) && (
                      <ResourcesPortal {...propsUniversalesModulo} />
                    )}
                  {moduloActivo === 'MOD_10_HELPDESK' &&
                    canAccessModule('MOD_10_HELPDESK', permissions) && (
                      <HelpdeskPortal {...propsUniversalesModulo} />
                    )}
                  {moduloActivo === 'MOD_11_INGENIERIA' &&
                    canAccessModule('MOD_11_INGENIERIA', permissions) && (
                      <EngineeringCalculators {...propsUniversalesModulo} />
                    )}
                  {moduloActivo === 'MOD_12_VENTAS' &&
                    esRolFinanciero &&
                    canAccessModule('MOD_12_VENTAS', permissions) && (
                      <SalesCatalogPortal {...propsUniversalesModulo} />
                    )}
                </Suspense>
              </ModuleErrorBoundary>
            )}
          </main>
        </div>

        {/* PALETA RÁPIDA CTRL+K / CMD+K */}
        <CommandPalette
          open={paletaComandosAbierta}
          onOpenChange={setPaletaComandosAbierta}
          enabled={enEscritorioActivo}
          allowedModules={modulosPermitidos}
          activeModuleId={moduloActivo}
          permissions={permissions}
          pendingRequestsCount={solicitudesPendientes.length}
          onSelectModule={seleccionarModulo}
          onOpenMobileApp={() => setVistaMovilPantallaCompleta(true)}
          onToggleChat={() => setChatAbierto((prev) => !prev)}
          onOpenCatalogs={() => setModalCatalogosAbierto(true)}
          onOpenCeoAdmin={abrirPanelCeo}
        />

        {/* CHAT CORPORATIVO UNIFICADO EN TIEMPO REAL (DESMONTADO CUANDO ESTÁ CERRADO) */}
        {!esAuditorCliente && chatAbierto && (
          <Suspense fallback={null}>
            <CorporateChat
              usuarioActivo={usuarioActivo}
              esCEO={esCEO}
              sedeActivaId={sedeActivaId}
              sedeActivaNombre={sedeObjetoActivo.nombre}
              usuariosDirectorio={usuariosRegistrados}
              modoEmbebido={false}
              abierto={chatAbierto}
              onCerrar={() => setChatAbierto(false)}
              onMensajesChange={setConteoMensajesChat}
            />
          </Suspense>
        )}

        {/* GESTOR DE CATÁLOGOS DINÁMICOS (DESMONTADO CUANDO ESTÁ CERRADO) */}
        {!esAuditorCliente && modalCatalogosAbierto && (
          <Suspense fallback={null}>
            <CatalogManagerModal
              abierto={modalCatalogosAbierto}
              onCerrar={() => setModalCatalogosAbierto(false)}
            />
          </Suspense>
        )}

        {/* CENTRO DE CONTROL PRESIDENCIAL ZERO-TRUST (EXCLUSIVO CEO · DESMONTADO CUANDO ESTÁ CERRADO) */}
        {esCEO && modalUsuariosAbierto && (
          <Suspense fallback={null}>
            <CeoControlModal
              abierto={modalUsuariosAbierto}
              onCerrar={() => setModalUsuariosAbierto(false)}
              esCEO={esCEO}
              usuarioActivo={usuarioActivo}
              ceoMasterEmails={CEO_MASTER_EMAILS}
              sedesDisponibles={sedesDisponibles}
              usuariosRegistrados={usuariosRegistrados}
              setUsuariosRegistrados={setUsuariosRegistrados}
              solicitudesPendientes={solicitudesPendientes}
              usuariosSuspendidos={usuariosSuspendidos}
              bitacoraBorrados={bitacoraBorrados}
              onRecargarUsuarios={cargarUsuariosYSolicitudes}
              onRecargarBitacora={cargarBitacoraAuditoria}
            />
          </Suspense>
        )}
      </div>
    </TooltipProvider>
  );
}
