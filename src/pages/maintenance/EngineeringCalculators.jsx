import React from 'react';
import { EngineeringWorkspace } from '../../features/engineering/EngineeringWorkspace';
import { ModuleErrorBoundary } from '../../shared/ui';

export { EngineeringWorkspace };

export default function EngineeringCalculators(props) {
  return (
    <ModuleErrorBoundary moduleName="Ingeniería HVAC y Gases">
      <EngineeringWorkspace {...props} />
    </ModuleErrorBoundary>
  );
}
