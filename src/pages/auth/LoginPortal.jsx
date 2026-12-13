import React, { useState } from 'react';
import { db } from '../../config/firebase';
import { collection, addDoc, getDocs, query, where } from 'firebase/firestore';
import CorporateLogo from '../../components/CorporateLogo';
import {
  ShieldCheck,
  Lock,
  Mail,
  UserPlus,
  LogIn,
  CheckCircle2,
  AlertTriangle,
  User,
  Phone,
  FileText,
  Briefcase,
  Wrench,
  Calendar,
  MapPin,
  Users,
  Eye,
  EyeOff,
  Smartphone
} from 'lucide-react';

// Credenciales Maestras CEO unificadas en deivy.melendez@igcintegra.com
const INTERNAL_CEO_ACCOUNT = {
  id: 'ceo-deivy-melendez-oficial',
  nombre: 'Ing. Deivy Meléndez',
  cedula: 'V-22603000',
  fechaNacimiento: '1993-09-21',
  sexo: 'Masculino',
  direccion: 'Caracas, Distrito Capital',
  telefono: '+58 412-0000000',
  email: 'deivy.melendez@igcintegra.com',
  emailCorporativo: 'deivy.melendez@igcintegra.com',
  passwordDefault: '2026',
  cargo: 'Presidente / CEO',
  especialidad: 'Ingeniería Civil y Hospitalaria NFPA 99',
  rol: 'CEO',
  estado: 'ACTIVO',
  sedeAsignada: 'TODAS',
  permisoFirma: true
};

const ESPECIALIDADES_INICIALES = [
  'Ingeniería Hospitalaria (NFPA 99)',
  'Electromedicina y Equipos Biomédicos',
  'Sistemas HVAC, Chillers y Salas Limpias',
  'Gases Medicinales y Vacío Clínico',
  'Infraestructura y Obras Civiles',
  'Potencia Eléctrica y Plantas de Emergencia',
  'Sistemas Hidroneumáticos y Bombas',
  'Administración, Finanzas y Tributos SENIAT',
  'Supervisión General de Operaciones'
];

