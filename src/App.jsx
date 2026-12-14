import React, { useState, useEffect, useRef, Suspense } from 'react';
import { initializeApp, getApps, deleteApp } from 'firebase/app';
import {
  getAuth,
  onAuthStateChanged,
  signOut,
  sendPasswordResetEmail,
  createUserWithEmailAndPassword
} from 'firebase/auth';
import { auth, db } from './config/firebase';
import {
  collection,
  getDocs,
  updateDoc,
  setDoc,
  doc,
  getDoc,
  onSnapshot,
  deleteField
} from 'firebase/firestore';

import CorporateLogo from './components/CorporateLogo';
import CatalogManagerModal from './components/CatalogManagerModal';
import CorporateChat from './components/CorporateChat';
import LoginPortal, { CEO_MASTER_EMAILS } from './pages/auth/LoginPortal';
import { syncUserToInternalDirectory } from './shared/lib/directorySync';

import {
  LayoutDashboard,
  Building2,
  Cpu,
  ClipboardList,
  ShieldAlert,
  Calculator,
  Landmark,
  PackageSearch,
  Smartphone,
  QrCode,
  Wind,
  ShoppingBag,
  Users,
  Sliders,
  Download,
  LogOut,
  CheckCircle2,
  XCircle,
  UserPlus,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  MessageSquare,
  PenTool,
  Lock,
  Key,
  RefreshCw,
  FileText,
  Menu,
  X,
  Clock,
  RotateCcw
} from 'lucide-react';

// Tiempo máximo de inactividad permitido: 30 minutos
const INACTIVIDAD_LIMITE_MS = 30 * 60 * 1000;
const INACTIVIDAD_THROTTLE_MS = 1000;
const STORAGE_KEY_LAST_ACTIVITY = 'igc_last_activity_ts';
const ESTADOS_NO_AUTORIZADOS = ['SUSPENDIDO', 'INACTIVO', 'RECHAZADO'];

const esEstadoAprobadoConsistente = (aprobado, estado) =>
  aprobado === true && !ESTADOS_NO_AUTORIZADOS.includes(estado);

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

// ============================================================================
// MOTOR GLOBAL DE AUDITORÍA FORENSE INMUTABLE (igc_audit_logs)
// ============================================================================
export const registrarAuditoriaBorrado = async ({
  modulo = 'General',
  tipoRegistro = 'Registro',
  codigo = 'S/C',
  nombre = 'Elemento eliminado',
  detalle = '',
  usuario = null
}) => {
  try {
    const usrActivo =
      usuario ||
      (typeof window !== 'undefined' ? window.__igcActiveUserProfile : null) ||
      null;
    const fbCurrent = auth.currentUser;
    const uidVerificado = fbCurrent?.uid || usrActivo?.uid || '';

    if (!uidVerificado) {
      console.warn('Auditoría omitida: no existe sesión Firebase Auth activa.');
      return null;
    }

    const ahora = new Date();
    const idAuditoria =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? 'audit-' + crypto.randomUUID()
        : 'audit-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);

    const nuevoLog = {
      id: idAuditoria,
      fechaISO: ahora.toISOString(),
      fechaLegible: ahora.toLocaleDateString('es-VE'),
      horaLegible: ahora.toLocaleTimeString('es-VE', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      }),
      usuarioUid: uidVerificado,
      usuarioNombre: String(
        usrActivo?.nombre || fbCurrent?.displayName || fbCurrent?.email || 'Usuario Autenticado'
      ).slice(0, 190),
      usuarioEmail: String(
        usrActivo?.email || fbCurrent?.email || 'sin-correo@igcintegra.com'
      )
        .toLowerCase()
        .slice(0, 190),
      usuarioRol: String(usrActivo?.rol || 'OPERADOR').slice(0, 75),
      modulo: String(modulo || 'General').slice(0, 140),
      tipoRegistro: String(tipoRegistro || 'Registro').slice(0, 140),
      codigo: String(codigo || 'S/C').slice(0, 100),
      nombre: String(nombre || 'Elemento eliminado').slice(0, 200),
      detalle: String(detalle || 'Acción ejecutada por el usuario').slice(0, 1000)
    };

    try {
      await setDoc(doc(db, 'igc_audit_logs', nuevoLog.id), nuevoLog);
    } catch (err) {
      console.warn('No fue posible persistir auditoría en Firestore:', err?.code || err);
      return null;
    }

    if (typeof window !== 'undefined' && typeof window.onAuditLogAddedIGC === 'function') {
      window.onAuditLogAddedIGC(nuevoLog);
    }

    return nuevoLog;
  } catch (err) {
    console.error('Error registrando auditoría forense:', err);
    return null;
  }
};

if (typeof window !== 'undefined') {
  window.registrarAuditoriaIGC = registrarAuditoriaBorrado;
}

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

