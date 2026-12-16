import React, { Suspense, useCallback, useEffect } from 'react';
import { LayoutDashboard, Wallet } from 'lucide-react';
import TreasuryV3Panel from '../../components/TreasuryV3Panel';
import { useUrlState } from '../../shared/hooks/useUrlState';
import { Skeleton, Tabs, TabsList, TabsTrigger } from '../../shared/ui';

const ExecutiveDashboard = React.lazy(() => import('./ExecutiveDashboard'));

export default function DashboardV3Container(props) {
  const esContadoraSeniat = props.usuarioActivo?.rol === 'CONTADORA_SENIAT';

  const sanitizeDashboardTab = useCallback(
    (raw) => {
      if (esContadoraSeniat) return 'tesoreria';
      return raw === 'operativo' ? 'operativo' : 'tesoreria';
    },
    [esContadoraSeniat]
  );

  const [activeTab, setActiveTab] = useUrlState('dtab', 'tesoreria', {
    sanitize: sanitizeDashboardTab
  });

  useEffect(() => {
    if (esContadoraSeniat && activeTab !== 'tesoreria') {
      setActiveTab('tesoreria');
    }
  }, [esContadoraSeniat, activeTab, setActiveTab]);

  const currentTab = esContadoraSeniat ? 'tesoreria' : activeTab;

  return (
    <div className="flex flex-col gap-4">
      <Tabs
        value={currentTab}
        onValueChange={(next) =>
          setActiveTab(next === 'operativo' ? 'operativo' : 'tesoreria')
        }
      >
        <div className="no-print flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white px-4">
          <TabsList className="w-auto border-b-0">
            <TabsTrigger
              value="tesoreria"
              icon={<Wallet className="h-3.5 w-3.5" />}
            >
              Tesorería Multi-Caja
            </TabsTrigger>

            {!esContadoraSeniat && (
              <TabsTrigger
                value="operativo"
                icon={<LayoutDashboard className="h-3.5 w-3.5" />}
              >
                Indicadores CMMS
              </TabsTrigger>
            )}
          </TabsList>

          <span className="hidden sm:inline-block text-[11px] font-medium text-slate-400 whitespace-nowrap">
            Consolidado financiero y operativo v3.0
          </span>
        </div>
      </Tabs>

      {currentTab === 'tesoreria' ? (
        <TreasuryV3Panel {...props} />
      ) : (
        <Suspense
          fallback={
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <Skeleton className="h-6 w-56" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            </div>
          }
        >
          <ExecutiveDashboard {...props} />
        </Suspense>
      )}
    </div>
  );
}
