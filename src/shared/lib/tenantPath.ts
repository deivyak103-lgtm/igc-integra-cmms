/**
 * Resuelve el nombre/ruta de colección en Cloud Firestore.
 * Mantiene hoy compatibilidad 100% directa con las colecciones raíz y firestore.rules.
 */
export function resolveCollectionPath(name: string, _orgId?: string): string {
  const clean = String(name || '').trim();
  if (!clean) {
    throw new Error('El nombre de colección es obligatorio en resolveCollectionPath.');
  }
  return clean;
}
