import React from 'react';
import { PreventiveWorkspace } from '../../features/preventive/PreventiveWorkspace';
import { ModuleErrorBoundary } from '../../shared/ui';

export default function PreventiveAlerts(props) {
  return (
    <ModuleErrorBoundary moduleName="Confiabilidad y MP">
      <PreventiveWorkspace {...props} />
    </ModuleErrorBoundary>
  );
}
