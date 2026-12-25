import React from 'react';
import { createPortal } from 'react-dom';
import { CheckSquare, Printer, Square } from 'lucide-react';
import CorporateLogo from '../../../components/CorporateLogo';
import { formatUSD } from '../../../domain/finance/formatters';
import { hoyCaracasISO } from '../../../domain/finance/treasuryMath.js';
import { Badge, Button, Modal } from '../../../shared/ui';
import {
  WORK_ORDER_PRIORITY_META,
  WORK_ORDER_STATUS_META,
  WORK_ORDER_TYPE_META,
  type EnrichedWorkOrderRecord
} from '../workOrdersViewModel';

export interface WorkOrderPrintModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workOrder: EnrichedWorkOrderRecord | null;
}

function WorkOrderOfficialDocument({
  workOrder
}: {
  workOrder: EnrichedWorkOrderRecord;
}) {
  const statusMeta = WORK_ORDER_STATUS_META[workOrder.statusKey];
  const prioMeta = WORK_ORDER_PRIORITY_META[workOrder.priorityKey];
  const typeMeta = WORK_ORDER_TYPE_META[workOrder.typeKey];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 text-slate-900 space-y-5 print:border-0 print:p-4">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
        <div className="flex items-center gap-3">
          <CorporateLogo maxHeight="48px" maxWidth="155px" />
          <div>
            <h2 className="text-sm font-bold tracking-tight text-slate-900">
              IGC INTEGRA, C.A.
            </h2>
            <p className="text-xs text-slate-600">
              RIF: J-507899632 · Ingeniería Clínica, Industrial y Mantenimiento
            </p>
          </div>
        </div>

        <div className="text-right space-y-0.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 block">
            Reporte Oficial de Orden de Trabajo
          </span>
          <span className="font-mono text-base font-bold text-slate-900 tabular-nums whitespace-nowrap block">
            {workOrder.folio}
          </span>
          <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap block">
            Emisión reporte: {hoyCaracasISO()}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
        <div className="space-y-1">
          <p>
            <span className="font-semibold text-slate-500">Cliente / Sede:</span>{' '}
            <strong className="text-slate-900">{workOrder.sedeNombre}</strong>
          </p>
          <p>
            <span className="font-semibold text-slate-500">Área / Ubicación:</span>{' '}
            <span>{workOrder.areaNombre}</span>
          </p>
          <p>
            <span className="font-semibold text-slate-500">Activo / Tag:</span>{' '}
            <span className="font-mono font-semibold tabular-nums">
              {workOrder.equipoCodigo}
            </span>{' '}
            — {workOrder.equipoNombre}
          </p>
          {(workOrder.equipoMarcaModelo || workOrder.equipoSerie) && (
            <p className="text-slate-600">
              {workOrder.equipoMarcaModelo}
              {workOrder.equipoSerie ? ` · S/N: ${workOrder.equipoSerie}` : ''}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-slate-500">Clasificación:</span>
            <Badge variant={typeMeta.badgeVariant}>{typeMeta.label}</Badge>
            <Badge variant={prioMeta.badgeVariant}>{prioMeta.shortLabel}</Badge>
            <Badge variant={statusMeta.badgeVariant}>{statusMeta.shortLabel}</Badge>
          </div>
          <p>
            <span className="font-semibold text-slate-500">Responsable:</span>{' '}
            <span>{workOrder.assigneeName}</span>
          </p>
          <p className="tabular-nums">
            <span className="font-semibold text-slate-500">Fechas:</span>{' '}
            Creación {workOrder.fechaCreacion}
            {workOrder.fechaProgramada
              ? ` · Prog. ${workOrder.fechaProgramada}`
              : ''}
            {workOrder.fechaCierre ? ` · Cierre ${workOrder.fechaCierre}` : ''}
          </p>
          <p className="tabular-nums">
            <span className="font-semibold text-slate-500">Horas hombre:</span>{' '}
            {workOrder.horasHombre} h · Avance {workOrder.avancePct}%
          </p>
        </div>
      </div>

      <div className="space-y-3 text-xs">
        <div className="rounded-lg border border-slate-200 p-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
            1. Solicitud / Falla Reportada
          </span>
          <p className="font-semibold text-slate-900">{workOrder.titulo}</p>
          {workOrder.descripcion && (
            <p className="mt-1 text-slate-700 whitespace-pre-wrap">
              {workOrder.descripcion}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-lg border border-slate-200 p-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
              2. Diagnóstico Técnico
            </span>
            <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
              {workOrder.diagnostico || 'Sin diagnóstico registrado.'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
              3. Trabajo Realizado y Recomendaciones
            </span>
            <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
              {workOrder.trabajoRealizado ||
                'Intervención técnica según protocolo operativo.'}
            </p>
            {workOrder.recomendaciones && (
              <p className="mt-1.5 text-slate-600 border-t border-slate-100 pt-1.5">
                <strong>Recomendaciones:</strong> {workOrder.recomendaciones}
              </p>
            )}
          </div>
        </div>

        {workOrder.actividades.length > 0 && (
          <div className="rounded-lg border border-slate-200 p-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-2">
              4. Protocolo / Lista de Verificación ({workOrder.actividades.length})
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {workOrder.actividades.map((act) => (
                <div key={act.id} className="flex items-start gap-1.5">
                  {act.completada ? (
                    <CheckSquare className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <span className="text-slate-800">{act.descripcion}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-lg border border-slate-200 overflow-hidden">
          <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
            5. Repuestos e Insumos Consumidos ({workOrder.partsCount})
          </div>
          {workOrder.parts.length === 0 ? (
            <p className="px-3 py-2.5 text-slate-500">
              No se imputaron repuestos de almacén en esta orden.
            </p>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="px-3 py-1.5">Código</th>
                  <th className="px-3 py-1.5">Descripción</th>
                  <th className="px-3 py-1.5 text-right">Cantidad</th>
                  <th className="px-3 py-1.5 text-right">Subtotal Ref.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workOrder.parts.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-1.5 font-mono tabular-nums whitespace-nowrap">
                      {p.codigoKardex}
                    </td>
                    <td className="px-3 py-1.5">{p.nombre}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">
                      {p.cantidad} {p.unidad}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">
                      {formatUSD(p.costoTotalUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-8 pt-8 text-xs">
        <div className="border-t border-slate-400 pt-2 text-center">
          <p className="font-semibold text-slate-900">
            {workOrder.assigneeName}
          </p>
          <p className="text-[11px] text-slate-500">
            Especialista / Técnico Ejecutor — IGC INTEGRA, C.A.
          </p>
        </div>
        <div className="border-t border-slate-400 pt-2 text-center">
          <p className="font-semibold text-slate-900">
            {workOrder.firmadoPorCliente || 'Conformidad del Cliente / Sede'}
          </p>
          <p className="text-[11px] text-slate-500">
            {workOrder.cargoFirmante || workOrder.sedeNombre}
          </p>
        </div>
      </div>
    </div>
  );
}

export function WorkOrderPrintModal({
  open,
  onOpenChange,
  workOrder
}: WorkOrderPrintModalProps) {
  if (!workOrder) return null;

  return (
    <>
      <Modal
        open={open}
        onOpenChange={onOpenChange}
        size="xl"
        title={`Acta y Reporte de Servicio · ${workOrder.folio}`}
        description={`${workOrder.sedeNombre} · ${workOrder.equipoCodigo} — ${workOrder.equipoNombre}`}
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
        <WorkOrderOfficialDocument workOrder={workOrder} />
      </Modal>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="hidden print:block print:w-full print:bg-white">
            <WorkOrderOfficialDocument workOrder={workOrder} />
          </div>,
          document.body
        )}
    </>
  );
}