export default function LoginPortal({ onLoginSuccess }) {
  const [modoVista, setModoVista] = useState('LOGIN'); // 'LOGIN' | 'REGISTRO'
  const [cargando, setCargando] = useState(false);
  const [mostrarPasswordLogin, setMostrarPasswordLogin] = useState(false);
  const [mostrarPasswordRegistro, setMostrarPasswordRegistro] = useState(false);
  const [mensajeAlerta, setMensajeAlerta] = useState({ tipo: '', texto: '' });

  // Detectar si el usuario está ingresando por appmovil.igcintegra.com o desde un teléfono
  const esAccesoMovil = (() => {
    try {
      const host = window.location.hostname.toLowerCase();
      return host.startsWith('appmovil.') || window.innerWidth <= 860;
    } catch {
      return false;
    }
  })();

  // Estado formulario Login
  const [credenciales, setCredenciales] = useState({
    email: '',
    password: ''
  });

  // Estado formulario Solicitud de Registro con Ficha Personal Ampliada
  const [formRegistro, setFormRegistro] = useState({
    nombre: '',
    cedula: '',
    fechaNacimiento: '',
    sexo: 'Masculino',
    direccion: '',
    telefono: '',
    email: '',
    password: '',
    cargo: '',
    especialidad: ESPECIALIDADES_INICIALES[0]
  });

  // ============================================================================
  // VALIDACIÓN DE INICIO DE SESIÓN CON VERIFICACIÓN REAL EN CLOUD FIRESTORE
  // ============================================================================
  const manejarLogin = async (e) => {
    e.preventDefault();
    setMensajeAlerta({ tipo: '', texto: '' });

    const correoIngresado = credenciales.email.trim().toLowerCase();
    const claveLimpia = credenciales.password.trim();

    if (!correoIngresado || !claveLimpia) {
      setMensajeAlerta({
        tipo: 'error',
        texto: 'Por favor ingresa tu correo corporativo y contraseña.'
      });
      return;
    }

    // Si alguien escribe el correo antiguo presidencia@, redirigirlo al único correo oficial del CEO
    const correoLimpio =
      correoIngresado === 'presidencia@igcintegra.com'
        ? 'deivy.melendez@igcintegra.com'
        : correoIngresado;

    setCargando(true);

    try {
      // 1. Buscar al usuario en Cloud Firestore ('igc_usuarios') para validar su aprobación y clave vigente
      let usuarioFirestore = null;
      try {
        const q = query(
          collection(db, 'igc_usuarios'),
          where('email', '==', correoLimpio)
        );
        const snap = await getDocs(q);
        snap.forEach((docSnap) => {
          const data = docSnap.data();
          usuarioFirestore = { id: docSnap.id, ...data };
        });
      } catch (errFirestore) {
        console.warn('Verificando respaldo local de usuarios:', errFirestore);
      }

      // 2. Buscar también en respaldo LocalStorage ('igc_usuarios_registrados')
      const usuariosLocales = JSON.parse(
        localStorage.getItem('igc_usuarios_registrados') || '[]'
      );
      const usuarioLocal = usuariosLocales.find(
        (u) => u.email && u.email.toLowerCase() === correoLimpio
      );

      // 3. Validación de Cuenta Maestra del Presidente / CEO (deivy.melendez@igcintegra.com)
      if (correoLimpio === INTERNAL_CEO_ACCOUNT.email.toLowerCase()) {
        const clavePersonalizadaLocal = localStorage.getItem('igc_ceo_custom_password');

        const claveVigenteCEO =
          (usuarioFirestore?.password && usuarioFirestore.password !== '2026'
            ? String(usuarioFirestore.password).trim()
            : null) ||
          (clavePersonalizadaLocal && clavePersonalizadaLocal !== '2026'
            ? String(clavePersonalizadaLocal).trim()
            : null) ||
          (usuarioLocal?.password
            ? String(usuarioLocal.password).trim()
            : null) ||
          INTERNAL_CEO_ACCOUNT.passwordDefault;

        if (claveLimpia !== claveVigenteCEO) {
          setMensajeAlerta({
            tipo: 'error',
            texto:
              'Contraseña incorrecta para la cuenta maestra del CEO (deivy.melendez@igcintegra.com).'
          });
          setCargando(false);
          return;
        }

        const perfilCEOUltimo = {
          ...INTERNAL_CEO_ACCOUNT,
          ...(usuarioLocal || {}),
          ...(usuarioFirestore || {}),
          email: 'deivy.melendez@igcintegra.com',
          emailCorporativo: 'deivy.melendez@igcintegra.com',
          rol: 'CEO',
          estado: 'ACTIVO',
          permisoFirma: true,
          password: claveVigenteCEO,
          firmaImagenBase64:
            usuarioFirestore?.firmaImagenBase64 ||
            usuarioLocal?.firmaImagenBase64 ||
            localStorage.getItem('igc_firma_ceo_base64') ||
            ''
        };

        localStorage.setItem('igc_ceo_custom_password', claveVigenteCEO);
        localStorage.setItem('igc_session_user', JSON.stringify(perfilCEOUltimo));
        onLoginSuccess(perfilCEOUltimo);
        setCargando(false);
        return;
      }

      // 4. Validación de Especialistas, Coordinadores y Directores Autorizados por el CEO
      let usuarioEncontrado = null;

      if (
        usuarioFirestore &&
        String(usuarioFirestore.password || '2026').trim() === claveLimpia
      ) {
        usuarioEncontrado = usuarioFirestore;
      } else if (
        usuarioLocal &&
        String(usuarioLocal.password || '2026').trim() === claveLimpia
      ) {
        usuarioEncontrado = usuarioLocal;
      }

      // Si no está en usuarios aprobados, verificar en Cloud Firestore si tiene Solicitud PENDIENTE o RECHAZADA
      if (!usuarioEncontrado) {
        let solicitudEncontrada = null;
        try {
          const qSol = query(
            collection(db, 'igc_solicitudes_usuarios'),
            where('email', '==', correoLimpio)
          );
          const snapSol = await getDocs(qSol);
          snapSol.forEach((d) => {
            solicitudEncontrada = { id: d.id, ...d.data() };
          });
        } catch {
          // Respaldo local si no hay red
        }

        if (!solicitudEncontrada) {
          const solicitudesLocales = JSON.parse(
            localStorage.getItem('igc_solicitudes_acceso') || '[]'
          );
          solicitudEncontrada = solicitudesLocales.find(
            (s) => s.email && s.email.toLowerCase() === correoLimpio
          );
        }

        if (solicitudEncontrada && solicitudEncontrada.estado === 'PENDIENTE') {
          setMensajeAlerta({
            tipo: 'warning',
            texto:
              'Tu solicitud de registro fue recibida y está PENDIENTE DE APROBACIÓN por Presidencia (CEO - Ing. Deivy Meléndez).'
          });
        } else if (solicitudEncontrada && solicitudEncontrada.estado === 'RECHAZADO') {
          setMensajeAlerta({
            tipo: 'error',
            texto: 'Tu solicitud de acceso fue denegada por Presidencia.'
          });
        } else {
          setMensajeAlerta({
            tipo: 'error',
            texto:
              'Credenciales incorrectas o usuario aún no autorizado por el CEO en IGC INTEGRA.'
          });
        }
        setCargando(false);
        return;
      }

      // Validar que la cuenta esté ACTIVA
      if (usuarioEncontrado.estado === 'PENDIENTE') {
        setMensajeAlerta({
          tipo: 'warning',
          texto:
            'Tu cuenta aún aguarda autorización del CEO en el Centro de Control de Usuarios.'
        });
        setCargando(false);
        return;
      }

      if (
        usuarioEncontrado.estado === 'INACTIVO' ||
        usuarioEncontrado.estado === 'SUSPENDIDO'
      ) {
        setMensajeAlerta({
          tipo: 'error',
          texto:
            'Esta cuenta se encuentra suspendida. Contacta a Presidencia (CEO).'
        });
        setCargando(false);
        return;
      }

      // Acceso concedido
      localStorage.setItem('igc_session_user', JSON.stringify(usuarioEncontrado));
      onLoginSuccess(usuarioEncontrado);
    } catch (error) {
      console.error('Error en autenticación:', error);
      setMensajeAlerta({
        tipo: 'error',
        texto: 'Error al verificar credenciales. Intenta nuevamente.'
      });
    } finally {
      setCargando(false);
    }
  };

  // ============================================================================
  // ENVÍO DE SOLICITUD DE REGISTRO AL CENTRO DE CONTROL DEL CEO EN FIREBASE
  // ============================================================================
  const manejarSolicitudRegistro = async (e) => {
    e.preventDefault();
    setMensajeAlerta({ tipo: '', texto: '' });

    if (
      !formRegistro.nombre.trim() ||
      !formRegistro.cedula.trim() ||
      !formRegistro.fechaNacimiento ||
      !formRegistro.sexo ||
      !formRegistro.direccion.trim() ||
      !formRegistro.telefono.trim() ||
      !formRegistro.email.trim() ||
      !formRegistro.password.trim() ||
      !formRegistro.cargo.trim() ||
      !formRegistro.especialidad
    ) {
      setMensajeAlerta({
        tipo: 'error',
        texto:
          'Todos los campos personales y técnicos (incluyendo Fecha de Nacimiento, Sexo y Dirección) son obligatorios.'
      });
      return;
    }

    setCargando(true);

    const nuevaSolicitud = {
      nombre: formRegistro.nombre.trim(),
      cedula: formRegistro.cedula.trim().toUpperCase(),
      fechaNacimiento: formRegistro.fechaNacimiento,
      sexo: formRegistro.sexo,
      direccion: formRegistro.direccion.trim(),
      telefono: formRegistro.telefono.trim(),
      email: formRegistro.email.trim().toLowerCase(),
      password: formRegistro.password.trim(),
      cargo: formRegistro.cargo.trim(),
      especialidad: formRegistro.especialidad,
      rol: 'ESPECIALISTA',
      estado: 'PENDIENTE',
      sedeAsignada: 'TODAS',
      origenSolicitud: esAccesoMovil ? 'App Móvil' : 'Portal Web',
      fechaSolicitud: new Date().toISOString()
    };

    try {
      let docId = 'req-' + Date.now();
      try {
        const docRef = await addDoc(
          collection(db, 'igc_solicitudes_usuarios'),
          nuevaSolicitud
        );
        docId = docRef.id;
      } catch (errFs) {
        console.warn('Guardando solicitud en almacenamiento local sincronizado:', errFs);
      }

      const solicitudesActuales = JSON.parse(
        localStorage.getItem('igc_solicitudes_acceso') || '[]'
      );
      const filtradas = solicitudesActuales.filter(
        (s) => s.email.toLowerCase() !== nuevaSolicitud.email
      );
      filtradas.unshift({ id: docId, ...nuevaSolicitud });
      localStorage.setItem('igc_solicitudes_acceso', JSON.stringify(filtradas));

      setMensajeAlerta({
        tipo: 'success',
        texto:
          'Solicitud enviada con éxito a Presidencia. El CEO (Ing. Deivy Meléndez) revisará tu ficha para autorizar tu acceso.'
      });

      setFormRegistro({
        nombre: '',
        cedula: '',
        fechaNacimiento: '',
        sexo: 'Masculino',
        direccion: '',
        telefono: '',
        email: '',
        password: '',
        cargo: '',
        especialidad: ESPECIALIDADES_INICIALES[0]
      });
      setTimeout(() => {
        setModoVista('LOGIN');
      }, 2400);
    } catch (error) {
      console.error('Error registrando solicitud:', error);
      setMensajeAlerta({
        tipo: 'error',
        texto: 'No se pudo procesar la solicitud. Verifica tu conexión.'
      });
    } finally {
      setCargando(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '18px',
        fontFamily:
          'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: modoVista === 'LOGIN' ? '450px' : '720px',
          backgroundColor: '#ffffff',
          borderRadius: '18px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.55)',
          overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.1)',
          transition: 'all 0.3s ease'
        }}
      >
        {/* ENCABEZADO CORPORATIVO */}
        <div
          style={{
            background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
            padding: '24px 28px',
            textAlign: 'center',
            color: '#ffffff',
            borderBottom: '4px solid #0284c7'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '10px' }}>
            <CorporateLogo height={60} />
          </div>
          <h1
            style={{
              margin: '0 0 4px 0',
              fontSize: '20px',
              fontWeight: '800',
              letterSpacing: '0.5px'
            }}
          >
            IGC INTEGRA, C.A.
          </h1>
          <p
            style={{
              margin: '0 0 6px 0',
              fontSize: '11.5px',
              color: '#93c5fd',
              fontWeight: '600',
              letterSpacing: '0.6px'
            }}
          >
            RIF: J-507899632 • {esAccesoMovil ? 'TERMINAL MÓVIL DE CAMPO PWA' : 'SISTEMA CORPORATIVO CMMS-ERP v2.0'}
          </p>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              backgroundColor: 'rgba(255,255,255,0.12)',
              padding: '4px 12px',
              borderRadius: '999px',
              fontSize: '10.5px',
              color: '#e0f2fe',
              fontWeight: '600'
            }}
          >
            {esAccesoMovil && <Smartphone size={12} />}
            Acceso Protegido y Autorizado por Presidencia (CEO)
          </span>
        </div>

        {/* SELECTOR DE PESTAÑA: ACCESO vs SOLICITUD DE REGISTRO */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            backgroundColor: '#f1f5f9',
            borderBottom: '1px solid #e2e8f0'
          }}
        >
          <button
            type="button"
            onClick={() => {
              setModoVista('LOGIN');
              setMensajeAlerta({ tipo: '', texto: '' });
            }}
            style={{
              padding: '14px 10px',
              border: 'none',
              backgroundColor: modoVista === 'LOGIN' ? '#ffffff' : 'transparent',
              color: modoVista === 'LOGIN' ? '#0f172a' : '#64748b',
              fontWeight: '700',
              fontSize: '12.5px',
              cursor: 'pointer',
              borderBottom:
                modoVista === 'LOGIN' ? '3px solid #0284c7' : '3px solid transparent',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <LogIn size={15} />
            Iniciar Sesión
          </button>

          <button
            type="button"
            onClick={() => {
              setModoVista('REGISTRO');
              setMensajeAlerta({ tipo: '', texto: '' });
            }}
            style={{
              padding: '14px 10px',
              border: 'none',
              backgroundColor: modoVista === 'REGISTRO' ? '#ffffff' : 'transparent',
              color: modoVista === 'REGISTRO' ? '#0f172a' : '#64748b',
              fontWeight: '700',
              fontSize: '12.5px',
              cursor: 'pointer',
              borderBottom:
                modoVista === 'REGISTRO' ? '3px solid #0284c7' : '3px solid transparent',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <UserPlus size={15} />
            Solicitar Registro de Especialista
          </button>
        </div>

        {/* CUERPO DEL FORMULARIO */}
        <div style={{ padding: '24px 26px' }}>
          {mensajeAlerta.texto && (
            <div
              style={{
                marginBottom: '18px',
                padding: '12px 14px',
                borderRadius: '10px',
                fontSize: '12.5px',
                fontWeight: '600',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                backgroundColor:
                  mensajeAlerta.tipo === 'success'
                    ? '#ecfdf5'
                    : mensajeAlerta.tipo === 'warning'
                    ? '#fffbeb'
                    : '#fef2f2',
                color:
                  mensajeAlerta.tipo === 'success'
                    ? '#065f46'
                    : mensajeAlerta.tipo === 'warning'
                    ? '#92400e'
                    : '#991b1b',
                border: `1px solid ${
                  mensajeAlerta.tipo === 'success'
                    ? '#a7f3d0'
                    : mensajeAlerta.tipo === 'warning'
                    ? '#fde68a'
                    : '#fecaca'
                }`
              }}
            >
              {mensajeAlerta.tipo === 'success' ? (
                <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
              ) : (
                <AlertTriangle size={18} style={{ flexShrink: 0 }} />
              )}
              <span>{mensajeAlerta.texto}</span>
            </div>
          )}

          {modoVista === 'LOGIN' ? (
            <form onSubmit={manejarLogin}>
              <div style={{ marginBottom: '16px' }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: '11.5px',
                    fontWeight: '700',
                    color: '#334155',
                    marginBottom: '6px',
                    textTransform: 'uppercase'
                  }}
                >
                  Correo Electrónico Corporativo
                </label>
                <div style={{ position: 'relative' }}>
                  <Mail
                    size={17}
                    style={{
                      position: 'absolute',
                      left: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: '#64748b'
                    }}
                  />
                  <input
                    type="email"
                    required
                    placeholder="usuario@igcintegra.com"
                    value={credenciales.email}
                    onChange={(e) =>
                      setCredenciales({ ...credenciales, email: e.target.value })
                    }
                    style={{
                      width: '100%',
                      padding: '11px 12px 11px 38px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '14px',
                      boxSizing: 'border-box',
                      outline: 'none'
                    }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '22px' }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: '11.5px',
                    fontWeight: '700',
                    color: '#334155',
                    marginBottom: '6px',
                    textTransform: 'uppercase'
                  }}
                >
                  Contraseña de Seguridad
                </label>
                <div style={{ position: 'relative' }}>
                  <Lock
                    size={17}
                    style={{
                      position: 'absolute',
                      left: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: '#64748b'
                    }}
                  />
                  <input
                    type={mostrarPasswordLogin ? 'text' : 'password'}
                    required
                    placeholder="••••••••"
                    value={credenciales.password}
                    onChange={(e) =>
                      setCredenciales({ ...credenciales, password: e.target.value })
                    }
                    style={{
                      width: '100%',
                      padding: '11px 38px 11px 38px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '14px',
                      boxSizing: 'border-box',
                      outline: 'none'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarPasswordLogin(!mostrarPasswordLogin)}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'transparent',
                      border: 'none',
                      color: '#64748b',
                      cursor: 'pointer'
                    }}
                  >
                    {mostrarPasswordLogin ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={cargando}
                style={{
                  width: '100%',
                  padding: '13px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  fontSize: '14px',
                  fontWeight: '700',
                  cursor: cargando ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  boxShadow: '0 4px 12px rgba(2, 132, 199, 0.35)'
                }}
              >
                <ShieldCheck size={18} />
                {cargando
                  ? 'Verificando Autorización...'
                  : esAccesoMovil
                  ? 'Ingresar a la App Móvil'
                  : 'Ingresar al Portal Corporativo'}
              </button>
            </form>
          ) : (
            <form onSubmit={manejarSolicitudRegistro}>
              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  marginBottom: '16px',
                  fontSize: '12px',
                  color: '#475569'
                }}
              >
                <strong>Control de Seguridad IGC INTEGRA:</strong> Completa tus datos personales y técnicos. Tu solicitud será revisada por Presidencia (CEO) para habilitar tu acceso.
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: '12px',
                  marginBottom: '18px'
                }}
              >
                <div>
                  <label style={labelStyle}>
                    <User size={13} /> Nombre y Apellido Completo *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Ing. Carlos Pérez"
                    value={formRegistro.nombre}
                    onChange={(e) =>
                      setFormRegistro({ ...formRegistro, nombre: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>
                    <FileText size={13} /> Cédula de Identidad / RIF *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: V-18500600"
                    value={formRegistro.cedula}
                    onChange={(e) =>
                      setFormRegistro({ ...formRegistro, cedula: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>
                    <Calendar size={13} /> Fecha de Nacimiento *
                  </label>
                  <input
                    type="date"
                    required
                    value={formRegistro.fechaNacimiento}
                    onChange={(e) =>
                      setFormRegistro({ ...formRegistro, fechaNacimiento: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>
                    <Users size={13} /> Sexo *
                  </label>
                  <select
                    required
                    value={formRegistro.sexo}
                    onChange={(e) =>
                      setFormRegistro({ ...formRegistro, sexo: e.target.value })
                    }
                    style={inputStyle}
                  >
                    <option value="Masculino">Masculino</option>
                    <option value="Femenino">Femenino</option>
                  </select>
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelStyle}>
                    <MapPin size={13} /> Dirección Corta de Residencia (Municipio / Sector / Ciudad) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Urb. San Bernardino, Municipio Libertador, Caracas"
                    value={formRegistro.direccion}
                    onChange={(e) =>
                      setFormRegistro({ ...formRegistro, direccion: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>
                    <Phone size={13} /> Teléfono Móvil / WhatsApp *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: +58 414-0000000"
                    value={formRegistro.telefono}
                    onChange={(e) =>
                      setFormRegistro({ ...formRegistro, telefono: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>
                    <Briefcase size={13} /> Cargo / Función en la Empresa *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Especialista Electromédico / Residente"
                    value={formRegistro.cargo}
                    onChange={(e) =>
                      setFormRegistro({ ...formRegistro, cargo: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelStyle}>
                    <Wrench size={13} /> Especialidad Técnica Principal *
                  </label>
                  <select
                    required
                    value={formRegistro.especialidad}
                    onChange={(e) =>
                      setFormRegistro({ ...formRegistro, especialidad: e.target.value })
                    }
                    style={inputStyle}
                  >
                    {ESPECIALIDADES_INICIALES.map((esp, idx) => (
                      <option key={idx} value={esp}>
                        {esp}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>
                    <Mail size={13} /> Correo Electrónico de Acceso *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="especialista@igcintegra.com"
                    value={formRegistro.email}
                    onChange={(e) =>
                      setFormRegistro({ ...formRegistro, email: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>
                    <Lock size={13} /> Contraseña Solicitada *
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={mostrarPasswordRegistro ? 'text' : 'password'}
                      required
                      placeholder="Mínimo 4 caracteres"
                      value={formRegistro.password}
                      onChange={(e) =>
                        setFormRegistro({ ...formRegistro, password: e.target.value })
                      }
                      style={{ ...inputStyle, paddingRight: '34px' }}
                    />
                    <button
                      type="button"
                      onClick={() => setMostrarPasswordRegistro(!mostrarPasswordRegistro)}
                      style={{
                        position: 'absolute',
                        right: '8px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'transparent',
                        border: 'none',
                        color: '#64748b',
                        cursor: 'pointer'
                      }}
                    >
                      {mostrarPasswordRegistro ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={cargando}
                style={{
                  width: '100%',
                  padding: '13px',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  fontSize: '14px',
                  fontWeight: '700',
                  cursor: cargando ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px'
                }}
              >
                <UserPlus size={18} />
                {cargando
                  ? 'Enviando Ficha a Presidencia...'
                  : 'Enviar Solicitud para Aprobación del CEO'}
              </button>
            </form>
          )}
        </div>

        {/* PIE DE PÁGINA */}
        <div
          style={{
            backgroundColor: '#f8fafc',
            padding: '12px 24px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '10.5px',
            color: '#64748b'
          }}
        >
          <span>© 2026 IGC INTEGRA, C.A. • Todos los derechos reservados</span>
          <span style={{ fontWeight: '700', color: '#0284c7' }}>
            Cloud Firestore + PWA Ready
          </span>
        </div>
      </div>
    </div>
  );
}

const labelStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  fontSize: '11px',
  fontWeight: '700',
  color: '#334155',
  marginBottom: '5px',
  textTransform: 'uppercase'
};

const inputStyle = {
  width: '100%',
  padding: '9px 12px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '13px',
  boxSizing: 'border-box',
  backgroundColor: '#ffffff',
  color: '#0f172a'
};