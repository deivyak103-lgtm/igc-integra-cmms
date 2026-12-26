import React from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import CorporateLogo from '../../../components/CorporateLogo';
import { hoyCaracasISO } from '../../../domain/finance/treasuryMath.js';
import { Badge, Button, Modal } from '../../../shared/ui';
import type {
  EngineeringProjectMetadata,
  HvacCalculationResult,
  MedicalGasCalculationResult
} from '../engineeringCalculators';

export interface EngineeringReportPrintModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeCalculator: 'hvac' | 'gases';
  project: EngineeringProjectMetadata;
  hvacResult: HvacCalculationResult;
  gasesResult: MedicalGasCalculationResult;
}

function EngineeringOfficialDocument({
  activeCalculator,
  project,
  hvacResult,
  gasesResult
}: {
  activeCalculator: 'hvac' | 'gases';
  project: EngineeringProjectMetadata;
  hvacResult: HvacCalculationResult;
  gasesResult: MedicalGasCalculationResult;
}) {
  const fechaEmision = project.fechaCalculo || hoyCaracasISO();

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 text-slate-900 space-y-5 print:border-0 print:p-4">
      {/* Encabezado Oficial IGC INTEGRA, C.A. */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
        <div className="flex items-center gap-3">
          <CorporateLogo maxHeight="48px" maxWidth="155px" />
          <div>
            <h2 className="text-sm font-bold tracking-tight text-slate-900">
              IGC INTEGRA, C.A.
            </h2>
            <p className="text-xs text-slate-600">
              RIF: J-507899632 · Ingeniería Clínica, HVAC Hospitalario y Gases NFPA 99
            </p>
          </div>
        </div>

        <div className="text-right space-y-0.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 block">
            Memoria Técnica de Cálculo Normativo
          </span>
          <span className="font-mono text-base font-bold text-slate-900 tabular-nums whitespace-nowrap block">
            {project.codigoMemoria || 'MEM-ENG-001'}
          </span>
          <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap block">
            Fecha de cálculo: {fechaEmision}
          </span>
        </div>
      </div>

      {/* Datos del Proyecto / Sede */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
        <div className="space-y-1">
          <p>
            <span className="font-semibold text-slate-500">Proyecto / Sede:</span>{' '}
            <strong className="text-slate-900">
              {project.clienteNombre || 'Institución / Proyecto Corporativo'}
            </strong>
          </p>
          <p>
            <span className="font-semibold text-slate-500">RIF / Código:</span>{' '}
            <span className="font-mono tabular-nums whitespace-nowrap">
              {project.clienteRif || 'J-00000000-0'} · {project.codigoCliente || 'IGC'}
            </span>
          </p>
          <p className="text-slate-600">
            <span className="font-semibold text-slate-500">Dirección:</span>{' '}
            {project.direccionFiscal || 'Caracas, Distrito Capital'}
          </p>
        </div>

        <div className="space-y-1">
          <p>
            <span className="font-semibold text-slate-500">Recinto evaluado:</span>{' '}
            <strong className="text-indigo-950">
              {project.nombreEspacioEvaluado || 'Área Clínica / Industrial'}
            </strong>
          </p>
          <p>
            <span className="font-semibold text-slate-500">Atención a:</span>{' '}
            <span>{project.atencionA || 'Gerencia de Ingeniería y Mantenimiento'}</span>
          </p>
          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
            <span className="font-semibold text-slate-500">Estándares:</span>
            <Badge variant={activeCalculator === 'hvac' ? 'indigo' : 'neutral'}>
              ASHRAE 170
            </Badge>
            <Badge variant={activeCalculator === 'gases' ? 'indigo' : 'neutral'}>
              NFPA 99 Cap. 5
            </Badge>
          </div>
        </div>
      </div>

      {/* Sección 1: Carga Térmica HVAC (ASHRAE 170) */}
      <div className="rounded-lg border border-slate-200 overflow-hidden text-xs">
        <div className="flex items-center justify-between gap-2 bg-slate-100 px-3.5 py-2 border-b border-slate-200">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
            1. Memoria de Carga Térmica HVAC · {hvacResult.preset.nombre}
          </span>
          <span className="font-semibold text-slate-800 tabular-nums whitespace-nowrap">
            {hvacResult.areaPisoM2} m² · {hvacResult.volumenM3} m³ · ΔT {hvacResult.deltaTC} °C
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-b border-slate-200 bg-slate-50/50 px-3.5 py-2 text-[11px]">
          <div>
            <span className="text-slate-500 block">Dimensiones (L×A×H)</span>
            <strong className="text-slate-900 tabular-nums whitespace-nowrap">
              {hvacResult.sanitizedInput.largoM} × {hvacResult.sanitizedInput.anchoM} ×{' '}
              {hvacResult.sanitizedInput.alturaM} m
            </strong>
          </div>
          <div>
            <span className="text-slate-500 block">Temperaturas Ext / Int</span>
            <strong className="text-slate-900 tabular-nums whitespace-nowrap">
              {hvacResult.sanitizedInput.tempExteriorC} °C / {hvacResult.sanitizedInput.tempInteriorC} °C
            </strong>
          </div>
          <div>
            <span className="text-slate-500 block">Ocupación y Equipos</span>
            <strong className="text-slate-900 tabular-nums whitespace-nowrap">
              {hvacResult.sanitizedInput.cantidadPersonas} pers. ·{' '}
              {hvacResult.sanitizedInput.potenciaEquiposMedicosW} W
            </strong>
          </div>
          <div>
            <span className="text-slate-500 block">Ventilación ASHRAE</span>
            <strong className="text-slate-900 tabular-nums whitespace-nowrap">
              {hvacResult.sanitizedInput.achRenovacionesHora} ACH ({hvacResult.sanitizedInput.pctAireExterior}% OA)
            </strong>
          </div>
        </div>

        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] text-slate-500">
              <th className="px-3.5 py-1.5">Componente de Ganancia Térmica</th>
              <th className="px-3.5 py-1.5">Parámetros Aplicados</th>
              <th className="px-3.5 py-1.5 text-right">Carga (BTU/h)</th>
              <th className="px-3.5 py-1.5 text-right">%</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {hvacResult.breakdown.map((b) => (
              <tr key={b.key}>
                <td className="px-3.5 py-1.5 font-medium text-slate-900">{b.label}</td>
                <td className="px-3.5 py-1.5 text-slate-600">{b.formulaDetail}</td>
                <td className="px-3.5 py-1.5 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                  {b.btuPerHour.toLocaleString('en-US')} BTU/h
                </td>
                <td className="px-3.5 py-1.5 text-right text-slate-500 tabular-nums whitespace-nowrap">
                  {b.sharePct}%
                </td>
              </tr>
            ))}
            <tr className="bg-slate-50 font-bold text-slate-900 border-t border-slate-200">
              <td colSpan={2} className="px-3.5 py-2">
                Capacidad Total Recomendada: {hvacResult.equipoRecomendado.nombre}
              </td>
              <td className="px-3.5 py-2 text-right text-indigo-700 tabular-nums whitespace-nowrap">
                {hvacResult.totalBTU.toLocaleString('en-US')} BTU/h ({hvacResult.totalTR} TR)
              </td>
              <td className="px-3.5 py-2 text-right tabular-nums whitespace-nowrap">
                {hvacResult.cfmDisenoFinal.toLocaleString('en-US')} CFM
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Sección 2: Red de Gases Medicinales y Vacío (NFPA 99) */}
      <div className="rounded-lg border border-slate-200 overflow-hidden text-xs">
        <div className="flex items-center justify-between gap-2 bg-slate-100 px-3.5 py-2 border-b border-slate-200">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
            2. Dimensionamiento de Gases Medicinales (NFPA 99) · {gasesResult.service.shortLabel}
          </span>
          <span className="font-semibold text-slate-800 tabular-nums whitespace-nowrap">
            {gasesResult.service.nominalPressureLabel}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5">
          <div>
            <span className="text-[11px] text-slate-500 block">Área y Tomas</span>
            <strong className="text-slate-900 tabular-nums whitespace-nowrap">
              {gasesResult.cantidadTomas} tomas @ {gasesResult.factorSimultaneidadPct}%
            </strong>
            <span className="block text-[11px] text-slate-500">
              {gasesResult.areaPreset.shortLabel}
            </span>
          </div>

          <div>
            <span className="text-[11px] text-slate-500 block">Caudal Simultáneo</span>
            <strong className="text-indigo-700 tabular-nums whitespace-nowrap">
              {gasesResult.caudalLPM.toLocaleString('en-US')} LPM ({gasesResult.caudalDisenoSCFM} SCFM)
            </strong>
            <span className="block text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
              {gasesResult.caudalM3Hora} m³/h
            </span>
          </div>

          <div>
            <span className="text-[11px] text-slate-500 block">Tubería Seleccionada</span>
            <strong className="text-slate-900 tabular-nums whitespace-nowrap">
              Ø {gasesResult.diametroNominal}
            </strong>
            <span className="block text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
              ΔP: {gasesResult.caidaPresionEstimadaPSI} / {gasesResult.caidaPresionMaxPSI} PSI ({gasesResult.longitudTuberiaM} m)
            </span>
          </div>

          <div>
            <span className="text-[11px] text-slate-500 block">Reserva / Manifold</span>
            {gasesResult.service.isVacuum ? (
              <strong className="text-slate-900">Bombas Dúplex/Tríplex</strong>
            ) : (
              <>
                <strong className="text-slate-900 tabular-nums whitespace-nowrap">
                  {gasesResult.autonomy.autonomyHours} h autonomía
                </strong>
                <span className="block text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                  {gasesResult.autonomy.activeCylindersCount} cil. ({gasesResult.autonomy.usableVolumeLiters.toLocaleString('en-US')} L)
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Observaciones Técnicas */}
      <div className="rounded-lg border border-slate-200 p-3 text-xs">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
          3. Dictamen y Observaciones de Ingeniería
        </span>
        <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
          {project.observacionesIngenieria ||
            'Cálculos elaborados conforme a los lineamientos de transferencia térmica ASHRAE Standard 170 (Ventilation of Health Care Facilities) y dimensionamiento de redes troncales de cobre médico ASTM B819 bajo NFPA 99 Health Care Facilities Code.'}
        </p>
      </div>

      {/* Bloque de Firmas */}
      <div className="grid grid-cols-2 gap-8 pt-8 text-xs">
        <div className="border-t border-slate-400 pt-2 text-center">
          <p className="font-semibold text-slate-900">
            {project.ingenieroAutor || 'Ing. Deivy Meléndez'}
          </p>
          <p className="text-[11px] text-slate-500">
            Ingeniero Responsable — IGC INTEGRA, C.A. (RIF: J-507899632)
          </p>
        </div>
        <div className="border-t border-slate-400 pt-2 text-center">
          <p className="font-semibold text-slate-900">
            {project.atencionA || 'Conformidad de Ingeniería / Cliente'}
          </p>
          <p className="text-[11px] text-slate-500">
            {project.clienteNombre || 'Institución / Sede Evaluada'}
          </p>
        </div>
      </div>
    </div>
  );
}

export function EngineeringReportPrintModal({
  open,
  onOpenChange,
  activeCalculator,
  project,
  hvacResult,
  gasesResult
}: EngineeringReportPrintModalProps) {
  return (
    <>
      <Modal
        open={open}
        onOpenChange={onOpenChange}
        size="xl"
        title={`Memoria Técnica de Cálculo · ${project.codigoMemoria || 'MEM-ENG-001'}`}
        description={`${project.clienteNombre || 'IGC INTEGRA, C.A.'} · ${project.nombreEspacioEvaluado || 'Recinto Evaluado'}`}
        headerActions={
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={() => window.print()}
          >
            Imprimir / Guardar PDF
          </Button>
        }
        footer={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Cerrar vista previa
          </Button>
        }
      >
        <EngineeringOfficialDocument
          activeCalculator={activeCalculator}
          project={project}
          hvacResult={hvacResult}
          gasesResult={gasesResult}
        />
      </Modal>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="hidden print:block print:w-full print:bg-white">
            <EngineeringOfficialDocument
              activeCalculator={activeCalculator}
              project={project}
              hvacResult={hvacResult}
              gasesResult={gasesResult}
            />
          </div>,
          document.body
        )}
    </>
  );
}
