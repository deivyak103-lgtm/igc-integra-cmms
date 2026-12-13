import React, { useState } from 'react';
import { auth, db } from '../../config/firebase';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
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
  Smartphone,
  KeyRound
} from 'lucide-react';

export const CEO_MASTER_EMAILS = [
  'deivy.melendez@igcintegra.com',
  'admin@igcintegra.com'
];

const ESPECIALIDADES_INICIALES = [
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

const traducirErrorFirebaseAuth = (error) => {
  const code = error?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Correo corporativo o contraseña incorrectos. Verifica tus credenciales en Firebase Authentication.';
    case 'auth/invalid-email':
      return 'El formato del correo electrónico ingresado no es válido.';
    case 'auth/email-already-in-use':
      return 'Este correo electrónico ya posee una cuenta registrada. Inicia sesión o recupera tu contraseña.';
    case 'auth/weak-password':
      return 'La contraseña debe tener al menos 6 caracteres de seguridad.';
    case 'auth/user-disabled':
      return 'Esta cuenta ha sido inhabilitada por Presidencia.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos consecutivos. Espera unos minutos antes de volver a intentar.';
    case 'auth/network-request-failed':
      return 'Error de conexión de red al contactar Firebase Authentication.';
    default:
      return 'No fue posible completar la operación de autenticación. Intenta nuevamente.';
  }
};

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

  // Estado formulario Solicitud de Registro (sin almacenar contraseñas en Firestore ni localStorage)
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
  // 1. AUTENTICACIÓN REAL CON FIREBASE AUTH (ZERO-TRUST)
  // ============================================================================
  const manejarLogin = async (e) => {
    e.preventDefault();
    setMensajeAlerta({ tipo: '', texto: '' });

    const correoLimpio = credenciales.email.trim().toLowerCase();
    const claveLimpia = credenciales.password;

    if (!correoLimpio || !claveLimpia) {
      setMensajeAlerta({
        tipo: 'error',
        texto: 'Por favor ingresa tu correo corporativo y contraseña.'
      });
      return;
    }

    setCargando(true);

    try {
      const userCredential = await signInWithEmailAndPassword(
        auth,
        correoLimpio,
        claveLimpia
      );
      const fbUser = userCredential.user;
      const emailAuth = (fbUser.email || correoLimpio).toLowerCase();
      const esCuentaCEO = CEO_MASTER_EMAILS.includes(emailAuth);

      // Bootstrap automático si inicia sesión una cuenta CEO maestra y aún no existe su perfil en igc_usuarios/{uid}
      const refPerfil = doc(db, 'igc_usuarios', fbUser.uid);
      const snapPerfil = await getDoc(refPerfil);

      if (!snapPerfil.exists() && esCuentaCEO) {
        const perfilCEOInicial = {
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
        await setDoc(refPerfil, perfilCEOInicial);
      }

      if (typeof onLoginSuccess === 'function') {
        onLoginSuccess();
      }
    } catch (error) {
      console.error('Error en inicio de sesión Firebase Auth:', error);
      setMensajeAlerta({
        tipo: 'error',
        texto: traducirErrorFirebaseAuth(error)
      });
    } finally {
      setCargando(false);
    }
  };

  // ============================================================================
  // 2. RECUPERACIÓN SEGURA DE CONTRASEÑA VÍA FIREBASE AUTH
  // ============================================================================
  const manejarRecuperacionClave = async () => {
    setMensajeAlerta({ tipo: '', texto: '' });
    const correoLimpio = credenciales.email.trim().toLowerCase();
    if (!correoLimpio) {
      setMensajeAlerta({
        tipo: 'warning',
        texto: 'Escribe primero tu correo corporativo arriba para enviarte el enlace oficial de recuperación.'
      });
      return;
    }

    setCargando(true);
    try {
      await sendPasswordResetEmail(auth, correoLimpio);
      setMensajeAlerta({
        tipo: 'success',
        texto: `Enlace de restablecimiento enviado a ${correoLimpio}. Revisa tu bandeja de entrada.`
      });
    } catch (error) {
      setMensajeAlerta({
        tipo: 'error',
        texto: traducirErrorFirebaseAuth(error)
      });
    } finally {
      setCargando(false);
    }
  };

  // ============================================================================
  // 3. REGISTRO REAL EN FIREBASE AUTH + PERFIL EN igc_usuarios/{uid}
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
      !formRegistro.password ||
      !formRegistro.cargo.trim() ||
      !formRegistro.especialidad
    ) {
      setMensajeAlerta({
        tipo: 'error',
        texto: 'Todos los campos personales, técnicos y de acceso son obligatorios.'
      });
      return;
    }

    if (formRegistro.password.length < 6) {
      setMensajeAlerta({
        tipo: 'error',
        texto: 'La contraseña debe tener un mínimo de 6 caracteres.'
      });
      return;
    }

    setCargando(true);
    const emailLimpio = formRegistro.email.trim().toLowerCase();
    const esCuentaCEO = CEO_MASTER_EMAILS.includes(emailLimpio);

    try {
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        emailLimpio,
        formRegistro.password
      );
      const fbUser = userCredential.user;
      const ahoraISO = new Date().toISOString();

      // Nunca se almacena la contraseña en Firestore ni en localStorage
      const perfilFirestore = esCuentaCEO
        ? {
            uid: fbUser.uid,
            nombre: formRegistro.nombre.trim(),
            cedula: formRegistro.cedula.trim().toUpperCase(),
            fechaNacimiento: formRegistro.fechaNacimiento,
            sexo: formRegistro.sexo,
            direccion: formRegistro.direccion.trim(),
            telefono: formRegistro.telefono.trim(),
            email: emailLimpio,
            emailCorporativo: emailLimpio,
            cargo: formRegistro.cargo.trim() || 'Presidente / CEO',
            especialidad: formRegistro.especialidad,
            rol: 'CEO',
            aprobado: true,
            estado: 'ACTIVO',
            permisoFirma: true,
            sedeAsignada: 'TODAS',
            origenSolicitud: esAccesoMovil ? 'App Móvil' : 'Portal Web',
            createdAt: ahoraISO,
            updatedAt: ahoraISO
          }
        : {
            uid: fbUser.uid,
            nombre: formRegistro.nombre.trim(),
            cedula: formRegistro.cedula.trim().toUpperCase(),
            fechaNacimiento: formRegistro.fechaNacimiento,
            sexo: formRegistro.sexo,
            direccion: formRegistro.direccion.trim(),
            telefono: formRegistro.telefono.trim(),
            email: emailLimpio,
            emailCorporativo: emailLimpio,
            cargo: formRegistro.cargo.trim(),
            especialidad: formRegistro.especialidad,
            rol: 'TECNICO_CAMPO',
            aprobado: false,
            estado: 'PENDIENTE',
            permisoFirma: false,
            sedeAsignada: 'TODAS',
            origenSolicitud: esAccesoMovil ? 'App Móvil' : 'Portal Web',
            fechaSolicitud: ahoraISO,
            createdAt: ahoraISO,
            updatedAt: ahoraISO
          };

      await setDoc(doc(db, 'igc_usuarios', fbUser.uid), perfilFirestore);

      if (typeof onLoginSuccess === 'function') {
        onLoginSuccess();
      }
    } catch (error) {
      console.error('Error registrando cuenta en Firebase Auth:', error);
      setMensajeAlerta({
        tipo: 'error',
        texto: traducirErrorFirebaseAuth(error)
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
            RIF: J-507899632 •{' '}
            {esAccesoMovil
              ? 'TERMINAL MÓVIL DE CAMPO PWA'
              : 'SISTEMA CORPORATIVO CMMS-ERP v2.0'}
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
            Autenticación Zero-Trust • Firebase Security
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
            Solicitar Registro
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
                    autoComplete="email"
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

              <div style={{ marginBottom: '14px' }}>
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
                    autoComplete="current-password"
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

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  marginBottom: '18px'
                }}
              >
                <button
                  type="button"
                  onClick={manejarRecuperacionClave}
                  disabled={cargando}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#0284c7',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: 0
                  }}
                >
                  <KeyRound size={13} />
                  ¿Olvidaste tu contraseña?
                </button>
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
                  ? 'Autenticando en Firebase...'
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
                <strong>Control Zero-Trust IGC INTEGRA:</strong> Completa tu ficha corporativa. Tu cuenta quedará pendiente hasta ser aprobada por Presidencia (CEO).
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
                    placeholder="Ej: Técnico de Campo / Especialista"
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
                    autoComplete="email"
                    placeholder="usuario@igcintegra.com"
                    value={formRegistro.email}
                    onChange={(e) =>
                      setFormRegistro({ ...formRegistro, email: e.target.value })
                    }
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>
                    <Lock size={13} /> Contraseña de Seguridad *
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={mostrarPasswordRegistro ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      placeholder="Mínimo 6 caracteres"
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
                  ? 'Registrando Solicitud Segura...'
                  : 'Solicitar Acceso para Aprobación de Presidencia'}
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
            Firebase Auth Zero-Trust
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
