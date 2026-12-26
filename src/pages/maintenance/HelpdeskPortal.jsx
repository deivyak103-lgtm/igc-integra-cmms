import React from 'react';
import { HelpdeskWorkspace } from '../../features/helpdesk/HelpdeskWorkspace';
import { PublicTicketFormView } from '../../features/helpdesk/components/PublicTicketFormView';
import { readUrlParam } from '../../shared/hooks/useUrlState';
import { ModuleErrorBoundary } from '../../shared/ui';

export { HelpdeskWorkspace, PublicTicketFormView };

export default function HelpdeskPortal(props) {
  const activeUser = props?.usuarioActivo ?? props?.currentUser ?? null;
  const isPublicQrMode =
    Boolean(props?.modoPublico) ||
    Boolean(props?.isPublicQr) ||
    readUrlParam('modo') === 'qr' ||
    (!activeUser && Boolean(readUrlParam('qr')));

  return (
    <ModuleErrorBoundary moduleName="Mesa de Ayuda QR">
      {isPublicQrMode ? (
        <PublicTicketFormView {...props} />
      ) : (
        <HelpdeskWorkspace {...props} />
      )}
    </ModuleErrorBoundary>
  );
}
