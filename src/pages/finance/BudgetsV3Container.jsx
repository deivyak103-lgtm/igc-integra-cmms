import React, { Suspense, useCallback } from 'react';
import { Calculator, FileText, Receipt, TrendingUp } from 'lucide-react';
import MasterBudgetsV3Panel from '../../components/MasterBudgetsV3Panel';
import { useUrlState } from '../../shared/hooks/useUrlState';
import { Skeleton, Tabs, TabsList, TabsTrigger } from '../../shared/ui';

const BudgetsPortal = React.lazy(() => import('./BudgetsPortal'));

export default function BudgetsV3Container(props) {
  const esFiscal =
    props.modoModulo === 'FISCAL' || props.initialTab === 'fiscal';

  const sanitizeTab = useCallback(
    (raw) => (raw === 'apu' ? 'apu' : 'cartera'),
    []
  );

  const [activeTab, setActiveTab] = useUrlState('btab', 'cartera', {
    sanitize: sanitizeTab
  });

  return (
    <div className="flex flex-col gap-4">
      <Tabs
        value={activeTab}
        onValueChange={(next) =>
          setActiveTab(next === 'apu' ? 'apu' : 'cartera')
        }
      >
        <div className="no-print flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white px-4">
          <TabsList className="w-auto border-b-0">
            <TabsTrigger
              value="cartera"
              icon={
                esFiscal ? (
                  <Receipt className="h-3.5 w-3.5" />
                ) : (
                  <TrendingUp className="h-3.5 w-3.5" />
                )
              }
            >
              {esFiscal
                ? 'Control Fiscal SENIAT'
                : 'Cartera Maestra 360°'}
            </TabsTrigger>

            <TabsTrigger
              value="apu"
              icon={
                esFiscal ? (
                  <FileText className="h-3.5 w-3.5" />
                ) : (
                  <Calculator className="h-3.5 w-3.5" />
                )
              }
            >
              {esFiscal
                ? 'Archivo Documental y Compras'
                : 'Constructor APU e Informes'}
            </TabsTrigger>
          </TabsList>

          <span className="hidden sm:inline-block text-[11px] font-medium text-slate-400 whitespace-nowrap">
            {esFiscal
              ? 'Administración Tributaria SENIAT v3.0'
              : 'Gestión Comercial y Rentabilidad v3.0'}
          </span>
        </div>
      </Tabs>

      {activeTab === 'cartera' ? (
        <MasterBudgetsV3Panel
          {...props}
          modoInicial={esFiscal ? 'FISCAL' : 'COMERCIAL'}
        />
      ) : (
        <Suspense
          fallback={
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <Skeleton className="h-6 w-64" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            </div>
          }
        >
          <BudgetsPortal {...props} />
        </Suspense>
      )}
    </div>
  );
}
