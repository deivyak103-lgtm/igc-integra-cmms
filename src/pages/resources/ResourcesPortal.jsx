import React from 'react';
import { ResourcesWorkspace } from '../../features/resources/ResourcesWorkspace';
import { ModuleErrorBoundary } from '../../shared/ui';

export default function ResourcesPortal(props) {
  return (
    <ModuleErrorBoundary moduleName="Proveedores, Kardex y RRHH">
      <ResourcesWorkspace {...props} />
    </ModuleErrorBoundary>
  );
}
