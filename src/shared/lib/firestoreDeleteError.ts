/**
 * Normaliza errores de `deleteDoc` en Cloud Firestore (`permission-denied`, fallos de red, etc.)
 * para propagar mensajes claros hacia la interfaz (`toast.error`) y evitar divergencia
 * entre el estado local en memoria y Cloud Firestore.
 */
export function formatFirestoreDeleteError(
  err: unknown,
  entityLabel = 'el registro'
): Error {
  const code = String(
    (err as { code?: unknown } | null)?.code ?? ''
  ).toLowerCase();
  const rawMsg =
    err instanceof Error && err.message ? err.message : String(err ?? '');

  if (
    code.includes('permission-denied') ||
    rawMsg.toLowerCase().includes('missing or insufficient permissions')
  ) {
    return new Error(
      `Permisos insuficientes en Cloud Firestore para eliminar ${entityLabel}. Tu perfil actual no está autorizado para esta operación.`
    );
  }

  if (
    code.includes('unavailable') ||
    code.includes('network-request-failed') ||
    code.includes('deadline-exceeded') ||
    rawMsg.toLowerCase().includes('network') ||
    rawMsg.toLowerCase().includes('offline')
  ) {
    return new Error(
      `Error de conexión con Cloud Firestore al intentar eliminar ${entityLabel}. Verifica tu red e intenta nuevamente.`
    );
  }

  if (err instanceof Error && err.message) {
    return err;
  }

  return new Error(`No fue posible eliminar ${entityLabel} en Cloud Firestore.`);
}
