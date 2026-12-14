import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';

const ESTADOS_NO_AUTORIZADOS = ['SUSPENDIDO', 'INACTIVO', 'RECHAZADO'];

/**
 * Construye una entrada pública interna libre de PII para `igc_directorio_interno/{uid}`.
 * PROHIBIDO incluir: password, cedula, telefono, direccion, fechaNacimiento, sexo, firmaImagenBase64.
 * Se incluye `email` corporativo únicamente porque `CorporateChat.jsx` enruta y filtra
 * las conversaciones privadas 1 a 1 (`PRIVADO_1A1`) mediante el par de correos corporativos.
 */
export const buildPublicDirectoryEntry = (userProfile = {}) => {
  const uid = String(userProfile.uid || userProfile.id || '').trim();
  const email = String(
    userProfile.emailCorporativo || userProfile.email || ''
  )
    .trim()
    .toLowerCase();
  const estado = String(userProfile.estado || 'PENDIENTE').trim().toUpperCase();
  const aprobado =
    Boolean(userProfile.aprobado === true) &&
    !ESTADOS_NO_AUTORIZADOS.includes(estado);

  return {
    uid,
    email,
    nombre: String(userProfile.nombre || email.split('@')[0] || 'Personal IGC').trim(),
    cargo: String(userProfile.cargo || 'Personal IGC').trim(),
    especialidad: String(userProfile.especialidad || 'General').trim(),
    rol: String(userProfile.rol || 'TECNICO_CAMPO').trim(),
    sedeAsignada: String(userProfile.sedeAsignada || 'TODAS').trim(),
    aprobado,
    estado,
    permisoFirma: Boolean(userProfile.permisoFirma),
    updatedAt: new Date().toISOString()
  };
};

/**
 * Sincroniza un perfil de usuario hacia `igc_directorio_interno/{uid}` sin campos sensibles.
 * Debe invocarse desde sesiones con privilegio CEO.
 */
export const syncUserToInternalDirectory = async (uid, userProfile = {}) => {
  const cleanUid = String(uid || userProfile.uid || userProfile.id || '').trim();
  if (!cleanUid) {
    throw new Error('UID requerido para sincronizar en igc_directorio_interno.');
  }

  const entry = buildPublicDirectoryEntry({
    ...userProfile,
    uid: cleanUid
  });

  await setDoc(doc(db, 'igc_directorio_interno', cleanUid), entry);
  return entry;
};
