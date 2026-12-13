import React, { useState, useEffect, useRef, Suspense } from 'react';
import { initializeApp, getApps } from 'firebase/app';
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
  deleteDoc,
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
import DashboardV3Container from './pages/dashboard/DashboardV3Container';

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
  Clock
} from 'lucide-react';

// Tiempo máximo de inactividad permitido: 30 minutos
const INACTIVIDAD_LIMITE_MS = 30 * 60 * 1000;

// ============================================================================
// MOTOR GLOBAL DE AUDITORÍA INMUTABLE (igc_audit_logs)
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

    const ahora = new Date();
    const nuevoLog = {
      id: 'audit-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      fechaISO: ahora.toISOString(),
      fechaLegible: ahora.toLocaleDateString('es-VE'),
      horaLegible: ahora.toLocaleTimeString('es-VE', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      }),
      usuarioUid: usrActivo?.uid || fbCurrent?.uid || 'uid-desconocido',
      usuarioNombre:
        usrActivo?.nombre || fbCurrent?.displayName || fbCurrent?.email || 'Usuario Autenticado',
      usuarioEmail: (usrActivo?.email || fbCurrent?.email || 'sin-correo').toLowerCase(),
      usuarioRol: usrActivo?.rol || 'OPERADOR',
      modulo: String(modulo || 'General').slice(0, 140),
      tipoRegistro: String(tipoRegistro || 'Registro').slice(0, 140),
      codigo: String(codigo || 'S/C').slice(0, 100),
      nombre: String(nombre || 'Elemento eliminado').slice(0, 200),
      detalle: String(detalle || 'Eliminación ejecutada por el usuario').slice(0, 1000)
    };

    try {
      await setDoc(doc(db, 'igc_audit_logs', nuevoLog.id), nuevoLog);
    } catch (err) {
      console.warn('No fue posible registrar auditoría en Firestore:', err?.code || err);
    }

    if (typeof window !== 'undefined' && typeof window.onAuditLogAddedIGC === 'function') {
      window.onAuditLogAddedIGC(nuevoLog);
    }

    return nuevoLog;
  } catch (err) {
    console.error('Error registrando auditoría de borrado:', err);
    return null;
  }
};

if (typeof window !== 'undefined') {
  window.registrarAuditoriaIGC = registrarAuditoriaBorrado;
}

// ============================================================================
// CARGA PEREZOSA (LAZY LOADING) DE LOS MÓDULOS CORPORATIVOS
// ============================================================================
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
                localStorage.removeItem('igc_zones_cache');
                localStorage.removeItem('igc_sede_activa_id');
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

