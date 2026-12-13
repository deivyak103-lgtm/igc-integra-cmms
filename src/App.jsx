import React, { useState, useEffect, useRef, Suspense } from 'react';
import { db } from './config/firebase';
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  setDoc,
  doc
} from 'firebase/firestore';

import CorporateLogo from './components/CorporateLogo';
import LoginPortal from './pages/auth/LoginPortal';
import ExecutiveDashboard from './pages/dashboard/ExecutiveDashboard';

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
  Download,
  Upload,
  LogOut,
  CheckCircle2,
  XCircle,
  UserPlus,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  MessageSquare,
  Send,
  PenTool,
  Lock,
  Key,
  RefreshCw,
  FileText,
  Menu,
  X
} from 'lucide-react';

// ============================================================================
// MOTOR GLOBAL DE AUDITORÍA DE BORRADOS (REGISTRA QUIÉN BORRÓ Y QUÉ BORRÓ)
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
    let usrActivo = usuario;
    if (!usrActivo) {
      try {
        usrActivo = JSON.parse(localStorage.getItem('igc_session_user') || 'null');
      } catch {
        usrActivo = null;
      }
    }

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
      usuarioNombre: usrActivo?.nombre || 'Usuario Activo',
      usuarioEmail: usrActivo?.email || 'deivy.melendez@igcintegra.com',
      usuarioRol: usrActivo?.rol || 'CEO',
      modulo,
      tipoRegistro,
      codigo: String(codigo || 'S/C'),
      nombre: String(nombre || 'Elemento eliminado'),
      detalle: String(detalle || 'Eliminación ejecutada por el usuario')
    };

    const prevLocales = JSON.parse(localStorage.getItem('igc_audit_logs_v1') || '[]');
    const actualizados = [nuevoLog, ...prevLocales].slice(0, 500);
    localStorage.setItem('igc_audit_logs_v1', JSON.stringify(actualizados));

    try {
      await setDoc(doc(db, 'igc_audit_logs', nuevoLog.id), nuevoLog);
    } catch {
      // Respaldo garantizado en local
    }

    if (typeof window !== 'undefined' && typeof window.onAuditLogAddedIGC === 'function') {
      window.onAuditLogAddedIGC(actualizados);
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
// CARGA PEREZOSA (LAZY LOADING) DE LOS 12 MÓDULOS CORPORATIVOS
// ============================================================================
const ZoneBuilder = React.lazy(() => import('./pages/assets/ZoneBuilder'));
const EquipmentCatalog = React.lazy(() => import('./pages/assets/EquipmentCatalog'));
const WorkOrders = React.lazy(() => import('./pages/maintenance/WorkOrders'));
const PreventiveAlerts = React.lazy(() => import('./pages/maintenance/PreventiveAlerts'));
const BudgetsPortal = React.lazy(() => import('./pages/finance/BudgetsPortal'));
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

const CANALES_CHAT = [
  {
    id: 'CANAL_GENERAL',
    nombre: '🏢 Canal General IGC INTEGRA'
  },
  {
    id: 'CANAL_OPERACIONES',
    nombre: '🛠️ Operaciones, OTs y Campo'
  },
  {
    id: 'CANAL_COMERCIAL',
    nombre: '💼 Presupuestos, Ventas y Administración'
  }
];

const DIRECTORIO_BASE_DM = [
  {
    id: 'ceo-deivy-melendez-oficial',
    nombre: 'Ing. Deivy Meléndez',
    cedula: 'V-22603000',
    fechaNacimiento: '1993-09-21',
    sexo: 'Masculino',
    direccion: 'Caracas, Distrito Capital',
    telefono: '+58 412-0000000',
    cargo: 'Presidente / CEO',
    especialidad: 'Ingeniería Civil y Hospitalaria NFPA 99',
    email: 'deivy.melendez@igcintegra.com',
    rol: 'CEO'
  },
  {
    id: 'dir-jesus-diaz',
    nombre: 'Ing. Jesús Díaz',
    cedula: 'V-19500200',
    fechaNacimiento: '1991-05-14',
    sexo: 'Masculino',
    direccion: 'Caracas, Distrito Capital',
    telefono: '+58 414-0000000',
    cargo: 'Co-Fundador / Director Técnico',
    especialidad: 'Sistemas HVAC, Chillers y Salas Limpias',
    email: 'jesus.diaz@igcintegra.com',
    rol: 'DIRECTOR_OPERACIONES'
  },
  {
    id: 'coord-jesus-ramos',
    nombre: 'Ing. Jesús Ramos',
    cedula: 'V-20100300',
    fechaNacimiento: '1992-08-10',
    sexo: 'Masculino',
    direccion: 'Caracas, Distrito Capital',
    telefono: '+58 412-1112233',
    cargo: 'Socio / Coordinador de Mantenimiento',
    especialidad: 'Electromedicina y Gases Medicinales',
    email: 'jesus.ramos@igcintegra.com',
    rol: 'COORDINADOR_SEDE'
  },
  {
    id: 'contadora-igc-oficial',
    nombre: 'Lic. Contadora IGC Integra',
    cedula: 'V-18000000',
    fechaNacimiento: '1990-01-01',
    sexo: 'Femenino',
    direccion: 'Caracas, Distrito Capital',
    telefono: '+58 412-2223344',
    cargo: 'Contadora General y Auditora SENIAT',
    especialidad: 'Contaduría Pública y Auditoría Fiscal',
    email: 'contabilidad@igcintegra.com',
    rol: 'ADMINISTRACION_FINANZAS'
  }
];

export default function App() {
  // ============================================================================
  // DETECTOR ESTRICTO DE LOS 3 SUBDOMINIOS CORPORATIVOS:
  // 1. catalogo.igcintegra.com -> Catálogo Público Directo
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

  // 1. Estado de Sesión Activa
  const [usuarioActivo, setUsuarioActivo] = useState(() => {
    try {
      const guardado = localStorage.getItem('igc_session_user');
      return guardado ? JSON.parse(guardado) : null;
    } catch {
      return null;
    }
  });

  const esRolContable =
    usuarioActivo?.rol === 'ADMINISTRACION_FINANZAS' ||
    usuarioActivo?.rol === 'CONTADORA_SENIAT' ||
    usuarioActivo?.email?.toLowerCase() === 'contabilidad@igcintegra.com';

  // 2. Navegación de los 12 Módulos Corporativos
  const [moduloActivo, setModuloActivo] = useState(() => {
    try {
      const guardado = JSON.parse(localStorage.getItem('igc_session_user') || 'null');
      if (
        guardado?.rol === 'ADMINISTRACION_FINANZAS' ||
        guardado?.rol === 'CONTADORA_SENIAT' ||
        guardado?.email?.toLowerCase() === 'contabilidad@igcintegra.com'
      ) {
        return 'MOD_7_SENIAT';
      }
    } catch {
      // Ignorar
    }
    return 'MOD_1_BI';
  });

  const [menuLateralAbierto, setMenuLateralAbierto] = useState(true);

  // 3. Selector Global de Sede Activa (SIN RECARGA FORZOSA DE SEDES ZOMBIE)
  const [sedesDisponibles, setSedesDisponibles] = useState([]);
  const [sedeActivaId, setSedeActivaId] = useState(() => {
    return localStorage.getItem('igc_sede_activa_id') || 'TODAS';
  });

  // 4. Panel Exclusivo CEO: Usuarios, Solicitudes, Crear Directo y Bitácora de Auditoría
  const [modalUsuariosAbierto, setModalUsuariosAbierto] = useState(false);
  const [tabUsuarios, setTabUsuarios] = useState('DIRECTORIO');
  const [usuariosRegistrados, setUsuariosRegistrados] = useState([]);
  const [solicitudesPendientes, setSolicitudesPendientes] = useState([]);
  const [bitacoraBorrados, setBitacoraBorrados] = useState([]);
  const [notificacionGlobal, setNotificacionGlobal] = useState('');

  // Modal de Cambio de Contraseña
  const [modalClaveUsuario, setModalClaveUsuario] = useState({
    abierto: false,
    usuario: null,
    nuevaPassword: '',
    confirmarPassword: '',
    nuevoTelefono: '',
    nuevaCedula: ''
  });

  // Formulario Completo de 12 Campos para Crear Usuario Directamente desde Presidencia (CEO)
  const [nuevoUsuarioCEO, setNuevoUsuarioCEO] = useState({
    nombre: '',
    cedula: '',
    fechaNacimiento: '',
    sexo: 'Masculino',
    direccion: '',
    telefono: '',
    email: '',
    password: '',
    cargo: '',
    especialidad: ESPECIALIDADES_TECNICAS[0],
    rol: 'ESPECIALISTA',
    sedeAsignada: 'TODAS',
    permisoFirma: false
  });

  // 5. Chat Interno Corporativo en Tiempo Real
  const [chatAbierto, setChatAbierto] = useState(false);
  const [modoChatPC, setModoChatPC] = useState('GRUPAL');
  const [canalChatActivo, setCanalChatActivo] = useState('CANAL_GENERAL');
  const [destinatarioDM, setDestinatarioDM] = useState(DIRECTORIO_BASE_DM[1]);
  const [mensajesChat, setMensajesChat] = useState([]);
  const [textoMensajeChat, setTextoMensajeChat] = useState('');
  const chatScrollPCRef = useRef(null);

  const miEmailActual = (
    usuarioActivo?.emailCorporativo ||
    usuarioActivo?.email ||
    'deivy.melendez@igcintegra.com'
  ).toLowerCase();

  const miNombreActual = usuarioActivo?.nombre || 'Ing. Deivy Meléndez';

  // Verificación Estricta de Cuenta Maestra del CEO (Ing. Deivy Meléndez)
  const esCEO =
    usuarioActivo?.rol === 'CEO' &&
    (miEmailActual === 'deivy.melendez@igcintegra.com' ||
      miEmailActual === 'presidencia@igcintegra.com');

  useEffect(() => {
    window.onAuditLogAddedIGC = (listaActualizada) => {
      setBitacoraBorrados(Array.isArray(listaActualizada) ? listaActualizada : []);
    };
    return () => {
      window.onAuditLogAddedIGC = null;
    };
  }, []);

  useEffect(() => {
    if (usuarioActivo) {
      cargarSedesGlobales();
      cargarUsuariosYSolicitudes();
      cargarMensajesChat();
      cargarBitacoraAuditoria();
    }
  }, [usuarioActivo, moduloActivo]);

  useEffect(() => {
    if (chatScrollPCRef.current) {
      chatScrollPCRef.current.scrollTop = chatScrollPCRef.current.scrollHeight;
    }
  }, [mensajesChat, chatAbierto, modoChatPC, canalChatActivo, destinatarioDM]);

  const mostrarMensaje = (texto) => {
    setNotificacionGlobal(texto);
    setTimeout(() => setNotificacionGlobal(''), 4400);
  };

  // ============================================================================
  // CARGA DE BITÁCORA DE AUDITORÍA DE BORRADOS (QUIÉN BORRÓ QUÉ Y CUÁNDO)
  // ============================================================================
  const cargarBitacoraAuditoria = async () => {
    try {
      const logs = [];
      try {
        const snapLogs = await getDocs(collection(db, 'igc_audit_logs'));
        snapLogs.forEach((d) => logs.push({ id: d.id, ...d.data() }));
      } catch {
        // Fallback local
      }

      const locales = JSON.parse(localStorage.getItem('igc_audit_logs_v1') || '[]');
      if (Array.isArray(locales)) {
        locales.forEach((loc) => {
          if (!logs.some((x) => x.id === loc.id)) {
            logs.push(loc);
          }
        });
      }

      logs.sort((a, b) => String(b.fechaISO || '').localeCompare(String(a.fechaISO || '')));
      setBitacoraBorrados(logs);
      localStorage.setItem('igc_audit_logs_v1', JSON.stringify(logs));
    } catch (error) {
      console.error('Error cargando bitácora de auditoría:', error);
    }
  };

  // ============================================================================
  // CARGA DE SEDES RAÍZ DESDE FIRESTORE + LOCALSTORAGE (RESPETANDO LISTA NEGRA)
  // ============================================================================
  const cargarSedesGlobales = async () => {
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

      // Si la sede activa ya fue eliminada, regresar automáticamente a TODAS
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
  // GESTIÓN DE USUARIOS Y SOLICITUDES (APROBACIÓN EXCLUSIVA DEL CEO)
  // ============================================================================
  const cargarUsuariosYSolicitudes = async () => {
    try {
      const listaCruda = [];
      try {
        const snapU = await getDocs(collection(db, 'igc_usuarios'));
        snapU.forEach((d) => {
          const data = d.data();
          if (data.email?.toLowerCase() === 'presidencia@igcintegra.com') {
            deleteDoc(doc(db, 'igc_usuarios', d.id)).catch(() => {});
          } else {
            listaCruda.push({ id: d.id, ...data });
          }
        });
      } catch (err) {
        console.warn('Leyendo usuarios de almacenamiento local:', err);
      }

      const localesU = JSON.parse(localStorage.getItem('igc_usuarios_registrados') || '[]');
      if (Array.isArray(localesU)) {
        localesU.forEach((uLocal) => {
          if (uLocal.email?.toLowerCase() === 'presidencia@igcintegra.com') {
            return;
          }
          listaCruda.push(uLocal);
        });
      }

      const claveCEOGuardada = localStorage.getItem('igc_ceo_custom_password') || '2026';

      DIRECTORIO_BASE_DM.forEach((baseU) => {
        listaCruda.push({
          ...baseU,
          password: baseU.rol === 'CEO' ? claveCEOGuardada : '2026',
          estado: 'ACTIVO',
          sedeAsignada: 'TODAS',
          permisoFirma: baseU.rol === 'CEO',
          firmaImagenBase64:
            baseU.rol === 'CEO' ? localStorage.getItem('igc_firma_ceo_base64') || '' : ''
        });
      });

      const mapaUnicoPorEmail = new Map();
      listaCruda.forEach((item) => {
        const correo = String(item.email || '').trim().toLowerCase();
        if (!correo || correo === 'presidencia@igcintegra.com') return;

        if (!mapaUnicoPorEmail.has(correo)) {
          mapaUnicoPorEmail.set(correo, { ...item, email: correo });
        } else {
          const existente = mapaUnicoPorEmail.get(correo);
          mapaUnicoPorEmail.set(correo, {
            ...existente,
            ...item,
            id: existente.id || item.id,
            password:
              item.password && item.password !== '2026'
                ? item.password
                : existente.password || '2026',
            firmaImagenBase64: item.firmaImagenBase64 || existente.firmaImagenBase64 || '',
            permisoFirma: Boolean(existente.permisoFirma || item.permisoFirma)
          });
        }
      });

      const listaUsuariosLimpia = Array.from(mapaUnicoPorEmail.values());
      setUsuariosRegistrados(listaUsuariosLimpia);
      localStorage.setItem('igc_usuarios_registrados', JSON.stringify(listaUsuariosLimpia));

      const listaSolicitudes = [];
      try {
        const snapS = await getDocs(collection(db, 'igc_solicitudes_usuarios'));
        snapS.forEach((d) => {
          const data = d.data();
          if (data.estado === 'PENDIENTE') {
            listaSolicitudes.push({ id: d.id, ...data });
          }
        });
      } catch (err) {
        console.warn('Leyendo solicitudes de almacenamiento local:', err);
      }

      const localesS = JSON.parse(localStorage.getItem('igc_solicitudes_acceso') || '[]');
      if (Array.isArray(localesS)) {
        localesS.forEach((sLocal) => {
          if (
            sLocal.estado === 'PENDIENTE' &&
            !listaSolicitudes.some((s) => s.email?.toLowerCase() === sLocal.email?.toLowerCase())
          ) {
            listaSolicitudes.push(sLocal);
          }
        });
      }

      setSolicitudesPendientes(listaSolicitudes);
    } catch (error) {
      console.error('Error cargando usuarios y solicitudes:', error);
    }
  };

  // ============================================================================
  // CAMBIAR CONTRASEÑA Y DATOS DE CUALQUIER USUARIO (EXCLUSIVO CEO)
  // ============================================================================
  const abrirModalCambiarClave = (usr) => {
    if (!esCEO) {
      alert('Acceso restringido: Solo el Presidente / CEO (Ing. Deivy Meléndez) puede modificar claves.');
      return;
    }
    setModalClaveUsuario({
      abierto: true,
      usuario: usr,
      nuevaPassword: usr.password || '',
      confirmarPassword: usr.password || '',
      nuevoTelefono: usr.telefono || '',
      nuevaCedula: usr.cedula || ''
    });
  };

  const guardarNuevaContrasenaUsuario = async (e) => {
    e.preventDefault();
    if (!esCEO) return;

    const {
      usuario,
      nuevaPassword,
      confirmarPassword,
      nuevoTelefono,
      nuevaCedula
    } = modalClaveUsuario;

    if (!usuario) return;

    const passLimpia = String(nuevaPassword || '').trim();
    if (passLimpia.length < 4) {
      alert('La nueva contraseña debe tener al menos 4 caracteres.');
      return;
    }

    if (passLimpia !== String(confirmarPassword || '').trim()) {
      alert('La confirmación de la contraseña no coincide.');
      return;
    }

    const esCuentaCEO =
      usuario.rol === 'CEO' ||
      usuario.email?.toLowerCase() === 'deivy.melendez@igcintegra.com';

    if (esCuentaCEO) {
      localStorage.setItem('igc_ceo_custom_password', passLimpia);
    }

    const usuarioActualizado = {
      ...usuario,
      password: passLimpia,
      telefono: nuevoTelefono.trim() || usuario.telefono || '',
      cedula: nuevaCedula.trim().toUpperCase() || usuario.cedula || '',
      updatedAt: new Date().toISOString()
    };

    const nuevaLista = usuariosRegistrados.map((u) =>
      u.email?.toLowerCase() === usuario.email?.toLowerCase() ? usuarioActualizado : u
    );
    setUsuariosRegistrados(nuevaLista);
    localStorage.setItem('igc_usuarios_registrados', JSON.stringify(nuevaLista));

    if (usuarioActivo?.email?.toLowerCase() === usuario.email?.toLowerCase()) {
      const sesionNueva = {
        ...usuarioActivo,
        password: passLimpia,
        telefono: usuarioActualizado.telefono,
        cedula: usuarioActualizado.cedula
      };
      setUsuarioActivo(sesionNueva);
      localStorage.setItem('igc_session_user', JSON.stringify(sesionNueva));
    }

    try {
      const docIdSeguro =
        usuario.id ||
        usuario.email.toLowerCase().replace(/[^a-z0-9]/g, '_');
      await setDoc(doc(db, 'igc_usuarios', docIdSeguro), usuarioActualizado, {
        merge: true
      });
    } catch (err) {
      console.warn('Contraseña guardada localmente:', err);
    }

    setModalClaveUsuario({
      abierto: false,
      usuario: null,
      nuevaPassword: '',
      confirmarPassword: '',
      nuevoTelefono: '',
      nuevaCedula: ''
    });

    mostrarMensaje(
      `🔐 Contraseña y datos actualizados correctamente para ${usuario.nombre} (${usuario.email}).`
    );
  };

  const alternarPermisoFirmaUsuario = async (usr) => {
    if (!esCEO) return;

    const esCuentaCEO =
      usr.rol === 'CEO' ||
      usr.email?.toLowerCase() === 'deivy.melendez@igcintegra.com';

    if (esCuentaCEO) {
      alert('El Presidente / CEO cuenta siempre con autorización permanente de firma.');
      return;
    }

    const nuevoEstadoPermiso = !usr.permisoFirma;
    const actualizados = usuariosRegistrados.map((u) =>
      u.email?.toLowerCase() === usr.email?.toLowerCase()
        ? { ...u, permisoFirma: nuevoEstadoPermiso }
        : u
    );

    setUsuariosRegistrados(actualizados);
    localStorage.setItem('igc_usuarios_registrados', JSON.stringify(actualizados));

    try {
      if (usr.id && !String(usr.id).startsWith('usr-')) {
        await updateDoc(doc(db, 'igc_usuarios', usr.id), {
          permisoFirma: nuevoEstadoPermiso
        });
      }
    } catch {
      // Sincronizado localmente
    }

    mostrarMensaje(
      nuevoEstadoPermiso
        ? `Permiso de firma habilitado para ${usr.nombre}.`
        : `Permiso de firma revocado para ${usr.nombre}.`
    );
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

        if (
          usr.rol === 'CEO' ||
          usr.email?.toLowerCase() === 'deivy.melendez@igcintegra.com'
        ) {
          localStorage.setItem('igc_firma_ceo_base64', base64Firma);
        }

        const actualizados = usuariosRegistrados.map((u) =>
          u.email?.toLowerCase() === usr.email?.toLowerCase()
            ? { ...u, firmaImagenBase64: base64Firma, permisoFirma: true }
            : u
        );

        setUsuariosRegistrados(actualizados);
        localStorage.setItem('igc_usuarios_registrados', JSON.stringify(actualizados));

        if (usuarioActivo?.email?.toLowerCase() === usr.email?.toLowerCase()) {
          const sesionActualizada = {
            ...usuarioActivo,
            firmaImagenBase64: base64Firma
          };
          setUsuarioActivo(sesionActualizada);
          localStorage.setItem('igc_session_user', JSON.stringify(sesionActualizada));
        }

        mostrarMensaje(`Firma digital cargada y activada para ${usr.nombre}.`);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  // APROBACIÓN DE SOLICITUDES BLINDADA EXCLUSIVAMENTE PARA EL CEO
  const aprobarSolicitudUsuario = async (solicitud, rolAsignado = 'ESPECIALISTA') => {
    if (!esCEO) {
      alert('Acceso denegado: Únicamente el CEO (deivy.melendez@igcintegra.com) puede aprobar nuevos usuarios.');
      return;
    }

    try {
      const nuevoUsuarioActivo = {
        ...solicitud,
        rol: rolAsignado,
        estado: 'ACTIVO',
        permisoFirma: false,
        fechaAprobacion: new Date().toISOString(),
        aprobadoPor: 'Ing. Deivy Meléndez (CEO)'
      };

      let nuevoId = solicitud.id || 'usr-' + Date.now();
      try {
        const refDoc = await addDoc(collection(db, 'igc_usuarios'), nuevoUsuarioActivo);
        nuevoId = refDoc.id;
        if (solicitud.id && !String(solicitud.id).startsWith('req-')) {
          await deleteDoc(doc(db, 'igc_solicitudes_usuarios', solicitud.id));
        }
      } catch (e) {
        console.warn('Sincronizando aprobación en local:', e);
      }

      const actualizadosUsuarios = [
        ...usuariosRegistrados.filter(
          (u) => u.email?.toLowerCase() !== nuevoUsuarioActivo.email?.toLowerCase()
        ),
        { id: nuevoId, ...nuevoUsuarioActivo }
      ];
      setUsuariosRegistrados(actualizadosUsuarios);
      localStorage.setItem('igc_usuarios_registrados', JSON.stringify(actualizadosUsuarios));

      const actualizadasSolicitudes = solicitudesPendientes.filter(
        (s) => s.email?.toLowerCase() !== solicitud.email?.toLowerCase()
      );
      setSolicitudesPendientes(actualizadasSolicitudes);
      localStorage.setItem('igc_solicitudes_acceso', JSON.stringify(actualizadasSolicitudes));

      mostrarMensaje(`✅ Usuario ${solicitud.nombre} aprobado exclusivamente por Presidencia (CEO).`);
    } catch (error) {
      console.error('Error al aprobar solicitud:', error);
    }
  };

  const rechazarSolicitudUsuario = async (solicitud) => {
    if (!esCEO) {
      alert('Acceso denegado: Únicamente el CEO (deivy.melendez@igcintegra.com) puede rechazar solicitudes.');
      return;
    }

    try {
      if (solicitud.id && !String(solicitud.id).startsWith('req-')) {
        await deleteDoc(doc(db, 'igc_solicitudes_usuarios', solicitud.id)).catch(() => {});
      }

      const restantes = solicitudesPendientes.filter(
        (s) => s.email?.toLowerCase() !== solicitud.email?.toLowerCase()
      );
      setSolicitudesPendientes(restantes);
      localStorage.setItem('igc_solicitudes_acceso', JSON.stringify(restantes));

      await registrarAuditoriaBorrado({
        modulo: 'Control de Usuarios (CEO)',
        tipoRegistro: 'Solicitud de Acceso Rechazada',
        codigo: solicitud.cedula || 'S/C',
        nombre: solicitud.nombre,
        detalle: `Solicitud del correo ${solicitud.email} rechazada y eliminada`,
        usuario: usuarioActivo
      });

      mostrarMensaje(`Solicitud de ${solicitud.nombre} rechazada y registrada en auditoría.`);
    } catch (error) {
      console.error('Error al rechazar solicitud:', error);
    }
  };

  const crearUsuarioDirectoCEO = async (e) => {
    e.preventDefault();
    if (!esCEO) {
      alert('Solo el Presidente / CEO puede crear usuarios directamente.');
      return;
    }

    if (
      !nuevoUsuarioCEO.nombre.trim() ||
      !nuevoUsuarioCEO.cedula.trim() ||
      !nuevoUsuarioCEO.fechaNacimiento ||
      !nuevoUsuarioCEO.direccion.trim() ||
      !nuevoUsuarioCEO.telefono.trim() ||
      !nuevoUsuarioCEO.email.trim() ||
      !nuevoUsuarioCEO.password.trim() ||
      !nuevoUsuarioCEO.cargo.trim()
    ) {
      alert('Por favor completa todos los campos obligatorios de la ficha personal y técnica.');
      return;
    }

    const fichaCompleta = {
      ...nuevoUsuarioCEO,
      nombre: nuevoUsuarioCEO.nombre.trim(),
      cedula: nuevoUsuarioCEO.cedula.trim().toUpperCase(),
      direccion: nuevoUsuarioCEO.direccion.trim(),
      telefono: nuevoUsuarioCEO.telefono.trim(),
      email: nuevoUsuarioCEO.email.trim().toLowerCase(),
      password: nuevoUsuarioCEO.password.trim(),
      cargo: nuevoUsuarioCEO.cargo.trim(),
      estado: 'ACTIVO',
      fechaCreacion: new Date().toISOString(),
      creadoPor: usuarioActivo.nombre
    };

    try {
      let idGenerado = 'usr-' + Date.now();
      try {
        const docRef = await addDoc(collection(db, 'igc_usuarios'), fichaCompleta);
        idGenerado = docRef.id;
      } catch (err) {
        console.warn('Guardando usuario directo en almacenamiento local:', err);
      }

      const nuevaLista = [
        ...usuariosRegistrados.filter((u) => u.email?.toLowerCase() !== fichaCompleta.email),
        { id: idGenerado, ...fichaCompleta }
      ];
      setUsuariosRegistrados(nuevaLista);
      localStorage.setItem('igc_usuarios_registrados', JSON.stringify(nuevaLista));

      setNuevoUsuarioCEO({
        nombre: '',
        cedula: '',
        fechaNacimiento: '',
        sexo: 'Masculino',
        direccion: '',
        telefono: '',
        email: '',
        password: '',
        cargo: '',
        especialidad: ESPECIALIDADES_TECNICAS[0],
        rol: 'ESPECIALISTA',
        sedeAsignada: 'TODAS',
        permisoFirma: false
      });

      setTabUsuarios('DIRECTORIO');
      mostrarMensaje(`Usuario ${fichaCompleta.nombre} creado y activado directamente.`);
    } catch (error) {
      console.error('Error creando usuario:', error);
    }
  };

  const eliminarUsuarioDirectorio = async (usr) => {
    if (!esCEO) return;

    if (usr.email?.toLowerCase() === 'deivy.melendez@igcintegra.com') {
      alert(
        'Tu cuenta principal (deivy.melendez@igcintegra.com) es la cuenta maestra del CEO y está protegida.'
      );
      return;
    }
    if (!window.confirm(`¿Seguro que deseas eliminar o revocar el acceso a ${usr.nombre} (${usr.email})?`))
      return;

    try {
      if (usr.id && !String(usr.id).startsWith('usr-')) {
        try {
          await deleteDoc(doc(db, 'igc_usuarios', usr.id));
        } catch (e) {
          console.warn(e);
        }
      }
      const filtrados = usuariosRegistrados.filter(
        (u) => u.email?.toLowerCase() !== usr.email?.toLowerCase()
      );
      setUsuariosRegistrados(filtrados);
      localStorage.setItem('igc_usuarios_registrados', JSON.stringify(filtrados));

      await registrarAuditoriaBorrado({
        modulo: 'Directorio de Usuarios',
        tipoRegistro: 'Usuario Revocado',
        codigo: usr.cedula || usr.rol || 'USR',
        nombre: usr.nombre,
        detalle: `Acceso revocado al correo ${usr.email} (${usr.cargo})`,
        usuario: usuarioActivo
      });

      mostrarMensaje(`Registro de ${usr.nombre} eliminado y guardado en la Bitácora de Auditoría.`);
    } catch (error) {
      console.error('Error eliminando usuario:', error);
    }
  };

  // ============================================================================
  // CHAT INTERNO CORPORATIVO EN TIEMPO REAL
  // ============================================================================
  const construirClaveSalaPrivada = (emailA, emailB) => {
    const par = [String(emailA || '').toLowerCase(), String(emailB || '').toLowerCase()].sort();
    return `DM_${par[0]}__${par[1]}`;
  };

  const cargarMensajesChat = async () => {
    const lista = [];
    try {
      const snap = await getDocs(collection(db, 'igc_chat_messages'));
      snap.forEach((d) => lista.push({ id: d.id, ...d.data() }));
    } catch {
      // Fallback local
    }

    const locales = JSON.parse(localStorage.getItem('igc_chat_cache_v1') || '[]');
    if (Array.isArray(locales)) {
      locales.forEach((loc) => {
        if (!lista.some((m) => m.id === loc.id)) lista.push(loc);
      });
    }

    if (lista.length === 0) {
      const semillaChat = [
        {
          id: 'msg-seed-1',
          canal: 'CANAL_GENERAL',
          esPrivado: false,
          autor: 'Ing. Deivy Meléndez',
          autorEmail: 'deivy.melendez@igcintegra.com',
          cargo: 'Presidente / CEO',
          texto:
            'Bienvenidos al Chat Interno Corporativo de IGC INTEGRA, C.A. Desde aquí coordinamos en tiempo real operaciones de campo, presupuestos y sedes hospitalarias.',
          fechaHora: new Date().toLocaleTimeString('es-VE', {
            hour: '2-digit',
            minute: '2-digit'
          }),
          timestamp: Date.now()
        }
      ];
      setMensajesChat(semillaChat);
      localStorage.setItem('igc_chat_cache_v1', JSON.stringify(semillaChat));
    } else {
      lista.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
      setMensajesChat(lista);
      localStorage.setItem('igc_chat_cache_v1', JSON.stringify(lista));
    }
  };

  const enviarMensajeChatInterno = async (e) => {
    e.preventDefault();
    if (!textoMensajeChat.trim()) return;

    const esDM = modoChatPC === 'PRIVADO_DM';
    const claveCanal = esDM
      ? construirClaveSalaPrivada(miEmailActual, destinatarioDM?.email)
      : canalChatActivo;

    const nuevoMsg = {
      id: 'msg-' + Date.now(),
      canal: claveCanal,
      esPrivado: esDM,
      autor: miNombreActual,
      autorEmail: miEmailActual,
      cargo: usuarioActivo?.cargo || 'Directivo',
      destinatarioNombre: esDM ? destinatarioDM?.nombre : 'Grupo',
      destinatarioEmail: esDM ? destinatarioDM?.email?.toLowerCase() : '',
      sedeContexto: sedeActivaId,
      texto: textoMensajeChat.trim(),
      fechaHora: new Date().toLocaleTimeString('es-VE', {
        hour: '2-digit',
        minute: '2-digit'
      }),
      timestamp: Date.now()
    };

    const actualizados = [...mensajesChat, nuevoMsg];
    setMensajesChat(actualizados);
    localStorage.setItem('igc_chat_cache_v1', JSON.stringify(actualizados));
    setTextoMensajeChat('');

    try {
      await addDoc(collection(db, 'igc_chat_messages'), nuevoMsg);
    } catch {
      // Sincronizado localmente
    }
  };

  const mensajesVisiblesPC = (mensajesChat || []).filter((m) => {
    if (modoChatPC === 'GRUPAL') {
      return !m.esPrivado && (m.canal || 'CANAL_GENERAL') === canalChatActivo;
    }
    const claveEsperada = construirClaveSalaPrivada(miEmailActual, destinatarioDM?.email);
    if (m.canal === claveEsperada) return true;

    const autorEm = String(m.autorEmail || '').toLowerCase();
    const destEm = String(m.destinatarioEmail || '').toLowerCase();
    const targetEm = String(destinatarioDM?.email || '').toLowerCase();

    return (
      m.esPrivado &&
      ((autorEm === miEmailActual && destEm === targetEm) ||
        (autorEm === targetEm && destEm === miEmailActual))
    );
  });

  // ============================================================================
  // RESPALDO Y RESTAURACIÓN MAESTRA JSON
  // ============================================================================
  const exportarBackupJSON = () => {
    const backup = {
      sistema: 'IGC INTEGRA CMMS-ERP v2.0',
      rif: 'J-507899632',
      fechaRespaldo: new Date().toISOString(),
      generadoPor: usuarioActivo?.nombre,
      usuarios: usuariosRegistrados,
      bitacoraAuditoria: bitacoraBorrados,
      localStorageSnapshot: { ...localStorage }
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RESPALDO_MAESTRO_IGC_INTEGRA_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    mostrarMensaje('Respaldo Maestro JSON descargado correctamente.');
  };

  const importarBackupJSON = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const contenido = JSON.parse(ev.target.result);
        if (contenido.localStorageSnapshot) {
          Object.entries(contenido.localStorageSnapshot).forEach(([k, v]) => {
            if (k !== 'igc_session_user') {
              localStorage.setItem(k, v);
            }
          });
        }
        if (Array.isArray(contenido.usuarios)) {
          setUsuariosRegistrados(contenido.usuarios);
          localStorage.setItem('igc_usuarios_registrados', JSON.stringify(contenido.usuarios));
        }
        mostrarMensaje('Respaldo Maestro restaurado con éxito.');
      } catch {
        alert('Archivo JSON inválido.');
      }
    };
    reader.readAsText(file);
  };

  const cerrarSesion = () => {
    localStorage.removeItem('igc_session_user');
    setUsuarioActivo(null);
  };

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
                  Cargando Catálogo Digital de Equipos IGC INTEGRA...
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

  // Pantalla de Inicio de Sesión si no hay sesión activa
  if (!usuarioActivo) {
    return (
      <LoginPortal
        onLoginSuccess={(usr) => {
          setUsuarioActivo(usr);
          const host = window.location.hostname.toLowerCase();
          const esContadoraLogin =
            usr?.rol === 'ADMINISTRACION_FINANZAS' ||
            usr?.rol === 'CONTADORA_SENIAT' ||
            usr?.email?.toLowerCase() === 'contabilidad@igcintegra.com';

          if (esContadoraLogin) {
            setVistaMovilPantallaCompleta(false);
            setModuloActivo('MOD_7_SENIAT');
            return;
          }

          if (host.startsWith('appmovil.') || host.includes('appmovil')) {
            setVistaMovilPantallaCompleta(true);
          } else if (host.startsWith('app.') && window.innerWidth >= 768) {
            setVistaMovilPantallaCompleta(false);
          } else if (window.innerWidth < 768) {
            setVistaMovilPantallaCompleta(true);
          }
        }}
      />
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
    esRolContable,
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
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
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
  // PUERTA 3: PANEL CORPORATIVO ERP DE ESCRITORIO (app.igcintegra.com — 12 MÓDULOS)
  // ============================================================================
  const MENU_MODULOS_COMPLETO = [
    {
      id: 'MOD_1_BI',
      titulo: '1. Inteligencia de Negocios y Finanzas',
      icono: LayoutDashboard,
      visibleContadora: true
    },
    {
      id: 'MOD_2_ZONAS',
      titulo: '2. Clientes, Sedes y Arquitectura',
      icono: Building2,
      visibleContadora: false
    },
    {
      id: 'MOD_3_EQUIPOS',
      titulo: '3. Parque Tecnológico y Stickers QR',
      icono: Cpu,
      visibleContadora: false
    },
    {
      id: 'MOD_4_OTS',
      titulo: '4. Centro de Operaciones y OTs',
      icono: ClipboardList,
      visibleContadora: false
    },
    {
      id: 'MOD_5_PREVENTIVOS',
      titulo: '5. Ingeniería de Confiabilidad',
      icono: ShieldAlert,
      visibleContadora: false
    },
    {
      id: 'MOD_6_COMERCIAL',
      titulo: '6. Gestión Comercial, APU e Informes',
      icono: Calculator,
      visibleContadora: true
    },
    {
      id: 'MOD_7_SENIAT',
      titulo: '7. Administración y Tributos SENIAT',
      icono: Landmark,
      visibleContadora: true
    },
    {
      id: 'MOD_8_RECURSOS',
      titulo: '8. Proveedores, Kardex y RRHH',
      icono: PackageSearch,
      visibleContadora: false
    },
    {
      id: 'MOD_9_MOVIL',
      titulo: '9. Terminal Móvil de Campo (PWA)',
      icono: Smartphone,
      visibleContadora: false
    },
    {
      id: 'MOD_10_HELPDESK',
      titulo: '10. Mesa de Ayuda QR y SLA Cliente',
      icono: QrCode,
      visibleContadora: false
    },
    {
      id: 'MOD_11_INGENIERIA',
      titulo: '11. Ingeniería HVAC (BTU) y Gases',
      icono: Wind,
      visibleContadora: false
    },
    {
      id: 'MOD_12_VENTAS',
      titulo: '12. Ventas de Equipos y Catálogo',
      icono: ShoppingBag,
      visibleContadora: true
    }
  ];

  const MENU_MODULOS = esRolContable
    ? MENU_MODULOS_COMPLETO.filter((m) => m.visibleContadora)
    : MENU_MODULOS_COMPLETO;

  return (
    <div
      className="app-shell-root"
      style={{
        display: 'flex',
        minHeight: '100vh',
        backgroundColor: '#f1f5f9',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        color: '#0f172a'
      }}
    >
      {/* MOTOR GLOBAL DE IMPRESIÓN PDF LIMPIA PARA TODOS LOS 12 MÓDULOS */}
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
                {usuarioActivo.cargo} ({usuarioActivo.rol})
              </div>
              <div
                style={{
                  fontSize: '10px',
                  color: '#94a3b8',
                  marginBottom: '10px'
                }}
              >
                {usuarioActivo.email || 'deivy.melendez@igcintegra.com'}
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
              onClick={() => setModuloActivo('MOD_6_COMERCIAL')}
              style={{
                padding: '8px 12px',
                backgroundColor: '#7c3aed',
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
              title="Ir directo a Módulo 6: Propuestas Comerciales, Partidas APU e Informes"
            >
              <Calculator size={15} /> Propuestas / APU
            </button>

            <button
              onClick={() => setModuloActivo('MOD_7_SENIAT')}
              style={{
                padding: '8px 12px',
                backgroundColor: '#0f766e',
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
              title="Ir directo a Módulo 7: Administración Fiscal SENIAT, Facturas y Libro de Gastos"
            >
              <Landmark size={15} /> Tributos SENIAT
            </button>

            <button
              onClick={() => {
                cargarMensajesChat();
                setChatAbierto(!chatAbierto);
              }}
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
              <MessageSquare size={15} /> Chat / DMs ({(mensajesChat || []).length})
            </button>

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

            <button
              onClick={exportarBackupJSON}
              style={{
                padding: '8px 12px',
                backgroundColor: '#f1f5f9',
                color: '#334155',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Download size={14} /> Backup JSON
            </button>

            <label
              style={{
                padding: '8px 12px',
                backgroundColor: '#f1f5f9',
                color: '#334155',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Upload size={14} /> Restaurar
              <input
                type="file"
                accept=".json"
                onChange={importarBackupJSON}
                style={{ display: 'none' }}
              />
            </label>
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
              {moduloActivo === 'MOD_1_BI' && (
                <ExecutiveDashboard {...propsUniversalesModulo} />
              )}
              {moduloActivo === 'MOD_2_ZONAS' && <ZoneBuilder {...propsUniversalesModulo} />}
              {moduloActivo === 'MOD_3_EQUIPOS' && (
                <EquipmentCatalog {...propsUniversalesModulo} />
              )}
              {moduloActivo === 'MOD_4_OTS' && <WorkOrders {...propsUniversalesModulo} />}
              {moduloActivo === 'MOD_5_PREVENTIVOS' && (
                <PreventiveAlerts {...propsUniversalesModulo} />
              )}
              {moduloActivo === 'MOD_6_COMERCIAL' && (
                <BudgetsPortal
                  key="MOD_6_COMERCIAL"
                  {...propsUniversalesModulo}
                  modoModulo="COMERCIAL"
                  initialTab="comercial"
                />
              )}
              {moduloActivo === 'MOD_7_SENIAT' && (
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
              {moduloActivo === 'MOD_12_VENTAS' && (
                <SalesCatalogPortal {...propsUniversalesModulo} />
              )}
            </Suspense>
          </EscudoAntiPantallaBlanca>
        </main>
      </div>

      {/* ========================================================================
          PANEL FLOTANTE DE CHAT INTERNO (GRUPAL + MENSAJES PRIVADOS 1 A 1)
         ======================================================================== */}
      {chatAbierto && (
        <div
          className="no-print"
          style={{
            position: 'fixed',
            right: '20px',
            bottom: '20px',
            width: '390px',
            height: '550px',
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            border: '2px solid #0f172a',
            boxShadow: '0 20px 40px rgba(0,0,0,0.35)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            zIndex: 9998
          }}
        >
          <div
            style={{
              background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
              color: '#ffffff',
              padding: '12px 16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}
          >
            <div>
              <div style={{ fontSize: '13.5px', fontWeight: '900' }}>
                💬 Chat Interno — IGC INTEGRA
              </div>
              <div style={{ fontSize: '10.5px', color: '#93c5fd' }}>
                Canales Grupales y Mensajes Privados (1 a 1)
              </div>
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                onClick={cargarMensajesChat}
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  border: 'none',
                  color: '#ffffff',
                  padding: '5px',
                  borderRadius: '6px',
                  cursor: 'pointer'
                }}
              >
                <RefreshCw size={14} />
              </button>
              <button
                onClick={() => setChatAbierto(false)}
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  border: 'none',
                  color: '#ffffff',
                  padding: '5px',
                  borderRadius: '6px',
                  cursor: 'pointer'
                }}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '6px',
              padding: '8px 10px',
              backgroundColor: '#ffffff',
              borderBottom: '1px solid #cbd5e1'
            }}
          >
            <button
              type="button"
              onClick={() => setModoChatPC('GRUPAL')}
              style={{
                padding: '7px',
                borderRadius: '8px',
                border: modoChatPC === 'GRUPAL' ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                backgroundColor: modoChatPC === 'GRUPAL' ? '#e0f2fe' : '#f8fafc',
                color: modoChatPC === 'GRUPAL' ? '#0369a1' : '#475569',
                fontSize: '11px',
                fontWeight: '900',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px'
              }}
            >
              <Users size={13} /> Canales Grupales
            </button>

            <button
              type="button"
              onClick={() => setModoChatPC('PRIVADO_DM')}
              style={{
                padding: '7px',
                borderRadius: '8px',
                border:
                  modoChatPC === 'PRIVADO_DM' ? '1.5px solid #7c3aed' : '1px solid #cbd5e1',
                backgroundColor: modoChatPC === 'PRIVADO_DM' ? '#f3e8ff' : '#f8fafc',
                color: modoChatPC === 'PRIVADO_DM' ? '#6d28d9' : '#475569',
                fontSize: '11px',
                fontWeight: '900',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px'
              }}
            >
              <Lock size={13} /> Privado (1 a 1)
            </button>
          </div>

          <div
            style={{
              padding: '8px 10px',
              backgroundColor: '#f1f5f9',
              borderBottom: '1px solid #cbd5e1'
            }}
          >
            {modoChatPC === 'GRUPAL' ? (
              <select
                value={canalChatActivo}
                onChange={(e) => setCanalChatActivo(e.target.value)}
                style={{
                  width: '100%',
                  padding: '6px 8px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '12px',
                  fontWeight: '800',
                  backgroundColor: '#ffffff'
                }}
              >
                {CANALES_CHAT.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={destinatarioDM?.email || ''}
                onChange={(e) => {
                  const u = (usuariosRegistrados || []).find(
                    (x) => x.email?.toLowerCase() === e.target.value.toLowerCase()
                  );
                  if (u) setDestinatarioDM(u);
                }}
                style={{
                  width: '100%',
                  padding: '6px 8px',
                  borderRadius: '6px',
                  border: '1.5px solid #7c3aed',
                  fontSize: '12px',
                  fontWeight: '800',
                  backgroundColor: '#ffffff',
                  color: '#4c1d95'
                }}
              >
                {(usuariosRegistrados || []).map((u) => (
                  <option key={u.id || u.email} value={u.email}>
                    🔒 Mensaje directo con: {u.nombre} ({u.cargo || u.rol})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div
            ref={chatScrollPCRef}
            style={{
              flex: 1,
              padding: '12px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              backgroundColor: '#f8fafc'
            }}
          >
            {mensajesVisiblesPC.map((m) => {
              const esMio =
                m.autor === miNombreActual ||
                (m.autorEmail && m.autorEmail.toLowerCase() === miEmailActual);

              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: esMio ? 'flex-end' : 'flex-start',
                    maxWidth: '84%',
                    backgroundColor: esMio
                      ? modoChatPC === 'PRIVADO_DM'
                        ? '#6d28d9'
                        : '#0284c7'
                      : '#ffffff',
                    color: esMio ? '#ffffff' : '#0f172a',
                    border: esMio ? 'none' : '1px solid #cbd5e1',
                    borderRadius: '12px',
                    padding: '8px 12px',
                    fontSize: '12px'
                  }}
                >
                  <div
                    style={{
                      fontSize: '10px',
                      fontWeight: '800',
                      color: esMio ? '#e0f2fe' : '#0369a1',
                      marginBottom: '2px'
                    }}
                  >
                    {m.esPrivado ? '🔒 ' : ''}
                    {m.autor} • {m.fechaHora}
                  </div>
                  <div style={{ lineHeight: '1.35', wordBreak: 'break-word' }}>{m.texto}</div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={enviarMensajeChatInterno}
            style={{
              padding: '10px',
              backgroundColor: '#ffffff',
              borderTop: '1px solid #cbd5e1',
              display: 'flex',
              gap: '6px'
            }}
          >
            <input
              type="text"
              placeholder={
                modoChatPC === 'PRIVADO_DM'
                  ? `Mensaje privado para ${destinatarioDM?.nombre}...`
                  : 'Escribe un mensaje al equipo...'
              }
              value={textoMensajeChat}
              onChange={(e) => setTextoMensajeChat(e.target.value)}
              style={{
                flex: 1,
                padding: '8px 10px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '12px'
              }}
            />
            <button
              type="submit"
              style={{
                padding: '8px 12px',
                backgroundColor: modoChatPC === 'PRIVADO_DM' ? '#6d28d9' : '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center'
              }}
            >
              <Send size={15} />
            </button>
          </form>
        </div>
      )}

      {/* ========================================================================
          MODAL EXCLUSIVO CEO: DIRECTORIO, SOLICITUDES Y BITÁCORA DE AUDITORÍA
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
              maxWidth: '1180px',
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
                justifyContent: 'space-between'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <ShieldCheck size={26} color="#38bdf8" />
                <div>
                  <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '800' }}>
                    Centro de Control Presidencial: Usuarios, Aprobaciones Exclusivas y Auditoría (CEO)
                  </h2>
                  <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#93c5fd' }}>
                    Autorización exclusiva de deivy.melendez@igcintegra.com • Registro histórico de quién borró información y qué borró
                  </p>
                </div>
              </div>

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
                Directorio, Claves y Firmas ({(usuariosRegistrados || []).length})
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
                + Crear Usuario Directo (CEO)
              </button>

              <button
                onClick={() => {
                  cargarBitacoraAuditoria();
                  setTabUsuarios('AUDITORIA_BORRADOS');
                }}
                style={estiloTabModal(tabUsuarios === 'AUDITORIA_BORRADOS')}
              >
                <FileText size={15} color="#dc2626" />
                Bitácora de Borrados ({(bitacoraBorrados || []).length})
              </button>
            </div>

            <div style={{ padding: '24px', overflowY: 'auto', flex: 1 }}>
              {tabUsuarios === 'DIRECTORIO' && (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                        <th style={thStyle}>Especialista / Cédula</th>
                        <th style={thStyle}>Nacimiento / Sexo</th>
                        <th style={thStyle}>Dirección de Residencia</th>
                        <th style={thStyle}>Contacto / Credencial</th>
                        <th style={thStyle}>Cargo y Especialidad</th>
                        <th style={thStyle}>Permiso y Archivo de Firma</th>
                        <th style={thStyle}>Seguridad y Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(usuariosRegistrados || []).map((u, idx) => {
                        const esCuentaMaestraCEO =
                          u.email?.toLowerCase() === 'deivy.melendez@igcintegra.com';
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
                              <div>📅 {u.fechaNacimiento || 'N/A'}</div>
                              <div style={{ fontSize: '11px', color: '#475569' }}>
                                Sexo: {u.sexo || 'Masculino'}
                              </div>
                            </td>
                            <td style={tdStyle}>
                              <div style={{ maxWidth: '170px', fontSize: '11.5px', color: '#334155' }}>
                                📍 {u.direccion || 'Caracas, Distrito Capital'}
                              </div>
                            </td>
                            <td style={tdStyle}>
                              <div style={{ fontWeight: '700' }}>✉️ {u.email}</div>
                              <div style={{ fontSize: '11px', color: '#0284c7' }}>
                                📞 {u.telefono || 'Sin teléfono'}
                              </div>
                            </td>
                            <td style={tdStyle}>
                              <div style={{ fontWeight: '700' }}>{u.cargo}</div>
                              <div style={{ fontSize: '11px', color: '#64748b' }}>
                                {u.especialidad} ({u.rol})
                              </div>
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
                                  onClick={() => abrirModalCambiarClave(u)}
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
                                >
                                  <Key size={13} /> Cambiar Clave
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
                    🔒 APROBACIÓN EXCLUSIVA DE PRESIDENCIA: Solo tu cuenta maestra (deivy.melendez@igcintegra.com) puede autorizar o rechazar el ingreso de nuevos usuarios al sistema.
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
                              {sol.nombre} ({sol.cedula})
                            </div>
                            <div style={{ fontSize: '12px', color: '#0284c7', fontWeight: '700', marginTop: '3px' }}>
                              Correo: {sol.email} | Cargo solicitado: {sol.cargo || 'Especialista'}
                            </div>
                            <div style={{ fontSize: '12px', color: '#334155', marginTop: '4px' }}>
                              Nacimiento: {sol.fechaNacimiento} | Sexo: {sol.sexo} | Tel:{' '}
                              {sol.telefono} | Dirección: {sol.direccion}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '10px' }}>
                            <button
                              onClick={() => aprobarSolicitudUsuario(sol, 'ESPECIALISTA')}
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
                              <CheckCircle2 size={15} /> Aprobar Acceso (CEO)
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
                      <label style={labelModalStyle}>Rol en Sistema *</label>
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
                      <label style={labelModalStyle}>Contraseña Asignada *</label>
                      <input
                        type="text"
                        required
                        value={nuevoUsuarioCEO.password}
                        onChange={(e) =>
                          setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, password: e.target.value })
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
                    style={{
                      padding: '12px 24px',
                      backgroundColor: '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '10px',
                      fontWeight: '800',
                      fontSize: '13px',
                      cursor: 'pointer'
                    }}
                  >
                    Crear y Habilitar Usuario Inmediatamente
                  </button>
                </form>
              )}

              {/* PESTAÑA 4: BITÁCORA DE AUDITORÍA DE BORRADOS (QUIÉN BORRÓ QUÉ Y CUÁNDO) */}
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
                        📋 BITÁCORA FORENSE DE ELIMINACIONES DEL SISTEMA
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#7f1d1d' }}>
                        Cada vez que cualquier usuario elimina una Sede, Área, Equipo, Orden de Trabajo, Gasto, Propuesta, Proveedor o Plan Preventivo, queda registrado aquí.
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
                            <th style={thStyle}>Quién Ejecutó el Borrado</th>
                            <th style={thStyle}>Módulo / Tipo</th>
                            <th style={thStyle}>Código / Elemento Eliminado</th>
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
                                <div style={{ fontFamily: 'monospace', fontWeight: '900', color: '#dc2626' }}>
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

      {/* ========================================================================
          MODAL PARA CAMBIAR CONTRASEÑA Y ACTUALIZAR TELÉFONO / CÉDULA
         ======================================================================== */}
      {modalClaveUsuario.abierto && modalClaveUsuario.usuario && (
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
              maxWidth: '480px',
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
                  SEGURIDAD CORPORATIVA • IGC INTEGRA
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '16px', fontWeight: '800' }}>
                  Cambiar Contraseña — {modalClaveUsuario.usuario.nombre}
                </h3>
              </div>
              <button
                onClick={() =>
                  setModalClaveUsuario({ ...modalClaveUsuario, abierto: false, usuario: null })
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

            <form onSubmit={guardarNuevaContrasenaUsuario} style={{ padding: '20px' }}>
              <div style={{ marginBottom: '12px', fontSize: '12px', color: '#334155' }}>
                Correo de acceso: <strong>{modalClaveUsuario.usuario.email}</strong>
              </div>

              <div style={{ marginBottom: '12px' }}>
                <label style={labelModalStyle}>Nueva Contraseña de Acceso *</label>
                <input
                  type="text"
                  required
                  placeholder="Escribe tu nueva contraseña..."
                  value={modalClaveUsuario.nuevaPassword}
                  onChange={(e) =>
                    setModalClaveUsuario({
                      ...modalClaveUsuario,
                      nuevaPassword: e.target.value
                    })
                  }
                  style={{ ...inputModalStyle, fontWeight: '900', color: '#0369a1' }}
                />
              </div>

              <div style={{ marginBottom: '12px' }}>
                <label style={labelModalStyle}>Confirmar Nueva Contraseña *</label>
                <input
                  type="text"
                  required
                  placeholder="Repite la nueva contraseña..."
                  value={modalClaveUsuario.confirmarPassword}
                  onChange={(e) =>
                    setModalClaveUsuario({
                      ...modalClaveUsuario,
                      confirmarPassword: e.target.value
                    })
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
                    value={modalClaveUsuario.nuevaCedula}
                    onChange={(e) =>
                      setModalClaveUsuario({
                        ...modalClaveUsuario,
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
                    value={modalClaveUsuario.nuevoTelefono}
                    onChange={(e) =>
                      setModalClaveUsuario({
                        ...modalClaveUsuario,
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
                    setModalClaveUsuario({ ...modalClaveUsuario, abierto: false, usuario: null })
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
                  Guardar Nueva Contraseña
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