// ============================================================================
// ESCUDO PROTECTOR CONTRA PANTALLA BLANCA (ERROR BOUNDARY CORPORATIVO)
// ============================================================================
class EscudoAntiPantallaBlanca extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      tieneError: false,
      detalleError: ''
    };
  }

  static getDerivedStateFromError(error) {
    return {
      tieneError: true,
      detalleError: error?.message || String(error)
    };
  }

  componentDidCatch(error, info) {
    console.error('Error capturado por Escudo IGC INTEGRA:', error, info);
  }

  render() {
    if (this.state.tieneError) {
      return (
        <div
          style={{
            padding: '28px',
            margin: '20px',
            backgroundColor: '#fef2f2',
            border: '2px solid #dc2626',
            borderRadius: '14px',
            color: '#991b1b',
            fontFamily: 'system-ui, sans-serif'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              marginBottom: '10px'
            }}
          >
            <AlertTriangle size={24} color="#dc2626" />
            <h3
              style={{
                margin: 0,
                fontSize: '17px',
                fontWeight: '800'
              }}
            >
              Diagnóstico Técnico del Módulo
            </h3>
          </div>
          <p
            style={{
              fontSize: '13px',
              marginBottom: '12px'
            }}
          >
            Se detectó el siguiente detalle técnico en este módulo:
          </p>
          <pre
            style={{
              backgroundColor: '#ffffff',
              padding: '12px',
              borderRadius: '8px',
              border: '1px solid #fca5a5',
              fontSize: '12px',
              overflowX: 'auto',
              color: '#0f172a'
            }}
          >
            {this.state.detalleError}
          </pre>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '12px' }}>
            <button
              onClick={() =>
                this.setState({
                  tieneError: false,
                  detalleError: ''
                })
              }
              style={{
                padding: '8px 16px',
                backgroundColor: '#dc2626',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              Reintentar Carga del Módulo
            </button>

            <button
              onClick={() => {
                try {
                  localStorage.removeItem('igc_zones_cache');
                  localStorage.removeItem('igc_sede_activa_id');
                } catch {
                  // Ignorar
                }
                this.setState({ tieneError: false, detalleError: '' });
                window.location.reload();
              }}
              style={{
                padding: '8px 16px',
                backgroundColor: '#0f172a',
                color: '#38bdf8',
                border: 'none',
                borderRadius: '8px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              Limpiar Caché de Zonas y Recargar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ROLES_SISTEMA = [
  'CEO',
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE',
  'ADMINISTRACION_FINANZAS',
  'CONTADORA_SENIAT',
  'ESPECIALISTA',
  'TECNICO_CAMPO',
  'AUDITOR_CLIENTE'
];

const ROLES_ACCESO_FINANCIERO = [
  'DIRECTOR_OPERACIONES',
  'COORDINADOR_SEDE',
  'ADMINISTRACION_FINANZAS',
  'CONTADORA_SENIAT'
];

const ESPECIALIDADES_TECNICAS = [
  'Ingeniería Hospitalaria (NFPA 99)',
  'Electromedicina y Equipos Biomédicos',
  'Sistemas HVAC, Chillers y Salas Limpias',
  'Gases Medicinales y Vacío Clínico',
  'Infraestructura y Obras Civiles',
  'Potencia Eléctrica y Plantas de Emergencia',
  'Sistemas Hidroneumáticos y Bombas',
  'Administración, Finanzas y Tributos SENIAT',
  'Contaduría Pública y Auditoría Fiscal',
  'Supervisión General de Operaciones'
];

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

  // 2. Navegación de los 11 Módulos de Escritorio
  const [moduloActivo, setModuloActivo] = useState('MOD_4_OTS');
  const [menuLateralAbierto, setMenuLateralAbierto] = useState(true);

  // 3. Selector Global de Sede Activa
  const [sedesDisponibles, setSedesDisponibles] = useState([]);
  const [sedeActivaId, setSedeActivaId] = useState(() => {
    try {
      return localStorage.getItem('igc_sede_activa_id') || 'TODAS';
    } catch {
      return 'TODAS';
    }
  });

  // 4. Panel Exclusivo CEO: Usuarios, Solicitudes, Suspendidos, Crear Directo y Auditoría
  const [modalUsuariosAbierto, setModalUsuariosAbierto] = useState(false);
  const [modalCatalogosAbierto, setModalCatalogosAbierto] = useState(false);
  const [tabUsuarios, setTabUsuarios] = useState('DIRECTORIO');
  const [usuariosRegistrados, setUsuariosRegistrados] = useState([]);
  const [solicitudesPendientes, setSolicitudesPendientes] = useState([]);
  const [usuariosSuspendidos, setUsuariosSuspendidos] = useState([]);
  const [rolesSeleccionadosAprobacion, setRolesSeleccionadosAprobacion] = useState({});
  const [bitacoraBorrados, setBitacoraBorrados] = useState([]);
  const [notificacionGlobal, setNotificacionGlobal] = useState('');
  const [creandoUsuarioDirecto, setCreandoUsuarioDirecto] = useState(false);
  const [sincronizandoDirectorio, setSincronizandoDirectorio] = useState(false);

  // Modal para editar ficha corporativa
  const [modalFichaUsuario, setModalFichaUsuario] = useState({
    abierto: false,
    usuario: null,
    nuevoTelefono: '',
    nuevaCedula: '',
    nuevoCargo: ''
  });

  // Formulario de Creación Directa desde Presidencia
  const [nuevoUsuarioCEO, setNuevoUsuarioCEO] = useState({
    nombre: '',
    cedula: '',
    fechaNacimiento: '',
    sexo: 'Masculino',
    direccion: '',
    telefono: '',
    email: '',
    passwordTemporal: '',
    cargo: '',
    especialidad: ESPECIALIDADES_TECNICAS[0],
    rol: 'TECNICO_CAMPO',
    sedeAsignada: 'TODAS',
    permisoFirma: false
  });

  // 5. Chat Interno Corporativo Unificado (<CorporateChat />)
  const [chatAbierto, setChatAbierto] = useState(false);
  const [conteoMensajesChat, setConteoMensajesChat] = useState(0);

  const ultimaActividadMsRef = useRef(Date.now());
  const ultimoThrottleActividadRef = useRef(0);
  const usuarioActivoRef = useRef(null);
  const moduloInicializadoUidRef = useRef(null);
  const ceoDirectorioSincronizadoUidRef = useRef(null);
  const notificacionTimerRef = useRef(null);

  useEffect(() => {
    usuarioActivoRef.current = usuarioActivo;
  }, [usuarioActivo]);

  useEffect(() => {
    return () => {
      if (notificacionTimerRef.current) {
        clearTimeout(notificacionTimerRef.current);
      }
    };
  }, []);

  const mostrarMensaje = (texto) => {
    if (notificacionTimerRef.current) {
      clearTimeout(notificacionTimerRef.current);
    }
    setNotificacionGlobal(texto);
    notificacionTimerRef.current = setTimeout(() => {
      setNotificacionGlobal('');
      notificacionTimerRef.current = null;
    }, 4400);
  };

  // Purga inicial de almacenamiento legacy inseguro en localStorage
  useEffect(() => {
    try {
      localStorage.removeItem('igc_session_user');
      localStorage.removeItem('igc_usuarios_registrados');
      localStorage.removeItem('igc_solicitudes_acceso');
      localStorage.removeItem('igc_ceo_custom_password');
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

            // Usuario no CEO cuyo documento puede estar escribiéndose en registro o fue creado por consola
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
            if (typeof window !== 'undefined') window.__igcActiveUserProfile = perfilPendienteMem;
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
                        nombre: fbUser.displayName || emailAuth.split('@')[0] || 'Solicitante',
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
            : esEstadoAprobadoConsistente(datosLimpios.aprobado, estadoEfectivo);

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
            esEstadoAprobadoConsistente(actualEnMemoria.aprobado, actualEnMemoria.estado)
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

  const miEmailActual = (
    usuarioActivo?.emailCorporativo ||
    usuarioActivo?.email ||
    ''
  ).toLowerCase();

  // Permisos RBAC consistentes en todo App.jsx
  const usuarioEstaAprobado =
    Boolean(usuarioActivo) &&
    esEstadoAprobadoConsistente(usuarioActivo.aprobado, usuarioActivo.estado);

  const esCEO =
    usuarioEstaAprobado &&
    (usuarioActivo?.rol === 'CEO' || CEO_MASTER_EMAILS.includes(miEmailActual));

  const esRolFinanciero =
    usuarioEstaAprobado &&
    (esCEO || ROLES_ACCESO_FINANCIERO.includes(usuarioActivo?.rol));

  const esRolContable =
    usuarioEstaAprobado &&
    (usuarioActivo?.rol === 'ADMINISTRACION_FINANZAS' ||
      usuarioActivo?.rol === 'CONTADORA_SENIAT');

  const esAuditorCliente =
    usuarioEstaAprobado && usuarioActivo?.rol === 'AUDITOR_CLIENTE';

  // Asignación inicial de módulo fuera de cualquier updater de setState (seguro en React 19 StrictMode)
  useEffect(() => {
    if (!usuarioEstaAprobado || !usuarioActivo?.uid) return;
    if (moduloInicializadoUidRef.current === usuarioActivo.uid) return;

    moduloInicializadoUidRef.current = usuarioActivo.uid;
    const rol = usuarioActivo.rol;

    if (rol === 'CONTADORA_SENIAT' || rol === 'ADMINISTRACION_FINANZAS') {
      setModuloActivo('MOD_7_SENIAT');
    } else if (rol === 'CEO' || rol === 'DIRECTOR_OPERACIONES' || rol === 'COORDINADOR_SEDE') {
      setModuloActivo('MOD_1_BI');
    } else {
      setModuloActivo('MOD_4_OTS');
    }
  }, [usuarioEstaAprobado, usuarioActivo?.uid, usuarioActivo?.rol]);

  // ============================================================================
  // CIERRE AUTOMÁTICO POR INACTIVIDAD (30 MIN) CON THROTTLE 1s Y SYNC MULTIPESTAÑA
  // ============================================================================
  useEffect(() => {
    if (!usuarioActivo?.uid) return undefined;

    let timerId = null;

    const leerUltimaActividadCompartida = () => {
      let compartida = 0;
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

      // Si otra pestaña estuvo activa recientemente, reprogramar sin cerrar la sesión activa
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

  // IMPORTANTE ZERO-TRUST: Carga inicial única por sesión aprobada (sin recargar en cada cambio de moduloActivo)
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
  }, [usuarioEstaAprobado, usuarioActivo?.uid, esCEO, esAuditorCliente]);

  // ============================================================================
  // CARGA DE BITÁCORA INMUTABLE DE AUDITORÍA (SOLO CEO)
  // ============================================================================
  const cargarBitacoraAuditoria = async () => {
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
  };

  // ============================================================================
  // CARGA DE SEDES RAÍZ DESDE FIRESTORE (SIN SEDES ZOMBIS DE LOCALSTORAGE)
  // ============================================================================
  const cargarSedesGlobales = async () => {
    if (!usuarioEstaAprobado) return;
    try {
      let idsEliminados = new Set();
      try {
        const delArr = JSON.parse(localStorage.getItem('igc_deleted_zones_ids') || '[]');
        if (Array.isArray(delArr)) idsEliminados = new Set(delArr);
      } catch {
        // Ignorar
      }

      const mapaSedes = new Map();
      let leyoNubeExitosamente = false;

      try {
        const snap = await getDocs(collection(db, 'zones'));
        leyoNubeExitosamente = true;
        snap.forEach((d) => {
          if (idsEliminados.has(d.id)) return;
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
        if (sedeActivaId !== 'TODAS' && !listaNube.some((s) => s.id === sedeActivaId)) {
          setSedeActivaId('TODAS');
          try {
            localStorage.setItem('igc_sede_activa_id', 'TODAS');
          } catch {
            // Ignorar
          }
        }
        return;
      }

      // Solo si Firestore falló (!leyoNubeExitosamente), usar caché local offline
      try {
        const locales = JSON.parse(localStorage.getItem('igc_zones_cache') || '[]');
        if (Array.isArray(locales)) {
          locales.forEach((z) => {
            if (!z || !z.id || idsEliminados.has(z.id)) return;
            if (!z.parentId || z.parentId === 'ROOT' || z.tipo === 'SEDE' || z.tipo === 'CLIENTE') {
              mapaSedes.set(z.id, z);
            }
          });
        }
      } catch {
        // Ignorar
      }

      const listaFallback = Array.from(mapaSedes.values());
      setSedesDisponibles(listaFallback);
    } catch (error) {
      console.error('Error cargando sedes:', error);
      setSedesDisponibles([]);
    }
  };

  // ============================================================================
  // GESTIÓN DE DIRECTORIO INTERNO SIN PII vs PANEL COMPLETO CEO (igc_usuarios)
  // ============================================================================
  const cargarUsuariosYSolicitudes = async () => {
    if (!usuarioEstaAprobado || esAuditorCliente) return;

    // Personal interno no-CEO lee exclusivamente igc_directorio_interno (sin PII)
    if (!esCEO) {
      try {
        const activosInternos = [];
        const snapDir = await getDocs(collection(db, 'igc_directorio_interno'));
        snapDir.forEach((d) => {
          const data = d.data() || {};
          if (esEstadoAprobadoConsistente(data.aprobado, data.estado)) {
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
            : esEstadoAprobadoConsistente(perfil.aprobado, estadoNormalizado),
          rol: esCuentaMaestra ? 'CEO' : perfil.rol || 'TECNICO_CAMPO'
        };

        if (!esCuentaMaestra && ESTADOS_NO_AUTORIZADOS.includes(estadoNormalizado)) {
          suspendidos.push({ ...item, origenColeccion: 'igc_usuarios' });
        } else if (item.aprobado === true && estadoNormalizado !== 'PENDIENTE') {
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
  };

  const sincronizarDirectorioCompletoCEO = async () => {
    if (!esCEO) return;
    setSincronizandoDirectorio(true);
    try {
      const todos = [...usuariosRegistrados, ...usuariosSuspendidos];
      let contador = 0;
      for (const u of todos) {
        const uidDestino = u.uid || u.id;
        if (uidDestino) {
          await syncUserToInternalDirectory(uidDestino, u);
          contador += 1;
        }
      }
      mostrarMensaje(
        `Directorio interno sin PII sincronizado (${contador} perfil(es) actualizados en igc_directorio_interno).`
      );
    } catch (err) {
      console.error('Error sincronizando directorio interno:', err);
      alert('No fue posible sincronizar igc_directorio_interno: ' + (err?.message || err));
    } finally {
      setSincronizandoDirectorio(false);
    }
  };

  // ============================================================================
  // GESTIÓN DE FICHA, ROL Y RESTABLECIMIENTO DE CLAVE POR CORREO (EXCLUSIVO CEO)
  // ============================================================================
  const abrirModalFichaUsuario = (usr) => {
    if (!esCEO) return;
    setModalFichaUsuario({
      abierto: true,
      usuario: usr,
      nuevoTelefono: usr.telefono || '',
      nuevaCedula: usr.cedula || '',
      nuevoCargo: usr.cargo || ''
    });
  };

  const guardarFichaUsuarioCEO = async (e) => {
    e.preventDefault();
    if (!esCEO || !modalFichaUsuario.usuario) return;

    const usr = modalFichaUsuario.usuario;
    const ahoraISO = new Date().toISOString();
    const cambios = {
      telefono: modalFichaUsuario.nuevoTelefono.trim(),
      cedula: modalFichaUsuario.nuevaCedula.trim().toUpperCase(),
      cargo: modalFichaUsuario.nuevoCargo.trim() || usr.cargo || '',
      updatedAt: ahoraISO,
      password: deleteField()
    };

    try {
      await updateDoc(doc(db, 'igc_usuarios', usr.id), cambios);
      await syncUserToInternalDirectory(usr.uid || usr.id, {
        ...usr,
        cargo: cambios.cargo,
        updatedAt: ahoraISO
      });
      await cargarUsuariosYSolicitudes();
      setModalFichaUsuario({
        abierto: false,
        usuario: null,
        nuevoTelefono: '',
        nuevaCedula: '',
        nuevoCargo: ''
      });
      mostrarMensaje(`Ficha corporativa actualizada para ${usr.nombre}.`);
    } catch (err) {
      console.error('Error actualizando ficha de usuario:', err);
      alert('No fue posible actualizar la ficha en Firestore.');
    }
  };

  const enviarCorreoRestablecerClaveCEO = async (usr) => {
    if (!esCEO || !usr?.email) return;
    try {
      await sendPasswordResetEmail(auth, usr.email);
      await registrarAuditoriaBorrado({
        modulo: 'Seguridad Firebase Auth (CEO)',
        tipoRegistro: 'Envío de Restablecimiento de Clave',
        codigo: usr.cedula || usr.rol || 'AUTH-RESET',
        nombre: usr.nombre || usr.email,
        detalle: `Enlace oficial de restablecimiento enviado a ${usr.email}`,
        usuario: usuarioActivo
      });
      mostrarMensaje(
        `Enlace oficial de cambio de contraseña enviado a ${usr.email} vía Firebase Auth.`
      );
    } catch (err) {
      console.error('Error enviando correo de restablecimiento:', err);
      alert(
        'No se pudo enviar el correo de restablecimiento. Verifica que el correo exista en Firebase Auth.'
      );
    }
  };

  const cambiarRolUsuarioDirectorio = async (usr, nuevoRol) => {
    if (!esCEO || !usr?.id) return;
    if (CEO_MASTER_EMAILS.includes((usr.email || '').toLowerCase())) {
      alert('Las cuentas maestras de Presidencia conservan permanentemente el rol CEO.');
      return;
    }

    if (nuevoRol === 'CEO') {
      const confirmarCEO = window.confirm(
        `⚠️ PRIVILEGIO MÁXIMO (CEO): ¿Confirmas otorgar autoridad total de Presidencia (rol CEO) a ${usr.nombre} (${usr.email})?`
      );
      if (!confirmarCEO) return;
    }

    const rolAnterior = usr.rol || 'TECNICO_CAMPO';
    const ahoraISO = new Date().toISOString();

    try {
      await updateDoc(doc(db, 'igc_usuarios', usr.id), {
        rol: nuevoRol,
        updatedAt: ahoraISO,
        password: deleteField()
      });
      await syncUserToInternalDirectory(usr.uid || usr.id, {
        ...usr,
        rol: nuevoRol,
        updatedAt: ahoraISO
      });
      setUsuariosRegistrados((prev) =>
        prev.map((u) => (u.id === usr.id ? { ...u, rol: nuevoRol } : u))
      );
      await registrarAuditoriaBorrado({
        modulo: 'Directorio RBAC (CEO)',
        tipoRegistro: 'Cambio de Rol RBAC',
        codigo: usr.cedula || nuevoRol,
        nombre: usr.nombre || usr.email,
        detalle: `Rol modificado de ${rolAnterior} a ${nuevoRol} para ${usr.email}`,
        usuario: usuarioActivo
      });
      mostrarMensaje(`Rol de ${usr.nombre} actualizado a ${nuevoRol}.`);
    } catch (err) {
      console.error('Error cambiando rol:', err);
      alert('No fue posible actualizar el rol del usuario en Firestore.');
    }
  };

  const alternarPermisoFirmaUsuario = async (usr) => {
    if (!esCEO) return;

    const esCuentaCEO =
      usr.rol === 'CEO' || CEO_MASTER_EMAILS.includes((usr.email || '').toLowerCase());

    if (esCuentaCEO) {
      alert('Presidencia / CEO cuenta siempre con autorización permanente de firma.');
      return;
    }

    const nuevoEstadoPermiso = !usr.permisoFirma;
    const ahoraISO = new Date().toISOString();

    try {
      await updateDoc(doc(db, 'igc_usuarios', usr.id), {
        permisoFirma: nuevoEstadoPermiso,
        updatedAt: ahoraISO,
        password: deleteField()
      });
      await syncUserToInternalDirectory(usr.uid || usr.id, {
        ...usr,
        permisoFirma: nuevoEstadoPermiso,
        updatedAt: ahoraISO
      });
      setUsuariosRegistrados((prev) =>
        prev.map((u) =>
          u.id === usr.id ? { ...u, permisoFirma: nuevoEstadoPermiso } : u
        )
      );
      await registrarAuditoriaBorrado({
        modulo: 'Firmas Autorizadas (CEO)',
        tipoRegistro: nuevoEstadoPermiso
          ? 'Permiso de Firma Habilitado'
          : 'Permiso de Firma Revocado',
        codigo: usr.cedula || usr.rol || 'FIRMA',
        nombre: usr.nombre || usr.email,
        detalle: `Permiso de firma ${nuevoEstadoPermiso ? 'habilitado' : 'revocado'} para ${usr.email}`,
        usuario: usuarioActivo
      });
      mostrarMensaje(
        nuevoEstadoPermiso
          ? `Permiso de firma habilitado para ${usr.nombre}.`
          : `Permiso de firma revocado para ${usr.nombre}.`
      );
    } catch (err) {
      console.error('Error actualizando permiso de firma:', err);
      alert('No fue posible actualizar el permiso de firma en Firestore.');
    }
  };

  const subirFirmaParaUsuario = (usr, e) => {
    if (!esCEO) return;
    const inputEl = e?.target;
    const resetearInput = () => {
      if (inputEl) inputEl.value = '';
    };

    const file = inputEl?.files?.[0];
    if (!file) return;

    if (!file.type || !file.type.startsWith('image/')) {
      alert('Formato inválido: selecciona únicamente un archivo de imagen (PNG, JPG o WEBP).');
      resetearInput();
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      alert('La imagen de la firma supera el tamaño máximo permitido de 2 MB.');
      resetearInput();
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      alert('No fue posible leer el archivo de imagen seleccionado.');
      resetearInput();
    };

    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => {
        alert('El archivo seleccionado no es una imagen válida.');
        resetearInput();
      };

      img.onload = async () => {
        try {
          const canvas = document.createElement('canvas');
          const maxW = 400;
          const scale = img.width > maxW ? maxW / img.width : 1;
          canvas.width = img.width * scale;
          canvas.height = img.height * scale;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const base64Firma = canvas.toDataURL('image/png');

          if (base64Firma.length > 600000) {
            alert('La firma procesada excede el límite de seguridad permitido en Firestore (600 KB).');
            resetearInput();
            return;
          }

          if (CEO_MASTER_EMAILS.includes((usr.email || '').toLowerCase())) {
            try {
              localStorage.setItem('igc_firma_ceo_base64', base64Firma);
            } catch {
              // Ignorar
            }
          }

          const ahoraISO = new Date().toISOString();
          await setDoc(
            doc(db, 'igc_usuarios', usr.id),
            {
              firmaImagenBase64: base64Firma,
              permisoFirma: true,
              fechaActualizacionFirma: ahoraISO,
              updatedAt: ahoraISO,
              password: deleteField()
            },
            { merge: true }
          );

          await syncUserToInternalDirectory(usr.uid || usr.id, {
            ...usr,
            permisoFirma: true,
            updatedAt: ahoraISO
          });

          setUsuariosRegistrados((prev) =>
            prev.map((u) =>
              u.id === usr.id
                ? { ...u, firmaImagenBase64: base64Firma, permisoFirma: true }
                : u
            )
          );

          await registrarAuditoriaBorrado({
            modulo: 'Firmas Autorizadas (CEO)',
            tipoRegistro: 'Carga de Firma Digital',
            codigo: usr.cedula || usr.rol || 'FIRMA-IMG',
            nombre: usr.nombre || usr.email,
            detalle: `Firma digital actualizada y permiso activado para ${usr.email}`,
            usuario: usuarioActivo
          });

          mostrarMensaje(`Firma digital cargada y activada para ${usr.nombre}.`);
        } catch (err) {
          console.error('Error guardando firma digital en Firestore:', err);
          alert('No fue posible guardar la firma digital en Firestore.');
        } finally {
          resetearInput();
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  // ============================================================================
  // APROBACIÓN, RECHAZO Y REACTIVACIÓN ZERO-TRUST (EXCLUSIVO CEO)
  // ============================================================================
  const aprobarSolicitudUsuario = async (solicitud) => {
    if (!esCEO) return;

    if (solicitud.origenColeccion === 'igc_solicitudes_usuarios') {
      alert(
        'Esta es una solicitud heredada sin UID de Firebase Authentication. Créala desde la pestaña "+ Crear Usuario Firebase Auth (CEO)" para vincularla a un UID real.'
      );
      return;
    }

    const rolElegido =
      rolesSeleccionadosAprobacion[solicitud.id] ||
      solicitud.rol ||
      'TECNICO_CAMPO';

    if (rolElegido === 'CEO') {
      const confirmarCEO = window.confirm(
        `⚠️ PRIVILEGIO MÁXIMO (CEO): ¿Confirmas aprobar a ${solicitud.nombre} (${solicitud.email}) con rol CEO?`
      );
      if (!confirmarCEO) return;
    }

    try {
      const ahoraISO = new Date().toISOString();

      await updateDoc(doc(db, 'igc_usuarios', solicitud.id), {
        rol: rolElegido,
        aprobado: true,
        estado: 'ACTIVO',
        fechaAprobacion: ahoraISO,
        aprobadoPor: miEmailActual,
        updatedAt: ahoraISO,
        password: deleteField()
      });

      await syncUserToInternalDirectory(solicitud.uid || solicitud.id, {
        ...solicitud,
        rol: rolElegido,
        aprobado: true,
        estado: 'ACTIVO',
        updatedAt: ahoraISO
      });

      await registrarAuditoriaBorrado({
        modulo: 'Control de Usuarios (CEO)',
        tipoRegistro: 'Solicitud de Acceso Aprobada',
        codigo: solicitud.cedula || rolElegido,
        nombre: solicitud.nombre || solicitud.email,
        detalle: `Acceso aprobado para ${solicitud.email} con rol ${rolElegido}`,
        usuario: usuarioActivo
      });

      await cargarUsuariosYSolicitudes();
      mostrarMensaje(`Usuario ${solicitud.nombre} aprobado con rol ${rolElegido}.`);
    } catch (error) {
      console.error('Error al aprobar solicitud:', error);
      alert('No fue posible aprobar la solicitud en Firestore.');
    }
  };

  const rechazarSolicitudUsuario = async (solicitud) => {
    if (!esCEO) return;

    if (solicitud.origenColeccion === 'igc_solicitudes_usuarios') {
      alert('Solicitud heredada congelada en solo archivo histórico.');
      return;
    }

    try {
      const ahoraISO = new Date().toISOString();
      await updateDoc(doc(db, 'igc_usuarios', solicitud.id), {
        aprobado: false,
        estado: 'RECHAZADO',
        updatedAt: ahoraISO,
        password: deleteField()
      });

      await syncUserToInternalDirectory(solicitud.uid || solicitud.id, {
        ...solicitud,
        aprobado: false,
        estado: 'RECHAZADO',
        updatedAt: ahoraISO
      }).catch(() => {});

      await registrarAuditoriaBorrado({
        modulo: 'Control de Usuarios (CEO)',
        tipoRegistro: 'Solicitud de Acceso Rechazada',
        codigo: solicitud.cedula || 'S/C',
        nombre: solicitud.nombre || solicitud.email,
        detalle: `Solicitud del correo ${solicitud.email} rechazada por Presidencia`,
        usuario: usuarioActivo
      });

      await cargarUsuariosYSolicitudes();
      mostrarMensaje(`Solicitud de ${solicitud.nombre} rechazada y auditada.`);
    } catch (error) {
      console.error('Error al rechazar solicitud:', error);
      alert('No fue posible rechazar la solicitud en Firestore.');
    }
  };

  const reactivarUsuarioDirectorio = async (usr) => {
    if (!esCEO || !usr?.id) return;
    if (
      !window.confirm(
        `¿Confirmas reactivar el acceso corporativo de ${usr.nombre} (${usr.email}) con rol ${usr.rol || 'TECNICO_CAMPO'}?`
      )
    ) {
      return;
    }

    try {
      const ahoraISO = new Date().toISOString();
      const rolReactivado = usr.rol || 'TECNICO_CAMPO';

      await updateDoc(doc(db, 'igc_usuarios', usr.id), {
        aprobado: true,
        estado: 'ACTIVO',
        rol: rolReactivado,
        fechaAprobacion: ahoraISO,
        aprobadoPor: miEmailActual,
        updatedAt: ahoraISO,
        password: deleteField()
      });

      await syncUserToInternalDirectory(usr.uid || usr.id, {
        ...usr,
        aprobado: true,
        estado: 'ACTIVO',
        rol: rolReactivado,
        updatedAt: ahoraISO
      });

      await registrarAuditoriaBorrado({
        modulo: 'Directorio de Usuarios (CEO)',
        tipoRegistro: 'Usuario Reactivado',
        codigo: usr.cedula || rolReactivado,
        nombre: usr.nombre || usr.email,
        detalle: `Acceso reactivado para ${usr.email} con rol ${rolReactivado}`,
        usuario: usuarioActivo
      });

      await cargarUsuariosYSolicitudes();
      mostrarMensaje(`Acceso reactivado para ${usr.nombre}.`);
    } catch (error) {
      console.error('Error reactivando usuario:', error);
      alert('No fue posible reactivar el usuario en Firestore.');
    }
  };

  // ============================================================================
  // CREACIÓN DIRECTA DE USUARIO EN FIREBASE AUTH SIN CERRAR SESIÓN DEL CEO
  // ============================================================================
  const crearUsuarioDirectoCEO = async (e) => {
    e.preventDefault();
    if (!esCEO) return;

    if (
      !nuevoUsuarioCEO.nombre.trim() ||
      !nuevoUsuarioCEO.cedula.trim() ||
      !nuevoUsuarioCEO.fechaNacimiento ||
      !nuevoUsuarioCEO.direccion.trim() ||
      !nuevoUsuarioCEO.telefono.trim() ||
      !nuevoUsuarioCEO.email.trim() ||
      !nuevoUsuarioCEO.passwordTemporal ||
      !nuevoUsuarioCEO.cargo.trim()
    ) {
      alert('Por favor completa todos los campos obligatorios.');
      return;
    }

    if (nuevoUsuarioCEO.passwordTemporal.length < 6) {
      alert('La contraseña inicial en Firebase Auth debe tener al menos 6 caracteres.');
      return;
    }

    const emailLimpio = nuevoUsuarioCEO.email.trim().toLowerCase();
    const rolFinal = CEO_MASTER_EMAILS.includes(emailLimpio) ? 'CEO' : nuevoUsuarioCEO.rol;

    if (rolFinal === 'CEO' && !CEO_MASTER_EMAILS.includes(emailLimpio)) {
      const confirmarCEO = window.confirm(
        `⚠️ PRIVILEGIO MÁXIMO (CEO): ¿Confirmas crear a ${nuevoUsuarioCEO.nombre.trim()} (${emailLimpio}) con rol CEO?`
      );
      if (!confirmarCEO) return;
    }

    setCreandoUsuarioDirecto(true);
    let secondaryApp = null;
    let secondaryInicializadaAqui = false;
    let uidCreadoEnAuth = null;

    try {
      const secondaryAppName = 'igcSecondaryAdminCreator_' + Date.now();
      const existingSecondary = getApps().find((a) => a.name === secondaryAppName);
      if (existingSecondary) {
        secondaryApp = existingSecondary;
      } else {
        secondaryApp = initializeApp(auth.app.options, secondaryAppName);
        secondaryInicializadaAqui = true;
      }
      const secondaryAuth = getAuth(secondaryApp);

      const credNuevo = await createUserWithEmailAndPassword(
        secondaryAuth,
        emailLimpio,
        nuevoUsuarioCEO.passwordTemporal
      );
      uidCreadoEnAuth = credNuevo.user.uid;
      await signOut(secondaryAuth);

      const ahoraISO = new Date().toISOString();
      const fichaFirestore = {
        uid: uidCreadoEnAuth,
        nombre: nuevoUsuarioCEO.nombre.trim(),
        cedula: nuevoUsuarioCEO.cedula.trim().toUpperCase(),
        fechaNacimiento: nuevoUsuarioCEO.fechaNacimiento,
        sexo: nuevoUsuarioCEO.sexo,
        direccion: nuevoUsuarioCEO.direccion.trim(),
        telefono: nuevoUsuarioCEO.telefono.trim(),
        email: emailLimpio,
        emailCorporativo: emailLimpio,
        cargo: nuevoUsuarioCEO.cargo.trim(),
        especialidad: nuevoUsuarioCEO.especialidad,
        rol: rolFinal,
        aprobado: true,
        estado: 'ACTIVO',
        sedeAsignada: nuevoUsuarioCEO.sedeAsignada || 'TODAS',
        permisoFirma: Boolean(nuevoUsuarioCEO.permisoFirma),
        creadoPor: miEmailActual,
        createdAt: ahoraISO,
        updatedAt: ahoraISO
      };

      try {
        await setDoc(doc(db, 'igc_usuarios', uidCreadoEnAuth), fichaFirestore);
      } catch (errSetDoc) {
        console.error('Cuenta creada en Auth pero falló perfil Firestore:', errSetDoc);
        alert(
          `ATENCIÓN: La cuenta se creó en Firebase Authentication (Correo: ${emailLimpio} | UID: ${uidCreadoEnAuth}), pero falló el guardado del perfil en Firestore (${errSetDoc?.code || errSetDoc?.message || 'error'}). Cuando el usuario inicie sesión aparecerá en Solicitudes para aprobarlo con su UID real.`
        );
        return;
      }

      await syncUserToInternalDirectory(uidCreadoEnAuth, fichaFirestore).catch(() => {});

      await registrarAuditoriaBorrado({
        modulo: 'Control de Usuarios (CEO)',
        tipoRegistro: 'Alta Directa Firebase Auth',
        codigo: fichaFirestore.cedula || rolFinal,
        nombre: fichaFirestore.nombre,
        detalle: `Usuario creado directamente (${emailLimpio}, UID: ${uidCreadoEnAuth}) con rol ${rolFinal}`,
        usuario: usuarioActivo
      });

      await cargarUsuariosYSolicitudes();

      setNuevoUsuarioCEO({
        nombre: '',
        cedula: '',
        fechaNacimiento: '',
        sexo: 'Masculino',
        direccion: '',
        telefono: '',
        email: '',
        passwordTemporal: '',
        cargo: '',
        especialidad: ESPECIALIDADES_TECNICAS[0],
        rol: 'TECNICO_CAMPO',
        sedeAsignada: 'TODAS',
        permisoFirma: false
      });

      setTabUsuarios('DIRECTORIO');
      mostrarMensaje(
        `Cuenta Firebase Auth y perfil aprobado creados para ${fichaFirestore.nombre}.`
      );
    } catch (error) {
      console.error('Error creando usuario en Firebase Auth:', error);
      alert(
        error?.code === 'auth/email-already-in-use'
          ? 'Ese correo ya existe en Firebase Authentication. Aprueba o reactiva su perfil en Solicitudes / Suspendidos.'
          : 'Error creando usuario en Firebase Authentication: ' + (error?.message || error)
      );
    } finally {
      if (secondaryInicializadaAqui && secondaryApp) {
        await deleteApp(secondaryApp).catch(() => {});
      }
      setCreandoUsuarioDirecto(false);
    }
  };

  const eliminarUsuarioDirectorio = async (usr) => {
    if (!esCEO) return;

    if (CEO_MASTER_EMAILS.includes((usr.email || '').toLowerCase())) {
      alert('Las cuentas maestras de Presidencia (CEO) están protegidas contra revocación.');
      return;
    }

    if (
      !window.confirm(
        `¿Seguro que deseas revocar inmediatamente el acceso de ${usr.nombre} (${usr.email})?`
      )
    ) {
      return;
    }

    try {
      const ahoraISO = new Date().toISOString();
      await updateDoc(doc(db, 'igc_usuarios', usr.id), {
        aprobado: false,
        estado: 'SUSPENDIDO',
        updatedAt: ahoraISO,
        password: deleteField()
      });

      await syncUserToInternalDirectory(usr.uid || usr.id, {
        ...usr,
        aprobado: false,
        estado: 'SUSPENDIDO',
        updatedAt: ahoraISO
      });

      await registrarAuditoriaBorrado({
        modulo: 'Directorio de Usuarios (CEO)',
        tipoRegistro: 'Usuario Suspendido / Revocado',
        codigo: usr.cedula || usr.rol || 'USR',
        nombre: usr.nombre,
        detalle: `Acceso revocado en Zero-Trust al correo ${usr.email} (${usr.cargo || usr.rol})`,
        usuario: usuarioActivo
      });

      await cargarUsuariosYSolicitudes();
      mostrarMensaje(`Acceso revocado para ${usr.nombre} y registrado en Bitácora Forense.`);
    } catch (error) {
      console.error('Error revocando usuario:', error);
      alert('No fue posible revocar el acceso del usuario en Firestore.');
    }
  };

  // ============================================================================
  // RESPALDO DE USUARIOS Y AUDITORÍA JSON (EXCLUSIVO DENTRO DEL PANEL CEO)
  // ============================================================================
  const exportarBackupJSON = () => {
    if (!esCEO) return;

    const snapshotSeguro = {};
    try {
      Object.entries({ ...localStorage }).forEach(([k, v]) => {
        if (
          !k.startsWith('firebase:') &&
          !k.includes('password') &&
          !k.includes('session_user') &&
          !k.includes('usuarios_registrados') &&
          k !== 'igc_firma_ceo_base64'
        ) {
          snapshotSeguro[k] = v;
        }
      });
    } catch {
      // Ignorar
    }

    const backup = {
      sistema: 'IGC INTEGRA CMMS-ERP v2.0 (Usuarios y Auditoría CEO)',
      rif: 'J-507899632',
      fechaRespaldo: new Date().toISOString(),
      generadoPor: usuarioActivo?.email,
      usuariosAprobados: usuariosRegistrados,
      usuariosSuspendidos,
      bitacoraAuditoria: bitacoraBorrados,
      cacheOperativoLocal: snapshotSeguro
    };

    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BACKUP_USUARIOS_AUDITORIA_IGC_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    mostrarMensaje('Backup de Usuarios y Auditoría descargado por Presidencia (CEO).');
  };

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
    setChatAbierto(false);
  };

  // ============================================================================
  // DEFINICIÓN RBAC DE LOS 11 MÓDULOS DE ESCRITORIO (SIN MOD_9_MOVIL EN PC)
  // ============================================================================
  const MENU_MODULOS_COMPLETO = [
    {
      id: 'MOD_1_BI',
      titulo: '1. Inteligencia de Negocios y Finanzas',
      icono: LayoutDashboard,
      soloFinanzas: true,
      visibleContadora: true
    },
    {
      id: 'MOD_2_ZONAS',
      titulo: '2. Clientes, Sedes y Arquitectura',
      icono: Building2,
      soloFinanzas: false,
      visibleContadora: false
    },
    {
      id: 'MOD_3_EQUIPOS',
      titulo: '3. Parque Tecnológico y Stickers QR',
      icono: Cpu,
      soloFinanzas: false,
      visibleContadora: false
    },
    {
      id: 'MOD_4_OTS',
      titulo: '4. Centro de Operaciones y OTs',
      icono: ClipboardList,
      soloFinanzas: false,
      visibleContadora: false
    },
    {
      id: 'MOD_5_PREVENTIVOS',
      titulo: '5. Ingeniería de Confiabilidad',
      icono: ShieldAlert,
      soloFinanzas: false,
      visibleContadora: false
    },
    {
      id: 'MOD_6_COMERCIAL',
      titulo: '6. Gestión Comercial, APU e Informes',
      icono: Calculator,
      soloFinanzas: true,
      visibleContadora: true
    },
    {
      id: 'MOD_7_SENIAT',
      titulo: '7. Administración y Tributos SENIAT',
      icono: Landmark,
      soloFinanzas: true,
      visibleContadora: true
    },
    {
      id: 'MOD_8_RECURSOS',
      titulo: '8. Proveedores, Kardex y RRHH',
      icono: PackageSearch,
      soloFinanzas: false,
      visibleContadora: false
    },
    {
      id: 'MOD_10_HELPDESK',
      titulo: '10. Mesa de Ayuda QR y SLA Cliente',
      icono: QrCode,
      soloFinanzas: false,
      visibleContadora: false
    },
    {
      id: 'MOD_11_INGENIERIA',
      titulo: '11. Ingeniería HVAC (BTU) y Gases',
      icono: Wind,
      soloFinanzas: false,
      visibleContadora: false
    },
    {
      id: 'MOD_12_VENTAS',
      titulo: '12. Ventas de Equipos y Catálogo',
      icono: ShoppingBag,
      soloFinanzas: true,
      visibleContadora: true
    }
  ];

  const MENU_MODULOS = MENU_MODULOS_COMPLETO.filter((m) => {
    const rol = usuarioActivo?.rol;
    if (esCEO || rol === 'DIRECTOR_OPERACIONES' || rol === 'COORDINADOR_SEDE') {
      return true;
    }
    if (rol === 'CONTADORA_SENIAT') {
      return m.visibleContadora;
    }
    if (rol === 'ADMINISTRACION_FINANZAS') {
      return m.visibleContadora || m.id === 'MOD_2_ZONAS' || m.id === 'MOD_8_RECURSOS';
    }
    if (rol === 'AUDITOR_CLIENTE') {
      return !m.soloFinanzas && m.id !== 'MOD_8_RECURSOS';
    }
    // ESPECIALISTA y TECNICO_CAMPO
    return !m.soloFinanzas;
  });

  useEffect(() => {
    if (!usuarioEstaAprobado || MENU_MODULOS.length === 0) return;
    if (!MENU_MODULOS.some((m) => m.id === moduloActivo)) {
      setModuloActivo(MENU_MODULOS[0].id);
    }
  }, [usuarioEstaAprobado, usuarioActivo?.rol, moduloActivo]);

  // ============================================================================
  // PUERTA 1: VITRINA PÚBLICA EXTERNA (catalogo.igcintegra.com o ?catalogo=publico)
  // ============================================================================
  if (modoCatalogoPublicoExterno) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          backgroundColor: '#f1f5f9',
          padding: '12px',
          fontFamily: 'system-ui, -apple-system, sans-serif'
        }}
      >
        <div
          style={{
            maxWidth: '1280px',
            margin: '0 auto 10px auto',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px'
          }}
        >
          <span
            style={{
              backgroundColor: '#0f172a',
              color: '#38bdf8',
              padding: '6px 12px',
              borderRadius: '999px',
              fontSize: '11px',
              fontWeight: '800'
            }}
          >
            🌐 CATÁLOGO COMERCIAL OFICIAL • IGC INTEGRA, C.A. (RIF: J-507899632)
          </span>
          <button
            onClick={() => {
              window.history.replaceState({}, document.title, window.location.pathname);
              setModoCatalogoPublicoExterno(false);
            }}
            style={{
              padding: '7px 12px',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              fontSize: '11.5px',
              fontWeight: '800',
              cursor: 'pointer'
            }}
          >
            Acceso Personal IGC INTEGRA
          </button>
        </div>

        <div style={{ maxWidth: '1280px', margin: '0 auto' }}>
          <EscudoAntiPantallaBlanca>
            <Suspense
              fallback={
                <div style={{ padding: '40px', textAlign: 'center', fontWeight: '700' }}>
                  Cargando Catálogo Público IGC INTEGRA...
                </div>
              }
            >
              <SalesCatalogPortal modoVistaPublicaInicial={true} />
            </Suspense>
          </EscudoAntiPantallaBlanca>
        </div>
      </div>
    );
  }

  // Pantalla de verificación inicial de Firebase Auth
  if (cargandoSesionAuth) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
          color: '#ffffff',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '14px',
          fontFamily: 'system-ui, sans-serif'
        }}
      >
        <CorporateLogo height={64} />
        <div style={{ fontSize: '14px', fontWeight: '700', color: '#bae6fd' }}>
          Verificando sesión segura Zero-Trust en Firebase Authentication...
        </div>
      </div>
    );
  }

  // Pantalla de Inicio de Sesión si no hay sesión autenticada
  if (!usuarioActivo) {
    return (
      <div>
        {avisoCierreInactividad && (
          <div
            style={{
              backgroundColor: '#7f1d1d',
              color: '#ffffff',
              padding: '10px 18px',
              textAlign: 'center',
              fontSize: '12.5px',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px'
            }}
          >
            <Clock size={16} />
            <span>{avisoCierreInactividad}</span>
          </div>
        )}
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
      </div>
    );
  }

  // ============================================================================
  // BLOQUEO ESTRICTO ZERO-TRUST MIENTRAS !usuarioEstaAprobado (CERO LECTURAS FIRESTORE)
  // ============================================================================
  if (!usuarioEstaAprobado) {
    const fueSuspendido = ESTADOS_NO_AUTORIZADOS.includes(usuarioActivo.estado);

    return (
      <div
        style={{
          minHeight: '100dvh',
          background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 60%, #0f172a 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
          fontFamily: 'system-ui, -apple-system, sans-serif'
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '520px',
            backgroundColor: '#ffffff',
            borderRadius: '18px',
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.55)',
            border: '2px solid #0284c7'
          }}
        >
          <div
            style={{
              background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
              color: '#ffffff',
              padding: '24px',
              textAlign: 'center',
              borderBottom: '4px solid #f59e0b'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
              <CorporateLogo height={56} />
            </div>
            <h2 style={{ margin: 0, fontSize: '19px', fontWeight: '800' }}>
              Acceso pendiente de aprobación por Presidencia
            </h2>
            <p style={{ margin: '6px 0 0 0', fontSize: '12px', color: '#bae6fd' }}>
              Control de Acceso Zero-Trust • IGC INTEGRA, C.A.
            </p>
          </div>

          <div style={{ padding: '26px', textAlign: 'center' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '56px',
                height: '56px',
                borderRadius: '999px',
                backgroundColor: fueSuspendido ? '#fef2f2' : '#fffbeb',
                color: fueSuspendido ? '#dc2626' : '#d97706',
                marginBottom: '14px'
              }}
            >
              <Lock size={28} />
            </div>

            <div
              style={{
                fontSize: '15px',
                fontWeight: '800',
                color: '#0f172a',
                marginBottom: '8px'
              }}
            >
              {fueSuspendido
                ? 'Tu cuenta no cuenta con autorización activa'
                : 'Acceso pendiente de aprobación por Presidencia'}
            </div>

            <p
              style={{
                fontSize: '13px',
                color: '#475569',
                lineHeight: '1.55',
                margin: '0 0 18px 0'
              }}
            >
              Tu cuenta <strong>{usuarioActivo.email}</strong> ha sido autenticada en Firebase, pero aún requiere autorización expresa de Presidencia (CEO) para acceder a los módulos operativos o financieros de IGC INTEGRA.
            </p>

            <div
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '12px',
                fontSize: '12px',
                color: '#334155',
                marginBottom: '20px',
                textAlign: 'left'
              }}
            >
              <div>
                <strong>Solicitante:</strong> {usuarioActivo.nombre || 'Registrado'}
              </div>
              <div>
                <strong>Rol inicial asignado:</strong> {usuarioActivo.rol || 'TECNICO_CAMPO'}
              </div>
              <div>
                <strong>Estado actual:</strong> {usuarioActivo.estado || 'PENDIENTE'}
              </div>
            </div>

            <button
              type="button"
              onClick={cerrarSesion}
              style={{
                width: '100%',
                padding: '12px 18px',
                backgroundColor: '#dc2626',
                color: '#ffffff',
                border: 'none',
                borderRadius: '10px',
                fontSize: '13.5px',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
            >
              <LogOut size={16} /> Cerrar Sesión
            </button>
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
      <div
        style={{
          minHeight: '100dvh',
          width: '100%',
          backgroundColor: '#f8fafc',
          display: 'flex',
          flexDirection: 'column',
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
        }}
      >
        <EscudoAntiPantallaBlanca>
          <Suspense
            fallback={
              <div style={{ padding: '40px', textAlign: 'center', fontWeight: '700' }}>
                Iniciando App Móvil IGC INTEGRA...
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
        </EscudoAntiPantallaBlanca>
      </div>
    );
  }

  // ============================================================================
  // PUERTA 3: PANEL CORPORATIVO ERP DE ESCRITORIO (app.igcintegra.com)
  // ============================================================================
  return (
    <div
      className="app-shell-root"
      style={{
        display: 'flex',
        minHeight: '100vh',
        backgroundColor: '#f1f5f9',
        fontFamily:
          'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        color: '#0f172a'
      }}
    >
      {/* MOTOR GLOBAL DE IMPRESIÓN PDF LIMPIA */}
      <style>{`
        @media print {
          html, body, #root, .app-shell-root, .app-shell-body, .app-shell-main {
            display: block !important;
            width: 100% !important;
            max-width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            box-shadow: none !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print {
            display: none !important;
          }
          table {
            width: 100% !important;
            max-width: 100% !important;
            border-collapse: collapse !important;
            word-wrap: break-word !important;
            overflow-wrap: break-word !important;
          }
          tr, td, th {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>

      {/* BARRA LATERAL CORPORATIVA */}
      <aside
        className="no-print"
        style={{
          width: menuLateralAbierto ? '275px' : '72px',
          backgroundColor: '#0f172a',
          color: '#ffffff',
          display: 'flex',
          flexDirection: 'column',
          transition: 'width 0.25s ease',
          flexShrink: 0,
          boxShadow: '4px 0 20px rgba(0,0,0,0.2)'
        }}
      >
        <div
          style={{
            padding: '18px 16px',
            borderBottom: '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: menuLateralAbierto ? 'space-between' : 'center',
            gap: '10px'
          }}
        >
          {menuLateralAbierto && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <CorporateLogo height={38} />
              <div>
                <div
                  style={{
                    fontWeight: '800',
                    fontSize: '14px',
                    letterSpacing: '0.4px'
                  }}
                >
                  IGC INTEGRA
                </div>
                <div
                  style={{
                    fontSize: '10px',
                    color: '#38bdf8',
                    fontWeight: '600'
                  }}
                >
                  CMMS-ERP v2.0 • J-507899632
                </div>
              </div>
            </div>
          )}
          <button
            onClick={() => setMenuLateralAbierto(!menuLateralAbierto)}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: 'none',
              color: '#e2e8f0',
              padding: '8px',
              borderRadius: '8px',
              cursor: 'pointer'
            }}
            title="Contraer o expandir menú lateral"
          >
            <Menu size={18} />
          </button>
        </div>

        <nav style={{ flex: 1, padding: '10px', overflowY: 'auto' }}>
          {MENU_MODULOS.map((item) => {
            const Icono = item.icono;
            const activo = moduloActivo === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setModuloActivo(item.id)}
                title={item.titulo}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '11px',
                  padding: menuLateralAbierto ? '9.5px 13px' : '11px',
                  justifyContent: menuLateralAbierto ? 'flex-start' : 'center',
                  marginBottom: '4px',
                  borderRadius: '10px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: activo ? '800' : '500',
                  backgroundColor: activo ? '#0284c7' : 'transparent',
                  color: activo ? '#ffffff' : '#cbd5e1',
                  textAlign: 'left'
                }}
              >
                <Icono size={17} style={{ flexShrink: 0 }} />
                {menuLateralAbierto && <span>{item.titulo}</span>}
              </button>
            );
          })}
        </nav>

        <div
          style={{
            padding: '14px',
            borderTop: '1px solid rgba(255,255,255,0.1)',
            backgroundColor: 'rgba(0,0,0,0.25)'
          }}
        >
          {menuLateralAbierto ? (
            <div>
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: '700',
                  color: '#ffffff'
                }}
              >
                {usuarioActivo.nombre}
              </div>
              <div
                style={{
                  fontSize: '11px',
                  color: '#38bdf8',
                  marginBottom: '2px'
                }}
              >
                {usuarioActivo.cargo || 'Personal Autorizado'} ({usuarioActivo.rol})
              </div>
              <div
                style={{
                  fontSize: '10px',
                  color: '#94a3b8',
                  marginBottom: '10px'
                }}
              >
                {usuarioActivo.email}
              </div>
              <button
                onClick={cerrarSesion}
                style={{
                  width: '100%',
                  padding: '8px',
                  backgroundColor: '#dc2626',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <LogOut size={14} /> Cerrar Sesión Segura
              </button>
            </div>
          ) : (
            <button
              onClick={cerrarSesion}
              style={{
                width: '100%',
                padding: '8px',
                backgroundColor: '#dc2626',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                display: 'flex',
                justifyContent: 'center'
              }}
            >
              <LogOut size={16} />
            </button>
          )}
        </div>
      </aside>

      {/* CONTENEDOR PRINCIPAL DERECHO */}
      <div
        className="app-shell-body"
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0
        }}
      >
        <header
          className="no-print"
          style={{
            backgroundColor: '#ffffff',
            borderBottom: '1px solid #e2e8f0',
            padding: '12px 24px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '14px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                padding: '6px 12px',
                borderRadius: '10px'
              }}
            >
              <Building2 size={17} color="#0284c7" />
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: '700',
                  color: '#475569'
                }}
              >
                SEDE ACTIVA:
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
                style={{
                  border: 'none',
                  backgroundColor: 'transparent',
                  fontSize: '13px',
                  fontWeight: '800',
                  color: '#0f172a',
                  cursor: 'pointer',
                  outline: 'none'
                }}
              >
                <option value="TODAS">
                  🌐 TODAS LAS SEDES ({(sedesDisponibles || []).length} REGISTRADAS)
                </option>
                {(sedesDisponibles || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    🏥 {s.nombre} {s.codigo ? `(${s.codigo})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {!esRolContable && !esAuditorCliente && (
              <button
                onClick={() => setVistaMovilPantallaCompleta(true)}
                style={{
                  padding: '8px 12px',
                  backgroundColor: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
                title="Abrir App Móvil a pantalla completa sin bordes de escritorio"
              >
                <Smartphone size={15} /> Modo App Móvil
              </button>
            )}

            {!esAuditorCliente && (
              <button
                onClick={() => setChatAbierto(!chatAbierto)}
                style={{
                  padding: '8px 14px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <MessageSquare size={15} /> Chat Interno ({conteoMensajesChat})
              </button>
            )}

            {!esAuditorCliente &&
              (esCEO || ['DIRECTOR_OPERACIONES', 'COORDINADOR_SEDE'].includes(usuarioActivo?.rol)) && (
                <button
                  onClick={() => setModalCatalogosAbierto(true)}
                  style={{
                    padding: '8px 13px',
                    backgroundColor: '#f8fafc',
                    color: '#0f172a',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: '800',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                  title="Configuración Maestra de Catálogos Dinámicos"
                >
                  <Sliders size={15} color="#0284c7" /> Catálogos
                </button>
              )}

            {esCEO && (
              <button
                onClick={() => {
                  cargarUsuariosYSolicitudes();
                  cargarBitacoraAuditoria();
                  setModalUsuariosAbierto(true);
                }}
                style={{
                  padding: '8px 14px',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <Users size={15} color="#38bdf8" />
                Usuarios, Firmas y Auditoría (CEO)
                {solicitudesPendientes.length > 0 && (
                  <span
                    style={{
                      backgroundColor: '#ef4444',
                      color: '#ffffff',
                      fontSize: '10px',
                      fontWeight: '800',
                      padding: '2px 7px',
                      borderRadius: '999px'
                    }}
                  >
                    {solicitudesPendientes.length}
                  </span>
                )}
              </button>
            )}
          </div>
        </header>

        {avisoReconexionPerfil && (
          <div
            className="no-print"
            style={{
              backgroundColor: '#fffbeb',
              borderBottom: '1px solid #fde68a',
              color: '#92400e',
              padding: '8px 24px',
              fontSize: '12px',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <AlertTriangle size={15} />
            {avisoReconexionPerfil}
          </div>
        )}

        {notificacionGlobal && (
          <div
            className="no-print"
            style={{
              backgroundColor: '#065f46',
              color: '#ffffff',
              padding: '10px 24px',
              fontSize: '13px',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <CheckCircle2 size={16} />
            {notificacionGlobal}
          </div>
        )}

        <main
          className="app-shell-main"
          style={{
            flex: 1,
            padding: '20px',
            overflowY: 'auto'
          }}
        >
          <EscudoAntiPantallaBlanca key={moduloActivo}>
            <Suspense
              fallback={
                <div
                  style={{
                    padding: '40px',
                    textAlign: 'center',
                    fontWeight: '700'
                  }}
                >
                  Cargando módulo corporativo IGC INTEGRA...
                </div>
              }
            >
              {moduloActivo === 'MOD_1_BI' && esRolFinanciero && (
                <DashboardV3Container {...propsUniversalesModulo} />
              )}
              {moduloActivo === 'MOD_2_ZONAS' && <ZoneBuilder {...propsUniversalesModulo} />}
              {moduloActivo === 'MOD_3_EQUIPOS' && (
                <EquipmentCatalog {...propsUniversalesModulo} />
              )}
              {moduloActivo === 'MOD_4_OTS' && <WorkOrders {...propsUniversalesModulo} />}
              {moduloActivo === 'MOD_5_PREVENTIVOS' && (
                <PreventiveAlerts {...propsUniversalesModulo} />
              )}
              {moduloActivo === 'MOD_6_COMERCIAL' && esRolFinanciero && (
                <BudgetsPortal
                  key="MOD_6_COMERCIAL"
                  {...propsUniversalesModulo}
                  modoModulo="COMERCIAL"
                  initialTab="comercial"
                />
              )}
              {moduloActivo === 'MOD_7_SENIAT' && esRolFinanciero && (
                <BudgetsPortal
                  key="MOD_7_SENIAT"
                  {...propsUniversalesModulo}
                  modoModulo="FISCAL"
                  initialTab="fiscal"
                />
              )}
              {moduloActivo === 'MOD_8_RECURSOS' && !esAuditorCliente && (
                <ResourcesPortal {...propsUniversalesModulo} />
              )}
              {moduloActivo === 'MOD_10_HELPDESK' && (
                <HelpdeskPortal {...propsUniversalesModulo} />
              )}
              {moduloActivo === 'MOD_11_INGENIERIA' && (
                <EngineeringCalculators {...propsUniversalesModulo} />
              )}
              {moduloActivo === 'MOD_12_VENTAS' && esRolFinanciero && (
                <SalesCatalogPortal {...propsUniversalesModulo} />
              )}
            </Suspense>
          </EscudoAntiPantallaBlanca>
        </main>
      </div>

      {/* CHAT CORPORATIVO UNIFICADO EN TIEMPO REAL CON FIRESTORE (OCULTO PARA AUDITOR_CLIENTE) */}
      {!esAuditorCliente && (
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
      )}

      {!esAuditorCliente && (
        <CatalogManagerModal
          abierto={modalCatalogosAbierto}
          onCerrar={() => setModalCatalogosAbierto(false)}
        />
      )}

      {/* ========================================================================
          MODAL EXCLUSIVO CEO: DIRECTORIO, SOLICITUDES, SUSPENDIDOS, AUDITORÍA Y BACKUP
         ======================================================================== */}
      {modalUsuariosAbierto && esCEO && (
        <div
          className="no-print"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px'
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '1240px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
            }}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                color: '#ffffff',
                padding: '20px 24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <ShieldCheck size={26} color="#38bdf8" />
                <div>
                  <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '800' }}>
                    Centro de Control Presidencial Zero-Trust (Exclusivo CEO)
                  </h2>
                  <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#93c5fd' }}>
                    Gestión RBAC en Firebase Auth, Directorio Interno sin PII, Firmas y Bitácora Inmutable
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={exportarBackupJSON}
                  style={{
                    padding: '8px 14px',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: '1px solid #38bdf8',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: '800',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Download size={14} /> Backup Usuarios/Auditoría
                </button>

                <button
                  onClick={() => setModalUsuariosAbierto(false)}
                  style={{
                    background: 'rgba(255,255,255,0.12)',
                    border: 'none',
                    color: '#ffffff',
                    padding: '8px',
                    borderRadius: '8px',
                    cursor: 'pointer'
                  }}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                backgroundColor: '#f8fafc',
                borderBottom: '1px solid #e2e8f0',
                padding: '0 24px',
                gap: '8px',
                flexWrap: 'wrap'
              }}
            >
              <button
                onClick={() => setTabUsuarios('DIRECTORIO')}
                style={estiloTabModal(tabUsuarios === 'DIRECTORIO')}
              >
                <Users size={15} />
                Directorio RBAC y Firmas ({(usuariosRegistrados || []).length})
              </button>

              <button
                onClick={() => setTabUsuarios('SOLICITUDES')}
                style={estiloTabModal(tabUsuarios === 'SOLICITUDES')}
              >
                <ShieldAlert size={15} />
                Aprobar Solicitudes ({(solicitudesPendientes || []).length})
              </button>

              <button
                onClick={() => setTabUsuarios('SUSPENDIDOS')}
                style={estiloTabModal(tabUsuarios === 'SUSPENDIDOS')}
              >
                <RotateCcw size={15} />
                Suspendidos / Rechazados ({(usuariosSuspendidos || []).length})
              </button>

              <button
                onClick={() => setTabUsuarios('CREAR_DIRECTO')}
                style={estiloTabModal(tabUsuarios === 'CREAR_DIRECTO')}
              >
                <UserPlus size={15} />
                + Crear Usuario Firebase Auth (CEO)
              </button>

              <button
                onClick={() => {
                  cargarBitacoraAuditoria();
                  setTabUsuarios('AUDITORIA_BORRADOS');
                }}
                style={estiloTabModal(tabUsuarios === 'AUDITORIA_BORRADOS')}
              >
                <FileText size={15} color="#dc2626" />
                Bitácora Inmutable ({(bitacoraBorrados || []).length})
              </button>
            </div>

            <div style={{ padding: '24px', overflowY: 'auto', flex: 1 }}>
              {tabUsuarios === 'DIRECTORIO' && (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '10px',
                      marginBottom: '12px',
                      padding: '10px 14px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '10px'
                    }}
                  >
                    <div style={{ fontSize: '12px', color: '#475569', fontWeight: '600' }}>
                      El personal operativo consulta únicamente <strong>igc_directorio_interno</strong> (sin cédula, teléfono, dirección ni firma).
                    </div>
                    <button
                      type="button"
                      disabled={sincronizandoDirectorio}
                      onClick={sincronizarDirectorioCompletoCEO}
                      style={{
                        padding: '7px 12px',
                        backgroundColor: '#0f172a',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '8px',
                        fontSize: '11.5px',
                        fontWeight: '800',
                        cursor: sincronizandoDirectorio ? 'not-allowed' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <RefreshCw size={13} />
                      {sincronizandoDirectorio
                        ? 'Sincronizando...'
                        : 'Sincronizar Directorio'}
                    </button>
                  </div>

                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                          <th style={thStyle}>Usuario / Cédula</th>
                          <th style={thStyle}>Correo y Contacto</th>
                          <th style={thStyle}>Cargo y Especialidad</th>
                          <th style={thStyle}>Rol RBAC</th>
                          <th style={thStyle}>Permiso y Firma Digital</th>
                          <th style={thStyle}>Seguridad Firebase</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(usuariosRegistrados || []).map((u, idx) => {
                          const esCuentaMaestraCEO = CEO_MASTER_EMAILS.includes(
                            (u.email || '').toLowerCase()
                          );
                          const tienePermiso = esCuentaMaestraCEO || Boolean(u.permisoFirma);

                          return (
                            <tr key={u.id || idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                              <td style={tdStyle}>
                                <div style={{ fontWeight: '800', color: '#0f172a' }}>{u.nombre}</div>
                                <div style={{ fontSize: '11px', color: '#64748b' }}>
                                  CI: {u.cedula || 'No registrada'}
                                </div>
                              </td>
                              <td style={tdStyle}>
                                <div style={{ fontWeight: '700' }}>✉️ {u.email}</div>
                                <div style={{ fontSize: '11px', color: '#0284c7' }}>
                                  📞 {u.telefono || 'Sin teléfono'}
                                </div>
                              </td>
                              <td style={tdStyle}>
                                <div style={{ fontWeight: '700' }}>{u.cargo || 'Personal IGC'}</div>
                                <div style={{ fontSize: '11px', color: '#64748b' }}>
                                  {u.especialidad || 'General'}
                                </div>
                              </td>
                              <td style={tdStyle}>
                                {esCuentaMaestraCEO ? (
                                  <span
                                    style={{
                                      backgroundColor: '#dbeafe',
                                      color: '#1e40af',
                                      padding: '4px 10px',
                                      borderRadius: '999px',
                                      fontWeight: '800',
                                      fontSize: '11px'
                                    }}
                                  >
                                    CEO (Maestro)
                                  </span>
                                ) : (
                                  <select
                                    value={u.rol || 'TECNICO_CAMPO'}
                                    onChange={(e) =>
                                      cambiarRolUsuarioDirectorio(u, e.target.value)
                                    }
                                    style={{
                                      padding: '5px 8px',
                                      borderRadius: '6px',
                                      border: '1px solid #cbd5e1',
                                      fontSize: '11.5px',
                                      fontWeight: '700'
                                    }}
                                  >
                                    {ROLES_SISTEMA.map((r) => (
                                      <option key={r} value={r}>
                                        {r}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </td>
                              <td style={tdStyle}>
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    flexWrap: 'wrap'
                                  }}
                                >
                                  <button
                                    type="button"
                                    onClick={() => alternarPermisoFirmaUsuario(u)}
                                    style={{
                                      padding: '5px 10px',
                                      borderRadius: '999px',
                                      border: 'none',
                                      backgroundColor: tienePermiso ? '#dcfce7' : '#f1f5f9',
                                      color: tienePermiso ? '#166534' : '#64748b',
                                      fontWeight: '800',
                                      fontSize: '11px',
                                      cursor: 'pointer'
                                    }}
                                  >
                                    {tienePermiso ? '✓ Autorizado' : 'Sin Permiso'}
                                  </button>

                                  {tienePermiso && (
                                    <label
                                      style={{
                                        padding: '5px 10px',
                                        backgroundColor: '#0284c7',
                                        color: '#ffffff',
                                        borderRadius: '6px',
                                        fontSize: '11px',
                                        fontWeight: '800',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px'
                                      }}
                                    >
                                      <PenTool size={12} /> Subir Firma
                                      <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => subirFirmaParaUsuario(u, e)}
                                        style={{ display: 'none' }}
                                      />
                                    </label>
                                  )}

                                  {u.firmaImagenBase64 && (
                                    <img
                                      src={u.firmaImagenBase64}
                                      alt="Firma"
                                      style={{
                                        height: '26px',
                                        border: '1px solid #cbd5e1',
                                        borderRadius: '4px',
                                        backgroundColor: '#ffffff',
                                        padding: '2px'
                                      }}
                                    />
                                  )}
                                </div>
                              </td>
                              <td style={tdStyle}>
                                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                  <button
                                    type="button"
                                    onClick={() => abrirModalFichaUsuario(u)}
                                    style={{
                                      padding: '6px 10px',
                                      backgroundColor: '#f1f5f9',
                                      color: '#0f172a',
                                      border: '1px solid #cbd5e1',
                                      borderRadius: '6px',
                                      cursor: 'pointer',
                                      fontSize: '11px',
                                      fontWeight: '800'
                                    }}
                                  >
                                    Editar Ficha
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => enviarCorreoRestablecerClaveCEO(u)}
                                    style={{
                                      padding: '6px 10px',
                                      backgroundColor: '#f59e0b',
                                      color: '#0f172a',
                                      border: 'none',
                                      borderRadius: '6px',
                                      cursor: 'pointer',
                                      fontSize: '11px',
                                      fontWeight: '900',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '4px'
                                    }}
                                    title="Enviar correo oficial de Firebase Auth para cambio seguro de clave"
                                  >
                                    <Key size={13} /> Reset Clave
                                  </button>

                                  {!esCuentaMaestraCEO && (
                                    <button
                                      type="button"
                                      onClick={() => eliminarUsuarioDirectorio(u)}
                                      style={{
                                        padding: '6px 10px',
                                        backgroundColor: '#fef2f2',
                                        color: '#dc2626',
                                        border: '1px solid #fecaca',
                                        borderRadius: '6px',
                                        cursor: 'pointer',
                                        fontSize: '11px',
                                        fontWeight: '700',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '4px'
                                      }}
                                    >
                                      <Trash2 size={13} /> Revocar
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tabUsuarios === 'SOLICITUDES' && (
                <div>
                  <div
                    style={{
                      backgroundColor: '#eff6ff',
                      border: '1px solid #93c5fd',
                      borderRadius: '10px',
                      padding: '10px 14px',
                      marginBottom: '14px',
                      fontSize: '12px',
                      fontWeight: '800',
                      color: '#1e3a8a'
                    }}
                  >
                    🔒 APROBACIÓN ZERO-TRUST: Los usuarios listados abajo no pueden leer ninguna colección de Firestore hasta que Presidencia apruebe su acceso y les asigne su rol RBAC.
                  </div>

                  {solicitudesPendientes.length === 0 ? (
                    <div
                      style={{
                        textAlign: 'center',
                        padding: '40px',
                        backgroundColor: '#f8fafc',
                        borderRadius: '12px',
                        color: '#64748b'
                      }}
                    >
                      No hay solicitudes de acceso pendientes por revisar en este momento.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: '14px' }}>
                      {(solicitudesPendientes || []).map((sol) => (
                        <div
                          key={sol.id || sol.email}
                          style={{
                            border: '1px solid #cbd5e1',
                            borderRadius: '12px',
                            padding: '16px',
                            backgroundColor: '#f8fafc',
                            display: 'flex',
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '16px'
                          }}
                        >
                          <div style={{ flex: 1, minWidth: '280px' }}>
                            <div style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
                              {sol.nombre} {sol.cedula ? `(${sol.cedula})` : ''}
                            </div>
                            <div
                              style={{
                                fontSize: '12px',
                                color: '#0284c7',
                                fontWeight: '700',
                                marginTop: '3px'
                              }}
                            >
                              Correo: {sol.email} | Cargo: {sol.cargo || 'Técnico de Campo'}
                            </div>
                            <div style={{ fontSize: '12px', color: '#334155', marginTop: '4px' }}>
                              Tel: {sol.telefono || 'N/A'} | Especialidad:{' '}
                              {sol.especialidad || 'General'} | Dirección:{' '}
                              {sol.direccion || 'N/A'}
                            </div>
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              gap: '10px',
                              alignItems: 'center',
                              flexWrap: 'wrap'
                            }}
                          >
                            <select
                              value={
                                rolesSeleccionadosAprobacion[sol.id] ||
                                sol.rol ||
                                'TECNICO_CAMPO'
                              }
                              onChange={(e) =>
                                setRolesSeleccionadosAprobacion((prev) => ({
                                  ...prev,
                                  [sol.id]: e.target.value
                                }))
                              }
                              style={{
                                padding: '9px 10px',
                                borderRadius: '8px',
                                border: '1px solid #94a3b8',
                                fontSize: '12px',
                                fontWeight: '700'
                              }}
                            >
                              {ROLES_SISTEMA.map((r) => (
                                <option key={r} value={r}>
                                  Rol: {r}
                                </option>
                              ))}
                            </select>

                            <button
                              onClick={() => aprobarSolicitudUsuario(sol)}
                              style={{
                                padding: '10px 16px',
                                backgroundColor: '#059669',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '8px',
                                fontWeight: '700',
                                fontSize: '12px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px'
                              }}
                            >
                              <CheckCircle2 size={15} /> Aprobar Acceso
                            </button>
                            <button
                              onClick={() => rechazarSolicitudUsuario(sol)}
                              style={{
                                padding: '10px 16px',
                                backgroundColor: '#dc2626',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '8px',
                                fontWeight: '700',
                                fontSize: '12px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px'
                              }}
                            >
                              <XCircle size={15} /> Rechazar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tabUsuarios === 'SUSPENDIDOS' && (
                <div>
                  <div
                    style={{
                      backgroundColor: '#fef2f2',
                      border: '1px solid #fecaca',
                      borderRadius: '10px',
                      padding: '10px 14px',
                      marginBottom: '14px',
                      fontSize: '12px',
                      fontWeight: '800',
                      color: '#991b1b'
                    }}
                  >
                    Perfiles con estado SUSPENDIDO, INACTIVO o RECHAZADO (bloqueados en firestore.rules y separados de las solicitudes nuevas).
                  </div>

                  {usuariosSuspendidos.length === 0 ? (
                    <div
                      style={{
                        textAlign: 'center',
                        padding: '40px',
                        backgroundColor: '#f8fafc',
                        borderRadius: '12px',
                        color: '#64748b'
                      }}
                    >
                      No existen usuarios suspendidos ni rechazados actualmente.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: '12px' }}>
                      {usuariosSuspendidos.map((u) => (
                        <div
                          key={u.id || u.email}
                          style={{
                            border: '1px solid #fecaca',
                            borderRadius: '12px',
                            padding: '14px 16px',
                            backgroundColor: '#fff5f5',
                            display: 'flex',
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '14px'
                          }}
                        >
                          <div>
                            <div style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                              {u.nombre} ({u.email})
                            </div>
                            <div style={{ fontSize: '12px', color: '#991b1b', fontWeight: '700', marginTop: '2px' }}>
                              Estado: {u.estado} • Rol registrado: {u.rol || 'TECNICO_CAMPO'} • CI: {u.cedula || 'N/A'}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => reactivarUsuarioDirectorio(u)}
                            style={{
                              padding: '9px 14px',
                              backgroundColor: '#059669',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '8px',
                              fontWeight: '800',
                              fontSize: '12px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px'
                            }}
                          >
                            <RotateCcw size={14} /> Reactivar Acceso
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tabUsuarios === 'CREAR_DIRECTO' && (
                <form onSubmit={crearUsuarioDirectoCEO}>
                  <div
                    style={{
                      backgroundColor: '#f0f9ff',
                      border: '1px solid #bae6fd',
                      borderRadius: '10px',
                      padding: '10px 14px',
                      marginBottom: '16px',
                      fontSize: '12px',
                      color: '#0369a1',
                      fontWeight: '700'
                    }}
                  >
                    Crea directamente la cuenta en Firebase Authentication y su perfil aprobado en igc_usuarios sin almacenar contraseñas en Firestore ni cerrar tu sesión actual.
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                      gap: '14px',
                      marginBottom: '20px'
                    }}
                  >
                    <div>
                      <label style={labelModalStyle}>Nombre y Apellido Completo *</label>
                      <input
                        type="text"
                        required
                        value={nuevoUsuarioCEO.nombre}
                        onChange={(e) =>
                          setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, nombre: e.target.value })
                        }
                        style={inputModalStyle}
                      />
                    </div>
                    <div>
                      <label style={labelModalStyle}>Cédula de Identidad *</label>
                      <input
                        type="text"
                        required
                        value={nuevoUsuarioCEO.cedula}
                        onChange={(e) =>
                          setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, cedula: e.target.value })
                        }
                        style={inputModalStyle}
                      />
                    </div>
                    <div>
                      <label style={labelModalStyle}>Fecha de Nacimiento *</label>
                      <input
                        type="date"
                        required
                        value={nuevoUsuarioCEO.fechaNacimiento}
                        onChange={(e) =>
                          setNuevoUsuarioCEO({
                            ...nuevoUsuarioCEO,
                            fechaNacimiento: e.target.value
                          })
                        }
                        style={inputModalStyle}
                      />
                    </div>
                    <div>
                      <label style={labelModalStyle}>Sexo *</label>
                      <select
                        value={nuevoUsuarioCEO.sexo}
                        onChange={(e) =>
                          setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, sexo: e.target.value })
                        }
                        style={inputModalStyle}
                      >
                        <option value="Masculino">Masculino</option>
                        <option value="Femenino">Femenino</option>
                      </select>
                    </div>
                    <div style={{ gridColumn: 'span 2' }}>
                      <label style={labelModalStyle}>Dirección Corta de Residencia *</label>
                      <input
                        type="text"
                        required
                        value={nuevoUsuarioCEO.direccion}
                        onChange={(e) =>
                          setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, direccion: e.target.value })
                        }
                        style={inputModalStyle}
                      />
                    </div>
                    <div>
                      <label style={labelModalStyle}>Teléfono / WhatsApp *</label>
                      <input
                        type="text"
                        required
                        value={nuevoUsuarioCEO.telefono}
                        onChange={(e) =>
                          setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, telefono: e.target.value })
                        }
                        style={inputModalStyle}
                      />
                    </div>
                    <div>
                      <label style={labelModalStyle}>Cargo *</label>
                      <input
                        type="text"
                        required
                        value={nuevoUsuarioCEO.cargo}
                        onChange={(e) =>
                          setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, cargo: e.target.value })
                        }
                        style={inputModalStyle}
                      />
                    </div>
                    <div>
                      <label style={labelModalStyle}>Especialidad Técnica *</label>
                      <select
                        value={nuevoUsuarioCEO.especialidad}
                        onChange={(e) =>
                          setNuevoUsuarioCEO({
                            ...nuevoUsuarioCEO,
                            especialidad: e.target.value
                          })
                        }
                        style={inputModalStyle}
                      >
                        {ESPECIALIDADES_TECNICAS.map((esp, i) => (
                          <option key={i} value={esp}>
                            {esp}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={labelModalStyle}>Rol RBAC en Sistema *</label>
                      <select
                        value={nuevoUsuarioCEO.rol}
                        onChange={(e) =>
                          setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, rol: e.target.value })
                        }
                        style={inputModalStyle}
                      >
                        {ROLES_SISTEMA.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={labelModalStyle}>Correo Electrónico *</label>
                      <input
                        type="email"
                        required
                        value={nuevoUsuarioCEO.email}
                        onChange={(e) =>
                          setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, email: e.target.value })
                        }
                        style={inputModalStyle}
                      />
                    </div>
                    <div>
                      <label style={labelModalStyle}>Contraseña Inicial Firebase (mín. 6) *</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={nuevoUsuarioCEO.passwordTemporal}
                        onChange={(e) =>
                          setNuevoUsuarioCEO({
                            ...nuevoUsuarioCEO,
                            passwordTemporal: e.target.value
                          })
                        }
                        style={inputModalStyle}
                      />
                    </div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontSize: '12.5px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={nuevoUsuarioCEO.permisoFirma}
                          onChange={(e) =>
                            setNuevoUsuarioCEO({
                              ...nuevoUsuarioCEO,
                              permisoFirma: e.target.checked
                            })
                          }
                        />
                        Autorizar a este usuario para subir su firma digital y firmar Propuestas / Informes
                      </label>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={creandoUsuarioDirecto}
                    style={{
                      padding: '12px 24px',
                      backgroundColor: '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '10px',
                      fontWeight: '800',
                      fontSize: '13px',
                      cursor: creandoUsuarioDirecto ? 'not-allowed' : 'pointer'
                    }}
                  >
                    {creandoUsuarioDirecto
                      ? 'Creando en Firebase Authentication...'
                      : 'Crear y Habilitar Usuario Inmediatamente'}
                  </button>
                </form>
              )}

              {/* PESTAÑA 5: BITÁCORA INMUTABLE DE AUDITORÍA (SOLO LECTURA CEO) */}
              {tabUsuarios === 'AUDITORIA_BORRADOS' && (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '10px',
                      marginBottom: '14px',
                      padding: '12px 16px',
                      backgroundColor: '#fef2f2',
                      border: '1px solid #fecaca',
                      borderRadius: '10px'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: '900', fontSize: '13.5px', color: '#991b1b' }}>
                        📋 BITÁCORA FORENSE INMUTABLE (igc_audit_logs)
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#7f1d1d' }}>
                        Protegida por firestore.rules: ningún usuario puede editar ni borrar registros de auditoría una vez creados.
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={cargarBitacoraAuditoria}
                      style={{
                        padding: '7px 12px',
                        backgroundColor: '#0f172a',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '8px',
                        fontSize: '11.5px',
                        fontWeight: '800',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <RefreshCw size={13} /> Actualizar Bitácora
                    </button>
                  </div>

                  {(bitacoraBorrados || []).length === 0 ? (
                    <div
                      style={{
                        textAlign: 'center',
                        padding: '40px',
                        backgroundColor: '#f8fafc',
                        borderRadius: '12px',
                        color: '#64748b'
                      }}
                    >
                      Aún no se han registrado eventos en la bitácora de auditoría.
                    </div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                        <thead>
                          <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                            <th style={thStyle}>Fecha y Hora</th>
                            <th style={thStyle}>Quién Ejecutó la Acción</th>
                            <th style={thStyle}>Módulo / Tipo</th>
                            <th style={thStyle}>Código / Elemento</th>
                            <th style={thStyle}>Detalle de Auditoría</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(bitacoraBorrados || []).map((log, i) => (
                            <tr key={log.id || i} style={{ borderBottom: '1px solid #e2e8f0' }}>
                              <td style={tdStyle}>
                                <div style={{ fontWeight: '800', color: '#0f172a' }}>
                                  📅 {log.fechaLegible || String(log.fechaISO || '').slice(0, 10)}
                                </div>
                                <div style={{ fontSize: '11px', color: '#64748b' }}>
                                  🕒 {log.horaLegible || ''}
                                </div>
                              </td>
                              <td style={tdStyle}>
                                <div style={{ fontWeight: '800', color: '#0369a1' }}>
                                  {log.usuarioNombre}
                                </div>
                                <div style={{ fontSize: '11px', color: '#475569' }}>
                                  {log.usuarioEmail} ({log.usuarioRol})
                                </div>
                              </td>
                              <td style={tdStyle}>
                                <span
                                  style={{
                                    backgroundColor: '#fee2e2',
                                    color: '#991b1b',
                                    padding: '3px 8px',
                                    borderRadius: '6px',
                                    fontWeight: '800',
                                    fontSize: '10.5px'
                                  }}
                                >
                                  {log.modulo}
                                </span>
                                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px' }}>
                                  {log.tipoRegistro}
                                </div>
                              </td>
                              <td style={tdStyle}>
                                <div
                                  style={{
                                    fontFamily: 'monospace',
                                    fontWeight: '900',
                                    color: '#dc2626'
                                  }}
                                >
                                  {log.codigo}
                                </div>
                                <div style={{ fontWeight: '800', color: '#0f172a' }}>
                                  {log.nombre}
                                </div>
                              </td>
                              <td style={tdStyle}>
                                <div style={{ fontSize: '11.5px', color: '#334155' }}>
                                  {log.detalle}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL PARA EDITAR FICHA CORPORATIVA DE USUARIO */}
      {modalFichaUsuario.abierto && modalFichaUsuario.usuario && (
        <div
          className="no-print"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '20px'
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '460px',
              overflow: 'hidden',
              boxShadow: '0 25px 50px rgba(0,0,0,0.5)'
            }}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                color: '#ffffff',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <span style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '800' }}>
                  FICHA CORPORATIVA • IGC INTEGRA
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  {modalFichaUsuario.usuario.nombre}
                </h3>
              </div>
              <button
                onClick={() =>
                  setModalFichaUsuario({ ...modalFichaUsuario, abierto: false, usuario: null })
                }
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  border: 'none',
                  color: '#ffffff',
                  padding: '6px',
                  borderRadius: '6px',
                  cursor: 'pointer'
                }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={guardarFichaUsuarioCEO} style={{ padding: '20px' }}>
              <div style={{ marginBottom: '12px', fontSize: '12px', color: '#334155' }}>
                Correo autenticado: <strong>{modalFichaUsuario.usuario.email}</strong>
              </div>

              <div style={{ marginBottom: '12px' }}>
                <label style={labelModalStyle}>Cargo en la Empresa</label>
                <input
                  type="text"
                  value={modalFichaUsuario.nuevoCargo}
                  onChange={(e) =>
                    setModalFichaUsuario({ ...modalFichaUsuario, nuevoCargo: e.target.value })
                  }
                  style={inputModalStyle}
                />
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '10px',
                  marginBottom: '18px'
                }}
              >
                <div>
                  <label style={labelModalStyle}>Cédula de Identidad</label>
                  <input
                    type="text"
                    value={modalFichaUsuario.nuevaCedula}
                    onChange={(e) =>
                      setModalFichaUsuario({
                        ...modalFichaUsuario,
                        nuevaCedula: e.target.value
                      })
                    }
                    style={inputModalStyle}
                  />
                </div>
                <div>
                  <label style={labelModalStyle}>Teléfono / WhatsApp</label>
                  <input
                    type="text"
                    value={modalFichaUsuario.nuevoTelefono}
                    onChange={(e) =>
                      setModalFichaUsuario({
                        ...modalFichaUsuario,
                        nuevoTelefono: e.target.value
                      })
                    }
                    style={inputModalStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() =>
                    setModalFichaUsuario({ ...modalFichaUsuario, abierto: false, usuario: null })
                  }
                  style={{
                    padding: '9px 16px',
                    backgroundColor: '#f1f5f9',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '9px 18px',
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '900',
                    cursor: 'pointer'
                  }}
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const estiloTabModal = (activo) => ({
  padding: '14px 16px',
  border: 'none',
  backgroundColor: 'transparent',
  borderBottom: activo ? '3px solid #0284c7' : '3px solid transparent',
  color: activo ? '#0f172a' : '#64748b',
  fontWeight: '700',
  fontSize: '12.5px',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '8px'
});

const thStyle = {
  padding: '10px 12px',
  borderBottom: '2px solid #cbd5e1',
  color: '#334155',
  fontWeight: '700',
  fontSize: '11.5px',
  textTransform: 'uppercase'
};

const tdStyle = {
  padding: '10px 12px',
  verticalAlign: 'middle'
};

const labelModalStyle = {
  display: 'block',
  fontSize: '11px',
  fontWeight: '700',
  color: '#334155',
  marginBottom: '5px',
  textTransform: 'uppercase'
};

const inputModalStyle = {
  width: '100%',
  padding: '9px 12px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '13px',
  boxSizing: 'border-box'
};
