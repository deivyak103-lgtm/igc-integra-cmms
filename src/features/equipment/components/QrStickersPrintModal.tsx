import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { cn } from '../../../shared/lib/cn';
import { Badge, Button, EmptyState, Modal } from '../../../shared/ui';
import {
  EQUIPMENT_CRITICALITY_META,
  buildEquipmentQrPayload,
  type EnrichedEquipmentRecord
} from '../equipmentViewModel';

export type QrStickerSizeMode = 'STANDARD' | 'COMPACT';

export interface QrStickersPrintModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: EnrichedEquipmentRecord[];
}

function QrStickersSheet({
  items,
  sizeMode
}: {
  items: EnrichedEquipmentRecord[];
  sizeMode: QrStickerSizeMode;
}) {
  const isCompact = sizeMode === 'COMPACT';

  return (
    <div
      className={cn(
        'grid gap-3',
        isCompact
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3'
          : 'grid-cols-1 md:grid-cols-2 print:grid-cols-2'
      )}
    >
      {items.map((eq) => {
        const critMeta = EQUIPMENT_CRITICALITY_META[eq.criticalityKey];
        const qrUrl = buildEquipmentQrPayload(eq);
        const qrPx = isCompact ? 76 : 104;

        return (
          <div
            key={eq.id}
            className={cn(
              'break-inside-avoid rounded-xl border-2 border-slate-900 bg-white text-slate-900 flex flex-col justify-between',
              isCompact ? 'p-2.5 gap-2' : 'p-3.5 gap-3'
            )}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-900">
                  IGC INTEGRA, C.A.
                </span>
                <span className="block text-[9px] font-medium text-slate-500 truncate">
                  Ingeniería Clínica · Industrial · CMMS 360°
                </span>
              </div>
              <Badge variant={critMeta.badgeVariant}>
                {critMeta.shortLabel}
              </Badge>
            </div>

            <div className="flex items-center gap-3">
              <div className="shrink-0 rounded-lg border border-slate-200 bg-white p-1.5">
                <QRCodeSVG
                  value={qrUrl}
                  size={qrPx}
                  level="M"
                  includeMargin={false}
                />
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <span
                  className={cn(
                    'inline-block rounded bg-slate-900 px-2 py-0.5 font-mono font-bold text-white tabular-nums whitespace-nowrap',
                    isCompact ? 'text-[11px]' : 'text-xs'
                  )}
                >
                  {eq.codigo}
                </span>
                <h4
                  className={cn(
                    'font-bold text-slate-900 leading-snug line-clamp-2',
                    isCompact ? 'text-xs' : 'text-sm'
                  )}
                >
                  {eq.nombre}
                </h4>
                <p className="text-[11px] text-slate-600 truncate">
                  {eq.marcaModelo}
                  {eq.serie ? ` · S/N: ${eq.serie}` : ''}
                </p>
                <p className="text-[11px] font-medium text-slate-700 truncate">
                  {eq.sedeNombre} · {eq.areaNombre}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-1.5 text-[9.5px] font-medium text-slate-500">
              <span>Escanea para ficha 360°, lecturas o reporte QR</span>
              <span className="font-mono tabular-nums whitespace-nowrap text-slate-700">
                app.igcintegra.com
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function QrStickersPrintModal({
  open,
  onOpenChange,
  items
}: QrStickersPrintModalProps) {
  const [sizeMode, setSizeMode] = useState<QrStickerSizeMode>('STANDARD');

  const handlePrint = () => {
    if (items.length === 0) return;
    window.print();
  };

  return (
    <>
      <Modal
        open={open}
        onOpenChange={onOpenChange}
        size="xl"
        title={`Centro de Stickers QR · IGC INTEGRA (${items.length})`}
        description="Etiquetas listas para impresión láser o térmica conectadas con App Móvil de Campo y Mesa de Ayuda."
        headerActions={
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setSizeMode('STANDARD')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap',
                sizeMode === 'STANDARD'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Estándar
            </button>
            <button
              type="button"
              onClick={() => setSizeMode('COMPACT')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap',
                sizeMode === 'COMPACT'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Compacto
            </button>
          </div>
        }
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              Cerrar
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={items.length === 0}
              leftIcon={<Printer className="h-3.5 w-3.5" />}
              onClick={handlePrint}
            >
              Imprimir {items.length}{' '}
              {items.length === 1 ? 'sticker' : 'stickers'}
            </Button>
          </>
        }
      >
        {items.length === 0 ? (
          <EmptyState
            icon={<QrCode className="h-5 w-5" />}
            title="No hay equipos seleccionados para imprimir"
            description="Selecciona uno o varios activos en la tabla para generar su plancha de etiquetas QR."
          />
        ) : (
          <QrStickersSheet items={items} sizeMode={sizeMode} />
        )}
      </Modal>

      {open &&
        items.length > 0 &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="hidden print:block print:w-full print:bg-white print:p-2">
            <QrStickersSheet items={items} sizeMode={sizeMode} />
          </div>,
          document.body
        )}
    </>
  );
}