const ROLES_FINANCIEROS = ['CEO', 'ADMINISTRACION_FINANZAS', 'CONTADORA_SENIAT'];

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

  // 2. Navegación de los 12 Módulos Corporativos
  const [moduloActivo, setModuloActivo] = useState('MOD_4_OTS');
  const [menuLateralAbierto, setMenuLateralAbierto] = useState(true);

  // 3. Selector Global de Sede Activa
  const [sedesDisponibles, setSedesDisponibles] = useState([]);
  const [sedeActivaId, setSedeActivaId] = useState(() => {
    return localStorage.getItem('igc_sede_activa_id') || 'TODAS';
  });

  // 4. Panel Exclusivo CEO: Usuarios, Solicitudes, Crear Directo y Bitácora de Auditoría
  const [modalUsuariosAbierto, setModalUsuariosAbierto] = useState(false);
  const [modalCatalogosAbierto, setModalCatalogosAbierto] = useState(false);
  const [tabUsuarios, setTabUsuarios] = useState('DIRECTORIO');
  const [usuariosRegistrados, setUsuariosRegistrados] = useState([]);
  const [solicitudesPendientes, setSolicitudesPendientes] = useState([]);
  const [rolesSeleccionadosAprobacion, setRolesSeleccionadosAprobacion] = useState({});
  const [bitacoraBorrados, setBitacoraBorrados] = useState([]);
  const [notificacionGlobal, setNotificacionGlobal] = useState('');
  const [creandoUsuarioDirecto, setCreandoUsuarioDirecto] = useState(false);

  // Modal para editar ficha corporativa / enviar enlace de restablecimiento de clave
  const [modalFichaUsuario, setModalFichaUsuario] = useState({
    abierto: false,
    usuario: null,
    nuevoTelefono: '',
    nuevaCedula: '',
    nuevoCargo: ''
  });

  // Formulario de Creación Directa desde Presidencia (usa instancia secundaria Firebase Auth, sin guardar password en Firestore)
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
              } catch (err) {
                console.error('Error creando perfil inicial CEO:', err);
              }
              const sesionCEO = { id: fbUser.uid, ...perfilCEO };
              setUsuarioActivo(sesionCEO);
              if (typeof window !== 'undefined') window.__igcActiveUserProfile = sesionCEO;
              setModuloActivo('MOD_1_BI');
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
            if (typeof window !== 'undefined') window.__igcActiveUserProfile = perfilPendienteMem;
            setCargandoSesionAuth(false);

            if (!fallbackTimer) {
              fallbackTimer = setTimeout(async () => {
                try {
                  const verificacion = await getDoc(refPerfil);
                  if (!verificacion.exists() && auth.currentUser?.uid === fbUser.uid) {
                    const ahora = new Date().toISOString();
                    await setDoc(refPerfil, {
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
                    });
                  }
                } catch (err) {
                  console.warn('Verificación diferida de perfil:', err?.code || err);
                }
              }, 1600);
            }
            return;
          }

          if (fallbackTimer) {
            clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }

          const rawData = docSnap.data() || {};
          const { password: _legacyPassword, ...datosLimpios } = rawData;

          // Si el documento antiguo tenía un campo password heredado y el usuario es CEO, limpiarlo
          if ('password' in rawData && esCorreoCEO) {
            updateDoc(refPerfil, { password: deleteField() }).catch(() => {});
          }

          // Salvaguarda de arranque CEO
          if (
            esCorreoCEO &&
            (datosLimpios.aprobado !== true ||
              datosLimpios.rol !== 'CEO' ||
              datosLimpios.estado !== 'ACTIVO')
          ) {
            setDoc(
              refPerfil,
              {
                rol: 'CEO',
                aprobado: true,
                estado: 'ACTIVO',
                permisoFirma: true,
                updatedAt: new Date().toISOString()
              },
              { merge: true }
            ).catch(() => {});
          }

          const rolEfectivo = esCorreoCEO ? 'CEO' : datosLimpios.rol || 'TECNICO_CAMPO';
          const aprobadoEfectivo = esCorreoCEO
            ? true
            : datosLimpios.aprobado === true && datosLimpios.estado !== 'SUSPENDIDO';

          const perfilConsolidado = {
            ...datosLimpios,
            id: docSnap.id,
            uid: fbUser.uid,
            email: emailAuth,
            emailCorporativo: emailAuth,
            rol: rolEfectivo,
            aprobado: aprobadoEfectivo,
            estado: esCorreoCEO ? 'ACTIVO' : datosLimpios.estado || 'PENDIENTE',
            permisoFirma: esCorreoCEO ? true : Boolean(datosLimpios.permisoFirma)
          };

          setUsuarioActivo((prev) => {
            const recienAutenticado = !prev || prev.uid !== perfilConsolidado.uid || !prev.aprobado;
            if (recienAutenticado && aprobadoEfectivo) {
              if (rolEfectivo === 'CONTADORA_SENIAT' || rolEfectivo === 'ADMINISTRACION_FINANZAS') {
                setModuloActivo('MOD_7_SENIAT');
              } else if (rolEfectivo === 'CEO') {
                setModuloActivo('MOD_1_BI');
              } else {
                setModuloActivo('MOD_4_OTS');
              }
            }
            return perfilConsolidado;
          });

          if (typeof window !== 'undefined') {
            window.__igcActiveUserProfile = perfilConsolidado;
          }
          setCargandoSesionAuth(false);
        },
        (errorSnap) => {
          console.error('Error leyendo perfil Zero-Trust:', errorSnap);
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
          } else {
            setUsuarioActivo({
              id: fbUser.uid,
              uid: fbUser.uid,
              email: emailAuth,
              nombre: fbUser.displayName || emailAuth,
              rol: 'TECNICO_CAMPO',
              aprobado: false,
              estado: 'PENDIENTE'
            });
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
  // CIERRE AUTOMÁTICO DE SESIÓN POR INACTIVIDAD TRAS 30 MINUTOS
  // ============================================================================
  useEffect(() => {
    if (!usuarioActivo) return undefined;

    ultimaActividadMsRef.current = Date.now();
    let timerId = null;

    const ejecutarCierrePorInactividad = async () => {
      try {
        await signOut(auth);
      } catch (err) {
        console.error('Error cerrando sesión por inactividad:', err);
      }
      setUsuarioActivo(null);
      setModalUsuariosAbierto(false);
      setChatAbierto(false);
      setAvisoCierreInactividad(
        'Por seguridad corporativa Zero-Trust, tu sesión se cerró automáticamente tras 30 minutos de inactividad.'
      );
    };

    const reiniciarTemporizador = () => {
      ultimaActividadMsRef.current = Date.now();
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(ejecutarCierrePorInactividad, INACTIVIDAD_LIMITE_MS);
    };

    const verificarAlVolverAPestana = () => {
      if (document.visibilityState === 'visible') {
        if (Date.now() - ultimaActividadMsRef.current >= INACTIVIDAD_LIMITE_MS) {
          ejecutarCierrePorInactividad();
        } else {
          reiniciarTemporizador();
        }
      }
    };

    const eventosActividad = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
      'click'
    ];

    eventosActividad.forEach((ev) =>
      window.addEventListener(ev, reiniciarTemporizador, { passive: true })
    );
    document.addEventListener('visibilitychange', verificarAlVolverAPestana);
    reiniciarTemporizador();

    return () => {
      if (timerId) clearTimeout(timerId);
      eventosActividad.forEach((ev) =>
        window.removeEventListener(ev, reiniciarTemporizador)
      );
      document.removeEventListener('visibilitychange', verificarAlVolverAPestana);
    };
  }, [usuarioActivo?.uid]);

  const miEmailActual = (
    usuarioActivo?.emailCorporativo ||
    usuarioActivo?.email ||
    ''
  ).toLowerCase();

  // Permisos RBAC derivados estrictamente del perfil aprobado
  const usuarioEstaAprobado =
    Boolean(usuarioActivo) &&
    usuarioActivo.aprobado === true &&
    usuarioActivo.estado !== 'SUSPENDIDO';

  const esCEO =
    usuarioEstaAprobado &&
    (usuarioActivo?.rol === 'CEO' || CEO_MASTER_EMAILS.includes(miEmailActual));

  const esRolFinanciero =
    usuarioEstaAprobado &&
    (esCEO || ROLES_FINANCIEROS.includes(usuarioActivo?.rol)) ||
    usuarioActivo?.rol === 'DIRECTOR_OPERACIONES' ||
    usuarioActivo?.rol === 'COORDINADOR_SEDE';

  const esRolContable =
    usuarioEstaAprobado &&
    (usuarioActivo?.rol === 'ADMINISTRACION_FINANZAS' ||
      usuarioActivo?.rol === 'CONTADORA_SENIAT');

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

  // IMPORTANTE ZERO-TRUST: Ninguna lectura a colecciones de Firestore si aprobado !== true
  useEffect(() => {
    if (!usuarioEstaAprobado) return;

    cargarSedesGlobales();
    cargarUsuariosYSolicitudes();
    if (esCEO) {
      cargarBitacoraAuditoria();
    }
  }, [usuarioEstaAprobado, usuarioActivo?.uid, moduloActivo, esCEO]);

  const mostrarMensaje = (texto) => {
    setNotificacionGlobal(texto);
    setTimeout(() => setNotificacionGlobal(''), 4400);
  };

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
  // CARGA DE SEDES RAÍZ DESDE FIRESTORE (SOLO USUARIOS APROBADOS)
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
          const data = d.data();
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
        console.warn('Usando sedes en caché local:', e);
      }

      const locales = JSON.parse(localStorage.getItem('igc_zones_cache') || '[]');
      if (Array.isArray(locales)) {
        locales.forEach((z) => {
          if (!z || !z.id || idsEliminados.has(z.id)) return;
          if (!z.parentId || z.parentId === 'ROOT' || z.tipo === 'SEDE' || z.tipo === 'CLIENTE') {
            if (!leyoNubeExitosamente || !mapaSedes.has(z.id)) {
              mapaSedes.set(z.id, z);
            }
          }
        });
      }

      const lista = Array.from(mapaSedes.values());
      setSedesDisponibles(lista);

      if (sedeActivaId !== 'TODAS' && !lista.some((s) => s.id === sedeActivaId)) {
        setSedeActivaId('TODAS');
        localStorage.setItem('igc_sede_activa_id', 'TODAS');
      }
    } catch (error) {
      console.error('Error cargando sedes:', error);
      setSedesDisponibles([]);
    }
  };

  // ============================================================================
  // GESTIÓN DE USUARIOS Y SOLICITUDES EN FIRESTORE (SIN LOCALSTORAGE NI CLAVES)
  // ============================================================================
  const cargarUsuariosYSolicitudes = async () => {
    if (!usuarioEstaAprobado) return;
    try {
      const aprobados = [];
      const pendientes = [];

      const snapU = await getDocs(collection(db, 'igc_usuarios'));
      snapU.forEach((d) => {
        const raw = d.data() || {};
        const { password: _discard, ...perfil } = raw;
        const correo = String(perfil.email || '').trim().toLowerCase();
        if (!correo) return;

        const esCuentaMaestra = CEO_MASTER_EMAILS.includes(correo);
        if (esCuentaMaestra && 'password' in raw && esCEO) {
          updateDoc(doc(db, 'igc_usuarios', d.id), { password: deleteField() }).catch(() => {});
        }

        const item = {
          ...perfil,
          id: d.id,
          email: correo,
          aprobado: esCuentaMaestra ? true : perfil.aprobado === true,
          rol: esCuentaMaestra ? 'CEO' : perfil.rol || 'TECNICO_CAMPO'
        };

        if (item.aprobado === true && item.estado !== 'SUSPENDIDO' && item.estado !== 'PENDIENTE') {
          aprobados.push(item);
        } else if (item.estado !== 'SUSPENDIDO' && item.estado !== 'RECHAZADO') {
          pendientes.push({ ...item, origenColeccion: 'igc_usuarios' });
        }
      });

      // Si es CEO, revisar también si quedó alguna solicitud legacy en igc_solicitudes_usuarios
      if (esCEO) {
        try {
          const snapS = await getDocs(collection(db, 'igc_solicitudes_usuarios'));
          snapS.forEach((d) => {
            const raw = d.data() || {};
            const { password: _discard, ...sol } = raw;
            if (
              sol.estado === 'PENDIENTE' &&
              !pendientes.some((p) => p.email === (sol.email || '').toLowerCase()) &&
              !aprobados.some((a) => a.email === (sol.email || '').toLowerCase())
            ) {
              pendientes.push({
                ...sol,
                id: d.id,
                email: (sol.email || '').toLowerCase(),
                origenColeccion: 'igc_solicitudes_usuarios'
              });
            }
          });
        } catch {
          // Ignorar si no existen solicitudes legacy
        }
      }

      setUsuariosRegistrados(aprobados);
      setSolicitudesPendientes(pendientes);
    } catch (error) {
      console.error('Error cargando directorio de usuarios desde Firestore:', error);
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
    const cambios = {
      telefono: modalFichaUsuario.nuevoTelefono.trim(),
      cedula: modalFichaUsuario.nuevaCedula.trim().toUpperCase(),
      cargo: modalFichaUsuario.nuevoCargo.trim() || usr.cargo || '',
      updatedAt: new Date().toISOString()
    };

    try {
      await updateDoc(doc(db, 'igc_usuarios', usr.id), cambios);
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
      mostrarMensaje(
        `Enlace oficial de cambio de contraseña enviado a ${usr.email} vía Firebase Auth.`
      );
    } catch (err) {
      console.error('Error enviando correo de restablecimiento:', err);
      alert('No se pudo enviar el correo de restablecimiento. Verifica que el correo exista en Firebase Auth.');
    }
  };

  const cambiarRolUsuarioDirectorio = async (usr, nuevoRol) => {
    if (!esCEO || !usr?.id) return;
    if (CEO_MASTER_EMAILS.includes((usr.email || '').toLowerCase())) {
      alert('Las cuentas maestras de Presidencia conservan permanentemente el rol CEO.');
      return;
    }

    try {
      await updateDoc(doc(db, 'igc_usuarios', usr.id), {
        rol: nuevoRol,
        updatedAt: new Date().toISOString()
      });
      setUsuariosRegistrados((prev) =>
        prev.map((u) => (u.id === usr.id ? { ...u, rol: nuevoRol } : u))
      );
      mostrarMensaje(`Rol de ${usr.nombre} actualizado a ${nuevoRol}.`);
    } catch (err) {
      console.error('Error cambiando rol:', err);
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

    try {
      await updateDoc(doc(db, 'igc_usuarios', usr.id), {
        permisoFirma: nuevoEstadoPermiso,
        updatedAt: new Date().toISOString()
      });
      setUsuariosRegistrados((prev) =>
        prev.map((u) =>
          u.id === usr.id ? { ...u, permisoFirma: nuevoEstadoPermiso } : u
        )
      );
      mostrarMensaje(
        nuevoEstadoPermiso
          ? `Permiso de firma habilitado para ${usr.nombre}.`
          : `Permiso de firma revocado para ${usr.nombre}.`
      );
    } catch (err) {
      console.error('Error actualizando permiso de firma:', err);
    }
  };

  const subirFirmaParaUsuario = (usr, e) => {
    if (!esCEO) return;
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const maxW = 400;
        const scale = img.width > maxW ? maxW / img.width : 1;
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const base64Firma = canvas.toDataURL('image/png');

        if (CEO_MASTER_EMAILS.includes((usr.email || '').toLowerCase())) {
          localStorage.setItem('igc_firma_ceo_base64', base64Firma);
        }

        try {
          await setDoc(
            doc(db, 'igc_usuarios', usr.id),
            {
              firmaImagenBase64: base64Firma,
              permisoFirma: true,
              fechaActualizacionFirma: new Date().toISOString()
            },
            { merge: true }
          );
          setUsuariosRegistrados((prev) =>
            prev.map((u) =>
              u.id === usr.id
                ? { ...u, firmaImagenBase64: base64Firma, permisoFirma: true }
                : u
            )
          );
          mostrarMensaje(`Firma digital cargada y activada para ${usr.nombre}.`);
        } catch (err) {
          console.error('Error guardando firma digital en Firestore:', err);
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  // ============================================================================
  // APROBACIÓN Y RECHAZO DE SOLICITUDES ZERO-TRUST (EXCLUSIVO CEO)
  // ============================================================================
  const aprobarSolicitudUsuario = async (solicitud) => {
    if (!esCEO) return;

    const rolElegido =
      rolesSeleccionadosAprobacion[solicitud.id] ||
      solicitud.rol ||
      'TECNICO_CAMPO';

    try {
      const ahoraISO = new Date().toISOString();

      if (solicitud.origenColeccion === 'igc_solicitudes_usuarios') {
        await setDoc(doc(db, 'igc_usuarios', solicitud.id), {
          nombre: solicitud.nombre || 'Usuario',
          cedula: solicitud.cedula || '',
          fechaNacimiento: solicitud.fechaNacimiento || '',
          sexo: solicitud.sexo || 'Masculino',
          direccion: solicitud.direccion || '',
          telefono: solicitud.telefono || '',
          email: (solicitud.email || '').toLowerCase(),
          emailCorporativo: (solicitud.email || '').toLowerCase(),
          cargo: solicitud.cargo || 'Técnico de Campo',
          especialidad: solicitud.especialidad || ESPECIALIDADES_TECNICAS[0],
          rol: rolElegido,
          aprobado: true,
          estado: 'ACTIVO',
          permisoFirma: false,
          sedeAsignada: 'TODAS',
          fechaAprobacion: ahoraISO,
          aprobadoPor: miEmailActual,
          updatedAt: ahoraISO
        });
        await deleteDoc(doc(db, 'igc_solicitudes_usuarios', solicitud.id)).catch(() => {});
      } else {
        await updateDoc(doc(db, 'igc_usuarios', solicitud.id), {
          rol: rolElegido,
          aprobado: true,
          estado: 'ACTIVO',
          fechaAprobacion: ahoraISO,
          aprobadoPor: miEmailActual,
          updatedAt: ahoraISO,
          password: deleteField()
        });
      }

      await cargarUsuariosYSolicitudes();
      mostrarMensaje(`Usuario ${solicitud.nombre} aprobado con rol ${rolElegido}.`);
    } catch (error) {
      console.error('Error al aprobar solicitud:', error);
      alert('No fue posible aprobar la solicitud en Firestore.');
    }
  };

  const rechazarSolicitudUsuario = async (solicitud) => {
    if (!esCEO) return;

    try {
      if (solicitud.origenColeccion === 'igc_solicitudes_usuarios') {
        await deleteDoc(doc(db, 'igc_solicitudes_usuarios', solicitud.id)).catch(() => {});
      } else {
        await updateDoc(doc(db, 'igc_usuarios', solicitud.id), {
          aprobado: false,
          estado: 'RECHAZADO',
          updatedAt: new Date().toISOString()
        });
      }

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

    setCreandoUsuarioDirecto(true);

    try {
      const secondaryAppName = 'igcSecondaryAdminCreator';
      const existingSecondary = getApps().find((a) => a.name === secondaryAppName);
      const secondaryApp =
        existingSecondary || initializeApp(auth.app.options, secondaryAppName);
      const secondaryAuth = getAuth(secondaryApp);

      const emailLimpio = nuevoUsuarioCEO.email.trim().toLowerCase();
      const credNuevo = await createUserWithEmailAndPassword(
        secondaryAuth,
        emailLimpio,
        nuevoUsuarioCEO.passwordTemporal
      );
      const nuevoUid = credNuevo.user.uid;
      await signOut(secondaryAuth);

      const ahoraISO = new Date().toISOString();
      // Se guarda en Firestore SIN contraseña en texto plano
      const fichaFirestore = {
        uid: nuevoUid,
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
        rol: CEO_MASTER_EMAILS.includes(emailLimpio) ? 'CEO' : nuevoUsuarioCEO.rol,
        aprobado: true,
        estado: 'ACTIVO',
        sedeAsignada: nuevoUsuarioCEO.sedeAsignada || 'TODAS',
        permisoFirma: Boolean(nuevoUsuarioCEO.permisoFirma),
        creadoPor: miEmailActual,
        createdAt: ahoraISO,
        updatedAt: ahoraISO
      };

      await setDoc(doc(db, 'igc_usuarios', nuevoUid), fichaFirestore);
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
          ? 'Ese correo ya existe en Firebase Authentication. Aprueba su perfil en Solicitudes o Directorio.'
          : 'Error creando usuario en Firebase Authentication: ' + (error?.message || error)
      );
    } finally {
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
      await updateDoc(doc(db, 'igc_usuarios', usr.id), {
        aprobado: false,
        estado: 'SUSPENDIDO',
        updatedAt: new Date().toISOString()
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
    }
  };

  // ============================================================================
  // RESPALDO MAESTRO JSON (EXCLUSIVO DENTRO DEL PANEL CEO)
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
          !k.includes('usuarios_registrados')
        ) {
          snapshotSeguro[k] = v;
        }
      });
    } catch {
      // Ignorar
    }

    const backup = {
      sistema: 'IGC INTEGRA CMMS-ERP v2.0 (Zero-Trust)',
      rif: 'J-507899632',
      fechaRespaldo: new Date().toISOString(),
      generadoPor: usuarioActivo?.email,
      usuariosAprobados: usuariosRegistrados,
      bitacoraAuditoria: bitacoraBorrados,
      cacheOperativoLocal: snapshotSeguro
    };

    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RESPALDO_CEO_IGC_INTEGRA_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    mostrarMensaje('Respaldo Maestro JSON descargado por Presidencia (CEO).');
  };

  const cerrarSesion = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Error al cerrar sesión:', err);
    }
    setUsuarioActivo(null);
    setModalUsuariosAbierto(false);
    setChatAbierto(false);
  };

  // ============================================================================
  // DEFINICIÓN RBAC DE MÓDULOS CORPORATIVOS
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
      id: 'MOD_9_MOVIL',
      titulo: '9. Terminal Móvil de Campo (PWA)',
      icono: Smartphone,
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
    if (esCEO) return true;
    if (usuarioActivo?.rol === 'CONTADORA_SENIAT') return m.visibleContadora;
    if (usuarioActivo?.rol === 'ADMINISTRACION_FINANZAS') {
      return m.visibleContadora || m.id === 'MOD_2_ZONAS' || m.id === 'MOD_8_RECURSOS';
    }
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
  // BLOQUEO ESTRICTO ZERO-TRUST MIENTRAS aprobado !== true (CERO LECTURAS FIRESTORE)
  // ============================================================================
  if (usuarioActivo.aprobado !== true || usuarioActivo.estado === 'SUSPENDIDO') {
    const fueSuspendido =
      usuarioActivo.estado === 'SUSPENDIDO' || usuarioActivo.estado === 'RECHAZADO';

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
  if (vistaMovilPantallaCompleta) {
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
                localStorage.setItem('igc_sede_activa_id', nuevaSedeId);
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
                  localStorage.setItem('igc_sede_activa_id', e.target.value);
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
            {!esRolContable && (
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

            {(esCEO || ['DIRECTOR_OPERACIONES', 'COORDINADOR_SEDE'].includes(usuarioActivo?.rol)) && (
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
              {moduloActivo === 'MOD_8_RECURSOS' && (
                <ResourcesPortal {...propsUniversalesModulo} />
              )}
              {moduloActivo === 'MOD_9_MOVIL' && (
                <MobileFieldApp
                  {...propsUniversalesModulo}
                  sedesDisponibles={sedesDisponibles}
                  onCambiarSede={(nuevaSedeId) => {
                    setSedeActivaId(nuevaSedeId);
                    localStorage.setItem('igc_sede_activa_id', nuevaSedeId);
                  }}
                  onIrAEscritorioERP={() => setVistaMovilPantallaCompleta(true)}
                  onCerrarSesion={cerrarSesion}
                />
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

      {/* CHAT CORPORATIVO UNIFICADO EN TIEMPO REAL CON FIRESTORE */}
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

      {/* ========================================================================
          MODAL EXCLUSIVO CEO: DIRECTORIO, SOLICITUDES, AUDITORÍA Y BACKUP JSON
         ======================================================================== */}
      <CatalogManagerModal
        abierto={modalCatalogosAbierto}
        onCerrar={() => setModalCatalogosAbierto(false)}
      />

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
              maxWidth: '1220px',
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
                    Gestión RBAC en Firebase Auth, Firmas Autorizadas, Bitácora Inmutable y Respaldo Maestro
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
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
                  <Download size={14} /> Backup JSON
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
                gap: '10px',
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

              {/* PESTAÑA 4: BITÁCORA INMUTABLE DE AUDITORÍA (SOLO LECTURA CEO) */}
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
                      Aún no se han registrado eliminaciones en la bitácora de auditoría.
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
