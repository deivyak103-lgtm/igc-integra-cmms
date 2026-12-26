import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../../config/firebase';
import { generateEntityId } from '../../domain/finance/treasuryMath';

/**
 * Motor global de auditoría forense inmutable (`igc_audit_logs`).
 *
 * Garantías Zero-Trust:
 * - Cumple la lista blanca estricta de 13 claves en `firestore.rules`.
 * - Genera identificadores criptográficos con `crypto.randomUUID` / `getRandomValues` (cero Math.random).
 * - Retorna `null` y no dispara callbacks locales si `setDoc` falla en Cloud Firestore (cero falsos positivos).
 */
export const registrarAuditoriaBorrado = async ({
  modulo = 'General',
  tipoRegistro = 'Registro',
  codigo = 'S/C',
  nombre = 'Elemento eliminado',
  detalle = '',
  usuario = null
} = {}) => {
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
    const idAuditoria = generateEntityId('audit');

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
