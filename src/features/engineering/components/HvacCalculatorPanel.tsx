import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Layers,
  ShieldCheck,
  Sun,
  Thermometer,
  Users,
  Wind
} from 'lucide-react';
import { cn } from '../../../shared/lib/cn';
import { Badge, Card } from '../../../shared/ui';
import {
  HVAC_ROOF_TYPES,
  HVAC_ROOM_PRESETS,
  HVAC_SOLAR_ORIENTATIONS,
  HVAC_WALL_TYPES,
  type HvacCalculationInput,
  type HvacCalculationResult,
  type HvacRoomPresetId
} from '../engineeringCalculators';

export interface HvacCalculatorPanelProps {
  input: HvacCalculationInput;
  result: HvacCalculationResult;
  onChange: (patch: Partial<HvacCalculationInput>) => void;
  onSelectPreset: (presetId: HvacRoomPresetId) => void;
}

const INPUT_CLASS =
  'h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

const NUM_INPUT_CLASS = `${INPUT_CLASS} tabular-nums`;

export function HvacCalculatorPanel({
  input,
  result,
  onChange,
  onSelectPreset
}: HvacCalculatorPanelProps) {
  const activePresetId = result.preset.id;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      {/* COLUMNA IZQUIERDA: PRESETS Y PARÁMETROS EDITABLES */}
      <div className="xl:col-span-7 space-y-4">
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 block">
                Presets Normativos ASHRAE 170 / 62.1
              </span>
              <h3 className="text-xs font-semibold text-slate-900">
                Tipo de Recinto Clínico o Industrial
              </h3>
            </div>
            <Badge variant={result.preset.isClinicalArea ? 'indigo' : 'neutral'}>
              {result.preset.isClinicalArea ? 'Área Clínica ASHRAE 170' : 'Industrial / Confort'}
            </Badge>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {HVAC_ROOM_PRESETS.map((preset) => {
              const active = preset.id === activePresetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset.id)}
                  className={cn(
                    'flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors',
                    active
                      ? 'border-indigo-600 bg-indigo-50/80 text-indigo-950 ring-1 ring-indigo-600/20'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  )}
                >
                  <span className="text-xs font-semibold truncate w-full">
                    {preset.shortLabel}
                  </span>
                  <span className="text-[10.5px] text-slate-500 tabular-nums whitespace-nowrap">
                    {preset.tempInteriorC} °C · {preset.achRenovaciones} ACH
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-[11px] text-slate-600">
            <div>
              <span className="font-semibold text-slate-800">Presión diferencial:</span>{' '}
              <span>{result.preset.presionRecomendada}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-800">Filtración sugerida:</span>{' '}
              <span>{result.preset.filtracionRecomendada}</span>
            </div>
          </div>
        </Card>

        {/* Grupo 1: Dimensiones y Temperaturas */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <Thermometer className="h-4 w-4 text-indigo-600 shrink-0" />
            <h4 className="text-xs font-semibold text-slate-900">
              1. Geometría del Recinto y Diferencial Térmico (ΔT)
            </h4>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Largo (m)
              </label>
              <input
                type="number"
                step="0.1"
                min="1"
                value={input.largoM ?? ''}
                onChange={(e) => onChange({ largoM: e.target.value })}
                className={NUM_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Ancho (m)
              </label>
              <input
                type="number"
                step="0.1"
                min="1"
                value={input.anchoM ?? ''}
                onChange={(e) => onChange({ anchoM: e.target.value })}
                className={NUM_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Altura (m)
              </label>
              <input
                type="number"
                step="0.1"
                min="2"
                value={input.alturaM ?? ''}
                onChange={(e) => onChange({ alturaM: e.target.value })}
                className={NUM_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                T. Exterior (°C)
              </label>
              <input
                type="number"
                step="0.5"
                value={input.tempExteriorC ?? ''}
                onChange={(e) => onChange({ tempExteriorC: e.target.value })}
                className={NUM_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                T. Interior (°C)
              </label>
              <input
                type="number"
                step="0.5"
                value={input.tempInteriorC ?? ''}
                onChange={(e) => onChange({ tempInteriorC: e.target.value })}
                className={NUM_INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600 border border-slate-200/80">
            <span>
              Área útil:{' '}
              <strong className="text-slate-900 tabular-nums whitespace-nowrap">
                {result.areaPisoM2} m²
              </strong>
            </span>
            <span>
              Volumen:{' '}
              <strong className="text-slate-900 tabular-nums whitespace-nowrap">
                {result.volumenM3} m³ ({result.volumenFt3.toLocaleString('en-US')} ft³)
              </strong>
            </span>
            <span>
              Salto térmico ΔT:{' '}
              <strong className="text-indigo-700 tabular-nums whitespace-nowrap">
                {result.deltaTC} °C
              </strong>
            </span>
          </div>
        </Card>

        {/* Grupo 2: Envolvente Constructiva y Radiación */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <Layers className="h-4 w-4 text-amber-600 shrink-0" />
            <h4 className="text-xs font-semibold text-slate-900">
              2. Envolvente Térmica (Coeficientes U) y Exposición Solar
            </h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Cerramiento de paredes
              </label>
              <select
                value={result.paredObj.id}
                onChange={(e) => onChange({ tipoParedId: e.target.value })}
                className={INPUT_CLASS}
              >
                {HVAC_WALL_TYPES.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.nombre} (U = {w.uValue} W/m²K)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Muros expuestos al sol (0–4)
              </label>
              <input
                type="number"
                min="0"
                max="4"
                value={input.paredesExpuestasSolCount ?? ''}
                onChange={(e) =>
                  onChange({ paredesExpuestasSolCount: e.target.value })
                }
                className={NUM_INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Área de vidrios / ventanas (m²)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={input.areaVentanasM2 ?? ''}
                onChange={(e) => onChange({ areaVentanasM2: e.target.value })}
                className={NUM_INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Losa superior / techo
              </label>
              <select
                value={result.techoObj.id}
                onChange={(e) => onChange({ tipoTechoId: e.target.value })}
                className={INPUT_CLASS}
              >
                {HVAC_ROOF_TYPES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nombre} (U = {r.uValue} W/m²K)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Sun className="h-3 w-3 text-amber-500" />
                  Orientación solar crítica
                </span>
              </label>
              <select
                value={result.orientObj.id}
                onChange={(e) => onChange({ orientacionSolarId: e.target.value })}
                className={INPUT_CLASS}
              >
                {HVAC_SOLAR_ORIENTATIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Card>

        {/* Grupo 3: Ocupación, Equipos y Renovaciones ACH */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <Users className="h-4 w-4 text-sky-600 shrink-0" />
            <h4 className="text-xs font-semibold text-slate-900">
              3. Cargas Internas, Equipos Médicos y Renovaciones ACH
            </h4>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Ocupantes (personas)
              </label>
              <input
                type="number"
                min="0"
                value={input.cantidadPersonas ?? ''}
                onChange={(e) => onChange({ cantidadPersonas: e.target.value })}
                className={NUM_INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Calor / persona (BTU/h)
              </label>
              <input
                type="number"
                step="50"
                min="350"
                value={input.calorPorPersonaBTU ?? ''}
                onChange={(e) => onChange({ calorPorPersonaBTU: e.target.value })}
                className={NUM_INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Cpu className="h-3 w-3 text-indigo-600" />
                  Equipos médicos (W)
                </span>
              </label>
              <input
                type="number"
                step="100"
                min="0"
                value={input.potenciaEquiposMedicosW ?? ''}
                onChange={(e) =>
                  onChange({ potenciaEquiposMedicosW: e.target.value })
                }
                className={NUM_INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Iluminación (W/m²)
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={input.wIluminacionM2 ?? ''}
                onChange={(e) => onChange({ wIluminacionM2: e.target.value })}
                className={NUM_INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Renovaciones (ACH)
              </label>
              <input
                type="number"
                step="1"
                min="1"
                value={input.achRenovacionesHora ?? ''}
                onChange={(e) =>
                  onChange({ achRenovacionesHora: e.target.value })
                }
                className={NUM_INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                % Aire exterior / Seg. (%)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="number"
                  min="5"
                  max="100"
                  aria-label="Porcentaje de aire exterior"
                  title="% Aire exterior"
                  value={input.pctAireExterior ?? ''}
                  onChange={(e) => onChange({ pctAireExterior: e.target.value })}
                  className={NUM_INPUT_CLASS}
                />
                <input
                  type="number"
                  min="0"
                  max="100"
                  aria-label="Factor de seguridad en porcentaje"
                  title="% Factor de seguridad"
                  value={input.factorSeguridadPct ?? ''}
                  onChange={(e) =>
                    onChange({ factorSeguridadPct: e.target.value })
                  }
                  className={NUM_INPUT_CLASS}
                />
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* COLUMNA DERECHA: RESULTADOS EN TIEMPO REAL, ALERTAS ASHRAE 170 Y DESGLOSE */}
      <div className="xl:col-span-5 space-y-4">
        <Card className="overflow-hidden border-slate-300">
          <div className="bg-slate-900 p-5 text-white space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                Carga Térmica Total de Diseño
              </span>
              <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-slate-200 tabular-nums whitespace-nowrap">
                {result.btuPorM2.toLocaleString('en-US')} BTU/h·m²
              </span>
            </div>

            <div>
              <div className="text-3xl font-bold tracking-tight text-white tabular-nums whitespace-nowrap">
                {result.totalBTU.toLocaleString('en-US')} BTU/h
              </div>
              <p className="mt-1 text-xs text-slate-300 tabular-nums whitespace-nowrap">
                Subtotal: {result.subtotalBTU.toLocaleString('en-US')} BTU/h + Seguridad:{' '}
                {result.btuSeguridad.toLocaleString('en-US')} BTU/h
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg bg-emerald-500/20 ring-1 ring-inset ring-emerald-400/30 p-2.5">
                <span className="block text-[10.5px] font-medium text-emerald-200">
                  Refrigeración
                </span>
                <strong className="text-sm font-bold text-white tabular-nums whitespace-nowrap">
                  {result.totalTR} TR
                </strong>
              </div>
              <div className="rounded-lg bg-white/10 ring-1 ring-inset ring-white/15 p-2.5">
                <span className="block text-[10.5px] font-medium text-slate-300">
                  Suministro Aire
                </span>
                <strong className="text-sm font-bold text-white tabular-nums whitespace-nowrap">
                  {result.cfmDisenoFinal.toLocaleString('en-US')} CFM
                </strong>
              </div>
              <div className="rounded-lg bg-white/10 ring-1 ring-inset ring-white/15 p-2.5">
                <span className="block text-[10.5px] font-medium text-slate-300">
                  ACH Normativo
                </span>
                <strong className="text-sm font-bold text-white tabular-nums whitespace-nowrap">
                  {result.sanitizedInput.achRenovacionesHora} / {result.preset.minAchNormativo} ACH
                </strong>
              </div>
            </div>

            <div className="rounded-xl border border-indigo-400/30 bg-indigo-500/15 p-3">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-indigo-200 block">
                Capacidad Comercial Sugerida ({result.totalKW} kW térmicos)
              </span>
              <p className="mt-1 text-xs font-semibold text-white flex items-center gap-1.5">
                <Wind className="h-4 w-4 text-sky-300 shrink-0" />
                <span>{result.equipoRecomendado.nombre}</span>
              </p>
              <p className="mt-0.5 text-[11px] text-slate-300 tabular-nums whitespace-nowrap">
                Aire exterior nuevo: {result.cfmAireExterior.toLocaleString('en-US')} CFM (
                {result.sanitizedInput.pctAireExterior}%)
              </p>
            </div>
          </div>
        </Card>

        {/* Alertas Normativas ASHRAE 170 */}
        {result.warnings.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              <strong>Cumplimiento ASHRAE 170 verificado:</strong> renovaciones ACH, aire exterior y temperatura en rango normativo.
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
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                )}
              >
                <AlertTriangle
                  className={cn(
                    'h-4 w-4 shrink-0 mt-0.5',
                    w.severity === 'danger' ? 'text-red-600' : 'text-amber-600'
                  )}
                />
                <div>
                  <span className="font-bold">{w.standard}: </span>
                  <span>{w.message}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Tabla de Desglose de Cargas Térmicas */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              <h4 className="text-xs font-semibold text-slate-900">
                Desglose Físico de Ganancia Térmica
              </h4>
            </div>
            <span className="text-[11px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
              7 componentes
            </span>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {result.breakdown.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50/60"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 truncate">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {item.formulaDetail}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="block font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {item.btuPerHour.toLocaleString('en-US')} BTU/h
                  </span>
                  <span className="block text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                    {item.sharePct}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
