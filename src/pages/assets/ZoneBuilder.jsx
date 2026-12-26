import React from 'react';
import { ZonesWorkspace } from '../../features/zones/ZonesWorkspace';

/**
 * Wrapper delgado del Módulo 2 (Clientes, Sedes y Áreas — MOD_2_ZONAS).
 * Mantiene compatibilidad total con `React.lazy` y `propsUniversalesModulo` de `src/App.jsx`.
 */
export function ZoneBuilder(props) {
  return <ZonesWorkspace {...props} />;
}

export default ZoneBuilder;
