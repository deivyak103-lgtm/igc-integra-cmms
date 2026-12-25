import React from 'react';
import { WorkOrdersWorkspace } from '../../features/workOrders/WorkOrdersWorkspace';
import { generateNextWorkOrderFolio } from '../../features/workOrders/workOrdersViewModel';

/**
 * Exportación nombrada preservada por compatibilidad con `HelpdeskPortal.jsx` (`OT-00100`).
 */
export const generarSiguienteFolioOT = (listaOrdenes = []) =>
  generateNextWorkOrderFolio(listaOrdenes);

/**
 * Wrapper delgado del Módulo 4 (Órdenes de Trabajo — MOD_4_OTS).
 * Mantiene compatibilidad total con `React.lazy` y `propsUniversalesModulo` de `src/App.jsx`.
 */
export function WorkOrders(props) {
  return <WorkOrdersWorkspace {...props} />;
}

export default WorkOrders;
