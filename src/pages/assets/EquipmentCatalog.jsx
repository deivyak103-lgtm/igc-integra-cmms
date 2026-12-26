import React from 'react';
import { EquipmentWorkspace } from '../../features/equipment/EquipmentWorkspace';
import { buildEquipmentQrPayload } from '../../features/equipment/equipmentViewModel';

/**
 * Exportación nombrada preservada por compatibilidad con enlaces QR profundos de campo.
 */
export const construirUrlQrActivo = (eq) => buildEquipmentQrPayload(eq);

/**
 * Wrapper delgado del Módulo 3 (Parque Tecnológico y Stickers QR — MOD_3_EQUIPOS).
 * Mantiene compatibilidad total con `React.lazy` y `propsUniversalesModulo` de `src/App.jsx`.
 */
export function EquipmentCatalog(props) {
  return <EquipmentWorkspace {...props} />;
}

export default EquipmentCatalog;
