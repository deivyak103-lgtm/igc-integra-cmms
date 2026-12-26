import { useState } from 'react';
import { initializeApp, getApps, deleteApp } from 'firebase/app';
import {
  getAuth,
  signOut,
  sendPasswordResetEmail,
  createUserWithEmailAndPassword
} from 'firebase/auth';
import { doc, setDoc, updateDoc, deleteField } from 'firebase/firestore';
import { toast } from 'sonner';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileText,
  Key,
  Lock,
  Mail,
  PenTool,
  Phone,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  XCircle
} from 'lucide-react';
import { auth, db } from '../../config/firebase';
import { generateEntityId } from '../../domain/finance/treasuryMath.js';
import { syncUserToInternalDirectory } from '../../shared/lib/directorySync';
import { registrarAuditoriaBorrado } from '../../shared/lib/auditLogger';
import { ROLES_SISTEMA } from '../../shared/lib/permissions';
import {
  Badge,
  Button,
  EmptyState,
  Modal,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '../../shared/ui';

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

const INITIAL_NEW_USER_FORM = {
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
};

const INITIAL_CONFIRM_MODAL = {
  abierto: false,
  titulo: '',
  descripcion: '',
  mensaje: '',
  textoConfirmar: 'Confirmar',
  varianteConfirmar: 'primary',
  onConfirmar: null
};

export default function CeoControlModal({
  abierto,
  onCerrar,
  esCEO,
  usuarioActivo,
  ceoMasterEmails = [],
  sedesDisponibles = [],
  usuariosRegistrados = [],
  setUsuariosRegistrados,
  solicitudesPendientes = [],
  usuariosSuspendidos = [],
  bitacoraBorrados = [],
  onRecargarUsuarios,
  onRecargarBitacora
}) {
  const [tabUsuarios, setTabUsuarios] = useState('DIRECTORIO');
  const [rolesSeleccionadosAprobacion, setRolesSeleccionadosAprobacion] = useState({});
  const [creandoUsuarioDirecto, setCreandoUsuarioDirecto] = useState(false);
  const [sincronizandoDirectorio, setSincronizandoDirectorio] = useState(false);
  const [nuevoUsuarioCEO, setNuevoUsuarioCEO] = useState(INITIAL_NEW_USER_FORM);
  const [modalFichaUsuario, setModalFichaUsuario] = useState({
    abierto: false,
    usuario: null,
    nuevoTelefono: '',
    nuevaCedula: '',
    nuevoCargo: ''
  });
  const [confirmacionAccion, setConfirmacionAccion] = useState(INITIAL_CONFIRM_MODAL);
  const [ejecutandoConfirmacion, setEjecutandoConfirmacion] = useState(false);

  if (!esCEO) return null;

  const solicitarConfirmacionCEO = ({
    titulo,
    descripcion = 'Confirmación de Seguridad Zero-Trust · Presidencia (CEO)',
    mensaje,
    textoConfirmar = 'Confirmar',
    varianteConfirmar = 'primary',
    onConfirmar
  }) => {
    setConfirmacionAccion({
      abierto: true,
      titulo,
      descripcion,
      mensaje,
      textoConfirmar,
      varianteConfirmar,
      onConfirmar
    });
  };

  const cerrarModalConfirmacionCEO = () => {
    if (ejecutandoConfirmacion) return;
    setConfirmacionAccion(INITIAL_CONFIRM_MODAL);
  };

  const ejecutarConfirmacionModalCEO = async () => {
    const accion = confirmacionAccion.onConfirmar;
    if (typeof accion !== 'function') {
      setConfirmacionAccion(INITIAL_CONFIRM_MODAL);
      return;
    }
    setEjecutandoConfirmacion(true);
    try {
      await accion();
    } finally {
      setEjecutandoConfirmacion(false);
      setConfirmacionAccion(INITIAL_CONFIRM_MODAL);
    }
  };

  const miEmailActual = String(
    usuarioActivo?.emailCorporativo || usuarioActivo?.email || ''
  )
    .trim()
    .toLowerCase();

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
      toast.success(
        `Directorio interno sin PII sincronizado (${contador} perfil(es) actualizados en igc_directorio_interno).`
      );
    } catch (err) {
      console.error('Error sincronizando directorio interno:', err);
      toast.error(
        'No fue posible sincronizar igc_directorio_interno: ' + (err?.message || err)
      );
    } finally {
      setSincronizandoDirectorio(false);
    }
  };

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
      await onRecargarUsuarios?.();
      setModalFichaUsuario({
        abierto: false,
        usuario: null,
        nuevoTelefono: '',
        nuevaCedula: '',
        nuevoCargo: ''
      });
      toast.success(`Ficha corporativa actualizada para ${usr.nombre}.`);
    } catch (err) {
      console.error('Error actualizando ficha de usuario:', err);
      toast.error('No fue posible actualizar la ficha en Firestore.');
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
      toast.success(
        `Enlace oficial de cambio de contraseña enviado a ${usr.email} vía Firebase Auth.`
      );
    } catch (err) {
      console.error('Error enviando correo de restablecimiento:', err);
      toast.error(
        'No se pudo enviar el correo de restablecimiento. Verifica que el correo exista en Firebase Auth.'
      );
    }
  };

  const aplicarCambioRolUsuarioDirectorio = async (usr, nuevoRol) => {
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
      setUsuariosRegistrados?.((prev) =>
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
      toast.success(`Rol de ${usr.nombre} actualizado a ${nuevoRol}.`);
    } catch (err) {
      console.error('Error cambiando rol:', err);
      toast.error('No fue posible actualizar el rol del usuario en Firestore.');
    }
  };

  const cambiarRolUsuarioDirectorio = async (usr, nuevoRol) => {
    if (!esCEO || !usr?.id) return;
    if (ceoMasterEmails.includes((usr.email || '').toLowerCase())) {
      toast.error(
        'Las cuentas maestras de Presidencia conservan permanentemente el rol CEO.'
      );
      return;
    }

    if (nuevoRol === 'CEO') {
      solicitarConfirmacionCEO({
        titulo: 'Otorgar privilegio máximo (CEO)',
        mensaje: `¿Confirmas otorgar autoridad total de Presidencia (rol CEO) a ${usr.nombre} (${usr.email})?`,
        textoConfirmar: 'Otorgar Rol CEO',
        varianteConfirmar: 'primary',
        onConfirmar: () => aplicarCambioRolUsuarioDirectorio(usr, nuevoRol)
      });
      return;
    }

    await aplicarCambioRolUsuarioDirectorio(usr, nuevoRol);
  };

  const alternarPermisoFirmaUsuario = async (usr) => {
    if (!esCEO) return;

    const esCuentaCEO =
      usr.rol === 'CEO' || ceoMasterEmails.includes((usr.email || '').toLowerCase());

    if (esCuentaCEO) {
      toast.error(
        'Presidencia / CEO cuenta siempre con autorización permanente de firma.'
      );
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
      setUsuariosRegistrados?.((prev) =>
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
      toast.success(
        nuevoEstadoPermiso
          ? `Permiso de firma habilitado para ${usr.nombre}.`
          : `Permiso de firma revocado para ${usr.nombre}.`
      );
    } catch (err) {
      console.error('Error actualizando permiso de firma:', err);
      toast.error('No fue posible actualizar el permiso de firma en Firestore.');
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
      toast.error(
        'Formato inválido: selecciona únicamente un archivo de imagen (PNG, JPG o WEBP).'
      );
      resetearInput();
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      toast.error('La imagen de la firma supera el tamaño máximo permitido de 2 MB.');
      resetearInput();
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      toast.error('No fue posible leer el archivo de imagen seleccionado.');
      resetearInput();
    };

    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => {
        toast.error('El archivo seleccionado no es una imagen válida.');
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
            toast.error(
              'La firma procesada excede el límite de seguridad permitido en Firestore (600 KB).'
            );
            resetearInput();
            return;
          }

          if (ceoMasterEmails.includes((usr.email || '').toLowerCase())) {
            try {
              localStorage.setItem('igc_firma_ceo_base64', base64Firma);
            } catch {
              // Ignorar storage restringido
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

          setUsuariosRegistrados?.((prev) =>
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

          toast.success(`Firma digital cargada y activada para ${usr.nombre}.`);
        } catch (err) {
          console.error('Error guardando firma digital en Firestore:', err);
          toast.error('No fue posible guardar la firma digital en Firestore.');
        } finally {
          resetearInput();
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const ejecutarAprobacionSolicitudUsuario = async (solicitud, rolElegido) => {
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

      await onRecargarUsuarios?.();
      toast.success(`Usuario ${solicitud.nombre} aprobado con rol ${rolElegido}.`);
    } catch (error) {
      console.error('Error al aprobar solicitud:', error);
      toast.error('No fue posible aprobar la solicitud en Firestore.');
    }
  };

  const aprobarSolicitudUsuario = async (solicitud) => {
    if (!esCEO) return;

    const rolElegido =
      rolesSeleccionadosAprobacion[solicitud.id] || solicitud.rol || 'TECNICO_CAMPO';

    if (rolElegido === 'CEO') {
      solicitarConfirmacionCEO({
        titulo: 'Aprobar solicitud con rol CEO',
        mensaje: `¿Confirmas aprobar a ${solicitud.nombre} (${solicitud.email}) con autoridad total de Presidencia (rol CEO)?`,
        textoConfirmar: 'Aprobar como CEO',
        varianteConfirmar: 'primary',
        onConfirmar: () => ejecutarAprobacionSolicitudUsuario(solicitud, rolElegido)
      });
      return;
    }

    await ejecutarAprobacionSolicitudUsuario(solicitud, rolElegido);
  };

  const ejecutarRechazoSolicitudUsuario = async (solicitud) => {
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

      await onRecargarUsuarios?.();
      toast.success(`Solicitud de ${solicitud.nombre} rechazada y auditada.`);
    } catch (error) {
      console.error('Error al rechazar solicitud:', error);
      toast.error('No fue posible rechazar la solicitud en Firestore.');
    }
  };

  const rechazarSolicitudUsuario = (solicitud) => {
    if (!esCEO) return;

    solicitarConfirmacionCEO({
      titulo: 'Rechazar solicitud de acceso',
      mensaje: `¿Confirmas rechazar la solicitud de acceso de ${solicitud.nombre} (${solicitud.email})?`,
      textoConfirmar: 'Rechazar Solicitud',
      varianteConfirmar: 'danger',
      onConfirmar: () => ejecutarRechazoSolicitudUsuario(solicitud)
    });
  };

  const ejecutarReactivacionUsuarioDirectorio = async (usr) => {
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

      await onRecargarUsuarios?.();
      toast.success(`Acceso reactivado para ${usr.nombre}.`);
    } catch (error) {
      console.error('Error reactivando usuario:', error);
      toast.error('No fue posible reactivar el usuario en Firestore.');
    }
  };

  const reactivarUsuarioDirectorio = (usr) => {
    if (!esCEO || !usr?.id) return;

    solicitarConfirmacionCEO({
      titulo: 'Reactivar acceso corporativo',
      mensaje: `¿Confirmas reactivar el acceso corporativo de ${usr.nombre} (${usr.email}) con rol ${usr.rol || 'TECNICO_CAMPO'}?`,
      textoConfirmar: 'Reactivar Acceso',
      varianteConfirmar: 'primary',
      onConfirmar: () => ejecutarReactivacionUsuarioDirectorio(usr)
    });
  };

  const ejecutarCreacionUsuarioDirectoCEO = async (datosUsuario, emailLimpio, rolFinal) => {
    setCreandoUsuarioDirecto(true);
    let secondaryApp = null;
    let secondaryInicializadaAqui = false;

    try {
      const secondaryAppName = generateEntityId('igcSecAdmin');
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
        datosUsuario.passwordTemporal
      );
      const uidCreadoEnAuth = credNuevo.user.uid;
      await signOut(secondaryAuth);

      const ahoraISO = new Date().toISOString();
      const fichaFirestore = {
        uid: uidCreadoEnAuth,
        nombre: datosUsuario.nombre.trim(),
        cedula: datosUsuario.cedula.trim().toUpperCase(),
        fechaNacimiento: datosUsuario.fechaNacimiento,
        sexo: datosUsuario.sexo,
        direccion: datosUsuario.direccion.trim(),
        telefono: datosUsuario.telefono.trim(),
        email: emailLimpio,
        emailCorporativo: emailLimpio,
        cargo: datosUsuario.cargo.trim(),
        especialidad: datosUsuario.especialidad,
        rol: rolFinal,
        aprobado: true,
        estado: 'ACTIVO',
        sedeAsignada: datosUsuario.sedeAsignada || 'TODAS',
        permisoFirma: Boolean(datosUsuario.permisoFirma),
        creadoPor: miEmailActual,
        createdAt: ahoraISO,
        updatedAt: ahoraISO
      };

      try {
        await setDoc(doc(db, 'igc_usuarios', uidCreadoEnAuth), fichaFirestore);
      } catch (errSetDoc) {
        console.error('Cuenta creada en Auth pero falló perfil Firestore:', errSetDoc);
        toast.error(
          `La cuenta se creó en Firebase Auth (${emailLimpio} | UID: ${uidCreadoEnAuth}), pero falló el perfil en Firestore (${errSetDoc?.code || errSetDoc?.message || 'error'}). Al iniciar sesión aparecerá en Solicitudes.`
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

      await onRecargarUsuarios?.();
      setNuevoUsuarioCEO(INITIAL_NEW_USER_FORM);
      setTabUsuarios('DIRECTORIO');
      toast.success(
        `Cuenta Firebase Auth y perfil aprobado creados para ${fichaFirestore.nombre}.`
      );
    } catch (error) {
      console.error('Error creando usuario en Firebase Auth:', error);
      toast.error(
        error?.code === 'auth/email-already-in-use'
          ? 'Ese correo ya existe en Firebase Authentication. Aprueba o reactiva su perfil en Solicitudes / Suspendidos.'
          : 'Error creando usuario en Firebase Authentication: ' +
              (error?.message || error)
      );
    } finally {
      if (secondaryInicializadaAqui && secondaryApp) {
        await deleteApp(secondaryApp).catch(() => {});
      }
      setCreandoUsuarioDirecto(false);
    }
  };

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
      toast.error('Por favor completa todos los campos obligatorios.');
      return;
    }

    if (nuevoUsuarioCEO.passwordTemporal.length < 6) {
      toast.error(
        'La contraseña inicial en Firebase Auth debe tener al menos 6 caracteres.'
      );
      return;
    }

    const emailLimpio = nuevoUsuarioCEO.email.trim().toLowerCase();
    const rolFinal = ceoMasterEmails.includes(emailLimpio)
      ? 'CEO'
      : nuevoUsuarioCEO.rol;
    const snapshotFormulario = { ...nuevoUsuarioCEO };

    if (rolFinal === 'CEO' && !ceoMasterEmails.includes(emailLimpio)) {
      solicitarConfirmacionCEO({
        titulo: 'Crear usuario con rol CEO',
        mensaje: `¿Confirmas crear a ${snapshotFormulario.nombre.trim()} (${emailLimpio}) con autoridad total de Presidencia (rol CEO)?`,
        textoConfirmar: 'Crear Usuario CEO',
        varianteConfirmar: 'primary',
        onConfirmar: () =>
          ejecutarCreacionUsuarioDirectoCEO(snapshotFormulario, emailLimpio, rolFinal)
      });
      return;
    }

    await ejecutarCreacionUsuarioDirectoCEO(snapshotFormulario, emailLimpio, rolFinal);
  };

  const ejecutarRevocacionUsuarioDirectorio = async (usr) => {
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

      await onRecargarUsuarios?.();
      toast.success(
        `Acceso revocado para ${usr.nombre} y registrado en Bitácora Forense.`
      );
    } catch (error) {
      console.error('Error revocando usuario:', error);
      toast.error('No fue posible revocar el acceso del usuario en Firestore.');
    }
  };

  const eliminarUsuarioDirectorio = (usr) => {
    if (!esCEO) return;

    if (ceoMasterEmails.includes((usr.email || '').toLowerCase())) {
      toast.error(
        'Las cuentas maestras de Presidencia (CEO) están protegidas contra revocación.'
      );
      return;
    }

    solicitarConfirmacionCEO({
      titulo: 'Revocar acceso corporativo',
      mensaje: `¿Seguro que deseas revocar inmediatamente el acceso de ${usr.nombre} (${usr.email})?`,
      textoConfirmar: 'Revocar Acceso',
      varianteConfirmar: 'danger',
      onConfirmar: () => ejecutarRevocacionUsuarioDirectorio(usr)
    });
  };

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
      // Ignorar storage restringido
    }

    const backup = {
      sistema: 'IGC INTEGRA CMMS-ERP v3.0 (Usuarios y Auditoría CEO)',
      rif: 'J-507899632',
      fechaRespaldo: new Date().toISOString(),
      generadoPor: usuarioActivo?.email,
      usuariosAprobados: usuariosRegistrados,
      usuariosSuspendidos,
      bitacoraAuditoria: bitacoraBorrados,
      cacheOperativoLocal: snapshotSeguro
    };

    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BACKUP_USUARIOS_AUDITORIA_IGC_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast.success('Backup de Usuarios y Auditoría descargado por Presidencia (CEO).');
  };

  const inputClass =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-1';

  return (
    <>
      <Modal
        open={abierto}
        onOpenChange={(next) => {
          if (!next) onCerrar?.();
        }}
        size="full"
        title={
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0" />
            <span>Centro de Control Presidencial Zero-Trust (CEO)</span>
          </span>
        }
        description="Gestión RBAC en Firebase Auth, Directorio Interno sin PII, Firmas Autorizadas y Bitácora Forense Inmutable"
        headerActions={
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={exportarBackupJSON}
          >
            Backup Usuarios/Auditoría
          </Button>
        }
      >
        <Tabs
          value={tabUsuarios}
          onValueChange={(nextTab) => {
            setTabUsuarios(nextTab);
            if (nextTab === 'AUDITORIA_BORRADOS') {
              onRecargarBitacora?.();
            }
          }}
        >
          <TabsList>
            <TabsTrigger
              value="DIRECTORIO"
              icon={<Users className="h-3.5 w-3.5" />}
              count={usuariosRegistrados.length}
            >
              Directorio RBAC y Firmas
            </TabsTrigger>

            <TabsTrigger
              value="SOLICITUDES"
              icon={<ShieldAlert className="h-3.5 w-3.5" />}
              count={solicitudesPendientes.length}
            >
              Aprobar Solicitudes
            </TabsTrigger>

            <TabsTrigger
              value="SUSPENDIDOS"
              icon={<RotateCcw className="h-3.5 w-3.5" />}
              count={usuariosSuspendidos.length}
            >
              Suspendidos / Rechazados
            </TabsTrigger>

            <TabsTrigger
              value="CREAR_DIRECTO"
              icon={<UserPlus className="h-3.5 w-3.5" />}
            >
              Crear Usuario Firebase Auth
            </TabsTrigger>

            <TabsTrigger
              value="AUDITORIA_BORRADOS"
              icon={<FileText className="h-3.5 w-3.5 text-red-600" />}
              count={bitacoraBorrados.length}
            >
              Bitácora Inmutable
            </TabsTrigger>
          </TabsList>

          {/* PESTAÑA 1: DIRECTORIO RBAC Y FIRMAS */}
          <TabsContent value="DIRECTORIO">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <p className="text-xs text-slate-600">
                El personal operativo consulta únicamente{' '}
                <strong className="font-semibold text-slate-900">
                  igc_directorio_interno
                </strong>{' '}
                (sin cédula, teléfono, dirección ni firma digital).
              </p>
              <Button
                variant="secondary"
                size="sm"
                loading={sincronizandoDirectorio}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={sincronizarDirectorioCompletoCEO}
              >
                Sincronizar Directorio
              </Button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-2.5">Usuario / Cédula</th>
                    <th className="px-3 py-2.5">Correo y Contacto</th>
                    <th className="px-3 py-2.5">Cargo y Especialidad</th>
                    <th className="px-3 py-2.5">Rol RBAC</th>
                    <th className="px-3 py-2.5">Permiso y Firma</th>
                    <th className="px-3 py-2.5">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {usuariosRegistrados.map((u, idx) => {
                    const esCuentaMaestraCEO = ceoMasterEmails.includes(
                      (u.email || '').toLowerCase()
                    );
                    const tienePermiso = esCuentaMaestraCEO || Boolean(u.permisoFirma);

                    return (
                      <tr key={u.id || idx} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 align-middle">
                          <div className="font-semibold text-slate-900">{u.nombre}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            CI: {u.cedula || 'No registrada'}
                          </div>
                        </td>

                        <td className="px-3 py-2.5 align-middle">
                          <div className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                            <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <span>{u.email}</span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                            <Phone className="h-3 w-3 text-slate-400 shrink-0" />
                            <span>{u.telefono || 'Sin teléfono'}</span>
                          </div>
                        </td>

                        <td className="px-3 py-2.5 align-middle">
                          <div className="font-medium text-slate-800">
                            {u.cargo || 'Personal IGC'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {u.especialidad || 'General'}
                          </div>
                        </td>

                        <td className="px-3 py-2.5 align-middle">
                          {esCuentaMaestraCEO ? (
                            <Badge variant="indigo">CEO (Maestro)</Badge>
                          ) : (
                            <select
                              value={u.rol || 'TECNICO_CAMPO'}
                              onChange={(e) =>
                                cambiarRolUsuarioDirectorio(u, e.target.value)
                              }
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                            >
                              {ROLES_SISTEMA.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>

                        <td className="px-3 py-2.5 align-middle">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => alternarPermisoFirmaUsuario(u)}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ring-1 ring-inset transition-colors ${
                                tienePermiso
                                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100'
                                  : 'bg-slate-100 text-slate-600 ring-slate-200 hover:bg-slate-200'
                              }`}
                            >
                              {tienePermiso && <Check className="h-3 w-3" />}
                              <span>{tienePermiso ? 'Autorizado' : 'Sin permiso'}</span>
                            </button>

                            {tienePermiso && (
                              <label className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 cursor-pointer whitespace-nowrap">
                                <PenTool className="h-3 w-3" />
                                <span>Subir Firma</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => subirFirmaParaUsuario(u, e)}
                                  className="hidden"
                                />
                              </label>
                            )}

                            {u.firmaImagenBase64 && (
                              <img
                                src={u.firmaImagenBase64}
                                alt="Firma"
                                className="h-7 rounded border border-slate-200 bg-white p-0.5 object-contain"
                              />
                            )}
                          </div>
                        </td>

                        <td className="px-3 py-2.5 align-middle">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              leftIcon={<Edit3 className="h-3 w-3" />}
                              onClick={() => abrirModalFichaUsuario(u)}
                            >
                              Editar Ficha
                            </Button>

                            <Button
                              variant="secondary"
                              size="sm"
                              leftIcon={<Key className="h-3 w-3 text-amber-600" />}
                              onClick={() => enviarCorreoRestablecerClaveCEO(u)}
                              title="Enviar correo oficial de Firebase Auth para restablecer clave"
                            >
                              Reset Clave
                            </Button>

                            {!esCuentaMaestraCEO && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                leftIcon={<Trash2 className="h-3 w-3" />}
                                onClick={() => eliminarUsuarioDirectorio(u)}
                              >
                                Revocar
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </TabsContent>

          {/* PESTAÑA 2: SOLICITUDES PENDIENTES */}
          <TabsContent value="SOLICITUDES">
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs font-medium text-indigo-900">
              <Lock className="h-4 w-4 text-indigo-600 shrink-0" />
              <span>
                Aprobación Zero-Trust: los usuarios listados abajo no pueden leer ninguna
                colección de Firestore hasta que Presidencia apruebe su acceso y rol RBAC.
              </span>
            </div>

            {solicitudesPendientes.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck className="h-5 w-5" />}
                title="Sin solicitudes pendientes"
                description="No hay registros de acceso esperando aprobación de Presidencia en este momento."
              />
            ) : (
              <div className="space-y-3">
                {solicitudesPendientes.map((sol) => (
                  <div
                    key={sol.id || sol.email}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div className="min-w-[260px] flex-1">
                      <div className="text-sm font-semibold text-slate-900">
                        {sol.nombre} {sol.cedula ? `(${sol.cedula})` : ''}
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-indigo-700">
                        Correo: {sol.email} · Cargo: {sol.cargo || 'Técnico de Campo'}
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        Tel: {sol.telefono || 'N/A'} · Especialidad:{' '}
                        {sol.especialidad || 'General'} · Dirección:{' '}
                        {sol.direccion || 'N/A'}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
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
                        className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                      >
                        {ROLES_SISTEMA.map((r) => (
                          <option key={r} value={r}>
                            Rol: {r}
                          </option>
                        ))}
                      </select>

                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        onClick={() => aprobarSolicitudUsuario(sol)}
                      >
                        Aprobar Acceso
                      </Button>

                      <Button
                        variant="danger"
                        size="sm"
                        leftIcon={<XCircle className="h-3.5 w-3.5" />}
                        onClick={() => rechazarSolicitudUsuario(sol)}
                      >
                        Rechazar
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* PESTAÑA 3: SUSPENDIDOS / RECHAZADOS */}
          <TabsContent value="SUSPENDIDOS">
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs font-medium text-red-900">
              Perfiles con estado SUSPENDIDO, INACTIVO o RECHAZADO (bloqueados en{' '}
              <code className="font-mono font-semibold">firestore.rules</code> y separados
              de las solicitudes nuevas).
            </div>

            {usuariosSuspendidos.length === 0 ? (
              <EmptyState
                icon={<RotateCcw className="h-5 w-5" />}
                title="Sin perfiles suspendidos o rechazados"
                description="No existen cuentas revocadas actualmente en el directorio."
              />
            ) : (
              <div className="space-y-2.5">
                {usuariosSuspendidos.map((u) => (
                  <div
                    key={u.id || u.email}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/40 px-4 py-3"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {u.nombre} ({u.email})
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-red-800">
                        <Badge variant="danger">{u.estado}</Badge>
                        <span>Rol registrado: {u.rol || 'TECNICO_CAMPO'}</span>
                        <span>· CI: {u.cedula || 'N/A'}</span>
                      </div>
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                      onClick={() => reactivarUsuarioDirectorio(u)}
                    >
                      Reactivar Acceso
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* PESTAÑA 4: CREACIÓN DIRECTA EN FIREBASE AUTH */}
          <TabsContent value="CREAR_DIRECTO">
            <form onSubmit={crearUsuarioDirectoCEO} className="space-y-4">
              <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs font-medium text-sky-900">
                Crea directamente la cuenta en Firebase Authentication y su perfil
                aprobado en <code className="font-mono font-semibold">igc_usuarios</code>{' '}
                sin almacenar contraseñas en Firestore ni cerrar tu sesión actual.
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className={labelClass}>Nombre y Apellido Completo *</label>
                  <input
                    type="text"
                    required
                    value={nuevoUsuarioCEO.nombre}
                    onChange={(e) =>
                      setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, nombre: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Cédula de Identidad *</label>
                  <input
                    type="text"
                    required
                    value={nuevoUsuarioCEO.cedula}
                    onChange={(e) =>
                      setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, cedula: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Fecha de Nacimiento *</label>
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
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Sexo *</label>
                  <select
                    value={nuevoUsuarioCEO.sexo}
                    onChange={(e) =>
                      setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, sexo: e.target.value })
                    }
                    className={inputClass}
                  >
                    <option value="Masculino">Masculino</option>
                    <option value="Femenino">Femenino</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className={labelClass}>Dirección Corta de Residencia *</label>
                  <input
                    type="text"
                    required
                    value={nuevoUsuarioCEO.direccion}
                    onChange={(e) =>
                      setNuevoUsuarioCEO({
                        ...nuevoUsuarioCEO,
                        direccion: e.target.value
                      })
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Teléfono / WhatsApp *</label>
                  <input
                    type="text"
                    required
                    value={nuevoUsuarioCEO.telefono}
                    onChange={(e) =>
                      setNuevoUsuarioCEO({
                        ...nuevoUsuarioCEO,
                        telefono: e.target.value
                      })
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Cargo *</label>
                  <input
                    type="text"
                    required
                    value={nuevoUsuarioCEO.cargo}
                    onChange={(e) =>
                      setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, cargo: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Especialidad Técnica *</label>
                  <select
                    value={nuevoUsuarioCEO.especialidad}
                    onChange={(e) =>
                      setNuevoUsuarioCEO({
                        ...nuevoUsuarioCEO,
                        especialidad: e.target.value
                      })
                    }
                    className={inputClass}
                  >
                    {ESPECIALIDADES_TECNICAS.map((esp, i) => (
                      <option key={i} value={esp}>
                        {esp}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Rol RBAC en Sistema *</label>
                  <select
                    value={nuevoUsuarioCEO.rol}
                    onChange={(e) =>
                      setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, rol: e.target.value })
                    }
                    className={inputClass}
                  >
                    {ROLES_SISTEMA.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Sede Asignada</label>
                  <select
                    value={nuevoUsuarioCEO.sedeAsignada}
                    onChange={(e) =>
                      setNuevoUsuarioCEO({
                        ...nuevoUsuarioCEO,
                        sedeAsignada: e.target.value
                      })
                    }
                    className={inputClass}
                  >
                    <option value="TODAS">Todas las Sedes (Consolidado)</option>
                    {sedesDisponibles.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nombre} {s.codigo ? `(${s.codigo})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Correo Electrónico *</label>
                  <input
                    type="email"
                    required
                    value={nuevoUsuarioCEO.email}
                    onChange={(e) =>
                      setNuevoUsuarioCEO({ ...nuevoUsuarioCEO, email: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>
                    Contraseña Inicial Firebase (mín. 6) *
                  </label>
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
                    className={inputClass}
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={nuevoUsuarioCEO.permisoFirma}
                  onChange={(e) =>
                    setNuevoUsuarioCEO({
                      ...nuevoUsuarioCEO,
                      permisoFirma: e.target.checked
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  Autorizar a este usuario para subir su firma digital y firmar Propuestas
                  / Informes
                </span>
              </label>

              <div>
                <Button
                  type="submit"
                  variant="primary"
                  loading={creandoUsuarioDirecto}
                  leftIcon={<UserPlus className="h-4 w-4" />}
                >
                  {creandoUsuarioDirecto
                    ? 'Creando en Firebase Authentication...'
                    : 'Crear y Habilitar Usuario Inmediatamente'}
                </Button>
              </div>
            </form>
          </TabsContent>

          {/* PESTAÑA 5: BITÁCORA INMUTABLE DE AUDITORÍA */}
          <TabsContent value="AUDITORIA_BORRADOS">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-red-200 bg-red-50/60 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-bold text-red-950">
                  BITÁCORA FORENSE INMUTABLE (igc_audit_logs)
                </div>
                <div className="text-[11px] text-red-800">
                  Protegida por firestore.rules: ningún usuario puede editar ni borrar
                  registros de auditoría una vez creados.
                </div>
              </div>

              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={onRecargarBitacora}
              >
                Actualizar Bitácora
              </Button>
            </div>

            {bitacoraBorrados.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="Sin eventos registrados"
                description="Aún no se han registrado eventos en la bitácora forense de auditoría."
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <th className="px-3 py-2.5">Fecha y Hora</th>
                      <th className="px-3 py-2.5">Ejecutado Por</th>
                      <th className="px-3 py-2.5">Módulo / Tipo</th>
                      <th className="px-3 py-2.5">Código / Elemento</th>
                      <th className="px-3 py-2.5">Detalle de Auditoría</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {bitacoraBorrados.map((log, i) => (
                      <tr key={log.id || i} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 align-middle whitespace-nowrap tabular-nums">
                          <div className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            <span>
                              {log.fechaLegible || String(log.fechaISO || '').slice(0, 10)}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                            <Clock className="h-3 w-3 text-slate-400" />
                            <span>{log.horaLegible || ''}</span>
                          </div>
                        </td>

                        <td className="px-3 py-2.5 align-middle">
                          <div className="font-semibold text-indigo-700">
                            {log.usuarioNombre}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {log.usuarioEmail} ({log.usuarioRol})
                          </div>
                        </td>

                        <td className="px-3 py-2.5 align-middle">
                          <Badge variant="danger">{log.modulo}</Badge>
                          <div className="mt-1 text-[11px] text-slate-600">
                            {log.tipoRegistro}
                          </div>
                        </td>

                        <td className="px-3 py-2.5 align-middle">
                          <div className="font-mono text-[11px] font-bold text-red-700">
                            {log.codigo}
                          </div>
                          <div className="font-semibold text-slate-900">{log.nombre}</div>
                        </td>

                        <td className="px-3 py-2.5 align-middle text-slate-700">
                          {log.detalle}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </Modal>

      {/* MODAL SECUNDARIO: EDITAR FICHA CORPORATIVA */}
      <Modal
        open={Boolean(modalFichaUsuario.abierto && modalFichaUsuario.usuario)}
        onOpenChange={(next) => {
          if (!next) {
            setModalFichaUsuario({
              abierto: false,
              usuario: null,
              nuevoTelefono: '',
              nuevaCedula: '',
              nuevoCargo: ''
            });
          }
        }}
        size="sm"
        title={
          modalFichaUsuario.usuario
            ? `Editar Ficha — ${modalFichaUsuario.usuario.nombre}`
            : 'Editar Ficha Corporativa'
        }
        description={
          modalFichaUsuario.usuario
            ? `Correo autenticado: ${modalFichaUsuario.usuario.email}`
            : undefined
        }
      >
        {modalFichaUsuario.usuario && (
          <form onSubmit={guardarFichaUsuarioCEO} className="space-y-3.5">
            <div>
              <label className={labelClass}>Cargo en la Empresa</label>
              <input
                type="text"
                value={modalFichaUsuario.nuevoCargo}
                onChange={(e) =>
                  setModalFichaUsuario({
                    ...modalFichaUsuario,
                    nuevoCargo: e.target.value
                  })
                }
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Cédula de Identidad</label>
                <input
                  type="text"
                  value={modalFichaUsuario.nuevaCedula}
                  onChange={(e) =>
                    setModalFichaUsuario({
                      ...modalFichaUsuario,
                      nuevaCedula: e.target.value
                    })
                  }
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Teléfono / WhatsApp</label>
                <input
                  type="text"
                  value={modalFichaUsuario.nuevoTelefono}
                  onChange={(e) =>
                    setModalFichaUsuario({
                      ...modalFichaUsuario,
                      nuevoTelefono: e.target.value
                    })
                  }
                  className={inputClass}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setModalFichaUsuario({
                    abierto: false,
                    usuario: null,
                    nuevoTelefono: '',
                    nuevaCedula: '',
                    nuevoCargo: ''
                  })
                }
              >
                Cancelar
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Guardar Cambios
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL DE CONFIRMACIÓN CONTROLADO ZERO-TRUST */}
      <Modal
        open={Boolean(confirmacionAccion.abierto)}
        onOpenChange={(next) => {
          if (!next) cerrarModalConfirmacionCEO();
        }}
        size="sm"
        title={
          <span className="inline-flex items-center gap-2">
            <ShieldAlert
              className={`h-4 w-4 shrink-0 ${
                confirmacionAccion.varianteConfirmar === 'danger'
                  ? 'text-red-600'
                  : 'text-indigo-600'
              }`}
            />
            <span>{confirmacionAccion.titulo || 'Confirmar operación'}</span>
          </span>
        }
        description={confirmacionAccion.descripcion}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={ejecutandoConfirmacion}
              onClick={cerrarModalConfirmacionCEO}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant={
                confirmacionAccion.varianteConfirmar === 'danger' ? 'danger' : 'primary'
              }
              size="sm"
              loading={ejecutandoConfirmacion}
              onClick={ejecutarConfirmacionModalCEO}
            >
              {confirmacionAccion.textoConfirmar || 'Confirmar'}
            </Button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-slate-700">
          {confirmacionAccion.mensaje}
        </p>
      </Modal>
    </>
  );
}
