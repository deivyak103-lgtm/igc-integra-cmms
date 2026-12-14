import React, { useState, useEffect, Suspense } from 'react';
import { Wallet, LayoutDashboard } from 'lucide-react';
import TreasuryV3Panel from '../../components/TreasuryV3Panel';

const ExecutiveDashboard = React.lazy(() => import('./ExecutiveDashboard'));

export default function DashboardV3Container(props) {
  const esContadoraSeniat = props.usuarioActivo?.rol === 'CONTADORA_SENIAT';
  const [vista, setVista] = useState('TESORERIA_V3');

  useEffect(() => {
    if (esContadoraSeniat && vista === 'CMMS_LEGACY') {
      setVista('TESORERIA_V3');
    }
  }, [esContadoraSeniat, vista]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div
        className="no-print"
        style={{
          display: 'flex',
          gap: '8px',
          backgroundColor: '#ffffff',
          padding: '8px 12px',
          borderRadius: '12px',
          border: '1px solid #cbd5e1',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setVista('TESORERIA_V3')}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: vista === 'TESORERIA_V3' ? '#0f172a' : '#f1f5f9',
              color: vista === 'TESORERIA_V3' ? '#ffffff' : '#334155',
              fontSize: '12px',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Wallet size={15} color={vista === 'TESORERIA_V3' ? '#38bdf8' : '#64748b'} />
            Tesorería Multi-Caja v3 (USD / Bs / Bancos)
          </button>

          {!esContadoraSeniat && (
            <button
              type="button"
              onClick={() => setVista('CMMS_LEGACY')}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: vista === 'CMMS_LEGACY' ? '#0f172a' : '#f1f5f9',
                color: vista === 'CMMS_LEGACY' ? '#ffffff' : '#334155',
                fontSize: '12px',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <LayoutDashboard size={15} color={vista === 'CMMS_LEGACY' ? '#38bdf8' : '#64748b'} />
              KPIs Operativos CMMS (OTs, Activos y Kardex)
            </button>
          )}
        </div>

        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '700' }}>
          IGC INTEGRA • Modo Contable v3 Activo
        </span>
      </div>

      {vista === 'TESORERIA_V3' || esContadoraSeniat ? (
        <TreasuryV3Panel {...props} />
      ) : (
        <Suspense
          fallback={
            <div style={{ padding: '32px', textAlign: 'center', fontWeight: '700' }}>
              Cargando tablero operativo CMMS...
            </div>
          }
        >
          <ExecutiveDashboard {...props} />
        </Suspense>
      )}
    </div>
  );
}
