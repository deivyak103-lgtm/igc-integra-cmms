import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Printer, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import CorporateLogo from '../../../components/CorporateLogo';
import { normalizeSedeReference } from '../../../domain/cmms/cmmsCore';
import { Button, Modal } from '../../../shared/ui';
import {
  buildHelpdeskQrUrl,
  type HelpdeskSedeOption
} from '../helpdeskViewModel';

export interface HelpdeskQrLinksModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeSedeId: string;
  sedeOptions: HelpdeskSedeOption[];
  zones: Array<Record<string, unknown>>;
  equipment: Array<Record<string, unknown>>;
}

function HelpdeskQrPosterCard({
  qrUrl,
  sedeLabel,
  assetLabel
}: {
  qrUrl: string;
  sedeLabel: string;
  assetLabel: string;
}) {
  return (
    <div className="mx-auto max-w-md rounded-2xl border-2 border-slate-900 bg-white p-6 text-center text-slate-900 space-y-4">
      <div className="flex flex-col items-center gap-1.5 border-b border-slate-200 pb-3">
        <CorporateLogo maxHeight="44px" maxWidth="160px" />
        <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
          Mesa de Ayuda QR 24/7 · Control SLA NFPA 99
        </span>
        <h3 className="text-sm font-bold text-slate-900">{sedeLabel}</h3>
        {assetLabel && (
          <p className="text-xs font-medium text-slate-600">{assetLabel}</p>
        )}
      </div>

      <div className="inline-flex items-center justify-center rounded-2xl border-2 border-slate-900 bg-white p-3.5 shadow-xs">
        <QRCodeSVG value={qrUrl} size={184} level="M" includeMargin={false} />
      </div>

      <div className="space-y-1 text-xs text-slate-600">
        <p className="font-medium text-slate-800">
          Escanea para reportar fallas de HVAC, Gases Medicinales, Electromedicina o Infraestructura
        </p>
        <p className="font-mono text-[10.5px] text-slate-500 break-all">
          {qrUrl}
        </p>
      </div>

      <div className="border-t border-slate-200 pt-2.5 text-[10.5px] font-semibold text-slate-500">
        IGC INTEGRA, C.A. · RIF: J-507899632 · Ingeniería Clínica e Industrial
      </div>
    </div>
  );
}

export function HelpdeskQrLinksModal({
  open,
  onOpenChange,
  activeSedeId,
  sedeOptions,
  zones,
  equipment
}: HelpdeskQrLinksModalProps) {
  const [selectedSedeId, setSelectedSedeId] = useState('TODAS');
  const [selectedEquipoId, setSelectedEquipoId] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelectedSedeId(activeSedeId || 'TODAS');
    setSelectedEquipoId('');
    setCopied(false);
  }, [open, activeSedeId]);

  const filteredEquipment = useMemo(() => {
    if (!selectedSedeId || selectedSedeId === 'TODAS') return [];
    return equipment.filter((eq) => {
      const ref = normalizeSedeReference(eq, zones);
      return ref.sedeId === selectedSedeId;
    });
  }, [equipment, zones, selectedSedeId]);

  const selectedEquipment = useMemo(() => {
    if (!selectedEquipoId) return null;
    return (
      filteredEquipment.find(
        (eq) => String(eq.id ?? eq._firestoreId ?? '') === selectedEquipoId
      ) || null
    );
  }, [filteredEquipment, selectedEquipoId]);

  const selectedSedeObj = useMemo(
    () => sedeOptions.find((s) => s.id === selectedSedeId) || null,
    [sedeOptions, selectedSedeId]
  );

  const qrUrl = useMemo(
    () =>
      buildHelpdeskQrUrl({
        sedeId: selectedSedeId,
        equipoId: selectedEquipment
          ? String(selectedEquipment.id ?? '')
          : undefined,
        equipoCodigo: selectedEquipment
          ? String(selectedEquipment.codigo ?? selectedEquipment.code ?? '')
          : undefined
      }),
    [selectedSedeId, selectedEquipment]
  );

  const sedeLabel = selectedSedeObj
    ? `${selectedSedeObj.codigo} — ${selectedSedeObj.nombre}`
    : 'Portal Consolidado de Soporte Técnico';

  const assetLabel = selectedEquipment
    ? `${String(selectedEquipment.codigo ?? '')} — ${String(
        selectedEquipment.nombre ?? ''
      )}`
    : 'Recepción General de Sede y Áreas Clínicas';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopied(true);
      toast.success('Enlace QR de soporte copiado al portapapeles.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('No fue posible copiar automáticamente el enlace.');
    }
  };

  return (
    <>
      <Modal
        open={open}
        onOpenChange={onOpenChange}
        size="md"
        title="Enlace y Póster QR de Mesa de Ayuda"
        description="Genera el acceso directo productivo por sede o activo para atención rápida con control SLA."
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={
                copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )
              }
              onClick={handleCopyLink}
            >
              {copied ? 'Enlace copiado' : 'Copiar enlace'}
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Printer className="h-3.5 w-3.5" />}
              onClick={() => window.print()}
            >
              Imprimir póster QR
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Alcance de sede
              </label>
              <select
                value={selectedSedeId}
                onChange={(e) => {
                  setSelectedSedeId(e.target.value);
                  setSelectedEquipoId('');
                }}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="TODAS">Global · Todas las Sedes</option>
                {sedeOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.codigo} — {s.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Equipo específico (opcional)
              </label>
              <select
                value={selectedEquipoId}
                onChange={(e) => setSelectedEquipoId(e.target.value)}
                disabled={selectedSedeId === 'TODAS'}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Póster general de la sede</option>
                {filteredEquipment.map((eq) => {
                  const id = String(eq.id ?? eq._firestoreId ?? '');
                  return (
                    <option key={id} value={id}>
                      {String(eq.codigo ?? 'EQ')} — {String(eq.nombre ?? 'Activo')}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <QrCode className="h-4 w-4 text-indigo-600 shrink-0" />
            <span className="font-mono text-[11px] text-slate-700 truncate flex-1">
              {qrUrl}
            </span>
          </div>

          <HelpdeskQrPosterCard
            qrUrl={qrUrl}
            sedeLabel={sedeLabel}
            assetLabel={assetLabel}
          />
        </div>
      </Modal>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="hidden print:block print:w-full print:bg-white print:p-6">
            <HelpdeskQrPosterCard
              qrUrl={qrUrl}
              sedeLabel={sedeLabel}
              assetLabel={assetLabel}
            />
          </div>,
          document.body
        )}
    </>
  );
}
