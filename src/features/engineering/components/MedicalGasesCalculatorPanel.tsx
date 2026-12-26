import React from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cylinder,
  Gauge,
  Info,
  ShieldCheck
} from 'lucide-react';
import { cn } from '../../../shared/lib/cn';
import { Badge, Card } from '../../../shared/ui';
import {
  MEDICAL_GAS_AREA_PRESETS,
  MEDICAL_GAS_SERVICES,
  type MedicalGasAreaPresetId,
  type MedicalGasCalculationInput,
  type MedicalGasCalculationResult,
  type MedicalGasTypeId
} from '../engineeringCalculators';

export interface MedicalGasesCalculatorPanelProps {
  input: MedicalGasCalculationInput;
  result: MedicalGasCalculationResult;
  onChange: (patch: Partial<MedicalGasCalculationInput>) => void;
}

const INPUT_CLASS =
  'h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100 disabled:text-slate-400';

const NUM_INPUT_CLASS = `${INPUT_CLASS} tabular-nums`;

export function MedicalGasesCalculatorPanel({
  input,
  result,
  onChange
}: MedicalGasesCalculatorPanelProps) {
  const handleSelectGas = (gasId: MedicalGasTypeId) => {
    const svc = MEDICAL_GAS_SERVICES.find((g) => g.id === gasId);
    onChange({
      gasTypeId: gasId,
      caidaPresionMaxPSI: svc?.isVacuum ? 4.0 : 2.5
    });
  };

  const handleSelectAreaPreset = (areaId: MedicalGasAreaPresetId) => {
    const area = MEDICAL_GAS_AREA_PRESETS.find((a) => a.id === areaId);
    onChange({
      areaPresetId: areaId,
      factorSimultaneidadPct: area?.recommendedSimultaneityPct ?? 85
    });
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      {/* COLUMNA IZQUIERDA: SERVICIO DE GAS, CRITICIDAD, TUBERÍA Y MANIFOLD */}
      <div className="xl:col-span-7 space-y-4">
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 block">
                Servicio NFPA 99 Capítulo 5
              </span>
              <h3 className="text-xs font-semibold text-slate-900">
                Selección de Gas Medicinal o Vacío Clínico
              </h3>
            </div>
            <Badge variant={result.service.isVacuum ? 'sky' : 'indigo'}>
              {result.service.colorIdentify}
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {MEDICAL_GAS_SERVICES.map((svc) => {
              const active = svc.id === result.service.id;
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => handleSelectGas(svc.id)}
                  className={cn(
                    'flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors',
                    active
                      ? 'border-indigo-600 bg-indigo-50/80 text-indigo-950 ring-1 ring-indigo-600/20'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  )}
                >
                  <span className="text-xs font-semibold truncate w-full">
                    {svc.shortLabel}
                  </span>
                  <span className="text-[10.5px] text-slate-500 tabular-nums whitespace-nowrap">
                    {svc.nominalPressureLabel} · {svc.unitFlowScfm} SCFM/toma
                  </span>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Criticidad de Área Clínica */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-indigo-600 shrink-0" />
              <h4 className="text-xs font-semibold text-slate-900">
                1. Criticidad Hospitalaria y Simultaneidad NFPA 99
              </h4>
            </div>
            <Badge variant="neutral">{result.areaPreset.nfpaCategoryLabel}</Badge>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {MEDICAL_GAS_AREA_PRESETS.map((area) => {
              const active = area.id === result.areaPreset.id;
              return (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => handleSelectAreaPreset(area.id)}
                  className={cn(
                    'flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors',
                    active
                      ? 'border-indigo-600 bg-indigo-50/80 text-indigo-950 ring-1 ring-indigo-600/20'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  )}
                >
                  <span className="text-xs font-semibold truncate w-full">
                    {area.shortLabel}
                  </span>
                  <span className="text-[10.5px] text-slate-500 tabular-nums whitespace-nowrap">
                    Simult. {area.recommendedSimultaneityPct}%
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Tomas / camas críticas
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={input.cantidadTomasCriticas ?? ''}
                onChange={(e) =>
                  onChange({ cantidadTomasCriticas: e.target.value })
                }
                className={NUM_INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Simultaneidad (%)
              </label>
              <input
                type="number"
                min="20"
                max="100"
                step="5"
                value={input.factorSimultaneidadPct ?? ''}
                onChange={(e) =>
                  onChange({ factorSimultaneidadPct: e.target.value })
                }
                className={NUM_INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Longitud tubería (m)
              </label>
              <input
                type="number"
                min="5"
                step="1"
                value={input.longitudTuberiaM ?? ''}
                onChange={(e) => onChange({ longitudTuberiaM: e.target.value })}
                className={NUM_INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Caída máx. (PSI)
              </label>
              <input
                type="number"
                min="0.5"
                max="15"
                step="0.5"
                value={input.caidaPresionMaxPSI ?? ''}
                onChange={(e) =>
                  onChange({ caidaPresionMaxPSI: e.target.value })
                }
                className={NUM_INPUT_CLASS}
              />
            </div>
          </div>
        </Card>

        {/* Banco de Cilindros / Manifold de Reserva */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-2">
              <Cylinder className="h-4 w-4 text-emerald-600 shrink-0" />
              <h4 className="text-xs font-semibold text-slate-900">
                2. Banco de Cilindros / Manifold y Autonomía de Reserva
              </h4>
            </div>
            {result.service.isVacuum && (
              <Badge variant="neutral">Central de Vacío Dúplex/Tríplex</Badge>
            )}
          </div>

          {result.service.isVacuum ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
              El servicio de Vacío Médico-Quirúrgico opera mediante bombas rotativas dúplex o tríplex con tanque pulmón bajo NFPA 99; no emplea bancos de cilindros presurizados.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Cilindros activos
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={input.activeCylindersCount ?? ''}
                  onChange={(e) =>
                    onChange({ activeCylindersCount: e.target.value })
                  }
                  className={NUM_INPUT_CLASS}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Capacidad / cil. (L)
                </label>
                <input
                  type="number"
                  min="500"
                  step="100"
                  value={input.litersPerCylinder ?? ''}
                  onChange={(e) =>
                    onChange({ litersPerCylinder: e.target.value })
                  }
                  className={NUM_INPUT_CLASS}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Presión banco (PSI)
                </label>
                <input
                  type="number"
                  min="200"
                  max="2600"
                  step="50"
                  value={input.currentPressurePsi ?? ''}
                  onChange={(e) =>
                    onChange({ currentPressurePsi: e.target.value })
                  }
                  className={NUM_INPUT_CLASS}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Uso continuo (%)
                </label>
                <input
                  type="number"
                  min="10"
                  max="100"
                  step="5"
                  value={input.demandUtilizationFactorPct ?? ''}
                  onChange={(e) =>
                    onChange({ demandUtilizationFactorPct: e.target.value })
                  }
                  className={NUM_INPUT_CLASS}
                />
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* COLUMNA DERECHA: CAUDAL SIMULTÁNEO, DIÁMETRO NFPA 99, CAÍDA PSI Y AUTONOMÍA */}
      <div className="xl:col-span-5 space-y-4">
        <Card className="overflow-hidden border-slate-300">
          <div className="bg-slate-900 p-5 text-white space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                Red Dimensionada NFPA 99
              </span>
              <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-slate-200 tabular-nums whitespace-nowrap">
                {result.service.nominalPressureLabel}
              </span>
            </div>

            <div>
              <div className="text-3xl font-bold tracking-tight text-white tabular-nums whitespace-nowrap">
                {result.caudalLPM.toLocaleString('en-US')} LPM
              </div>
              <p className="mt-1 text-xs text-slate-300 tabular-nums whitespace-nowrap">
                {result.caudalDisenoSCFM} SCFM simultáneos · {result.caudalM3Hora} m³/h (Bruto:{' '}
                {result.caudalBrutoSCFM} SCFM)
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg bg-emerald-500/20 ring-1 ring-inset ring-emerald-400/30 p-3">
                <span className="block text-[10.5px] font-medium text-emerald-200">
                  Diámetro Nominal Cobre K/L
                </span>
                <strong className="mt-0.5 block text-base font-bold text-white tabular-nums whitespace-nowrap">
                  Ø {result.diametroPulgadas}
                </strong>
                <span className="block text-[10.5px] text-emerald-100 truncate">
                  {result.diametroNominal}
                </span>
              </div>

              <div className="rounded-lg bg-white/10 ring-1 ring-inset ring-white/15 p-3">
                <span className="block text-[10.5px] font-medium text-slate-300">
                  Caída de Presión en Línea
                </span>
                <strong className="mt-0.5 block text-base font-bold text-white tabular-nums whitespace-nowrap">
                  {result.caidaPresionEstimadaPSI} PSI
                </strong>
                <span className="block text-[10.5px] text-slate-300 tabular-nums whitespace-nowrap">
                  Máx. {result.caidaPresionMaxPSI} PSI en {result.longitudTuberiaM} m ({result.longFt} ft)
                </span>
              </div>
            </div>
          </div>
        </Card>

        {/* Tarjeta de Autonomía de Reserva */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Gauge className="h-4 w-4 text-indigo-600" />
              <h4 className="text-xs font-semibold text-slate-900">
                Autonomía del Banco / Reserva NFPA 99
              </h4>
            </div>
            {result.service.isVacuum ? (
              <Badge variant="sky">Succión continua</Badge>
            ) : (
              <Badge
                variant={
                  result.autonomy.meetsNfpa24hReserve ? 'success' : 'warning'
                }
              >
                {result.autonomy.meetsNfpa24hReserve
                  ? 'Cumple >= 24 h'
                  : 'Reserva < 24 h'}
              </Badge>
            )}
          </div>

          {result.service.isVacuum ? (
            <p className="text-xs text-slate-600 leading-relaxed">
              Verificar redundancia N+1 en bombas de vacío (100% de demanda cubierta con la unidad principal fuera de servicio según NFPA 99 Cap. 5).
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
              <div>
                <span className="block text-[11px] text-slate-500">
                  Autonomía útil
                </span>
                <strong className="text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                  {result.autonomy.autonomyHours} h
                </strong>
                <span className="block text-[10.5px] text-slate-500 tabular-nums whitespace-nowrap">
                  {result.autonomy.autonomyMinutes.toLocaleString('en-US')} min
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-slate-500">
                  Volumen útil
                </span>
                <strong className="text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                  {result.autonomy.usableVolumeM3} m³
                </strong>
                <span className="block text-[10.5px] text-slate-500 tabular-nums whitespace-nowrap">
                  {result.autonomy.usableVolumeLiters.toLocaleString('en-US')} L ({result.autonomy.usableFractionPct}%)
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-slate-500">
                  Consumo base
                </span>
                <strong className="text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                  {result.autonomy.continuousDemandLpm} LPM
                </strong>
                <span className="block text-[10.5px] text-slate-500 tabular-nums whitespace-nowrap">
                  {result.autonomy.activeCylindersCount} cil. activos
                </span>
              </div>
            </div>
          )}
        </Card>

        {/* Alertas Normativas NFPA 99 */}
        {result.warnings.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              <strong>Cumplimiento NFPA 99 verificado:</strong> caída de presión, simultaneidad y reserva dentro de parámetros clínicos.
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            {result.warnings.map((w) => (
              <div
                key={w.code}
                className={cn(
                  'flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs',
                  w.severity === 'danger'
                    ? 'border-red-200 bg-red-50 text-red-900'
                    : w.severity === 'info'
                    ? 'border-sky-200 bg-sky-50 text-sky-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                )}
              >
                {w.severity === 'info' ? (
                  <Info className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle
                    className={cn(
                      'h-4 w-4 shrink-0 mt-0.5',
                      w.severity === 'danger' ? 'text-red-600' : 'text-amber-600'
                    )}
                  />
                )}
                <div>
                  <span className="font-bold">{w.standard}: </span>
                  <span>{w.message}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Resumen Técnico de Especificación de Red */}
        <Card className="p-4 space-y-2 text-xs">
          <div className="flex items-center gap-1.5 text-slate-900 font-semibold">
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
            <span>Especificación Constructiva NFPA 99</span>
          </div>
          <p className="text-slate-600 leading-relaxed">
            Tubería rígida de cobre sin costura ASTM B819 Tipo K/L lavada y desengrasada para uso con oxígeno, soldadura fuerte con aleación BCuP-5 bajo purga continua de nitrógeno seco libre de oxígeno (NFN) y prueba de estanqueidad a{' '}
            <span className="font-semibold text-slate-800 tabular-nums whitespace-nowrap">
              <Clock className="inline h-3 w-3 mr-0.5 text-slate-400" />
              24 h
            </span>
            .
          </p>
        </Card>
      </div>
    </div>
  );
}
