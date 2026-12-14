import React, { useState, Suspense } from 'react';
import { TrendingUp, Calculator, Receipt, FileText } from 'lucide-react';
import MasterBudgetsV3Panel from '../../components/MasterBudgetsV3Panel';

const BudgetsPortal = React.lazy(() => import('./BudgetsPortal'));

export default function BudgetsV3Container(props) {
  const esFiscal = props.modoModulo === 'FISCAL' || props.initialTab === 'fiscal';
  const [vista, setVista] = useState('MAESTRO_V3');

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
            onClick={() => setVista('MAESTRO_V3')}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: vista === 'MAESTRO_V3' ? '#0f172a' : '#f1f5f9',
              color: vista === 'MAESTRO_V3' ? '#ffffff' : '#334155',
              fontSize: '12px',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            {esFiscal ? (
              <Receipt size={15} color={vista === 'MAESTRO_V3' ? '#38bdf8' : '#64748b'} />
            ) : (
              <TrendingUp size={15} color={vista === 'MAESTRO_V3' ? '#38bdf8' : '#64748b'} />
            )}
            {esFiscal
              ? 'Centro Maestro Fiscal SENIAT y Cobros v3'
              : 'Cartera Maestra Unificada (M6 + M12 + Históricos)'}
          </button>

          <button
            type="button"
            onClick={() => setVista('EDITOR_LEGACY')}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: vista === 'EDITOR_LEGACY' ? '#0f172a' : '#f1f5f9',
              color: vista === 'EDITOR_LEGACY' ? '#ffffff' : '#334155',
              fontSize: '12px',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            {esFiscal ? (
              <FileText size={15} color={vista === 'EDITOR_LEGACY' ? '#38bdf8' : '#64748b'} />
            ) : (
              <Calculator size={15} color={vista === 'EDITOR_LEGACY' ? '#38bdf8' : '#64748b'} />
            )}
            {esFiscal
              ? 'Libro de Gastos y Compras / Portal Fiscal Clásico'
              : 'Constructor Detallado de Propuestas APU e Informes PDF'}
          </button>
        </div>
      </div>

      {vista === 'MAESTRO_V3' ? (
        <MasterBudgetsV3Panel {...props} modoInicial={esFiscal ? 'FISCAL' : 'COMERCIAL'} />
      ) : (
        <Suspense
          fallback={
            <div style={{ padding: '32px', textAlign: 'center', fontWeight: '700' }}>
              Cargando constructor comercial y fiscal...
            </div>
          }
        >
          <BudgetsPortal {...props} />
        </Suspense>
      )}
    </div>
  );
}
