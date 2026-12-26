import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  Copy,
  ExternalLink,
  FileText,
  Gauge,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Trash2,
  Wrench
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '../../../shared/ui';
import {
  EQUIPMENT_CRITICALITY_META,
  EQUIPMENT_STATUS_META,
  buildEquipmentQrPayload,
  type EnrichedEquipmentRecord
} from '../equipmentViewModel';

export interface EquipmentDetailDrawerProps {
  equipment: EnrichedEquipmentRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManageEquipment: boolean;
  canRecordReadings: boolean;
  onEditEquipment: (equipment: EnrichedEquipmentRecord) => void;
  onDeleteEquipment: (equipment: EnrichedEquipmentRecord) => void;
  onRecordReading: (equipment: EnrichedEquipmentRecord) => void;
  onPrintStickerQr: (equipment: EnrichedEquipmentRecord) => void;
}

export function EquipmentDetailDrawer({
  equipment,
  open,
  onOpenChange,
  canManageEquipment,
  canRecordReadings,
  onEditEquipment,
  onDeleteEquipment,
  onRecordReading,
  onPrintStickerQr
}: EquipmentDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState('ficha');
  const [photoBroken, setPhotoBroken] = useState(false);

  useEffect(() => {
    if (open) {
      setActiveTab('ficha');
      setPhotoBroken(false);
    }
  }, [open, equipment?.id]);

  if (!equipment) return null;

  const stMeta = EQUIPMENT_STATUS_META[equipment.statusKey];
  const crMeta = EQUIPMENT_CRITICALITY_META[equipment.criticalityKey];
  const qrPayload = buildEquipmentQrPayload(equipment);
  const linkedOpsCount =
    equipment.totalWorkOrdersCount + equipment.activePreventiveCount;

  const handleCopyQrUrl = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(qrPayload);
        toast.success('Enlace QR copiado al portapapeles.');
      } else {
        toast.info(qrPayload);
      }
    } catch {
      toast.error('No se pudo copiar el enlace QR.');
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size="2xl"
      title={
        <span className="inline-flex items-center gap-2">
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-800 tabular-nums whitespace-nowrap">
            {equipment.codigo}
          </span>
          <span className="truncate">{equipment.nombre}</span>
        </span>
      }
      description={
        [
          equipment.marcaModelo,
          equipment.serie ? `S/N: ${equipment.serie}` : null,
          equipment.sedeNombre
        ]
          .filter(Boolean)
          .join(' · ')
      }
      headerActions={
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <Badge variant={stMeta.badgeVariant}>{stMeta.shortLabel}</Badge>
          {canRecordReadings && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => onRecordReading(equipment)}
            >
              Lectura
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<QrCode className="h-3.5 w-3.5" />}
            onClick={() => onPrintStickerQr(equipment)}
          >
            Sticker QR
          </Button>
          {canManageEquipment && (
            <>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Pencil className="h-3.5 w-3.5" />}
                onClick={() => onEditEquipment(equipment)}
              >
                Editar
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => onDeleteEquipment(equipment)}
              >
                Eliminar
              </Button>
            </>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card className="p-3">
            <span className="text-[11px] font-medium text-slate-500 block">Ubicación</span>
            <span className="mt-1 block text-xs font-bold text-slate-900 truncate" title={`${equipment.sedeNombre} · ${equipment.areaNombre}`}>
              {equipment.areaNombre}
            </span>
            <span className="text-[11px] text-slate-500 truncate block">{equipment.sedeNombre}</span>
          </Card>
          <Card className="p-3">
            <span className="text-[11px] font-medium text-slate-500 block">Criticidad</span>
            <div className="mt-1">
              <Badge variant={crMeta.badgeVariant}>{crMeta.label}</Badge>
            </div>
          </Card>
          <Card className="p-3">
            <span className="text-[11px] font-medium text-slate-500 block">OTs vinculadas</span>
            <span className="mt-1 block text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
              {equipment.openWorkOrdersCount} abierta{equipment.openWorkOrdersCount === 1 ? '' : 's'}
            </span>
            <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap block">
              {equipment.totalWorkOrdersCount} total · {equipment.activePreventiveCount} MP
            </span>
          </Card>
          <Card className="p-3">
            <span className="text-[11px] font-medium text-slate-500 block">Última lectura</span>
            <span className="mt-1 block text-sm font-bold text-indigo-700 tabular-nums whitespace-nowrap">
              {equipment.lastReading
                ? `${equipment.lastReading.valor} ${equipment.lastReading.unidad}`
                : 'Sin lecturas'}
            </span>
            <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap block">
              {equipment.lastReading ? equipment.lastReading.fecha : '0 mediciones'}
            </span>
          </Card>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="ficha">Ficha Técnica</TabsTrigger>
            <TabsTrigger value="lecturas">
              Lecturas Operativas ({equipment.readingsCount})
            </TabsTrigger>
            <TabsTrigger value="ots">
              OTs y Preventivos ({linkedOpsCount})
            </TabsTrigger>
            <TabsTrigger value="qr">Código QR</TabsTrigger>
          </TabsList>

          <TabsContent value="ficha" className="pt-3 space-y-3">
            <Card className="p-4 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <FileText className="h-4 w-4 text-indigo-600" />
                    <span>Identificación y especificaciones del activo</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {equipment.categoria}
                    {equipment.subcategoria ? ` · ${equipment.subcategoria}` : ''}
                  </p>
                </div>

                {equipment.fotoUrl && !photoBroken && (
                  <img
                    src={equipment.fotoUrl}
                    alt={equipment.nombre}
                    onError={() => setPhotoBroken(true)}
                    className="h-16 w-20 shrink-0 rounded-lg border border-slate-200 object-cover bg-slate-50"
                  />
                )}
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-3 text-xs">
                <div>
                  <dt className="text-slate-500">Marca / Modelo</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">{equipment.marcaModelo}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Serial (S/N)</dt>
                  <dd className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums whitespace-nowrap">
                    {equipment.serie || 'No registrado'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Garantía / Instalación</dt>
                  <dd className="text-slate-800 mt-0.5 tabular-nums whitespace-nowrap">
                    {equipment.garantiaEstado}
                    {equipment.garantiaVencimiento ? ` (${equipment.garantiaVencimiento})` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Potencia / Capacidad</dt>
                  <dd className="text-slate-800 mt-0.5">{equipment.especificaciones.potencia || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Alimentación eléctrica</dt>
                  <dd className="text-slate-800 mt-0.5">{equipment.especificaciones.voltaje || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Presión / Régimen</dt>
                  <dd className="text-slate-800 mt-0.5">{equipment.especificaciones.presionTrabajo || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Refrigerante / Fluido</dt>
                  <dd className="text-slate-800 mt-0.5">{equipment.especificaciones.refrigerante || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Caudal</dt>
                  <dd className="text-slate-800 mt-0.5">{equipment.especificaciones.caudal || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Proveedor / Instalación</dt>
                  <dd className="text-slate-800 mt-0.5">
                    {[equipment.proveedor, equipment.fechaInstalacion].filter(Boolean).join(' · ') || '—'}
                  </dd>
                </div>

                {equipment.especificacionesExtra.map((sp, idx) => (
                  <div key={`${sp.clave}-${idx}`}>
                    <dt className="text-slate-500">{sp.clave || 'Parámetro'}</dt>
                    <dd className="text-slate-800 mt-0.5">{sp.valor || '—'}</dd>
                  </div>
                ))}
              </dl>

              {equipment.notasTecnicas && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-900 block mb-0.5">Notas técnicas</span>
                  {equipment.notasTecnicas}
                </div>
              )}

              {equipment.manualUrl && (
                <div>
                  <a
                    href={equipment.manualUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Abrir manual o documentación técnica</span>
                  </a>
                </div>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="lecturas" className="pt-3 space-y-3">
            {canRecordReadings && (
              <div className="flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => onRecordReading(equipment)}
                >
                  Registrar lectura
                </Button>
              </div>
            )}

            {equipment.readings.length === 0 ? (
              <EmptyState
                icon={<Gauge className="h-5 w-5" />}
                title="Sin lecturas operativas registradas"
                description="Registra horómetros, presiones, temperaturas o voltajes para llevar la bitácora del equipo."
              />
            ) : (
              <Card className="divide-y divide-slate-100 overflow-hidden">
                {equipment.readings.map((lec) => {
                  const badgeVariant =
                    lec.estadoObservado === 'CRITICO'
                      ? 'danger'
                      : lec.estadoObservado === 'ALERTA'
                      ? 'warning'
                      : 'success';
                  return (
                    <div key={lec.id} className="px-4 py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-slate-900">{lec.parametro}</span>
                          <Badge variant={badgeVariant}>{lec.estadoObservado}</Badge>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          <span className="tabular-nums whitespace-nowrap">
                            {lec.fecha}
                            {lec.hora ? ` · ${lec.hora}` : ''}
                          </span>
                          {lec.tecnicoNombre ? ` · ${lec.tecnicoNombre}` : ''}
                        </div>
                        {lec.observaciones && (
                          <p className="text-xs text-slate-600 pt-0.5">{lec.observaciones}</p>
                        )}
                      </div>
                      <div className="text-right font-mono text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {lec.valor} <span className="text-xs font-medium text-slate-500">{lec.unidad}</span>
                      </div>
                    </div>
                  );
                })}
              </Card>
            )}
          </TabsContent>

          <TabsContent value="ots" className="pt-3 space-y-3">
            {linkedOpsCount === 0 ? (
              <EmptyState
                icon={<Wrench className="h-5 w-5" />}
                title="Sin órdenes de trabajo ni planes preventivos asociados"
                description="Las OTs y rutinas preventivas asignadas a este activo se listan aquí automáticamente."
              />
            ) : (
              <div className="space-y-3">
                {equipment.linkedPreventives.length > 0 && (
                  <Card className="divide-y divide-slate-100 overflow-hidden">
                    {equipment.linkedPreventives.map((mp) => (
                      <div key={mp.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <CalendarClock className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                            <span className="text-xs font-semibold text-slate-900 truncate">{mp.nombre}</span>
                            <span className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">{mp.codigo}</span>
                          </div>
                          <p className="text-[11px] text-slate-500">{mp.frecuencia} · Próx.: {mp.proximaEjecucion}</p>
                        </div>
                        <Badge variant="indigo">{mp.estadoSemaforo}</Badge>
                      </div>
                    ))}
                  </Card>
                )}

                {equipment.linkedWorkOrders.length > 0 && (
                  <Card className="divide-y divide-slate-100 overflow-hidden">
                    {equipment.linkedWorkOrders.map((wo) => (
                      <div key={wo.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                              {wo.folio}
                            </span>
                            <span className="text-xs text-slate-800 truncate">{wo.titulo}</span>
                          </div>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {wo.fecha} · {wo.tipo} · {wo.tecnicoAsignado}
                          </p>
                        </div>
                        <Badge variant={wo.isOpen ? 'warning' : 'success'}>{wo.estado}</Badge>
                      </div>
                    ))}
                  </Card>
                )}
              </div>
            )}
          </TabsContent>

          <TabsContent value="qr" className="pt-3">
            <Card className="p-5 flex flex-col sm:flex-row items-center gap-5">
              <div className="rounded-xl border-2 border-slate-900 bg-white p-3 shrink-0">
                <QRCodeSVG value={qrPayload} size={136} level="M" includeMargin={false} />
              </div>
              <div className="space-y-2.5 min-w-0 flex-1 text-center sm:text-left">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                    IGC INTEGRA, C.A. · Sticker QR Activo
                  </span>
                  <h4 className="text-sm font-bold text-slate-900 mt-0.5">
                    {equipment.codigo} — {equipment.nombre}
                  </h4>
                  <p className="text-xs text-slate-500">
                    {equipment.sedeNombre} · {equipment.areaNombre}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-[11px] text-slate-700 break-all">
                  {qrPayload}
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Copy className="h-3.5 w-3.5" />}
                    onClick={() => void handleCopyQrUrl()}
                  >
                    Copiar enlace QR
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Printer className="h-3.5 w-3.5" />}
                    onClick={() => onPrintStickerQr(equipment)}
                  >
                    Imprimir etiqueta
                  </Button>
                </div>
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </Drawer>
  );
}
